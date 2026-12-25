"""Xếp mức theo ngưỡng xét nghiệm; kết luận không bao giờ lấy từ xác suất của mô hình."""
SOURCE = "QĐ 5481/QĐ-BYT, trang 9 (mục 1.1)"
SOURCE_PRE = "QĐ 5481/QĐ-BYT, trang 11 (Hình 1)"
LABEL = {"unknown": "Chưa đủ xét nghiệm để xếp mức", "normal": "Dưới ngưỡng tiền đái tháo đường",
         "prediabetes": "Trong khoảng tiền đái tháo đường", "diabetes": "Đạt ngưỡng chẩn đoán đái tháo đường"}
KIND = {"fasting": ("Đường huyết đói", "fpg"), "ogtt": ("Đường huyết 2 giờ sau nghiệm pháp", "ogtt"),
        "random": ("Đường huyết bất kỳ", "rpg")}
CUTS = {"hba1c": (5.7, 6.5, "%"), "fpg": (100, 126, "mg/dL"), "ogtt": (140, 200, "mg/dL"), "rpg": (None, 200, "mg/dL")}
CLASSIC_MIN = 1
LAB_SAYS = {"diabetes": "đạt ngưỡng chẩn đoán đái tháo đường", "prediabetes": "nằm trong khoảng tiền đái tháo đường", "normal": "dưới ngưỡng tiền đái tháo đường"}


def _row(test, code, value, classic):
    pre, dia, unit = CUTS[code]
    if value >= dia and (code != "rpg" or classic):
        level = "diabetes"
    elif code == "rpg":
        level = "unknown"   # mẫu bất kỳ không đủ để loại trừ, và chỉ kết luận khi kèm triệu chứng kinh điển
    else:
        level = "prediabetes" if value >= pre else "normal"
    cut = dia if level in ("diabetes", "unknown") else pre
    meaning = {"diabetes": "đạt ngưỡng đái tháo đường", "prediabetes": "trong khoảng tiền đái tháo đường", "normal": "dưới ngưỡng",
               "unknown": "chưa đủ để kết luận"}[level]
    return level, {"test": test, "value": value, "unit": unit, "threshold": cut, "meaning": meaning,
                   "source": SOURCE if level in ("diabetes", "unknown") else SOURCE_PRE}


def classify(p, classic_symptoms=False):
    """classic_symptoms: có khát nhiều, tiểu nhiều hoặc sụt cân, cần cho tiêu chí đường huyết bất kỳ."""
    levels, basis = [], []
    if p.get("hba1c") is not None:
        lv, row = _row("HbA1c", "hba1c", p["hba1c"], classic_symptoms)
        levels.append(lv), basis.append(row)
    if p.get("glucose") is not None:
        name, code = KIND[p.get("glucose_kind", "random")]
        lv, row = _row(name, code, p["glucose"], classic_symptoms)
        levels.append(lv), basis.append(row)
    code = next((c for c in ("diabetes", "prediabetes", "normal") if c in levels), "unknown")
    return {"code": code, "label": LABEL[code], "basis": basis, "confirm_note": _confirm(code, levels, p)}


def _confirm(code, levels, p):
    if code == "diabetes":
        if p.get("glucose_kind") == "random" and levels[-1] == "diabetes":
            return "Đường huyết bất kỳ từ 200 mg/dL kèm triệu chứng kinh điển chỉ cần một lần đo, nhưng bác sĩ vẫn phải khám để xác định."
        if levels.count("diabetes") >= 2:
            return "Hai xét nghiệm cùng vượt ngưỡng trong một lần lấy máu là đủ tiêu chí theo QĐ 5481; bác sĩ là người kết luận."
        return "Mới có một xét nghiệm vượt ngưỡng, cần làm lại để xác định."
    if code == "unknown":
        return "Cần HbA1c hoặc đường huyết lúc đói (nhịn ăn ít nhất 8 giờ)."
    if len(levels) == 1:
        return "Mới có một xét nghiệm, nên làm thêm xét nghiệm còn lại để đối chiếu."
    return ""


def conflict(risk, diagnosis):
    """Mô hình và ngưỡng xét nghiệm nói ngược nhau; chỉ xét khi mô hình đã thấy ít nhất một xét nghiệm."""
    if not risk or risk.get("mode") != "full" or diagnosis["code"] == "unknown":
        return None
    positive, over = bool(risk["label"]), diagnosis["code"] == "diabetes"
    if positive == over:
        return None
    return "model_low_lab_high" if over else "model_high_lab_low"
