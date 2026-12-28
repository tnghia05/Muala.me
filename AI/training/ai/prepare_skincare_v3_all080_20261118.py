"""Build Snapshot v3 (52.5k skincare, 141,175 total train rows) for >=0.80 across all sources.

1. Preserves validation.jsonl and test.jsonl bit-for-bit identical to 50k v2.
2. Cleans systematic training label contradictions in the 50,000 skincare train rows
   (false shipping=2 on 'nhận hàng', false skin_suitability=2/3 on untested 'mong hợp da',
   false skin_reaction=3 on untested hopes, and false price=2 without price mentions).
3. Enriches genuinely scarce skincare classes (packing=2, price=2/1, shipping=2,
   skin_reaction=2/3, skin_suitability=1/2/3, skincare_texture=2, skincare_effectiveness=1)
   with 2,500 zero-overlap unseen reviews from reviews_final_cleaned.csv.
"""

from __future__ import annotations

import csv
import hashlib
import json
import re
import shutil
from collections import Counter
from pathlib import Path

from ai.adjudicate_skincare50k_full_pass import (
    adjudicate_all,
    extract_template_fields,
    normalize_text,
)
from ai.combined_data import CLASSES, EXPANDED_ASPECT_NAMES, IGNORE
from ai.prepare_fashion import fingerprint
from ai.prepare_skincare_evaluation import PrefixNearIndex
from ai.prepare_skincare_pilot import tokens
from ai.workflow_data import validate, verify_snapshot

ROOT = Path(__file__).resolve().parents[1]
PARENT_SNAP = ROOT / "data/processed/bamibert_skincare_50k_v2_audit_20261112"
INDEP_EVAL = ROOT / "artifacts/service_combined_indep_eval_20261115/service_combined_indep_eval_120.jsonl"
RAW_CSV = ROOT / "data/raw/vietnamese-skincare-reviews/raw_source/reviews_final_cleaned.csv"
DEST_SNAP = ROOT / "data/processed/bamibert_skincare_52k_v3_all080_20261118"
ARTIFACT_DIR = ROOT / "artifacts/skincare_v3_all080_20261118"

ASPECTS = list(EXPANDED_ASPECT_NAMES)
SKINCARE_8 = [
    "skincare_texture",
    "skincare_effectiveness",
    "skin_suitability",
    "skin_reaction",
    "smell",
    "price",
    "packing",
    "shipping",
]
LABEL_TO_INT = {"not_mentioned": 0, "negative": 1, "neutral": 2, "positive": 3, "uncertain": -100}

# --- Systematic contradiction regexes (strictly based on SKINCARE_ANNOTATION_GUIDE) ---
REAL_SHIP_NEU_RE = re.compile(
    r"(?:giao\s*(?:hàng\s*)?(?:cũng\s*)?(?:bình\s*thường|bthg?|tạm|ổn|được|hơi\s*lâu|hơi\s*chậm|khá\s*lâu|tương\s*đối\s*nhanh|đúng\s*hẹn)|"
    r"ship\s*(?:cũng\s*)?(?:bình\s*thường|bthg?|tạm|ổn|hơi\s*lâu|hơi\s*chậm|tương\s*đối\s*nhanh)|"
    r"thời\s*gian\s*giao\s*(?:hàng\s*)?(?:ok|ổn|tạm|bình\s*thường)|"
    r"vận\s*chuyển\s*(?:từ\s*hàn|quốc\s*tế|nước\s*ngoài|hơi\s*lâu|hơi\s*chậm|tạm|bình\s*thường)|"
    r"(?:do\s*dịch|do\s*bão|dịp\s*sale|đợt\s*sale|tắc\s*biên)[^.]{0,50}(?:giao|ship|nhận)|"
    r"(?:giao|ship)[^.]{0,50}(?:nhưng\s*(?:không|ko|k|hong|khum)\s*sao|thông\s*cảm|chấp\s*nhận\s*được)|"
    r"không\s*nhanh\s*(?:quá\s*)?cũng\s*không\s*(?:quá\s*)?chậm|"
    r"mất\s*\d+\s*(?:ngày|hôm|tuần)\s*(?:mới\s*(?:về|nhận|tới)))",
    re.IGNORECASE,
)

PACKING_DAMAGE_RE = re.compile(
    r"(?:đóng\s*gói\s*(?:không|ko|k)\s*(?:kĩ|kỹ|cẩn\s*thận)|đóng\s*gói\s*sơ\s*sài|rách\s*băng\s*dính|bị\s*bóc\s*tem)",
    re.IGNORECASE,
)

UNTESTED_SUIT_WISH_RE = re.compile(
    r"(?:mong\s*[^.!?\n]{0,45}?(?:phù\s*)?(?:hợp|hộp)|"
    r"h[iy]\s*vọng\s*[^.!?\n]{0,45}?(?:phù\s*)?hợp|"
    r"nếu\s*(?:xài\s*|dùng\s*|sử\s*dụng\s*)?(?:phù\s*)?hợp|"
    r"(?:chưa|\bch)\s*(?:dùng|xài|sài|sd|sử\s*dụng|thử|dám\s*dùng)[^.!?\n]{0,65}(?:phù\s*)?hợp|"
    r"(?:xài|dùng|mua)\s*thử\s*xem\s*(?:có\s*)?(?:phù\s*)?hợp|"
    r"(?:không|ko|k)\s*(?:biết|bít|bt|bjt)\s*(?:dùng\s*|xài\s*|sài\s*|có\s*)?(?:phù\s*)?hợp|"
    r"kiểm\s*tra\s*có\s*hợp\s*với\s*da|"
    r"sợ\s*(?:không|ko|k)\s*hợp\s*da|"
    r"ko\s*dám\s*dùng\s*tại\s*vì\s*hong\s*phải\s*da)",
    re.IGNORECASE,
)

