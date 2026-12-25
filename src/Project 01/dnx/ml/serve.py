"""Phục vụ dự đoán trên CPU: XGBoost + isotonic cho kết luận chính và SHAP, thêm bốn mô hình đối chiếu của ensemble.py."""
import json
import math
from functools import lru_cache

from .tasks import MODEL_DIR, SPEC, TASKS, feature_groups, hospital_features

SEX = {"male": 1, "female": 0}
# Isotonic trên bộ 100k cho đúng 0 và 1 vì nhãn gần như tất định theo ngưỡng; xác suất phục vụ không được khẳng định
# chắc chắn có hoặc không mắc bệnh nên kẹp lại. Nhãn và chỉ số đánh giá không đổi.
PROB_RANGE = (0.005, 0.995)
SMOKING = ("never", "former", "current", "unknown")
LABEL_VI = {
    "age": "Tuổi", "sex": "Giới tính", "bmi": "Chỉ số khối cơ thể (BMI)", "hba1c": "HbA1c", "glucose": "Đường huyết",
    "hypertension": "Tăng huyết áp", "heart_disease": "Bệnh tim", "smoking": "Hút thuốc", "high_bp": "Huyết áp cao",
    "high_chol": "Cholesterol cao", "chol_check": "Đã kiểm tra cholesterol trong 5 năm", "smoker": "Từng hút ≥ 100 điếu",
    "stroke": "Từng đột quỵ", "heart_disease_or_attack": "Bệnh mạch vành hoặc nhồi máu cơ tim",
    "phys_activity": "Vận động thể lực", "fruits": "Ăn trái cây mỗi ngày", "veggies": "Ăn rau mỗi ngày",
    "hvy_alcohol_consump": "Uống nhiều rượu bia", "any_healthcare": "Có bảo hiểm y tế",
    "no_docbc_cost": "Không đi khám vì chi phí", "gen_hlth": "Sức khỏe tự đánh giá", "ment_hlth": "Số ngày tinh thần kém",
    "phys_hlth": "Số ngày thể chất kém", "diff_walk": "Khó khăn khi đi lại", "education": "Trình độ học vấn",
    "income": "Mức thu nhập",
}


def _na(v):
    return v is None or (isinstance(v, float) and math.isnan(v))


@lru_cache(maxsize=5)
def _bundle(task):
    """Nạp lười một lần; thiếu tệp thì báo lỗi rõ ràng, không dùng mô hình thay thế."""
    import joblib

    from .boost import load_xgb
    meta_path = MODEL_DIR / f"{task}_meta.json"
    if not meta_path.exists():
        raise FileNotFoundError(f"Chưa có mô hình {task}: chạy scripts/ml_select.py")
    pre = joblib.load(MODEL_DIR / f"{task}_pre.joblib")
    return {"booster": load_xgb(task), "pre": pre, "iso": joblib.load(MODEL_DIR / f"{task}_calib.joblib"),
            "meta": json.loads(meta_path.read_text(encoding="utf-8")), "groups": feature_groups(pre, task)}


