"""Create immutable Colab archives for Snapshot v3 (>=0.80 across all 4 sources)."""

from __future__ import annotations

import hashlib
import json
import zipfile
from pathlib import Path

from ai.workflow_data import verify_snapshot

ROOT = Path(__file__).resolve().parents[1]
SNAPSHOT = ROOT / "data/processed/bamibert_skincare_52k_v3_all080_20261118"
OUTPUT = ROOT / "artifacts/skincare_v3_all080_20261118"
DATA_NAME = "bamibert_skincare52k_v3_all080_20261118.zip"
CODE_NAME = "bamibert_absa_code_v3_20261118.zip"

CODE_FILES = (
    "ai/__init__.py",
    "ai/train_absa.py",
    "ai/logit_calibration.py",
    "ai/source_sampling.py",
    "ai/combined_data.py",
    "ai/prepare_fashion.py",
    "ai/workflow_data.py",
    "ai/workflow_models.py",
)


def sha(path: Path) -> str:
    with Path(path).open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def write_zip(path: Path, members: list[tuple[Path, str]]) -> None:
    temporary = path.with_suffix(".zip.tmp")
    with zipfile.ZipFile(temporary, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as archive:
        for source, target in members:
            archive.write(source, target)
    temporary.replace(path)


def main() -> None:
    manifest = verify_snapshot(SNAPSHOT)
    assert manifest["files"]["validation"]["rows"] == 12236
    assert manifest["files"]["test"]["rows"] == 12252
    assert len(manifest["aspects"]) == 17
    assert manifest["files"]["train"]["sources"]["skincare"] > 50000

    OUTPUT.mkdir(parents=True, exist_ok=True)
    data = OUTPUT / DATA_NAME
    code = OUTPUT / CODE_NAME

    write_zip(
        data,
        [
            (SNAPSHOT / name, SNAPSHOT.name + "/" + name)
            for name in ("manifest.json", "train.jsonl", "validation.jsonl", "test.jsonl")
        ],
    )
    write_zip(code, [(ROOT / name, name) for name in CODE_FILES])

    report = {
        "snapshot_name": SNAPSHOT.name,
        "snapshot_manifest_sha256": sha(SNAPSHOT / "manifest.json"),
        "train_rows": manifest["files"]["train"]["rows"],
        "train_sources": manifest["files"]["train"]["sources"],
        "data_archive": {"name": data.name, "sha256": sha(data), "bytes": data.stat().st_size},
        "code_archive": {"name": code.name, "sha256": sha(code), "bytes": code.stat().st_size},
        "preferred_init_checkpoint": "runs/skincare50k_v2_20261112/skincare50k_v2_single_lr3e6_e2_seed42_20261112/checkpoints/epoch_002",
        "fallback_init_checkpoint": "runs/skincare_manual5000_fullcoverage_v3_20261106/low_lr3e6_e3_retry2_v4_seed42/checkpoints/epoch_002",
    }
    (OUTPUT / "package_manifest.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