OBSERVED_SUIT_EVIDENCE_RE = re.compile(
    r"(?:(?:dùng|xài|sài|thoa|bôi|test)\s*(?:thấy\s*|khá\s*|rất\s*|cực\s*|cũng\s*|tạm\s*)?(?:phù\s*)?hợp|"
    r"(?:da\s*(?:mình|em|dầu|khô|nhạy\s*cảm|hỗn\s*hợp)|mẹ\s*mình)\s*(?:dùng|xài|sài)\s*(?:thấy\s*|rất\s*|khá\s*)?(?:phù\s*)?hợp|"
    r"chân\s*ái|(?:không|ko|k)\s*(?:hề\s*)?hợp\s*với\s*da\s*(?:mình|em)|"
    r"phù\s*hợp\s*với\s*các\s*(?:bạn|b)\s*da\s*(?:khô|dầu)\s*hơn|"
    r"tùy\s*(?:cơ\s*địa|loại\s*da)|tạm\s*hợp|hợp\s*vùng\s*chữ\s*t)",
    re.IGNORECASE,
)

TEMPLATE_ONLY_SUIT_RE = re.compile(
    r"(?:dành\s*cho\s*da|phù\s*hợp\s*với\s*loại\s*da|loại\s*da)\s*:\s*[^.\n]+",
    re.IGNORECASE,
)

UNTESTED_REAC_HOPE_RE = re.compile(
    r"(?:mong|h[iy]\s*vọng)[^.!?\n]{0,45}(?:không|ko|k)\s*(?:bị\s*|gây\s*)?(?:kích\s*ứng|dị\s*ứng|lên\s*mụn|nổi\s*mụn)",
    re.IGNORECASE,
)
OBSERVED_REAC_POS_RE = re.compile(
    r"(?:(?:bôi|thoa|dùng|xài)\s*(?:thử\s*|lên\s*)?(?:thấy\s*)?(?:không|ko|k)\s*(?:bị\s*)?(?:kích\s*ứng|dị\s*ứng|rát|châm\s*chích))",
    re.IGNORECASE,
)

PRICE_MENTION_RE = re.compile(
    r"(?:giá|gí|đắt|rẻ|mắc|tiền|\d+\s*k\b|vừa\s*túi|bình\s*dân|hạt\s*dẻ|chát|hời)",
    re.IGNORECASE,
)
FAKE_PRICE_NEG_RE = re.compile(
    r"(?:hàng\s*fake|(?:không|ko|k)\s*nên\s*ham\s*rẻ|quên\s*nhấn\s*quà\s*tặng[^.]{0,40}thấy\s*đắt)",
    re.IGNORECASE,
)
OFF_DOMAIN_CLOTHING_RE = re.compile(r"\bvải\s*tốt\b.*\bdày\s*dặn\b", re.IGNORECASE)

UNTESTED_EFF_NEU_RE = re.compile(
    r"(?:chưa\s*(?:dùng|xài|sài|sd|sử\s*dụng|thử)[^.!?\n]{0,45}(?:chưa\s*biết|k\s*biết|ko\s*biết|không\s*biết)\s*(?:có\s*)?hiệu\s*quả|"
    r"(?:không|ko|k)\s*biết\s*(?:dùng\s*|xài\s*)?có\s*hiệu\s*quả\s*(?:không|ko|k)|"
    r"mong\s*(?:dùng\s*|xài\s*|là\s*|sẽ\s*)?hiệu\s*quả)",
    re.IGNORECASE,
)
OBSERVED_EFF_POS_RE = re.compile(
    r"(?:(?:dùng|xài|thoa|bôi)\s*(?:thấy\s*|rất\s*|khá\s*)?(?:hiệu\s*quả|tốt|ổn|ưng|thích|cấp\s*ẩm\s*tốt|mờ\s*thâm|giảm\s*mụn|sáng\s*da|mịn\s*da)|"
    r"chân\s*ái|giúp\s*nâng\s*tông\s*da)",
    re.IGNORECASE,
)
REAL_EFF_NEG_ACCENTED_RE = re.compile(
    r"(?:kém|tệ|(?:không|ko|k|chẳng|chưa)\s*(?:thấy\s*|có\s*|hề\s*)?(?:hiệu\s*quả|tác\s*dụng|công\s*dụng|cải\s*thiện|đỡ|giảm|mờ|trắng|sáng|kiềm\s*dầu|cấp\s*ẩm|đủ\s*ẩm|nâng\s*(?:tông|tone))|"
    r"vô\s*thưởng\s*vô\s*phạt|vô\s*tác\s*dụng|(?:làm|bị|gây)\s*(?:khô\s*da|sạm\s*da|xỉn\s*màu|đổ\s*dầu\s*nhiều)|"
    r"lên\s*(?:tông|tone)\s*(?:xấu|bệch|kì)|thất\s*vọng|phí\s*tiền|dùng\s*như\s*(?:không|ko)\s*dùng)",
    re.IGNORECASE,
)

