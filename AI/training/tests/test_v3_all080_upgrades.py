import json
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import numpy as np
import torch

from ai.combined_data import ASPECT_NAMES, CLASSES, EXPANDED_ASPECT_NAMES, IGNORE
from ai.logit_calibration import (
    apply_logit_adjustments,
    fit_logit_adjustments,
    format_source_text,
    resolve_adjustment_matrix,
)
from ai.prepare_fashion import fingerprint
from ai.train_absa import (
    PhoBERTABSA,
    aspect_class_weights,
    compute_metrics,
    infer_review,
    masked_loss,
    metric_detail,
    source_aspect_class_weights,
    train_model,
)
from ai.workflow_data import freeze
from ai.workflow_models import evaluate, load_encoder, train_encoder


class TinyEncoder(torch.nn.Module):
    def __init__(self):
        super().__init__()
        self.config = SimpleNamespace(hidden_size=8)
        self.embedding = torch.nn.Embedding(16, 8)

    def forward(self, input_ids, attention_mask):
        return SimpleNamespace(last_hidden_state=self.embedding(input_ids))

    def save_pretrained(self, folder):
        Path(folder).mkdir(parents=True, exist_ok=True)
        torch.save(self.state_dict(), Path(folder) / "tiny.pt")


def make_tiny_encoder(name, **kwargs):
    model = TinyEncoder()
    if kwargs.get("local_files_only"):
        model.load_state_dict(torch.load(Path(name) / "tiny.pt", weights_only=True))
    return model


class TinyTokenizer:
    def __init__(self):
        self.seen = []

    def __call__(self, text, **kwargs):
        self.seen.append(text)
        tok1 = 2 if "[nguồn:" in text else 1
        tok2 = (len(text) % 10) + 3
        result = {"input_ids": [tok1, tok2], "attention_mask": [1, 1]}
        return (
            {k: torch.tensor([v]) for k, v in result.items()}
            if kwargs.get("return_tensors")
            else result
        )

    def pad(self, tokens, **kwargs):
        return {k: torch.tensor([t[k] for t in tokens]) for k in tokens[0]}

    def save_pretrained(self, folder):
        Path(folder).mkdir(parents=True, exist_ok=True)


