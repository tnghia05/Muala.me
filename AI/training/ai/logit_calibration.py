"""Source-conditioned formatting and OOF-verified standardized logit calibration for ABSA."""

from __future__ import annotations

from collections import Counter
import numpy as np
from sklearn.metrics import precision_recall_fscore_support

from ai.combined_data import CLASSES, IGNORE

KNOWN_SOURCE_TAGS = ("fashionreviews", "vicloabsa", "lipstick", "skincare")
INDUSTRY_FALLBACK_TAG = {
    "skincare": "skincare",
    "beauty": "lipstick",
    "fashion": None,
}


def resolve_source_tag(source: str | None = None, industry: str | None = None) -> str | None:
    if source and source != "unspecified":
        return str(source).strip().lower()
    if industry:
        return INDUSTRY_FALLBACK_TAG.get(str(industry).strip().lower())
    return None


def format_source_text(
    prepared_text: str,
    source: str | None = None,
    industry: str | None = None,
    source_prefix_mode: str = "none",
) -> str:
    if source_prefix_mode == "none":
        return prepared_text
    if source_prefix_mode != "source_tag":
        raise ValueError(f"Unsupported source_prefix_mode: {source_prefix_mode}")
    tag = resolve_source_tag(source=source, industry=industry)
    if not tag:
        return prepared_text
    return f"[nguồn: {tag}] {prepared_text}"


def active_macro_f1(truth: np.ndarray, prediction: np.ndarray, labels=(0, 1, 2, 3)) -> float:
    if len(truth) == 0:
        return 0.0
    active = [c for c in labels if np.any(truth == c) or np.any(prediction == c)] or list(labels)
    _, _, f1, _ = precision_recall_fscore_support(
        truth, prediction, labels=active, average="macro", zero_division=0
    )
    return float(f1)


def _fast_active_f1(y: np.ndarray, pred: np.ndarray) -> float:
    f1s: list[float] = []
    for c in (0, 1, 2, 3):
        yc = y == c
        pc = pred == c
        denom = int(yc.sum() + pc.sum())
        if denom > 0:
            f1s.append((2.0 * int((yc & pc).sum())) / denom)
    return float(np.mean(f1s)) if f1s else 0.0