# Guards ensuring secondary aspects with explicit keywords never get false not_mentioned (0)
ASPECT_MENTION_GUARD: dict[str, re.Pattern] = {
    "price": re.compile(r"\b(?:giá\s*(?:cả|thành|tiền|rẻ|đắt|cao|mềm|hời|ổn|tốt)|đắt|rẻ|đáng\s*tiền|phí\s*tiền)\b", re.IGNORECASE),
    "smell": re.compile(r"\b(?:mùi|hương|thơm|hắc|nồng)\b", re.IGNORECASE),
    "shipping": re.compile(r"\b(?:giao\s*hàng|ship(?:per)?|vận\s*chuyển|gởi\s*hàng|gửi\s*hàng)\b", re.IGNORECASE),
    "packing": re.compile(r"\b(?:đóng\s*gói|gói\s*hàng|bọc\s*(?:hàng|chống\s*sốc|kỹ)|móp\s*méo)\b", re.IGNORECASE),
    "skincare_texture": re.compile(r"\b(?:kết\s*cấu|chất\s*(?:kem|gel|serum|sữa)|thấm|thẩm\s*thấu|nhờn\s*rít|bết\s*dính|dễ\s*tán)\b", re.IGNORECASE),
    "skincare_effectiveness": re.compile(r"\b(?:hiệu\s*quả|tác\s*dụng|cấp\s*ẩm|dưỡng\s*ẩm|kiềm\s*dầu|mờ\s*thâm|giảm\s*(?:mụn|đỏ)|sáng\s*da)\b", re.IGNORECASE),
    "skin_suitability": re.compile(r"\b(?:hợp\s*(?:với\s*)?da|phù\s*hợp\s*(?:với\s*)?da|không\s*hợp\s*da)\b", re.IGNORECASE),
    "skin_reaction": re.compile(r"\b(?:kích\s*ứng|dị\s*ứng|châm\s*chích|nổi\s*mẩn|rát\s*(?:da|mặt)|lên\s*mụn\s*ẩn)\b", re.IGNORECASE),
}

PACKING_NEU_EXCLUDE_RE = re.compile(
    r"(?:đơn\s*giản\s*hết\s*sức|(?:không|ko|k)\s*(?:hề\s*)?có\s*(?:1\s*tí\s*|miếng\s*)?chống\s*(?:sốc|shock)|tệ\s*hơn|quá\s*sơ\s*sài|vỡ|bể|đổ\s*ra)",
    re.IGNORECASE,
)
PRICE_NEU_EXCLUDE_RE = re.compile(
    r"(?:(?:đắt|cao|mắc)\s*hơn\s*giá\s*bình\s*thường|siêu\s*hời|quá\s*rẻ|cực\s*rẻ|quá\s*đắt)",
    re.IGNORECASE,
)