def _age_code(age):
    """Tuổi thật thành mã nhóm 13 mức của BRFSS: 18–24 là 1, 80+ là 13."""
    return None if _na(age) else int(min(13, max(1, (float(age) - 25) // 5 + 2)))


def _check_cat(name, v, allowed):
    if v not in allowed:
        raise ValueError(f"{name} không hợp lệ: {v!r}; cho phép {sorted(allowed)}")
    return v


def _row_full(p):
    hyp = p.get("hypertension") if not _na(p.get("hypertension")) else p.get("high_bp")
    row = {k: p.get(k) for k in ("age", "bmi", "hba1c", "glucose", "heart_disease")}
    sex = p.get("sex")
    return {**row, "hypertension": hyp, "sex": None if _na(sex) else _check_cat("sex", sex, SEX),
            "smoking": _check_cat("smoking", p.get("smoking") or "unknown", SMOKING)}


def _row_screening(p):
    row = {k: p.get(k) for k in TASKS["screening"]["num"]}
    row["age"] = _age_code(p.get("age"))
    if not _na(p.get("sex")):
        row["sex"] = SEX[_check_cat("sex", p["sex"], SEX)]
    if _na(row["high_bp"]):
        row["high_bp"] = p.get("hypertension")
    if _na(row["heart_disease_or_attack"]):
        row["heart_disease_or_attack"] = p.get("heart_disease")
    smoke = p.get("smoking")
    if _na(row["smoker"]) and smoke not in (None, "unknown"):
        row["smoker"] = int(_check_cat("smoking", smoke, SMOKING) != "never")
    return row


def _missing_labs(profile):
    return [c for c in ("hba1c", "glucose") if _na(profile.get(c))]


def _pick_mode(profile, mode):
    """Có ít nhất một trong hai xét nghiệm thì auto chọn full."""
    missing = _missing_labs(profile)
    if mode == "auto":
        return "screening" if len(missing) == 2 else "full"
    if mode not in ("full", "screening"):
        raise ValueError(f"mode không hợp lệ: {mode!r}")
    if mode == "full" and len(missing) == 2:
        raise ValueError("Chế độ full cần ít nhất một trong hai xét nghiệm hba1c, glucose")
    return mode


def _variant(profile, mode):
    """Thiếu đúng một xét nghiệm thì dùng mô hình học không có cột đó (đo ở ml_ensemble.json, khóa partial_labs)."""
    missing = _missing_labs(profile) if mode == "full" else []
    return f"full_no_{missing[0]}" if missing else mode


def _transform(task, row):
    import pandas as pd
    t, b = SPEC[task], _bundle(task)
    cols = t["num"] + t["cat"]
    d = pd.DataFrame([{c: row.get(c) for c in cols}])
    d[t["num"]] = d[t["num"]].apply(pd.to_numeric, errors="raise").astype(float)
    for c in t["cat"]:
        d[c] = d[c].astype(object)
    return b["pre"].transform(d)


def _score(task, X):
    import xgboost as xgb
    b = _bundle(task)
    dm = xgb.DMatrix(X)
    raw = float(b["booster"].predict(dm)[0])
    prob = float(b["iso"].predict([raw])[0])
    return raw, min(PROB_RANGE[1], max(PROB_RANGE[0], prob)), dm


def _main_prob(profile, mode):
    """Kết luận chính của một hồ sơ, chưa kèm SHAP và mô hình đối chiếu."""
    task = _variant(profile, mode)
    row = (_row_full if mode == "full" else _row_screening)(profile)
    X = _transform(task, row)
    raw, prob, dm = _score(task, X)
    return task, row, X, raw, prob, dm


def _shap(b, dm, row):
    """Đóng góp SHAP (thang log-odds, gộp cột one-hot) giảm dần theo trị tuyệt đối, và giá trị nền."""
    contribs = b["booster"].predict(dm, pred_contribs=True)[0]
    by = {}
    for g, c in zip(b["groups"], contribs[:-1]):
        by[g] = by.get(g, 0.0) + float(c)
    return [{"feature": f, "label_vi": LABEL_VI[f], "value": row.get(f), "contribution": c}
            for f, c in sorted(by.items(), key=lambda kv: -abs(kv[1]))], float(contribs[-1])


def predict(profile, mode="auto"):
    """Xác suất đã hiệu chỉnh, SHAP, xác suất của năm mô hình và mức đồng thuận với kết luận chính.

    Khi thiếu một xét nghiệm: mode vẫn là full, variant cho biết mô hình nào chạy, imputed liệt kê mọi trường không có
    trong hồ sơ. Riêng xét nghiệm thiếu không bị điền giá trị vì mô hình của variant không dùng cột đó.
    """
    from .ensemble import score
    mode = _pick_mode(profile, mode)
    task, row, X, raw, prob, dm = _main_prob(profile, mode)
    b = _bundle(task)
    shap, base = _shap(b, dm, row)
    th = b["meta"]["threshold"]
    label = int(prob >= th)
    models, ensemble_prob = score(task, X, row, raw, PROB_RANGE)
    t = TASKS[mode]
    return {"mode": mode, "variant": task, "prob": prob, "label": label, "threshold": th, "model": b["meta"]["model"],
            "calibrated": True, "shap": shap, "raw_prob": raw, "base_value": base, "models": models,
            "ensemble_prob": ensemble_prob, "agreement": sum(m["label"] == label for m in models) / len(models),
            "imputed": [c for c in t["num"] + t["cat"] if _na(row.get(c))]}


def warmup():
    """Nạp sẵn mọi mô hình bảng để yêu cầu đầu tiên không phải chờ."""
    base = {"age": 50, "bmi": 24.0}
    for labs in ({"hba1c": 5.5, "glucose": 100}, {"hba1c": 5.5}, {"glucose": 100}, {}):
        predict({**base, **labs})


def what_if(profile, changes):
    """So sánh hai xác suất cùng một chế độ, chọn theo hồ sơ sau thay đổi để đổi HbA1c không làm đổi mô hình giữa chừng."""
    after_profile = {**profile, **changes}
    mode = _pick_mode(after_profile, "auto")
    if mode == "full" and _missing_labs(profile) != _missing_labs(after_profile):
        raise ValueError("Hồ sơ trước và sau thay đổi phải có cùng loại xét nghiệm")
    before, after = _main_prob(profile, mode)[4], _main_prob(after_profile, mode)[4]
    return {"before": before, "after": after, "delta": after - before}


def readmission(record):
    """Nguy cơ tái nhập viện dưới 30 ngày; bản ghi dùng tên cột của bảng hospital, cột thiếu được điền như huấn luyện."""
    import pandas as pd
    t, b = TASKS["readmission"], _bundle("readmission")
    d = hospital_features(pd.DataFrame([record]))
    d[t["num"]] = d[t["num"]].apply(pd.to_numeric, errors="raise").astype(float)
    _, prob, _ = _score("readmission", b["pre"].transform(d[t["num"] + t["cat"]]))
    th = b["meta"]["threshold"]
    return {"prob": prob, "label": int(prob >= th), "threshold": th}


def model_card():
    """Thẻ mô hình do scripts/ml_select.py sinh từ số đo thật."""
    path = MODEL_DIR / "model_card.json"
    if not path.exists():
        raise FileNotFoundError("Chưa có model_card.json: chạy scripts/ml_select.py")
    return json.loads(path.read_text(encoding="utf-8"))