def _fit_single_head(
    y: np.ndarray,
    head_logits: np.ndarray,
    prior_counts: Counter,
    global_counts: Counter | None = None,
    min_tune_support: int = 1,
    l2_reg: float = 0.002,
    max_shift: float = 1.30,
    max_acc_drop: float = 0.03,
) -> list[float]:
    delta = np.zeros(4, dtype=np.float64)
    tot_s = max(1, sum(prior_counts.values()))
    glob = global_counts if global_counts is not None else prior_counts
    tot_g = max(1, sum(glob.values()))

    if tot_s >= 500:
        for c in (1, 2, 3):
            p_s = (prior_counts.get(c, 0) + 0.5) / (tot_s + 2.0)
            p_g = (glob.get(c, 0) + 0.5) / (tot_g + 2.0)
            if (prior_counts.get(c, 0) / tot_s) < 0.0015 and p_g > 10.0 * p_s:
                delta[c] = float(np.clip(0.65 * np.log(p_s / p_g), -3.5, 0.0))

    if len(y) < 15 or len(set(y.tolist())) < 2:
        return [round(float(x), 5) for x in delta]

    sigma = max(float(head_logits.std()), 0.5)
    base_acc = float(((head_logits + delta).argmax(axis=-1) == y).mean())
    best = delta.copy()
    best_obj = _fast_active_f1(y, (head_logits + best).argmax(axis=-1))

    grid_1d = np.linspace(-max_shift, max_shift, 65) * sigma
    grid_2d = np.linspace(-0.55, 0.55, 15) * sigma

    for _ in range(4):
        improved = False
        for c in (1, 2, 3):
            if int(np.sum(y == c)) < min_tune_support and int(np.sum((head_logits + best).argmax(axis=-1) == c)) == 0:
                continue
            for val in grid_1d:
                cand = best.copy()
                cand[c] = delta[c] + val
                pr = (head_logits + cand).argmax(axis=-1)
                if float((pr == y).mean()) < base_acc - max_acc_drop:
                    continue
                obj = _fast_active_f1(y, pr) - l2_reg * float(np.sum(((cand - delta) / sigma) ** 2))
                if obj > best_obj + 1e-6:
                    best_obj = obj
                    best = cand
                    improved = True
        for c1, c2 in ((1, 2), (2, 3), (1, 3)):
            if int(np.sum(y == c1)) < min_tune_support or int(np.sum(y == c2)) < min_tune_support:
                continue
            base_pair = best.copy()
            for v1 in grid_2d:
                for v2 in grid_2d:
                    cand = base_pair.copy()
                    cand[c1] += v1
                    cand[c2] += v2
                    pr = (head_logits + cand).argmax(axis=-1)
                    if float((pr == y).mean()) < base_acc - max_acc_drop:
                        continue
                    obj = _fast_active_f1(y, pr) - l2_reg * float(np.sum(((cand - delta) / sigma) ** 2))
                    if obj > best_obj + 1e-6:
                        best_obj = obj
                        best = cand
                        improved = True
        if not improved:
            break

    # Stage 3: Deterministic 3D simplex refinement around best vector
    rng = np.random.default_rng(42)
    for scale in (0.20, 0.08, 0.03):
        bp = best.copy()
        noise = rng.normal(0.0, scale * sigma, size=(400, 3))
        for row in noise:
            cand = bp.copy()
            cand[1:] += row
            pr = (head_logits + cand).argmax(axis=-1)
            if float((pr == y).mean()) < base_acc - max_acc_drop:
                continue
            obj = _fast_active_f1(y, pr) - l2_reg * float(np.sum(((cand - delta) / sigma) ** 2))
            if obj > best_obj + 1e-6:
                best_obj = obj
                best = cand

    return [round(float(x), 5) for x in best]


