"""Kiểm biên và chuẩn hóa hồ sơ cho luồng phân tích; ghi chú triệu chứng chỉ sinh nhãn triệu chứng, không sinh số đo."""
import math
import re

from .. import rules as R

LIMITS = {"age": (1, 120, "tuổi"), "height_cm": (50, 250, "cm"), "weight_kg": (10, 350, "kg"), "bmi": (8, 80, "kg/m²"),
          "hba1c": (2.5, 25, "%"), "glucose": (20, 1200, "mg/dL"), "egfr": (2, 200, "mL/phút/1,73 m²"),
          "sbp": (50, 300, "mmHg"), "dbp": (30, 200, "mmHg"), "waist_cm": (30, 250, "cm"),
          "creatinine": (0.1, 30, "mg/dL"), "potassium": (1, 12, "mmol/L"), "metformin_mg_day": (0, 10000, "mg/ngày")}
FIELD_VI = {"age": "Tuổi", "height_cm": "Chiều cao", "weight_kg": "Cân nặng", "bmi": "BMI", "hba1c": "HbA1c",
            "glucose": "Đường huyết", "egfr": "eGFR", "sbp": "Huyết áp tâm thu", "dbp": "Huyết áp tâm trương",
            "waist_cm": "Vòng eo", "creatinine": "Creatinin", "potassium": "Kali", "metformin_mg_day": "Liều metformin"}
CHOICES = {"sex": ("male", "female"), "glucose_kind": ("fasting", "ogtt", "random"), "alcohol": ("none", "sometimes", "regular"),
           "smoking": ("never", "former", "current", "unknown")}
MEDS = ("metformin", "sglt2", "dpp4", "glp1", "sulfonylurea", "tzd", "acarbose", "insulin", "acei_arb", "nsaid")
COMORBID = ("ckd", "ascvd", "hf", "liver")
CKD_EGFR = 60
MAX_TEXT = 2000
NEG = r"(?:không|chưa|chẳng)\s+(?:hề\s+)?(?:bị|có|thấy|còn|còn bị)?\s*"
# nhãn hiển thị, mẫu nhận dạng, từ khóa chuẩn để bộ luật đọc được
SYMPTOMS = (("khát nước nhiều", r"khát", "khát nhiều"), ("tiểu nhiều hoặc tiểu đêm", r"tiểu đêm|tiểu nhiều|đi tiểu|đái nhiều|đái đêm", "tiểu nhiều"),
            ("sụt cân ngoài ý muốn", r"(?:sụt|sút)\s*(?:cân|ký|kg|khoảng|gần|hơn|mất|\d)|giảm\s*(?:khoảng\s*)?\d+(?:[.,]\d+)?\s*(?:kg|ký|cân)|gầy đi", "sụt cân"),
            ("ăn nhiều, mau đói", r"ăn nhiều|mau đói|nhanh đói", "ăn nhiều"), ("nhìn mờ", r"mờ mắt|nhìn mờ|mắt mờ", "mờ mắt"),
            ("mệt mỏi", r"mệt", ""), ("tê bì tay chân", r"tê bì|tê chân|tê tay|châm chích", ""),
            ("vết thương lâu lành", r"lâu lành|chậm lành", ""))
CLASSIC = {"khát nước nhiều", "tiểu nhiều hoặc tiểu đêm", "sụt cân ngoài ý muốn"}


def strip_negated(text):
    """Bỏ vế phủ định của triệu chứng ("không đau ngực") để không báo động nhầm; giữ nguyên "không tỉnh", "không nói được"."""
    words = "|".join([p for _, p, _ in SYMPTOMS] + ["đau ngực", "tức ngực", "khó thở", "nôn", "đau bụng", "co giật", "ngất"])
    return re.sub(NEG + f"(?:{words})(?:\\s*(?:,|hay|hoặc|và)\\s*(?:{words}))*", " ", R.norm_text(text))


def read_symptoms(text):
    """Trả (nhãn triệu chứng, văn bản đưa vào bộ luật)."""
    t = strip_negated(text)
    hits = [(label, key) for label, pat, key in SYMPTOMS if re.search(pat, t)]
    return [h[0] for h in hits], " ".join([t] + [k for _, k in hits if k and k not in t]).strip()


def _number(field, value, errors):
    try:
        if isinstance(value, bool):
            raise ValueError
        x = float(str(value).replace(",", "."))
        if not math.isfinite(x):
            raise ValueError
    except ValueError:
        errors.append({"field": field, "value": value, "message": f"{FIELD_VI[field]} phải là một số."})
        return None
    lo, hi, unit = LIMITS[field]
    if not lo <= x <= hi:
        errors.append({"field": field, "value": value,
                       "message": f"{FIELD_VI[field]} {_vn(x)} nằm ngoài khoảng hợp lệ {_vn(lo)} đến {_vn(hi)} {unit}."})
        return None
    return int(x) if x == int(x) and field != "hba1c" else x