# --- High-precision rare-class candidate patterns for unseen mining ---
MINING_BUCKETS: list[tuple[str, int, str, int, re.Pattern]] = [
    (
        "packing_neu",
        350,
        "packing",
        2,
        re.compile(
            r"\b(?:đóng\s*gói\s*(?:cũng\s*)?(?:bình\s*thường|tạm\s*ổn|tạm\s*được|hơi\s*sơ\s*sài\s*nhưng\s*(?:không|ko|k)\s*sao|đơn\s*giản)|"
            r"gói\s*hàng\s*(?:bình\s*thường|tạm\s*ổn|đơn\s*giản)|"
            r"hộp\s*(?:hơi\s*)?(?:móp|nhàu|méo)\s*(?:nhẹ|xíu|chút|1\s*chút)?\s*nhưng\s*(?:bên\s*trong\s*)?(?:không|ko|k)\s*(?:sao|ảnh\s*hưởng|bị\s*gì))",
            re.IGNORECASE,
        ),
    ),
    (
        "price_neu",
        350,
        "price",
        2,
        re.compile(
            r"\b(?:giá\s*(?:cả\s*|thành\s*)?(?:cũng\s*)?(?:bình\s*thường|tầm\s*trung|trung\s*bình|tạm\s*ổn|không\s*rẻ\s*(?:cũng\s*)?không\s*đắt)|"
            r"giá\s*hơi\s*(?:cao|chát|đắt)\s*(?:xíu|chút|một\s*chút|tí)?\s*nhưng\s*(?:dùng\s*(?:được\s*)?lâu|xắt\s*ra\s*miếng|chất\s*lượng|đáng|ổn))",
            re.IGNORECASE,
        ),
    ),
    (
        "price_neg",
        250,
        "price",
        1,
        re.compile(
            r"\b(?:giá\s*(?:quá\s*|khá\s*|hơi\s*)?(?:đắt|chát|mắc)\s*so\s*với|không\s*đáng\s*(?:đồng\s*)?tiền|phí\s*tiền|"
            r"đắt\s*mà\s*(?:dùng\s*)?(?:kém|tệ|không\s*hiệu\s*quả|nhỏ\s*xíu))",
            re.IGNORECASE,
        ),
    ),
    (
        "shipping_neu",
        350,
        "shipping",
        2,
        re.compile(
            r"\b(?:giao\s*hàng\s*(?:cũng\s*)?(?:bình\s*thường|tạm\s*ổn|không\s*nhanh\s*(?:cũng\s*)?không\s*chậm)|"
            r"(?:giao|ship)\s*(?:hàng\s*)?hơi\s*(?:lâu|chậm)\s*(?:xíu|chút|tí)?\s*(?:do\s*(?:dịch|bão|mưa|sale|tắc\s*biên)|nhưng\s*(?:không|ko|k)\s*sao|nhưng\s*thông\s*cảm))",
            re.IGNORECASE,
        ),
    ),
    (
        "reaction_neu",
        200,
        "skin_reaction",
        2,
        re.compile(
            r"\b(?:chưa\s*(?:dùng|xài|sử\s*dụng|thử)\s*nên\s*chưa\s*biết\s*(?:có\s*)?(?:bị\s*)?(?:kích\s*ứng|dị\s*ứng|lên\s*mụn)|"
            r"mới\s*(?:bôi|thoa|dùng)\s*(?:lên\s*)?hơi\s*(?:châm\s*chích|nóng|rát)\s*nhẹ\s*(?:một\s*xíu|1\s*chút|tầm\s*\d+\s*phút)?\s*(?:nhưng\s*|rồi\s*|sau\s*đó\s*)(?:hết|dịu|bình\s*thường)|"
            r"mong\s*(?:là\s*|sẽ\s*)?(?:không|ko|k)\s*(?:bị\s*)?(?:kích\s*ứng|dị\s*ứng|lên\s*mụn))",
            re.IGNORECASE,
        ),
    ),
    (
        "reaction_pos",
        200,
        "skin_reaction",
        3,
        re.compile(
            r"\b(?:(?:dùng|xài|thoa|bôi)\s*(?:thấy\s*|rất\s*)?(?:êm\s*(?:da|dịu)?\s*)?(?:không|ko|k)\s*(?:hề\s*)?(?:bị\s*|gây\s*)?(?:kích\s*ứng|dị\s*ứng|châm\s*chích|nổi\s*mụn\s*ẩn|rát\s*da)|"
            r"da\s*nhạy\s*cảm\s*(?:mà\s*|nhưng\s*)?(?:dùng\s*|xài\s*)?(?:không|ko|k)\s*(?:bị\s*)?(?:kích\s*ứng|rát|mẩn\s*đỏ))",
            re.IGNORECASE,
        ),
    ),
    (
        "suitability_neg",
        200,
        "skin_suitability",
        1,
        re.compile(
            r"\b(?:(?:dùng|xài|sài)\s*(?:thấy\s*)?(?:không|ko|k)\s*hợp\s*(?:với\s*)?da|"
            r"da\s*(?:mình|em|dầu|khô)\s*(?:dùng\s*|xài\s*)?(?:không|ko|k)\s*(?:hợp|phù\s*hợp))",
            re.IGNORECASE,
        ),
    ),
    (
        "suitability_neu",
        100,
        "skin_suitability",
        2,
        re.compile(
            r"\b(?:tùy\s*(?:cơ\s*địa|loại\s*da\s*mỗi\s*người|da\s*từng\s*người)|"
            r"(?:dùng|xài)\s*cũng\s*tạm\s*hợp|"
            r"hợp\s*mùa\s*(?:đông|hè|lạnh|nóng)\s*hơn\s*(?:còn|chứ)|"
            r"da\s*(?:khô|thường)\s*(?:dùng\s*)?(?:sẽ\s*|thì\s*)?hợp\s*hơn\s*(?:da\s*dầu|mình))",
            re.IGNORECASE,
        ),
    ),
    (
        "suitability_pos",
        200,
        "skin_suitability",
        3,
        re.compile(
            r"\b(?:da\s*(?:mình|em|dầu|khô|nhạy\s*cảm|hỗn\s*hợp)\s*(?:dùng|xài|sử\s*dụng)\s*(?:rất\s*|cực\s*kỳ\s*|siêu\s*|khá\s*)?(?:hợp|phù\s*hợp)|"
            r"rất\s*hợp\s*với\s*da\s*(?:mình|em|dầu|khô|nhạy\s*cảm))",
            re.IGNORECASE,
        ),
    ),
    (
        "texture_neu",
        150,
        "skincare_texture",
        2,
        re.compile(
            r"\b(?:chất\s*(?:kem|gel|serum|sữa)\s*(?:dạng\s*)?(?:đặc\s*vừa|lỏng\s*vừa|bình\s*thường|hơi\s*đặc\s*nhưng\s*dễ\s*tán|hơi\s*ẩm\s*nhẹ)|"
            r"kết\s*cấu\s*(?:dạng\s*gel|dạng\s*sữa|lỏng\s*như\s*nước|bình\s*thường))",
            re.IGNORECASE,
        ),
    ),
    (
        "effectiveness_neg",
        150,
        "skincare_effectiveness",
        1,
        re.compile(
            r"\b(?:(?:dùng|xài|sài|bôi)\s*(?:mà\s*|nhưng\s*|vẫn\s*)?(?:không|ko|k|chẳng)\s*thấy\s*(?:hiệu\s*quả|tác\s*dụng|mờ\s*thâm|cải\s*thiện|đỡ\s*mụn)|"
            r"vô\s*thưởng\s*vô\s*phạt|không\s*kiềm\s*dầu\s*(?:tí\s*nào|chút\s*nào|gì\s*cả))",
            re.IGNORECASE,
        ),
    ),
]


