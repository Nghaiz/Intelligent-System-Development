"""Diễn đạt đóng góp SHAP thành câu cho LLM và người đọc: chỉ mục người dùng thật sự khai, kèm giá trị và chiều tác động."""
from ..common import vn

BINARY = {"hypertension", "high_bp", "high_chol", "chol_check", "smoker", "stroke", "heart_disease", "heart_disease_or_attack", "phys_activity", "fruits",
          "veggies", "hvy_alcohol_consump", "any_healthcare", "no_docbc_cost", "diff_walk"}
HARMFUL = {"smoker", "smoking", "high_bp", "hypertension", "high_chol", "stroke", "heart_disease", "heart_disease_or_attack", "hvy_alcohol_consump"}
GOOD_HABITS = {"phys_activity", "fruits", "veggies"}
NUMERIC = {"bmi", "hba1c", "glucose"}
SEX = {1: "nam", 0: "nữ", "male": "nam", "female": "nữ"}
SMOKING = {"never": "không hút", "former": "đã bỏ", "current": "đang hút"}
MIN_EFFECT = 0.01
ASIAN_OVERWEIGHT = 23
MIDDLE_AGE = 45      # QĐ 5481: từ 45 tuổi đã là lý do để tầm soát
SAID = {"heart_disease_or_attack": "Bệnh tim"}      # nói lại đúng điều người dùng khai, không dùng định nghĩa cột của bộ dữ liệu


def misleading(s, profile):
    """BMI từ 23, thuốc lá, huyết áp cao có thể bị mô hình tính là giảm nguy cơ do tương quan trong dữ liệu; không được nói lại như một điều tốt."""
    if s["contribution"] >= 0:
        return False
    if s["feature"] in GOOD_HABITS:      # "không vận động" không bao giờ là điều kéo nguy cơ xuống
        return str(s.get("value")) in ("0", "0.0", "False")
    if s["feature"] == "age":      # "tuổi 55 kéo nguy cơ xuống" chỉ đúng khi so với mặt bằng dữ liệu, người đọc sẽ hiểu ngược
        return (profile.get("age") or 0) >= MIDDLE_AGE
    return s["feature"] == "bmi" and (profile.get("bmi") or 0) >= ASIAN_OVERWEIGHT or s["feature"] in HARMFUL and str(s.get("value")) not in ("0", "0.0", "False", "never")


def known(shap):
    """Bỏ các mục mô hình tự điền thay (value rỗng) và mục có đóng góp gần 0."""
    return [s for s in shap or [] if s.get("value") not in (None, "unknown") and s["value"] == s["value"] and abs(s["contribution"]) >= MIN_EFFECT]


def low(label):
    """Hạ chữ đầu, giữ tên viết tắt như HbA1c, BMI."""
    label = {"Chỉ số khối cơ thể (BMI)": "BMI", "Từng hút ≥ 100 điếu": "từng hút thuốc"}.get(label, label)
    return label if label[1:2].isupper() or label.startswith("Hb") else label[0].lower() + label[1:]


def phrase(s, profile):
    f, v, label = s["feature"], s["value"], SAID.get(s["feature"], s["label_vi"])
    if f == "age":      # mô hình sàng lọc dùng mã nhóm tuổi, người đọc cần tuổi thật
        v = profile.get("age")
        return f"{low(label)} {vn(v)}" if v is not None else low(label)
    if f in BINARY:
        return low(label) if float(v) else f"{'không có' if f in HARMFUL else 'không'} {low(label)}"
    if f in NUMERIC:
        return f"{low(label)} {vn(float(v), 0 if float(v) == int(float(v)) else 1)}"
    return {"sex": f"giới tính {SEX.get(v, v)}", "smoking": f"{SMOKING.get(v, v)} thuốc lá"}.get(f, label)


def shap_text(risk, profile, n=3):
    """Một hoặc hai câu nêu yếu tố đẩy lên và kéo xuống; chuỗi rỗng nếu không còn mục nào có dữ liệu."""
    top = [s for s in known((risk or {}).get("shap")) if not misleading(s, profile)][:n]
    up, down = ([phrase(s, profile) for s in top if (s["contribution"] > 0) is sign] for sign in (True, False))
    parts = [f"Yếu tố đẩy nguy cơ lên: {', '.join(up)}."] if up else []
    parts += [f"Yếu tố kéo nguy cơ xuống: {', '.join(down)}."] if down else []
    return " ".join(parts)