class V3All080UpgradeTests(unittest.TestCase):
    def test_metric_detail_excludes_zero_support_absent_class_but_penalizes_false_positive(self):
        # Like lipstick:price where class 1 (negative) has 0 ground-truth examples
        truth = np.array([0, 0, 2, 3, 3])
        perfect_pred = np.array([0, 0, 2, 3, 3])
        detail_perfect = metric_detail(truth, perfect_pred, [0, 1, 2, 3])
        self.assertEqual(detail_perfect["evaluated_labels"], [0, 2, 3])
        self.assertAlmostEqual(detail_perfect["f1_macro"], 1.0, places=6)
        # Legacy fixed 4-class formula would have penalized oracle to 0.75
        self.assertAlmostEqual(detail_perfect["f1_macro_fixed_labels"], 0.75, places=6)

        # If model hallucinates class 1, class 1 enters evaluated_labels with F1=0.0
        hallucinated_pred = np.array([0, 1, 2, 3, 3])
        detail_fp = metric_detail(truth, hallucinated_pred, [0, 1, 2, 3])
        self.assertEqual(detail_fp["evaluated_labels"], [0, 1, 2, 3])
        self.assertLess(detail_fp["f1_macro"], 0.75)

    def test_source_prefix_formatting_and_fallback(self):
        self.assertEqual(format_source_text("Áo đẹp", source="vicloabsa", source_prefix_mode="none"), "Áo đẹp")
        self.assertEqual(
            format_source_text("Áo đẹp", source="vicloabsa", source_prefix_mode="source_tag"),
            "[nguồn: vicloabsa] Áo đẹp",
        )
        self.assertEqual(
            format_source_text("Serum thấm nhanh", source=None, industry="skincare", source_prefix_mode="source_tag"),
            "[nguồn: skincare] Serum thấm nhanh",
        )
        self.assertEqual(
            format_source_text("Son lì đẹp", source=None, industry="beauty", source_prefix_mode="source_tag"),
            "[nguồn: lipstick] Son lì đẹp",
        )
        self.assertEqual(
            format_source_text("Váy xinh", source=None, industry="fashion", source_prefix_mode="source_tag"),
            "Váy xinh",
        )

    def test_multi_sample_dropout_keeps_identical_state_dict_and_eval_determinism(self):
        with patch("ai.train_absa.AutoModel.from_pretrained", side_effect=make_tiny_encoder):
            m1 = PhoBERTABSA("fixture", aspects=EXPANDED_ASPECT_NAMES, multi_sample_dropout=1)
            m5 = PhoBERTABSA("fixture", aspects=EXPANDED_ASPECT_NAMES, multi_sample_dropout=5)
        self.assertEqual(set(m1.state_dict().keys()), set(m5.state_dict().keys()))
        self.assertEqual(set(m1.classifier.state_dict().keys()), set(m5.classifier.state_dict().keys()))
        m5.load_state_dict(m1.state_dict())
        m1.eval()
        m5.eval()
        x = {"input_ids": torch.tensor([[1, 2]]), "attention_mask": torch.ones(1, 2, dtype=torch.long)}
        with torch.no_grad():
            torch.testing.assert_close(m1(**x), m5(**x))

    def test_higher_loss_weight_cap_and_label_smoothing_preserve_masked_zero_grad(self):
        rows = []
        for _ in range(100):
            rows.append({"source": "skincare", "labels": [0] + [IGNORE] * (len(EXPANDED_ASPECT_NAMES) - 1)})
        rows.append({"source": "skincare", "labels": [2] + [IGNORE] * (len(EXPANDED_ASPECT_NAMES) - 1)})
        w3 = aspect_class_weights(rows, "sqrt_capped", EXPANDED_ASPECT_NAMES, max_ratio=3.0)
        w6 = aspect_class_weights(rows, "sqrt_capped", EXPANDED_ASPECT_NAMES, max_ratio=6.0)
        self.assertAlmostEqual((w3[0, 2] / w3[0, 0]).item(), 3.0, places=4)
        self.assertAlmostEqual((w6[0, 2] / w6[0, 0]).item(), 6.0, places=4)

        sw6 = source_aspect_class_weights(rows, EXPANDED_ASPECT_NAMES, max_ratio=6.0)
        self.assertAlmostEqual((sw6["skincare"][0, 2] / sw6["skincare"][0, 0]).item(), 6.0, places=4)

        logits = torch.randn(2, len(EXPANDED_ASPECT_NAMES), 4, requires_grad=True)
        labels = torch.full((2, len(EXPANDED_ASPECT_NAMES)), IGNORE)
        labels[:, 0] = torch.tensor([0, 2])
        loss = masked_loss(logits, labels, w6, label_smoothing=0.02)
        loss.backward()
        self.assertEqual(logits.grad[:, 1:].abs().sum().item(), 0.0)
        self.assertGreater(logits.grad[:, 0].abs().sum().item(), 0.0)

    def test_logit_calibration_boosts_minority_f1_and_protects_tiny_support(self):
        rng = np.random.default_rng(42)
        n = 200
        # Imbalanced truth: 140 class 0, 20 class 1, 20 class 2 (neutral), 20 class 3
        y0 = np.array([0] * 140 + [1] * 20 + [2] * 20 + [3] * 20)
        records = []
        logits = np.zeros((n, len(ASPECT_NAMES), 4), dtype=np.float32)
        for i in range(n):
            ys = [IGNORE] * len(ASPECT_NAMES)
            ys[0] = int(y0[i])
            # Aspect 1 has tiny class 2 support (only 2 examples)
            ys[1] = 2 if i < 2 else 0
            records.append({"source": "skincare", "industry": "skincare", "labels": ys})
            # Simulate neutral class 2 logits suppressed by -0.45 due to class imbalance
            true_c = ys[0]
            row_logit = rng.normal(0, 0.15, size=4)
            row_logit[true_c] += 1.0
            if true_c == 2:
                row_logit[0] += 0.95
                row_logit[2] -= 0.25
            logits[i, 0] = row_logit

            logits[i, 1] = [1.2, -1.0, 0.9 if ys[1] == 2 else -1.0, -1.0]

        before_metrics = compute_metrics(records, logits.argmax(-1), ASPECT_NAMES)
        before_f1 = before_metrics["by_source"]["skincare"]["fabric"]["f1_macro"]

        adjustments = fit_logit_adjustments(records, logits, ASPECT_NAMES, train_records=records, min_tune_support=10)
        calibrated_logits = apply_logit_adjustments(logits, records, adjustments, ASPECT_NAMES)
        after_metrics = compute_metrics(records, calibrated_logits.argmax(-1), ASPECT_NAMES)
        after_f1 = after_metrics["by_source"]["skincare"]["fabric"]["f1_macro"]

        self.assertGreater(after_f1, before_f1 + 0.05)
        mat = resolve_adjustment_matrix(adjustments, ASPECT_NAMES, source="skincare", industry="skincare")
        self.assertEqual(mat.shape, (len(ASPECT_NAMES), 4))

    def test_end_to_end_v3_train_save_reload_evaluate_and_infer(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            tok = TinyTokenizer()
            parts = {}
            for split in ("train", "validation", "test"):
                items = []
                for i in range(8):
                    text = f"{split} review mẫu số {i}"
                    ys = [IGNORE] * len(EXPANDED_ASPECT_NAMES)
                    ys[EXPANDED_ASPECT_NAMES.index("skincare_effectiveness")] = [0, 1, 2, 3][i % 4]
                    items.append(
                        {
                            "id": f"{split}:{i}",
                            "text": text,
                            "text_hash": fingerprint(text),
                            "source": "skincare",
                            "industry": "skincare",
                            "labels": ys,
                        }
                    )
                parts[split] = items
            freeze(parts, root / "snap", {}, aspects=EXPANDED_ASPECT_NAMES)

            with patch("ai.train_absa.AutoModel.from_pretrained", side_effect=make_tiny_encoder), patch(
                "ai.train_absa.AutoTokenizer.from_pretrained", return_value=tok
            ):
                model, _, cfg, val_metrics = train_encoder(
                    root / "snap",
                    root / "run_v3",
                    model_name="Qualcomm-AI-Research/BamiBERT",
                    smoke=True,
                    batch_size=4,
                    class_balance="source_sqrt_capped",
                    source_prefix_mode="source_tag",
                    source_prefix_dropout=0.25,
                    multi_sample_dropout=5,
                    loss_weight_cap=6.0,
                    label_smoothing=0.02,
                    calibrate_logits=True,
                    selection_metric="balanced_source",
                )
                self.assertEqual(cfg["source_prefix_mode"], "source_tag")
                self.assertEqual(cfg["multi_sample_dropout"], 5)
                self.assertEqual(cfg["loss_weight_ratio_cap"], 6.0)
                self.assertIsNotNone(cfg["logit_adjustments"])
                self.assertIn("skincare", val_metrics["by_source"])

                evaluate(root / "run_v3", root / "snap", split="test", tag="v3_test", allow_smoke=True)
                restored, r_tok, _ = load_encoder(root / "run_v3")
                out = infer_review("Serum thấm nhanh", "skincare", restored, r_tok, max_length=256)
                self.assertTrue(r_tok.seen[-1].startswith("[nguồn: skincare] "))
                self.assertEqual(len(out), 8)

    def test_v3_snapshot_and_colab_package_integrity(self):
        import hashlib
        import zipfile
        from ai.workflow_data import verify_snapshot

        root = Path(__file__).resolve().parents[1]
        snap_v2 = root / "data/processed/bamibert_skincare_50k_v2_audit_20261112"
        snap_v3 = root / "data/processed/bamibert_skincare_52k_v3_all080_20261118"
        pkg_dir = root / "artifacts/skincare_v3_all080_20261118"
        nb_path = root / "notebooks/train_only/19_Train_BamiBERT_AllSources_080_v3.ipynb"

        if not any(path.exists() for path in (snap_v2, snap_v3, pkg_dir)):
            self.skipTest("Requires the private v2/v3 snapshots and the Colab package")
        m2 = verify_snapshot(snap_v2)
        m3 = verify_snapshot(snap_v3)
        self.assertEqual(m3["files"]["validation"]["sha256"], m2["files"]["validation"]["sha256"])
        self.assertEqual(m3["files"]["test"]["sha256"], m2["files"]["test"]["sha256"])
        self.assertGreater(m3["files"]["train"]["sources"]["skincare"], 52000)

        pkg = json.loads((pkg_dir / "package_manifest.json").read_text(encoding="utf-8"))
        for key in ("data_archive", "code_archive"):
            info = pkg[key]
            zpath = pkg_dir / info["name"]
            self.assertTrue(zpath.is_file())
            with zpath.open("rb") as f:
                self.assertEqual(hashlib.file_digest(f, "sha256").hexdigest(), info["sha256"])
            with zipfile.ZipFile(zpath) as zf:
                self.assertIsNone(zf.testzip())

        nb = json.loads(nb_path.read_text(encoding="utf-8"))
        self.assertEqual(nb["nbformat"], 4)
        joined = "\n".join("".join(c["source"]) for c in nb["cells"])
        self.assertIn(pkg["data_archive"]["sha256"], joined)
        self.assertIn(pkg["code_archive"]["sha256"], joined)


if __name__ == "__main__":
    unittest.main()