def sha(path: Path) -> str:
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def clean_existing_skincare_row(row: dict, reason_counts: Counter) -> dict:
    """Clean systematic contradictions in a skincare training row without touching heldouts."""
    if row["source"] != "skincare":
        return row

    text = row["text"]
    labels = list(row["labels"])
    ship_i = ASPECTS.index("shipping")
    pack_i = ASPECTS.index("packing")
    suit_i = ASPECTS.index("skin_suitability")
    reac_i = ASPECTS.index("skin_reaction")
    price_i = ASPECTS.index("price")
    tex_i = ASPECTS.index("skincare_texture")
    eff_i = ASPECTS.index("skincare_effectiveness")
    reasons: list[str] = []

    # 1. Off-domain clothing leak in skincare
    if OFF_DOMAIN_CLOTHING_RE.search(text):
        for asp in SKINCARE_8:
            labels[ASPECTS.index(asp)] = 0
        reasons.append("OFF_DOMAIN_CLOTHING_RESET")

    # 2. False shipping=2 on 'đã nhận được hàng' boilerplate
    if labels[ship_i] == 2 and not REAL_SHIP_NEU_RE.search(text):
        labels[ship_i] = 0
        reasons.append("SHIP_BOILERPLATE_NEU_TO_ZERO")
        if labels[pack_i] == 0 and PACKING_DAMAGE_RE.search(text):
            labels[pack_i] = 1
            reasons.append("SHIP_MISATTRIB_PACKING_NEG")

    # 3. False skin_suitability=2 or 3 on untested wishes/headers
    if labels[suit_i] in (2, 3):
        text_no_wish = UNTESTED_SUIT_WISH_RE.sub(" ", text)
        has_observed = bool(OBSERVED_SUIT_EVIDENCE_RE.search(text_no_wish))
        if not has_observed:
            if UNTESTED_SUIT_WISH_RE.search(text):
                labels[suit_i] = 0
                reasons.append("SUIT_UNTESTED_WISH_TO_ZERO")
            elif labels[suit_i] == 2 and TEMPLATE_ONLY_SUIT_RE.search(text) and "hợp" not in re.sub(
                TEMPLATE_ONLY_SUIT_RE, "", text.lower()
            ):
                labels[suit_i] = 0
                reasons.append("SUIT_TEMPLATE_ONLY_TO_ZERO")

    # 4. Untested hope on skin_reaction labeled 3 -> 2 per ABSA_FOCUSED_BOUNDARIES
    if labels[reac_i] == 3 and UNTESTED_REAC_HOPE_RE.search(text) and not OBSERVED_REAC_POS_RE.search(text):
        labels[reac_i] = 2
        reasons.append("REAC_UNTESTED_HOPE_POS_TO_NEU")

    # 5. False price=2 when price is never mentioned or fake complaint
    if labels[price_i] == 2:
        if FAKE_PRICE_NEG_RE.search(text):
            labels[price_i] = 1
            reasons.append("PRICE_FAKE_COMPLAINT_TO_NEG")
        elif not PRICE_MENTION_RE.search(text):
            labels[price_i] = 0
            reasons.append("PRICE_UNMENTIONED_NEU_TO_ZERO")

    # 6. Untested effectiveness falsely labeled 3 ('chưa biết hiệu quả') -> 2,
    #    and SKIN-50D template accent-stripping ('kem'/'kèm'/'tế' -> 'kem'/'te') false negatives
    if labels[eff_i] == 3 and UNTESTED_EFF_NEU_RE.search(text) and not OBSERVED_EFF_POS_RE.search(text):
        labels[eff_i] = 2
        reasons.append("EFF_UNTESTED_POS_TO_NEU")

    if row["id"].startswith("SKIN-50D-"):
        tmpl = extract_template_fields(text)
        if labels[eff_i] == 1 and "effectiveness" in tmpl:
            ve = tmpl["effectiveness"]
            if (
                re.search(r"\b(?:kem|kèm|tế|tê)\b", ve, re.I)
                and not re.search(r"\b(?:kém|tệ)\b", ve, re.I)
                and not REAL_EFF_NEG_ACCENTED_RE.search(text)
            ):
                if OBSERVED_EFF_POS_RE.search(text) and not UNTESTED_EFF_NEU_RE.search(text):
                    labels[eff_i] = 3
                    reasons.append("EFF_50D_ACCENT_COLLISION_NEG_TO_POS")
                elif UNTESTED_EFF_NEU_RE.search(text):
                    labels[eff_i] = 2
                    reasons.append("EFF_50D_ACCENT_COLLISION_NEG_TO_NEU")
                else:
                    labels[eff_i] = 0
                    reasons.append("EFF_50D_ACCENT_COLLISION_NEG_TO_ZERO")

        if labels[tex_i] == 1 and "texture" in tmpl:
            vt = tmpl["texture"]
            if (
                re.search(r"\b(?:kem|kèm|chăm|lâu)\b", vt, re.I)
                and not re.search(r"\b(?:kém|bết|rít|nhờn|dính|vón|thấm\s*lâu|lâu\s*thấm|khó\s*thấm|không\s*thấm|bí)\b", text, re.I)
            ):
                labels[tex_i] = 3 if re.search(r"\b(?:thấm\s*nhanh|nhanh\s*thấm|mỏng\s*nhẹ|dễ\s*tán)\b", text, re.I) else 2
                reasons.append("TEX_50D_ACCENT_COLLISION_FIX")

        if labels[reac_i] == 1 and re.search(r"\bchưa\s*bị\s*kích\s*ứng\b", text, re.I) and not re.search(
            r"\b(?:bị\s*(?:rát|ngứa|mẩn|dị\s*ứng)|lên\s*mụn|nổi\s*mụn)\b", text, re.I
        ):
            labels[reac_i] = 2
            reasons.append("REAC_50D_NEGATED_TO_NEU")

    for r_code in reasons:
        reason_counts[r_code] += 1

    out = dict(row)
    out["labels"] = labels
    if "semantic_labels" in out and isinstance(out["semantic_labels"], dict):
        int_to_name = {0: "not_mentioned", 1: "negative", 2: "neutral", 3: "positive", IGNORE: "uncertain"}
        out["semantic_labels"] = {
            asp: int_to_name[labels[ASPECTS.index(asp)]] for asp in SKINCARE_8
        }

    # Upgrade calibrated silver cell weights so rare audited classes receive strong signal
    if "cell_weights" in out:
        new_weights = []
        for idx, y in enumerate(labels):
            if y == IGNORE:
                new_weights.append(0.0)
            elif ASPECTS[idx] in ("packing", "price", "shipping", "skin_suitability", "skin_reaction", "skincare_texture") and y in (1, 2):
                new_weights.append(0.90)
            else:
                new_weights.append(0.70)
        out["cell_weights"] = new_weights

    if reasons:
        out["v3_clean_reasons"] = reasons
    return out


