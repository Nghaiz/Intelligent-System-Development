"""Hiệu chỉnh riêng năm mô hình phục vụ và tổ hợp, quyết định mô hình chính trên val, đo suy giảm khi thiếu một xét nghiệm.

Quy tắc: XGBoost là mô hình đương nhiệm (SHAP tính trực tiếp trên nó). Ứng viên khác chỉ thay thế
khi mức tăng PR-AUC trên val có cận dưới khoảng tin cậy 95 % (bootstrap ghép cặp) lớn hơn 0.
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import limit_threads, save_json  # noqa: E402

limit_threads(8)
import joblib  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import xgboost as xgb  # noqa: E402
from sklearn.metrics import roc_auc_score  # noqa: E402

from dnx.ml.boost import load_xgb  # noqa: E402
from dnx.ml.ensemble import NAMES  # noqa: E402
from dnx.ml.metrics import evaluate, full_eval, paired_pr_gain  # noqa: E402
from dnx.ml.serve import _row_screening  # noqa: E402
from dnx.ml.tasks import MODEL_DIR, PARTIAL, PRED_DIR, SPEC, frame  # noqa: E402

INCUMBENT = "xgboost"


def candidates(task):
    P = {m: np.load(PRED_DIR / f"{task}_{m}.npz") for m in NAMES}
    y = P[INCUMBENT]
    pv, pt = ({m: p[k] if m == INCUMBENT else p[k].astype(float) for m, p in P.items()} for k in ("pv", "pt"))
    for d in (pv, pt):
        d["ensemble"] = np.mean([d[m] for m in NAMES], axis=0)
    return y["yv"], pv, y["yt"], pt


def decide(task):
    yv, pv, yt, pt = candidates(task)
    res, iso = {}, {}
    for m in pv:
        res[m], iso[m] = full_eval(yv, pv[m], yt, pt[m])
    gains = {m: paired_pr_gain(yv, pv[m], pv[INCUMBENT]) for m in pv if m != INCUMBENT}
    winners = [m for m, g in gains.items() if g["ci95"][0] > 0]
    served = max(winners, key=lambda m: gains[m]["gain"]) if winners else INCUMBENT
    if task not in PARTIAL:
        iso[INCUMBENT] = joblib.load(MODEL_DIR / f"{task}_calib.joblib")
    joblib.dump(iso, MODEL_DIR / f"{task}_calib5.joblib")
    cfg = {"task": task, "served": served, "thresholds": {m: r["val"]["threshold"] for m, r in res.items()}}
    (MODEL_DIR / f"{task}_ensemble.json").write_text(json.dumps(cfg, indent=1), encoding="utf-8")
    if task in PARTIAL:
        joblib.dump(iso[INCUMBENT], MODEL_DIR / f"{task}_calib.joblib")
        meta = {"task": task, "model": INCUMBENT, "threshold": cfg["thresholds"][INCUMBENT], "selected_on": "val",
                "features": SPEC[task]}
        (MODEL_DIR / f"{task}_meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")
    print(task, "phục vụ", served, {m: (round(g["gain"], 4), [round(v, 4) for v in g["ci95"]]) for m, g in gains.items()},
          flush=True)
    return {"served": served, "val_gain_vs_xgboost": gains,
            "val_pr_auc_raw": {m: r["val_raw_pr_auc"] for m, r in res.items()}, "test": {m: r["test"] for m, r in res.items()}}


def _xgb(task, X):
    b = load_xgb(task)
    return joblib.load(MODEL_DIR / f"{task}_calib.joblib").predict(b.predict(xgb.DMatrix(X)))


def partial_study():
    """Trên cùng tập test bộ 100k: giấu một xét nghiệm rồi so ba cách xử lý."""
    d = frame("full")
    d = d[d["split"] == "test"].reset_index(drop=True)
    y = d["diabetes"].values.astype(int)
    pre = joblib.load(MODEL_DIR / "full_pre.joblib")
    th = json.loads((MODEL_DIR / "full_meta.json").read_text(encoding="utf-8"))["threshold"]
    cols = SPEC["full"]["num"] + SPEC["full"]["cat"]
    out = {"n_test": len(d), "both_labs": evaluate(y, _xgb("full", pre.transform(d[cols])), th)}
    rows = pd.DataFrame([_row_screening(r) for r in d.drop(columns=["diabetes"]).to_dict("records")])
    scr = joblib.load(MODEL_DIR / "screening_pre.joblib")
    ps = _xgb("screening", scr.transform(rows[SPEC["screening"]["num"]].astype(float)))
    out["screening_model_roc_auc"] = float(roc_auc_score(y, ps))
    for lab, task in (("hba1c", "full_no_hba1c"), ("glucose", "full_no_glucose")):
        gone = d[cols].copy()
        gone[lab] = np.nan
        pre2, c2 = joblib.load(MODEL_DIR / f"{task}_pre.joblib"), SPEC[task]["num"] + SPEC[task]["cat"]
        th2 = json.loads((MODEL_DIR / f"{task}_meta.json").read_text(encoding="utf-8"))["threshold"]
        ways = {"median_imputed": (_xgb("full", pre.transform(gone)), th),
                "retrained_without_column": (_xgb(task, pre2.transform(d[c2])), th2)}
        out[f"missing_{lab}"] = {k: {**evaluate(y, p, t), "mean_prob": float(p.mean())} for k, (p, t) in ways.items()}
    return out


def main():
    tasks = ["full", "screening", *PARTIAL]
    res = {"ts": time.strftime("%FT%T"), "rule": "thay XGBoost chỉ khi cận dưới CI95 của mức tăng PR-AUC trên val > 0",
           "tasks": {t: decide(t) for t in tasks}, "partial_labs": partial_study()}
    save_json("ml_ensemble", res)
    p = res["partial_labs"]
    print("đủ", p["both_labs"]["roc_auc"], "sàng lọc", p["screening_model_roc_auc"])
    for k in ("missing_hba1c", "missing_glucose"):
        print(k, {a: {m: round(b[m], 4) for m in ("roc_auc", "pr_auc", "recall", "f1", "brier", "ece")} for a, b in p[k].items()})


if __name__ == "__main__":
    main()