def fit_logit_adjustments(
    records: list[dict],
    logits: np.ndarray,
    aspects: list[str],
    train_records: list[dict] | None = None,
    min_tune_support: int = 1,
    l2_reg: float = 0.002,
    max_shift: float = 1.30,
    max_acc_drop: float = 0.03,
) -> dict:
    """Fit per-(source, aspect) and per-(industry, aspect) OOF-verified logit offsets."""
    labels_arr = np.asarray([r["labels"] for r in records], dtype=np.int64)
    logits_arr = np.asarray(logits, dtype=np.float64)
    if logits_arr.shape != (*labels_arr.shape, 4) or labels_arr.shape[1] != len(aspects):
        raise ValueError("Logits shape does not match validation records and aspects.")

    prior_source_records = train_records if train_records is not None else records
    global_counts_by_aspect: list[Counter] = [Counter() for _ in range(len(aspects))]
    src_counts_map: dict[str, list[Counter]] = {}
    ind_counts_map: dict[str, list[Counter]] = {}

    for rec in prior_source_records:
        s_key = rec.get("source", "unspecified")
        i_key = rec.get("industry", "unspecified")
        if s_key not in src_counts_map:
            src_counts_map[s_key] = [Counter() for _ in range(len(aspects))]
        if i_key not in ind_counts_map:
            ind_counts_map[i_key] = [Counter() for _ in range(len(aspects))]
        lbls = rec["labels"]
        for a_idx, val in enumerate(lbls):
            if val != IGNORE:
                global_counts_by_aspect[a_idx][val] += 1
                src_counts_map[s_key][a_idx][val] += 1
                ind_counts_map[i_key][a_idx][val] += 1

    by_source: dict[str, list[list[float]]] = {}
    sources = sorted({r.get("source", "unspecified") for r in records})
    for src in sources:
        src_mask = np.asarray([r.get("source", "unspecified") == src for r in records])
        src_deltas: list[list[float]] = []
        for a_idx in range(len(aspects)):
            known = src_mask & (labels_arr[:, a_idx] != IGNORE)
            y = labels_arr[known, a_idx]
            prior_counts = (
                src_counts_map.get(src, [Counter() for _ in aspects])[a_idx] or Counter(y.tolist())
            )
            src_deltas.append(
                _fit_single_head(
                    y,
                    logits_arr[known, a_idx],
                    prior_counts=prior_counts,
                    global_counts=global_counts_by_aspect[a_idx],
                    min_tune_support=min_tune_support,
                    l2_reg=l2_reg,
                    max_shift=max_shift,
                    max_acc_drop=max_acc_drop,
                )
            )
        by_source[src] = src_deltas

    by_industry: dict[str, list[list[float]]] = {}
    industries = sorted({r.get("industry", "unspecified") for r in records})
    for ind in industries:
        ind_mask = np.asarray([r.get("industry", "unspecified") == ind for r in records])
        ind_deltas: list[list[float]] = []
        for a_idx in range(len(aspects)):
            known = ind_mask & (labels_arr[:, a_idx] != IGNORE)
            y = labels_arr[known, a_idx]
            prior_counts = (
                ind_counts_map.get(ind, [Counter() for _ in aspects])[a_idx] or Counter(y.tolist())
            )
            ind_deltas.append(
                _fit_single_head(
                    y,
                    logits_arr[known, a_idx],
                    prior_counts=prior_counts,
                    global_counts=global_counts_by_aspect[a_idx],
                    min_tune_support=min_tune_support,
                    l2_reg=l2_reg,
                    max_shift=max_shift,
                    max_acc_drop=max_acc_drop,
                )
            )
        by_industry[ind] = ind_deltas

    return {
        "aspects": list(aspects),
        "classes": list(CLASSES),
        "min_tune_support": int(min_tune_support),
        "l2_reg": float(l2_reg),
        "max_shift": float(max_shift),
        "max_acc_drop": float(max_acc_drop),
        "by_source": by_source,
        "by_industry": by_industry,
    }


def resolve_adjustment_matrix(
    adjustments: dict | None,
    aspects: list[str],
    source: str | None = None,
    industry: str | None = None,
) -> np.ndarray:
    zeros = np.zeros((len(aspects), 4), dtype=np.float32)
    if not adjustments:
        return zeros
    cal_aspects = adjustments.get("aspects", aspects)
    raw = None
    if source and source in adjustments.get("by_source", {}):
        raw = adjustments["by_source"][source]
    elif industry and industry in adjustments.get("by_industry", {}):
        raw = adjustments["by_industry"][industry]
    elif industry == "skincare" and "skincare" in adjustments.get("by_source", {}):
        raw = adjustments["by_source"]["skincare"]
    elif industry == "beauty" and "lipstick" in adjustments.get("by_source", {}):
        raw = adjustments["by_source"]["lipstick"]
    if raw is None:
        return zeros
    by_name = {name: row for name, row in zip(cal_aspects, raw)}
    for idx, name in enumerate(aspects):
        if name in by_name:
            zeros[idx] = np.asarray(by_name[name], dtype=np.float32)
    return zeros


def apply_logit_adjustments(
    logits: np.ndarray,
    records: list[dict],
    adjustments: dict | None,
    aspects: list[str],
) -> np.ndarray:
    out = np.asarray(logits, dtype=np.float32).copy()
    if not adjustments:
        return out
    cache: dict[tuple[str | None, str | None], np.ndarray] = {}
    for i, rec in enumerate(records):
        key = (rec.get("source"), rec.get("industry"))
        if key not in cache:
            cache[key] = resolve_adjustment_matrix(
                adjustments, aspects, source=key[0], industry=key[1]
            )
        out[i] += cache[key]
    return out