def adjudicate_mined_skincare_review(text: str, forced_aspect: str, forced_label: int) -> tuple[list[int], list[float], dict[str, str]]:
    """Contextual 8-aspect adjudicator with contradiction fixes and masked secondary uncertainty."""
    tmpl = extract_template_fields(text)
    norm = normalize_text(text)
    init_labels = {a: "uncertain" for a in SKINCARE_8}
    sem = adjudicate_all(text, norm, init_labels, tmpl)

    # Apply v3 precision corrections & secondary conflict masking
    has_ship_neg = bool(
        re.search(r"\b(?:giao|ship|vận\s*chuyển)\s*(?:hàng\s*)?(?:thì\s*|khá\s*|quá\s*|rất\s*)?(?:lâu|chậm|trễ|sai|thiếu|nhầm)\b", text, re.I)
        and not REAL_SHIP_NEU_RE.search(text)
    )
    if sem["shipping"] == "neutral" and not REAL_SHIP_NEU_RE.search(text):
        sem["shipping"] = "not_mentioned"
    if sem["shipping"] == "positive" and has_ship_neg and forced_aspect != "shipping":
        sem["shipping"] = "uncertain"
    elif sem["shipping"] == "not_mentioned":
        if has_ship_neg:
            sem["shipping"] = "negative"
        elif re.search(r"\b(?:giao|ship|gởi|gửi)\s*(?:hàng\s*)?(?:khá|rất|siêu|cực)?\s*nhanh\b", text, re.I):
            sem["shipping"] = "positive"

    has_pack_neg = bool(
        PACKING_NEU_EXCLUDE_RE.search(text)
        or re.search(r"\b(?:đóng\s*gói|gói\s*hàng)\s*(?:rất\s*|khá\s*|quá\s*)?(?:sơ\s*sài|ẩu|tệ|cẩu\s*thả|(?:không|ko|k)\s*(?:chắc\s*chắn|cẩn\s*thận|kỹ))\b", text, re.I)
    )
    if sem["packing"] == "positive" and has_pack_neg and forced_aspect != "packing":
        sem["packing"] = "uncertain"
    elif sem["packing"] == "not_mentioned":
        if has_pack_neg:
            sem["packing"] = "negative"
        elif re.search(r"\b(?:đóng\s*gói|gói\s*hàng|bọc\s*hàng)\s*(?:rất\s*|cực\s*kỳ\s*|khá\s*)?(?:cẩn\s*thận|kỹ|kĩ|chắc\s*chắn)\b", text, re.I):
            sem["packing"] = "positive"

    if sem["smell"] == "not_mentioned" and re.search(r"\b(?:mùi\s*(?:rất\s*)?dễ\s*chịu|chất\s*(?:kem|sản\s*phẩm)\s*thơm|thơm\s*(?:nhẹ|dịu))\b", text, re.I):
        sem["smell"] = "positive"

    if sem["skincare_texture"] == "not_mentioned" and re.search(r"\b(?:bị\s*rít|nhờn\s*rít|bết\s*dính)\b", text, re.I) and not re.search(r"(?:không|ko|k)\s*(?:bị\s*)?(?:rít|nhờn|bết)", text, re.I):
        sem["skincare_texture"] = "negative"

    text_no_wish = UNTESTED_SUIT_WISH_RE.sub(" ", text)
    if sem["skin_suitability"] in ("neutral", "positive") and not OBSERVED_SUIT_EVIDENCE_RE.search(text_no_wish):
        if UNTESTED_SUIT_WISH_RE.search(text) or "hợp" not in re.sub(TEMPLATE_ONLY_SUIT_RE, "", text.lower()):
            sem["skin_suitability"] = "not_mentioned"
    if sem["skin_reaction"] == "positive" and UNTESTED_REAC_HOPE_RE.search(text) and not OBSERVED_REAC_POS_RE.search(text):
        sem["skin_reaction"] = "neutral"
    if sem["skincare_effectiveness"] == "positive" and UNTESTED_EFF_NEU_RE.search(text) and not OBSERVED_EFF_POS_RE.search(text):
        sem["skincare_effectiveness"] = "neutral"
    elif sem["skincare_effectiveness"] == "negative" and not REAL_EFF_NEG_ACCENTED_RE.search(text):
        sem["skincare_effectiveness"] = "positive" if OBSERVED_EFF_POS_RE.search(text) else "not_mentioned"

    # Mask any secondary aspect where explicit aspect keywords exist in body text (excluding template headers)
    # but fell through to 'not_mentioned', preventing false-absence noise!
    body_without_headers = re.sub(
        r"(?:Mùi hương|Hương thơm|Công dụng|Dành cho da|Phù hợp với loại da|Bao bì|Lợi ích|Làm đẹp|Kinh nghiệm sử dụng|Hiệu quả dưỡng ẩm|Độ bền màu|Mẹo)\s*:[^\n.]+",
        " ",
        text,
        flags=re.I,
    )
    for asp in SKINCARE_8:
        if asp != forced_aspect and sem[asp] == "not_mentioned":
            if ASPECT_MENTION_GUARD[asp].search(body_without_headers):
                sem[asp] = "uncertain"

    int_to_name = {0: "not_mentioned", 1: "negative", 2: "neutral", 3: "positive"}
    sem[forced_aspect] = int_to_name[forced_label]

    labels_17: list[int] = []
    weights_17: list[float] = []
    for asp in ASPECTS:
        if asp in SKINCARE_8:
            y = LABEL_TO_INT[sem[asp]]
            labels_17.append(y)
            if y == IGNORE:
                weights_17.append(0.0)
            elif asp == forced_aspect or y in (1, 2):
                weights_17.append(0.90)
            else:
                weights_17.append(0.70)
        else:
            labels_17.append(IGNORE)
            weights_17.append(0.0)
    return labels_17, weights_17, sem


