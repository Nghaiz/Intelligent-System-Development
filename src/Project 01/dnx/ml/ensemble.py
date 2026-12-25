"""Năm mô hình phục vụ song song (hai cây tăng cường, ba mạng sâu) và tổ hợp trung bình xác suất, chạy trên CPU.

Mỗi mô hình có isotonic và ngưỡng riêng chọn trên val. Đầu vào mạng sâu lấy từ chính ma trận của bộ tiền xử lý dùng cho
cây: phần số giống hệt lúc huấn luyện, cột loại mã hóa theo bảng mức đã lưu.
"""
import json
from functools import lru_cache

import numpy as np

from .tasks import MODEL_DIR, SPEC

NAMES = {"xgboost": "XGBoost", "lightgbm": "LightGBM", "mlp": "MLP", "ft_transformer": "FT-Transformer",
         "cnn1d": "1D-CNN"}
DEEP = ("mlp", "ft_transformer", "cnn1d")


@lru_cache(maxsize=4)
def load(task):
    """Nạp lười một lần; thiếu tệp thì ném lỗi, không âm thầm bỏ bớt mô hình."""
    import joblib
    import lightgbm as lgb
    import torch

    from .deep import BUILD
    cfg_path = MODEL_DIR / f"{task}_ensemble.json"
    if not cfg_path.exists():
        raise FileNotFoundError(f"Chưa có cấu hình tổ hợp {task}: chạy scripts/ml_ensemble.py")
    meta = json.loads((MODEL_DIR / f"{task}_deep.json").read_text(encoding="utf-8"))
    nets = {}
    for name in DEEP:
        net = BUILD[name](meta["n_num"], meta["cards"])
        net.load_state_dict(torch.load(MODEL_DIR / f"{task}_{name}.pt", map_location="cpu", weights_only=True))
        nets[name] = net.eval()
    return {"nets": nets, "lgbm": lgb.Booster(model_file=str(MODEL_DIR / f"{task}_lgbm.txt")), "meta": meta,
            "codes": [{v: i + 1 for i, v in enumerate(lv)} for lv in meta["levels"]],
            "iso": joblib.load(MODEL_DIR / f"{task}_calib5.joblib"),
            "thresholds": json.loads(cfg_path.read_text(encoding="utf-8"))["thresholds"]}


def raw_probs(task, X, rows, xgb_raw):
    """Xác suất chưa hiệu chỉnh của năm mô hình. X là đầu ra bộ tiền xử lý, rows là các dict đặc trưng gốc."""
    import torch
    b = load(task)
    xn = torch.from_numpy(np.asarray(X[:, :b["meta"]["n_num"]], dtype=np.float32))
    cats = SPEC[task]["cat"]
    xc = torch.tensor([[codes.get("missing" if r.get(c) is None else str(r[c]), 0) for c, codes in zip(cats, b["codes"])]
                       for r in rows], dtype=torch.long).reshape(len(rows), len(cats))
    out = {"xgboost": np.asarray(xgb_raw, dtype=float), "lightgbm": b["lgbm"].predict(X, num_threads=1)}
    with torch.inference_mode():
        for name, net in b["nets"].items():
            out[name] = torch.sigmoid(net(xn, xc)).numpy().astype(float)
    return out


def score(task, X, row, xgb_raw, clamp):
    """Một hồ sơ: danh sách mô hình đã hiệu chỉnh và xác suất tổ hợp, cùng kẹp trong khoảng clamp."""
    b = load(task)
    raw = raw_probs(task, X, [row], [xgb_raw])
    raw["ensemble"] = np.mean([raw[k] for k in NAMES], axis=0)
    th = b["thresholds"]
    prob = {k: min(clamp[1], max(clamp[0], float(b["iso"][k].predict(v)[0]))) for k, v in raw.items()}
    models = [{"name": NAMES[k], "label": int(prob[k] >= th[k]), "prob": prob[k]} for k in NAMES]
    return models, prob["ensemble"]
