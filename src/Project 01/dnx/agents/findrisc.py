"""Thang điểm FINDRISC (Lindström và Tuomilehto, Diabetes Care 2003;26:725-731), dùng khi chưa đủ xét nghiệm.

Giữ nguyên điểm và ngưỡng đã công bố. Ngưỡng vòng eo châu Á của QĐ 5481 (nữ 80 cm, nam 90 cm) chỉ được ghi chú, không
thay vào thang vì chưa có bộ điểm FINDRISC nào hiệu chỉnh kèm theo trong tài liệu nguồn.
"""
SOURCE = "FINDRISC: Lindström J, Tuomilehto J. Diabetes Care 2003;26(3):725-731"
WAIST_SOURCE = "QĐ 5481/QĐ-BYT, trang 28"
MAX = 26
BANDS = ((7, "low", "thấp", "khoảng 1/100 người mắc trong 10 năm"), (12, "low", "hơi tăng", "khoảng 1/25 người mắc trong 10 năm"),
         (15, "moderate", "trung bình", "khoảng 1/6 người mắc trong 10 năm"), (21, "high", "cao", "khoảng 1/3 người mắc trong 10 năm"),
         (99, "high", "rất cao", "khoảng 1/2 người mắc trong 10 năm"))


def _step(x, cuts):
    """cuts: ((ngưỡng dưới, điểm), ...) tăng dần; trả điểm của bậc cao nhất đạt được."""
    return max([pts for lo, pts in cuts if x >= lo], default=0)


def _waist(p):
    w, sex = p.get("waist_cm"), p.get("sex")
    if w is None or sex is None:
        return None
    lo, hi = (80, 88) if sex == "female" else (94, 102)
    return 4 if w > hi else 3 if w >= lo else 0


def _bmi(p):
    b = p.get("bmi")
    return None if b is None else 3 if b > 30 else 1 if b >= 25 else 0


def _flag(value, points):
    return None if value is None else points * int(bool(value))


def score(p):
    """Trả khối risk.score. Mục thiếu dữ liệu có points = None và được liệt kê; tổng là cận dưới của điểm thật."""
    fruit, veg = p.get("fruits"), p.get("veggies")
    diet = None if fruit is None and veg is None else int(not (fruit or veg))
    on_bp = 1 if "acei_arb" in p.get("meds", []) else p.get("bp_meds")
    high = p.get("high_glucose_history")
    if p.get("glucose") is not None and p.get("glucose_kind") == "fasting" and p["glucose"] >= 100:
        high = 1
    rows = [("Tuổi", None if p.get("age") is None else _step(p["age"], ((45, 2), (55, 3), (65, 4))), 4),
            ("BMI", _bmi(p), 3), ("Vòng eo", _waist(p), 4),
            ("Vận động ít nhất 30 phút mỗi ngày", None if p.get("phys_activity") is None else 2 * int(not p["phys_activity"]), 2),
            ("Rau, trái cây mỗi ngày", diet, 1), ("Đang dùng thuốc huyết áp", _flag(on_bp, 2), 2),
            ("Từng có đường huyết cao", _flag(high, 5), 5), ("Bố mẹ, anh chị em ruột hoặc con bị đái tháo đường", _flag(p.get("family_history"), 5), 5)]
    items = [{"label": a, "points": b, "max": c} for a, b, c in rows]
    known = [i for i in items if i["points"] is not None]
    if not known:
        return None
    total = sum(i["points"] for i in known)
    _, band, vi, ten = next(b for b in BANDS if total < b[0])
    missing = [i["label"] for i in items if i["points"] is None]
    notes = []
    if missing:
        notes.append(f"Thiếu {len(missing)}/8 mục nên {total} là điểm tối thiểu; tối đa có thể tới {total + sum(i['max'] for i in items if i['points'] is None)}.")
    w, sex = p.get("waist_cm"), p.get("sex")
    if w is not None and sex and w >= (80 if sex == "female" else 90):
        notes.append(f"Vòng eo vượt mức khuyến cáo cho người Việt ({'80' if sex == 'female' else '90'} cm, {WAIST_SOURCE}).")
    return {"total": total, "max": MAX, "band": band, "band_label": vi, "ten_year": ten, "items": items, "missing": missing,
            "complete": not missing, "notes": notes, "source": SOURCE}