def mine_rare_skincare_delta(protected_hashes: set[str], near_index: PrefixNearIndex) -> tuple[list[dict], dict[str, int]]:
    bucket_rows: dict[str, list[dict]] = {name: [] for name, _, _, _, _ in MINING_BUCKETS}
    seen_hashes: set[str] = set()
    internal_token_sets: list[set[str]] = []

    with RAW_CSV.open(encoding="utf-8", newline="") as stream:
        reader = csv.DictReader(stream)
        for row_idx, raw in enumerate(reader, 2):
            if all(len(bucket_rows[name]) >= target for name, target, _, _, _ in MINING_BUCKETS):
                break
            text = (raw.get("comment") or "").strip()
            if len(text) < 35 or len(text) > 380:
                continue
            if OFF_DOMAIN_CLOTHING_RE.search(text):
                continue

            matched = None
            for b_name, target, f_asp, f_lbl, pat in MINING_BUCKETS:
                if len(bucket_rows[b_name]) < target and pat.search(text):
                    if b_name in ("suitability_pos", "suitability_neg") and UNTESTED_SUIT_WISH_RE.search(text):
                        continue
                    if b_name == "packing_neu" and PACKING_NEU_EXCLUDE_RE.search(text):
                        continue
                    if b_name == "price_neu" and PRICE_NEU_EXCLUDE_RE.search(text):
                        continue
                    matched = (b_name, f_asp, f_lbl)
                    break
            if matched is None:
                continue

            h = fingerprint(text)
            if h in protected_hashes or h in seen_hashes:
                continue
            toks = tokens(text)
            if len(toks) < 7:
                continue
            if near_index.find(toks):
                continue
            tset = set(toks)
            if any(
                (len(tset & prev) / len(tset | prev)) >= 0.85
                for prev in internal_token_sets[-400:]
                if (tset | prev)
            ):
                continue

            b_name, f_asp, f_lbl = matched
            labels_17, weights_17, sem_labels = adjudicate_mined_skincare_review(text, f_asp, f_lbl)
            seen_hashes.add(h)
            internal_token_sets.append(tset)

            seq = sum(len(v) for v in bucket_rows.values()) + 1
            bucket_rows[b_name].append(
                {
                    "id": f"SKIN-V3R-{seq:05d}",
                    "text": text,
                    "text_hash": h,
                    "source": "skincare",
                    "industry": "skincare",
                    "split": "train",
                    "product_name": raw.get("product_name", ""),
                    "labels": labels_17,
                    "cell_weights": weights_17,
                    "semantic_labels": sem_labels,
                    "target_bucket": b_name,
                    "raw_row_index": row_idx,
                    "gold": False,
                    "reviewed": True,
                    "reviewer_type": "assistant",
                    "human_confirmed": False,
                    "eligible_for_training": True,
                    "training_status": "silver_rare_enriched_v3",
                    "annotation_origin": "skincare_v3_rare_enrichment_20261118",
                }
            )

    all_mined = [item for name, _, _, _, _ in MINING_BUCKETS for item in bucket_rows[name]]
    counts = {name: len(bucket_rows[name]) for name, _, _, _, _ in MINING_BUCKETS}
    return all_mined, counts