def _vn(x):
    return f"{x:g}".replace(".", ",")


def _listed(p, key, allowed, errors):
    raw = p.get(key) or []
    if not isinstance(raw, (list, tuple, set)):
        errors.append({"field": key, "value": raw, "message": "Phải là một danh sách."})
        return []
    bad = [x for x in raw if x not in allowed]
    if bad:
        errors.append({"field": key, "value": bad, "message": f"Giá trị không nhận: {', '.join(map(str, bad))[:80]}."})
    return [x for x in dict.fromkeys(raw) if x in allowed]


def _derive(p, notes):
    if p.get("height_cm") and p.get("weight_kg"):
        bmi = round(p["weight_kg"] / (p["height_cm"] / 100) ** 2, 1)
        if p.get("bmi") is not None and abs(p["bmi"] - bmi) > 1:
            notes.append(f"BMI nhập {_vn(p['bmi'])} lệch với cân nặng và chiều cao, dùng {_vn(bmi)}.")
        p["bmi"] = bmi
    if p.get("egfr") is None and all(p.get(k) for k in ("creatinine", "age", "sex")):
        p["egfr"] = round(R.egfr_ckd_epi(p["creatinine"], p["age"], p["sex"]), 1)
        notes.append(f"eGFR {_vn(p['egfr'])} tính từ creatinin theo CKD-EPI 2021.")
    if p.get("sbp") and p.get("dbp") and p.get("hypertension") is None:
        p["hypertension"] = int(p["sbp"] >= 140 or p["dbp"] >= 90)
    if p.get("egfr") is not None and p["egfr"] < CKD_EGFR and "ckd" not in p["comorbidities"]:
        p["comorbidities"].append("ckd")
        notes.append("eGFR dưới 60 nên xếp vào nhóm có bệnh thận mạn, cần bác sĩ xác nhận.")
    if "ascvd" in p["comorbidities"] and p.get("heart_disease") is None:
        p["heart_disease"] = 1
    if p.get("metformin_mg_day") and "metformin" not in p["meds"]:
        p["meds"].append("metformin")


def normalize(profile):
    """Trả (hồ sơ chuẩn hóa, validation). Sai biên thì validation.ok = False và luồng phân tích dừng ngay."""
    p = {k: v for k, v in dict(profile or {}).items() if v is not None and v != ""}
    errors, notes = [], []
    if p.get("glucose_unit") == "mmol/L" and p.get("glucose") is not None:
        try:
            p["glucose"] = round(float(str(p["glucose"]).replace(",", ".")) * R.MMOL_TO_MGDL, 1)
            notes.append(f"Đường huyết đổi sang {_vn(p['glucose'])} mg/dL.")
        except ValueError:
            pass    # _number báo lỗi ngay dưới đây
    p.pop("glucose_unit", None)
    for field in LIMITS:
        if field in p:
            p[field] = _number(field, p[field], errors)
    for field, allowed in CHOICES.items():
        if field in p and p[field] not in allowed:
            errors.append({"field": field, "value": p[field], "message": f"Chỉ nhận: {', '.join(allowed)}."})
    p["meds"], p["comorbidities"] = _listed(p, "meds", MEDS, errors), _listed(p, "comorbidities", COMORBID, errors)
    p["foods"] = [str(x)[:60] for x in (p.get("foods") or [])][:12] if isinstance(p.get("foods") or [], (list, tuple)) else []
    p["symptoms_text"] = str(p.get("symptoms_text") or "")[:MAX_TEXT]
    if p.get("sbp") and p.get("dbp") and p["sbp"] <= p["dbp"]:
        errors.append({"field": "sbp", "value": p["sbp"], "message": "Huyết áp tâm thu phải lớn hơn tâm trương."})
    if not any(p.get(k) is not None for k in ("age", "bmi", "hba1c", "glucose", "weight_kg")) and not errors:
        errors.append({"field": "profile", "value": None, "message": "Hồ sơ trống: cần ít nhất tuổi, cân nặng hoặc một xét nghiệm."})
    if not errors:
        if p.get("glucose") is not None and "glucose_kind" not in p:
            p["glucose_kind"] = "random"
            notes.append("Không ghi thời điểm đo nên xem đường huyết là mẫu bất kỳ.")
        _derive(p, notes)
    return p, {"ok": not errors, "errors": errors, "notes": notes}


def lab_mode(p):
    n = sum(p.get(k) is not None for k in ("hba1c", "glucose"))
    return ("none", "partial", "full")[n]


def facts(p, text, **extra):
    """Dữ kiện cho bộ luật: hồ sơ, văn bản triệu chứng và các kết quả đã có."""
    return {**{k: v for k, v in p.items() if k not in ("symptoms_text", "foods", "case_name")}, "text": text, **extra}
