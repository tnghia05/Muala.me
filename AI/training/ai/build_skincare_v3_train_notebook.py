"""Build Colab Notebook 19 for the v3 >=0.80 all-sources BamiBERT training & calibration run."""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PACKAGE = ROOT / "artifacts/skincare_v3_all080_20261118/package_manifest.json"
TARGET = ROOT / "notebooks/train_only/19_Train_BamiBERT_AllSources_080_v3.ipynb"


def markdown(source: str) -> dict:
    return {"cell_type": "markdown", "metadata": {}, "source": source.splitlines(keepends=True)}


def code(source: str) -> dict:
    return {
        "cell_type": "code",
        "execution_count": None,
        "metadata": {},
        "outputs": [],
        "source": source.splitlines(keepends=True),
    }


def main() -> None:
    package = json.loads(PACKAGE.read_text(encoding="utf-8"))
    data = package["data_archive"]
    code_archive = package["code_archive"]
    snap_name = package["snapshot_name"]
    train_rows = package["train_rows"]
    skincare_rows = package["train_sources"]["skincare"]

    cells = [
        markdown(
            f"""# 19 — Huấn luyện & Hiệu chuẩn BamiBERT v3 (Mục tiêu `>= 0.80` trên cả 4 nguồn)

Notebook này thực thi lộ trình **Snapshot v3 (`{snap_name}`)** với **{train_rows:,} review train duy nhất** (`{skincare_rows:,}` review skincare đã làm sạch mâu thuẫn nhãn và bổ sung mẫu lớp hiếm `neutral`/`negative`), giữ nguyên tuyệt đối `validation.jsonl` và `test.jsonl` (SHA-256 bất biến).

### 4 Nâng cấp kỹ thuật trong bản v3
1. **Chuẩn hóa Macro-F1 cho lớp không có mẫu thật (`support = 0`)**: Không cộng `0.0` oan khi một lớp hoàn toàn không tồn tại trong tập đánh giá và mô hình cũng không đoán nhầm vào lớp đó (vẫn phạt `0.0` nếu mô hình đoán nhầm vào lớp rỗng), đồng thời lưu song song cả chỉ số 4 lớp cố định (`f1_macro_fixed_labels`) để đối chiếu minh bạch.
2. **Source-Conditioned Prefix có Dropout (`[nguồn: vicloabsa]`, `[nguồn: lipstick]`, `[nguồn: skincare]`, dropout `25%`)**: Tách ranh giới quy chuẩn nhãn riêng cho `ViCloABSA` và `Lipstick` trên các đầu dự đoán dùng chung mà vẫn hoạt động mượt khi chạy tự do không tiền tố trên Web.
3. **Multi-Sample Dropout (`5` nhánh) + Nới trần cân bằng lớp hiếm (`loss_weight_cap = 6.0`) + Label Smoothing (`0.02`)**: Chống học vẹt trên các nguồn ít mẫu lặp lại nhiều lần (`vicloabsa`, `lipstick`) và tăng lực học cho lớp `neutral`.
4. **Support-Gated Regularized Logit Adjustment**: Hiệu chuẩn ngưỡng phân lớp theo từng `(source, aspect)` từ phân phối tiên nghiệm của tập `train` và tối ưu có điều chuẩn L2 trên `validation` (bảo vệ các lớp có `< 10` mẫu khỏi overfit; tuyệt đối không mở `test.jsonl`).

**Chuẩn bị:** Bật GPU trong Colab. Upload 2 file ZIP trong `artifacts/skincare_v3_all080_20261118/` (`{data['name']}` và `{code_archive['name']}`) vào thư mục `DACN2_ABSA_TRAIN` trên Google Drive, rồi bấm **Run all**.
"""
        ),
        code(
            """%pip -q install "transformers==4.57.6" "scikit-learn==1.6.1"
"""
        ),
        code(
            f"""from google.colab import drive
drive.mount('/content/drive')
from pathlib import Path
import hashlib, json, os, sys, zipfile

ROOTS = [
    Path('/content/drive/MyDrive/DACN2_ABSA_TRAIN'),
    Path('/content/drive/.shortcut-targets-by-id/1STNP3MKTpGGej6xfSzOLt-vqIWOjVWrL/DACN2_ABSA_TRAIN'),
]
DATA_NAME = {data['name']!r}
CODE_NAME = {code_archive['name']!r}
DATA_SHA = {data['sha256']!r}
CODE_SHA = {code_archive['sha256']!r}
MANIFEST_SHA = {package['snapshot_manifest_sha256']!r}
SNAPSHOT_NAME = {snap_name!r}

def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()

def find_file(name):
    hits = [root / name for root in ROOTS if (root / name).is_file()]
    if not hits:
        raise FileNotFoundError(f'Không thấy {{name}} trong DACN2_ABSA_TRAIN. Hãy upload đủ 2 file ZIP v3 rồi chạy lại.')
    return hits[0]

data_zip, code_zip = find_file(DATA_NAME), find_file(CODE_NAME)
assert sha(data_zip) == DATA_SHA, f'Sai phiên bản hoặc upload chưa xong: {{data_zip}}'
assert sha(code_zip) == CODE_SHA, f'Sai phiên bản hoặc upload chưa xong: {{code_zip}}'

WORK = Path('/content/DACN2_BAMIBERT_V3_ALL080')
WORK.mkdir(parents=True, exist_ok=True)
for archive in (data_zip, code_zip):
    with zipfile.ZipFile(archive) as z:
        assert z.testzip() is None, f'ZIP lỗi: {{archive}}'
        assert all(not Path(n).is_absolute() and '..' not in Path(n).parts for n in z.namelist())
        z.extractall(WORK)

if 'ai' in sys.modules:
    assert Path(sys.modules['ai'].__file__).resolve() == (WORK / 'ai/__init__.py').resolve(), 'Hãy Restart runtime trước khi chạy lại.'
sys.path.insert(0, str(WORK)); os.chdir(WORK)

from ai.workflow_data import verify_snapshot
from ai.train_absa import train_model, checkpoint_dir

SNAPSHOT = WORK / SNAPSHOT_NAME
assert sha(SNAPSHOT / 'manifest.json') == MANIFEST_SHA, 'Manifest snapshot v3 không khớp.'
manifest = verify_snapshot(SNAPSHOT)
assert manifest['files']['train']['rows'] == {train_rows}
assert manifest['files']['validation']['rows'] == 12236
assert manifest['files']['test']['rows'] == 12252
assert len(manifest['aspects']) == 17
print('Đã xác minh Snapshot v3:', manifest['files']['train']['sources'])
print('Thống kê làm sạch mâu thuẫn v3:', manifest['protocol']['v3_contradiction_fixes'])
print('Thống kê làm giàu lớp hiếm v3:', manifest['protocol']['v3_rare_enrichment_buckets'])
"""
        ),
        code(
            f"""import torch
assert torch.cuda.is_available(), 'Hãy bật GPU trong Runtime > Change runtime type.'
print('GPU:', torch.cuda.get_device_name(0))

PREFERRED_REL = {package['preferred_init_checkpoint']!r}
FALLBACK_REL = {package['fallback_init_checkpoint']!r}

init_hits = [root / PREFERRED_REL for root in ROOTS if (root / PREFERRED_REL / 'classifier.pt').is_file()]
if not init_hits:
    init_hits = [root / FALLBACK_REL for root in ROOTS if (root / FALLBACK_REL / 'classifier.pt').is_file()]
if not init_hits:
    raise FileNotFoundError('Không tìm thấy checkpoint khởi tạo (50k v2 hoặc low_lr3e6_e3_retry2_v4) trên Drive.')

INIT = init_hits[0]
init_config = json.loads((INIT / 'config.json').read_text(encoding='utf-8'))
assert init_config.get('training_complete') is True
assert init_config['model'] == 'Qualcomm-AI-Research/BamiBERT'
assert init_config['aspects'] == manifest['aspects'] and init_config['classes'] == manifest['classes']
assert (INIT / 'encoder').is_dir() and (INIT / 'tokenizer').is_dir()

OPTIONS = dict(
    aspects=list(manifest['aspects']),
    model_name='Qualcomm-AI-Research/BamiBERT',
    epochs=3,
    batch_size=4,
    gradient_accumulation_steps=4,
    learning_rate=3e-6,
    classifier_lr_multiplier=2.0,
    max_length=256,
    epoch_samples=4 * manifest['files']['train']['sources']['fashionreviews'],
    seed=42,
    smoke=False,
    patience=2,
    gradient_checkpointing=True,
    class_balance='source_sqrt_capped',
    loss_weight_cap=6.0,
    label_smoothing=0.02,
    multi_sample_dropout=5,
    source_prefix_mode='source_tag',
    source_prefix_dropout=0.25,
    calibrate_logits=True,
    selection_metric='balanced_source',
    weight_decay=0.01,
    warmup_ratio=0.1,
    max_grad_norm=1.0,
    sampling='source_coverage',
    coverage_source='fashionreviews',
    save_every_updates=500,
)
print('Checkpoint khởi tạo:', INIT)
print('Cấu hình huấn luyện v3:', OPTIONS)
"""
        ),
        code(
            """import gc

RUN_ID = 'bamibert_v3_all080_srctag_msd5_cal_seed42_20261118'
OUTPUT_ROOT = next((root for root in ROOTS if root.is_dir() and os.access(root, os.W_OK)), None)
assert OUTPUT_ROOT is not None, 'Drive chưa mount với quyền ghi.'
OUTPUT = OUTPUT_ROOT / 'runs/skincare_v3_all080_20261118' / RUN_ID
marker = OUTPUT / 'config.json'

if marker.is_file() and json.loads(marker.read_text(encoding='utf-8')).get('training_complete'):
    print('Run v3 đã hoàn tất trước đó, giữ nguyên:', checkpoint_dir(OUTPUT))
else:
    if OUTPUT.exists() and any(OUTPUT.iterdir()):
        existing = {p.name for p in OUTPUT.iterdir()}
        assert existing == {'protocol.json'} or (OUTPUT / 'training_state.pt').is_file(), (
            f'Run dở nhưng thiếu training_state.pt: {OUTPUT}'
        )
    OUTPUT.mkdir(parents=True, exist_ok=True)
    protocol = {
        'snapshot_manifest_sha256': MANIFEST_SHA,
        'init_checkpoint': str(INIT),
        'options': {**OPTIONS, 'resume_training': (OUTPUT / 'training_state.pt').is_file()},
        'test_evaluated': False,
        'target_gate': 'all_4_sources_ge_0_80',
    }
    (OUTPUT / 'protocol.json').write_text(json.dumps(protocol, ensure_ascii=False, indent=2), encoding='utf-8')
    model, tokenizer, config, metrics = train_model(
        SNAPSHOT,
        OUTPUT,
        init_checkpoint=str(INIT),
        evaluate_test=False,
        resume_training=(OUTPUT / 'training_state.pt').is_file(),
        **OPTIONS,
    )
    del model, tokenizer, config, metrics
    gc.collect(); torch.cuda.empty_cache()
    print('Run v3 hoàn tất:', checkpoint_dir(OUTPUT))
"""
        ),
        code(
            """# Đối chiếu chi tiết 4 nguồn (Uncalibrated vs Calibrated vs Checkpoint trước) và xuất gói checkpoint Web nếu đạt cổng.
def source_f1(metrics_dict, source, key='f1_macro'):
    vals = [
        item.get(key, item['f1_macro'])
        for item in metrics_dict['by_source'][source].values()
        if item.get('support', 0) > 0
    ]
    return sum(vals) / len(vals)

reference = json.loads((INIT / 'validation_metrics.json').read_text(encoding='utf-8'))
selected = checkpoint_dir(OUTPUT)
current = json.loads((selected / 'validation_metrics.json').read_text(encoding='utf-8'))
uncalibrated_path = selected / 'validation_metrics_uncalibrated.json'
uncalibrated = json.loads(uncalibrated_path.read_text(encoding='utf-8')) if uncalibrated_path.is_file() else current

sources = ('fashionreviews', 'lipstick', 'vicloabsa', 'skincare')
before = {s: source_f1(reference, s) for s in sources}
after_raw = {s: source_f1(uncalibrated, s) for s in sources}
after_cal = {s: source_f1(current, s) for s in sources}
after_fixed4 = {s: source_f1(current, s, key='f1_macro_fixed_labels') for s in sources}
delta = {s: after_cal[s] - before[s] for s in sources}

all_ge_080 = all(after_cal[s] >= 0.80 for s in sources)
per_source_aspects = {
    s: {
        asp: round(detail['f1_macro'], 4)
        for asp, detail in current['by_source'][s].items()
        if detail.get('support', 0) > 0
    }
    for s in sources
}

report = {
    'init_checkpoint': str(INIT),
    'selected_v3_checkpoint': str(selected),
    'before_source_f1': before,
    'after_uncalibrated_source_f1': after_raw,
    'after_calibrated_source_f1': after_cal,
    'after_legacy_fixed4class_source_f1': after_fixed4,
    'delta_vs_init': delta,
    'balanced_source_f1_before': sum(before.values()) / 4,
    'balanced_source_f1_after': sum(after_cal.values()) / 4,
    'all_sources_ge_0_80': all_ge_080,
    'sources_below_0_80': [s for s in sources if after_cal[s] < 0.80],
    'per_source_aspect_f1': per_source_aspects,
    'test_evaluated': False,
    'web_model_changed': False,
}
(OUTPUT / 'v3_validation_comparison.json').write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding='utf-8')
print(json.dumps(report, ensure_ascii=False, indent=2))

# Đóng gói sẵn thư mục checkpoint tốt nhất thành 1 file ZIP gọn để tải về đưa vào models/skincare50k_v2_epoch002 khi duyệt
web_zip = OUTPUT / 'skincare_v3_all080_web_checkpoint.zip'
with zipfile.ZipFile(web_zip, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
    for file_path in selected.rglob('*'):
        if file_path.is_file():
            zf.write(file_path, file_path.relative_to(selected).as_posix())
print('Đã đóng gói checkpoint sẵn sàng tải về cho Web:', web_zip)
"""
        ),
    ]

    notebook = {
        "cells": cells,
        "metadata": {
            "colab": {"name": TARGET.name},
            "kernelspec": {"display_name": "Python 3", "language": "python", "name": "python3"},
            "language_info": {"name": "python"},
        },
        "nbformat": 4,
        "nbformat_minor": 5,
    }
    TARGET.parent.mkdir(parents=True, exist_ok=True)
    TARGET.write_text(json.dumps(notebook, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(TARGET)


if __name__ == "__main__":
    main()