def main() -> None:
    parent_manifest = verify_snapshot(PARENT_SNAP)
    val_rows = [json.loads(l) for l in (PARENT_SNAP / "validation.jsonl").open(encoding="utf-8") if l.strip()]
    test_rows = [json.loads(l) for l in (PARENT_SNAP / "test.jsonl").open(encoding="utf-8") if l.strip()]
    train_rows = [json.loads(l) for l in (PARENT_SNAP / "train.jsonl").open(encoding="utf-8") if l.strip()]

    protected_hashes: set[str] = set()
    protected_records: list[dict] = []
    for r in train_rows + val_rows + test_rows:
        protected_hashes.add(r["text_hash"])
        protected_hashes.add(fingerprint(r["text"]))
        protected_records.append({"content": r["text"]})

    if INDEP_EVAL.is_file():
        for line in INDEP_EVAL.read_text(encoding="utf-8").splitlines():
            if line.strip():
                r = json.loads(line)
                protected_hashes.add(r["text_hash"])
                protected_hashes.add(fingerprint(r["text"]))
                protected_records.append({"content": r["text"]})

    print(f"Indexed {len(protected_records)} protected records for zero-leakage screening...")
    near_index = PrefixNearIndex(protected_records)

    reason_counts: Counter = Counter()
    cleaned_train = [clean_existing_skincare_row(r, reason_counts) for r in train_rows]
    print("Cleaned existing 50k skincare train contradictions:", dict(reason_counts))

    mined_rows, bucket_counts = mine_rare_skincare_delta(protected_hashes, near_index)
    print(f"Mined {len(mined_rows)} new unseen rare-class skincare rows:", bucket_counts)

    final_train = cleaned_train + mined_rows
    validate(final_train, ASPECTS)
    validate(val_rows, ASPECTS)
    validate(test_rows, ASPECTS)

    if DEST_SNAP.exists():
        shutil.rmtree(DEST_SNAP)
    DEST_SNAP.mkdir(parents=True, exist_ok=True)
    ARTIFACT_DIR.mkdir(parents=True, exist_ok=True)

    # Copy validation and test byte-for-byte from PARENT_SNAP to guarantee identical heldouts
    shutil.copy2(PARENT_SNAP / "validation.jsonl", DEST_SNAP / "validation.jsonl")
    shutil.copy2(PARENT_SNAP / "test.jsonl", DEST_SNAP / "test.jsonl")

    assert sha(DEST_SNAP / "validation.jsonl") == parent_manifest["files"]["validation"]["sha256"]
    assert sha(DEST_SNAP / "test.jsonl") == parent_manifest["files"]["test"]["sha256"]

    train_path = DEST_SNAP / "train.jsonl"
    with train_path.open("w", encoding="utf-8", newline="\n") as stream:
        for r in final_train:
            stream.write(json.dumps(r, ensure_ascii=False) + "\n")

    # Export 200-row stratified audit sample of v3 changes + rare mined rows
    audit_sample = mined_rows[:: max(1, len(mined_rows) // 120)][:120] + [
        r for r in cleaned_train if r.get("v3_clean_reasons")
    ][:80]
    audit_path = ARTIFACT_DIR / "audit_v3_200.jsonl"
    with audit_path.open("w", encoding="utf-8", newline="\n") as stream:
        for r in audit_sample:
            stream.write(json.dumps(r, ensure_ascii=False) + "\n")

    manifest = json.loads((PARENT_SNAP / "manifest.json").read_text(encoding="utf-8"))
    manifest["protocol"]["experiment"] = "skincare_v3_all080_cleaned_and_rare_enriched_20261118"
    manifest["protocol"]["parent_snapshot"] = PARENT_SNAP.name
    manifest["protocol"]["parent_snapshot_manifest_sha256"] = sha(PARENT_SNAP / "manifest.json")
    manifest["protocol"]["skincare_train_rows"] = sum(1 for r in final_train if r["source"] == "skincare")
    manifest["protocol"]["skincare_train_components"] = {
        "cleaned_parent_50k": 50000,
        "rare_class_enrichment_v3": len(mined_rows),
    }
    manifest["protocol"]["v3_contradiction_fixes"] = dict(reason_counts)
    manifest["protocol"]["v3_rare_enrichment_buckets"] = bucket_counts
    manifest["protocol"]["validation_unchanged"] = True
    manifest["protocol"]["test_unchanged"] = True
    manifest["protocol"]["web_model_changed"] = False

    manifest["files"]["train"] = {
        "sha256": sha(train_path),
        "rows": len(final_train),
        "sources": dict(Counter(r["source"] for r in final_train)),
        "industries": dict(Counter(r["industry"] for r in final_train)),
    }
    manifest["protocol"]["snapshot_data_sha256"] = {
        "train": manifest["files"]["train"]["sha256"],
        "validation": sha(DEST_SNAP / "validation.jsonl"),
        "test": sha(DEST_SNAP / "test.jsonl"),
    }

    manifest_path = DEST_SNAP / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    verified = verify_snapshot(DEST_SNAP)
    report = {
        "snapshot": DEST_SNAP.name,
        "manifest_sha256": sha(manifest_path),
        "train_rows": verified["files"]["train"]["rows"],
        "train_sources": verified["files"]["train"]["sources"],
        "validation_sha256_preserved": verified["files"]["validation"]["sha256"]
        == parent_manifest["files"]["validation"]["sha256"],
        "test_sha256_preserved": verified["files"]["test"]["sha256"]
        == parent_manifest["files"]["test"]["sha256"],
        "contradiction_fixes": dict(reason_counts),
        "rare_enrichment_buckets": bucket_counts,
        "total_rare_mined_rows": len(mined_rows),
    }
    (ARTIFACT_DIR / "v3_cleaning_and_enrichment_report.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
