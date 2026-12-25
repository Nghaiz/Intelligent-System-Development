"""So tám mô hình trên cùng test: chỉ số sau hiệu chỉnh, bootstrap ROC-AUC, thời gian suy luận CPU, và đối chiếu lúc phục vụ."""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import limit_threads, load_json, save_json  # noqa: E402

limit_threads(4)
import json  # noqa: E402

import lightgbm as lgb  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
import xgboost as xgb  # noqa: E402
from sklearn.ensemble import RandomForestClassifier  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402

from dnx.ml import deep, serve  # noqa: E402
from dnx.ml.boost import load_xgb  # noqa: E402
from dnx.ml.ensemble import NAMES, raw_probs  # noqa: E402
from dnx.ml.metrics import bootstrap_auc, calibrate  # noqa: E402
from dnx.ml.tasks import MODEL_DIR, PRED_DIR, SPEC, TASKS, splits  # noqa: E402

MODELS8 = ("logreg", "random_forest", "xgboost", "lightgbm", "mlp", "resnet", "ft_transformer", "cnn1d")
N_SINGLE = 200


def predictors(task, data, d, masks):
    """Hàm suy luận của từng mô hình. LR và RF không lưu trọng số nên fit lại đúng cấu hình và hạt giống để đo giờ."""
    Xtr, ytr = data["train"]
    lr = LogisticRegression(max_iter=2000, C=1.0).fit(Xtr, ytr)
    rf = RandomForestClassifier(n_estimators=300, max_depth=18, min_samples_leaf=5, max_samples=0.6, n_jobs=12,
                                random_state=42).fit(Xtr, ytr).set_params(n_jobs=4)
    bst = load_xgb(task)
    lgbm = lgb.Booster(model_file=str(MODEL_DIR / f"{task}_lgbm.txt"))
    out = {"logreg": lambda X, _: lr.predict_proba(X)[:, 1], "random_forest": lambda X, _: rf.predict_proba(X)[:, 1],
           "xgboost": lambda X, _: bst.predict(xgb.DMatrix(X)), "lightgbm": lambda X, _: lgbm.predict(X, num_threads=4)}
    tabs, n_num, cards = deep.prepare(d, masks, task)
    for name in deep.BUILD:
        net = deep.BUILD[name](n_num, cards)
        net.load_state_dict(torch.load(MODEL_DIR / f"{task}_{name}.pt", map_location="cpu", weights_only=True))
        out[name] = lambda _, T, net=net: torch.sigmoid(deep.predict(net, *T)).numpy()
    return out, tuple(torch.from_numpy(a) for a in tabs["test"][:2])


def speed(fn, X, T):
    n = min(len(X), 8192)
    fn(X[:64], (T[0][:64], T[1][:64]))
    t0 = time.perf_counter()
    fn(X[:n], (T[0][:n], T[1][:n]))
    batch = (time.perf_counter() - t0) * 1000 / n
    one = []
    for i in range(N_SINGLE):
        t0 = time.perf_counter()
        fn(X[i:i + 1], (T[0][i:i + 1], T[1][i:i + 1]))
        one.append((time.perf_counter() - t0) * 1000)
    return {"ms_per_sample_batch": batch, "ms_single_median": float(np.median(one)),
            "ms_single_p95": float(np.percentile(one, 95))}


def compare(task):
    _, d, masks, data = splits(task)
    X = data["test"][0]
    fns, T = predictors(task, data, d, masks)
    out, saved = {}, {m: r for f in ("ml_classic", "dl", "ml_extra") for m, r in load_json(f"{f}_{task}")["models"].items()}
    for m in MODELS8:
        p = np.load(PRED_DIR / f"{task}_{m}.npz")
        pv, pt = (p["pv"], p["pt"]) if m in ("logreg", "random_forest", "xgboost") else (
            p["pv"].astype(float), p["pt"].astype(float))  # đúng kiểu số mà mỗi kịch bản huấn luyện đã hiệu chỉnh
        test, c = saved[m]["test"], saved[m]["test"]["confusion"]
        bal = (c["tp"] / (c["tp"] + c["fn"]) + c["tn"] / (c["tn"] + c["fp"])) / 2
        again = np.asarray(fns[m](X, T), dtype=float)
        ci = bootstrap_auc(p["yt"], calibrate(p["yv"], pv).predict(pt))
        out[m] = {**test, "balanced_accuracy": bal, "val_pr_auc_raw": saved[m]["val_raw_pr_auc"],
                  "roc_auc_ci95": ci["roc_auc"], "pr_auc_ci95": ci["pr_auc"], **speed(fns[m], X, T),
                  "max_abs_diff_vs_saved": float(np.abs(again - pt).max())}
        print(task, m, {k: round(out[m][k], 4) for k in ("roc_auc", "accuracy", "f1", "ms_per_sample_batch",
                                                         "ms_single_median", "max_abs_diff_vs_saved")}, flush=True)
    return out


def serving_check(task, n=300):
    """Đẩy dòng test thô qua đúng đường phục vụ rồi so với xác suất lưu lúc huấn luyện."""
    _, d, masks, _ = splits(task)
    rows = d.loc[masks["test"], SPEC[task]["num"] + SPEC[task]["cat"]]
    idx = np.random.default_rng(42).choice(len(rows), n, replace=False)
    diff = {m: 0.0 for m in NAMES}
    saved = {m: np.load(PRED_DIR / f"{task}_{m}.npz")["pt"] for m in NAMES}
    for i in idx:
        row = {k: (None if serve._na(v) else v) for k, v in rows.iloc[i].to_dict().items()}
        X = serve._transform(task, row)
        raw = raw_probs(task, X, [row], [serve._score(task, X)[0]])
        for m in NAMES:
            diff[m] = max(diff[m], abs(float(raw[m][0]) - float(saved[m][i])))
    return {"n": n, "max_abs_diff": diff}


def serve_latency(n=200):
    serve.warmup()
    prof = {"age": 62, "sex": "male", "bmi": 26.1, "hba1c": 8.4, "glucose": 168, "hypertension": 1}
    out = {}
    for name, drop in (("full", ()), ("full_no_hba1c", ("hba1c",)), ("full_no_glucose", ("glucose",)),
                       ("screening", ("hba1c", "glucose"))):
        p, t = {k: v for k, v in prof.items() if k not in drop}, []
        for _ in range(n):
            t0 = time.perf_counter()
            r = serve.predict(p)
            t.append((time.perf_counter() - t0) * 1000)
        assert r["variant"] == name
        out[name] = {"median_ms": float(np.median(t)), "p95_ms": float(np.percentile(t, 95))}
    return out


def main():
    res = {"ts": time.strftime("%FT%T"), "device": "cpu", "threads": 4, "batch": 8192, "n_single": N_SINGLE,
           "tasks": {t: compare(t) for t in TASKS},
           "serving_vs_saved": {t: serving_check(t) for t in SPEC if t != "readmission"}, "serve_latency": serve_latency()}
    save_json("ml_compare8", res)
    print(json.dumps({k: res[k] for k in ("serving_vs_saved", "serve_latency")}, indent=1))


if __name__ == "__main__":
    main()
