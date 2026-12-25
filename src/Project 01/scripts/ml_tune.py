"""Dò siêu tham số bằng Optuna cho tám mô hình của bài toán có xét nghiệm; mục tiêu là PR-AUC trên val.

TPE gợi ý cấu hình, MedianPruner cắt sớm XGBoost, LightGBM và bốn mạng. Lượt 0 luôn là cấu hình đang dùng nên kết quả
dò không thể thấp hơn nó trên val. Kịch bản này không đọc tập test. Dùng: ml_tune.py [mô hình ...] (mặc định cả tám)
"""
import sys
import time
from contextlib import contextmanager, nullcontext
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import METRICS, SEED, limit_threads, load_json, save_json, seed_all  # noqa: E402

THREADS = 8
limit_threads(THREADS)
import lightgbm as lgb  # noqa: E402
import numpy as np  # noqa: E402
import optuna  # noqa: E402
import torch  # noqa: E402
import xgboost as xgb  # noqa: E402
from sklearn.ensemble import RandomForestClassifier  # noqa: E402
from sklearn.linear_model import LogisticRegression  # noqa: E402
from sklearn.metrics import average_precision_score  # noqa: E402

from dnx import gpu  # noqa: E402
from dnx.mem import slot  # noqa: E402
from dnx.ml import deep  # noqa: E402
from dnx.ml.tasks import splits  # noqa: E402
from dnx.runlog import log_run  # noqa: E402

TASK = "full"
TREES = ("logreg", "random_forest", "xgboost", "lightgbm")
NETS = ("mlp", "resnet", "ft_transformer", "cnn1d")
MODELS8 = TREES + NETS
N_TRIALS = {"logreg": 20, "random_forest": 40, "xgboost": 60, "lightgbm": 60, "mlp": 25, "resnet": 25,
            "ft_transformer": 15, "cnn1d": 25}
ROUNDS, STOP = 3000, 50
TURN_S, REST_S = 180, 8  # nhả khóa GPU sau mỗi 3 phút để LLM của tiến trình khác chen vào được

# Cấu hình đang dùng, viết theo đúng tên tham số của không gian dò (lấy từ ml_classic.py, dnx/ml/boost.py, dnx/ml/deep.py).
CURRENT = {
    "logreg": {"C": 1.0, "class_weight": "none"},
    "random_forest": {"n_estimators": 300, "max_depth": 18, "min_samples_leaf": 5, "max_samples": 0.6, "max_features": 3},
    "xgboost": {"learning_rate": 0.05, "max_depth": 4, "min_child_weight": 10, "subsample": 0.8, "colsample_bytree": 0.8,
                "reg_lambda": 1.0, "gamma": 0.0},
    "lightgbm": {"learning_rate": 0.05, "num_leaves": 15, "min_child_samples": 20, "subsample": 0.8,
                 "colsample_bytree": 0.8, "reg_lambda": 1.0},
    "mlp": {"lr": 1e-3, "wd": 1e-4, "width": 256, "layers": 2, "drop": 0.2},
    "resnet": {"lr": 1e-3, "wd": 1e-4, "d": 128, "blocks": 3, "drop": 0.2},
    "ft_transformer": {"lr": 3e-4, "wd": 1e-5, "d": 64, "layers": 3, "drop": 0.1},
    "cnn1d": {"lr": 1e-3, "wd": 1e-4, "ch": 64, "blocks": 3, "kernel": 3, "drop": 0.1},
}


def suggest(name, t):
    f, i, c = t.suggest_float, t.suggest_int, t.suggest_categorical
    if name == "logreg":
        return {"C": f("C", 1e-4, 1e2, log=True), "class_weight": c("class_weight", ["none", "balanced"])}
    if name == "random_forest":
        return {"n_estimators": i("n_estimators", 200, 600, step=100), "max_depth": i("max_depth", 6, 30),
                "min_samples_leaf": i("min_samples_leaf", 1, 20), "max_samples": f("max_samples", 0.3, 1.0),
                "max_features": i("max_features", 1, 12)}
    if name in ("xgboost", "lightgbm"):
        p = {"learning_rate": f("learning_rate", 0.01, 0.2, log=True), "subsample": f("subsample", 0.5, 1.0),
             "colsample_bytree": f("colsample_bytree", 0.4, 1.0), "reg_lambda": f("reg_lambda", 1e-2, 30, log=True)}
        if name == "xgboost":
            return p | {"max_depth": i("max_depth", 2, 10), "min_child_weight": i("min_child_weight", 1, 50, log=True),
                        "gamma": f("gamma", 0.0, 5.0)}
        return p | {"num_leaves": i("num_leaves", 4, 127, log=True),
                    "min_child_samples": i("min_child_samples", 5, 300, log=True)}
    p = {"lr": f("lr", 1e-4, 1e-2, log=True), "wd": f("wd", 1e-6, 1e-2, log=True), "drop": f("drop", 0.0, 0.5)}
    if name == "mlp":
        return p | {"width": c("width", [64, 128, 256, 512]), "layers": i("layers", 1, 4)}
    if name == "resnet":
        return p | {"d": c("d", [64, 128, 256]), "blocks": i("blocks", 1, 5)}
    if name == "ft_transformer":
        return p | {"d": c("d", [32, 64, 96]), "layers": i("layers", 1, 4)}
    return p | {"ch": c("ch", [32, 64, 128]), "blocks": i("blocks", 1, 5), "kernel": c("kernel", [3, 5])}


class _XgbReport(xgb.callback.TrainingCallback):
    def __init__(self, report):
        self.report = report

    def after_iteration(self, model, epoch, evals_log):
        self.report(epoch, evals_log["validation_0"]["aucpr"][-1])
        return False


def _tree(name, p, seed, D, report):
    (Xtr, ytr), (Xva, yva) = D["train"], D["val"]
    if name == "logreg":
        cw = None if p["class_weight"] == "none" else p["class_weight"]
        return LogisticRegression(max_iter=2000, C=p["C"], class_weight=cw, random_state=seed).fit(Xtr, ytr), {}
    if name == "random_forest":
        return RandomForestClassifier(n_jobs=THREADS, random_state=seed, **p).fit(Xtr, ytr), {}
    if name == "xgboost":
        m = xgb.XGBClassifier(n_estimators=ROUNDS, tree_method="hist", n_jobs=THREADS, eval_metric="aucpr",
                              early_stopping_rounds=STOP, random_state=seed,
                              callbacks=[_XgbReport(report)] if report else None, **p)
        m.fit(Xtr, ytr, eval_set=[(Xva, yva)], verbose=False)
        return m, {"rounds": int(m.best_iteration) + 1}
    cb = [lgb.early_stopping(STOP, verbose=False)]
    if report:
        cb.append(lambda env: report(env.iteration, env.evaluation_result_list[0][2]))
    m = lgb.LGBMClassifier(n_estimators=ROUNDS, subsample_freq=1, n_jobs=THREADS, random_state=seed, verbose=-1,
                           metric="average_precision", **p)
    m.fit(Xtr, ytr, eval_X=Xva, eval_y=yva, callbacks=cb)
    return m, {"rounds": int(m.best_iteration_)}


@contextmanager
def _patched(name, p, yva, report):
    """Đưa cấu hình thử vào deep.fit mà không chép lại vòng huấn luyện: đăng ký kiến trúc tạm "_trial" và nghe lần dự
    đoán trên val ở cuối mỗi epoch để báo PR-AUC cho bộ cắt."""
    arch = {k: v for k, v in p.items() if k not in ("lr", "wd", "width")}
    if name == "mlp":
        arch = {"hidden": tuple(p["width"] // 2**i for i in range(p["layers"])), "drop": p["drop"]}
    orig, ep = deep.predict, [0]

    def predict(net, xn, xc, bs=8192):
        out = orig(net, xn, xc, bs)
        if not torch.isfinite(out).all():
            raise optuna.TrialPruned("mất mát không hữu hạn")
        ep[0] += 1
        report(ep[0], float(average_precision_score(yva, out.cpu().numpy())))
        return out
    deep.BUILD["_trial"] = lambda n_num, cards: deep.BUILD[name](n_num, cards, **arch)
    deep.CFG["_trial"] = {"lr": p["lr"], "wd": p["wd"], "epochs": deep.CFG[name]["epochs"]}
    if report:
        deep.predict = predict
    try:
        yield
    finally:
        deep.predict = orig
        del deep.BUILD["_trial"], deep.CFG["_trial"]


def train(name, p, seed, D, report=None):
    """Huấn luyện một cấu hình; trả ({tập: xác suất} cho mọi tập khác train có trong D, thông tin thêm)."""
    seed_all(seed)
    t0 = time.perf_counter()
    if name in TREES:
        m, info = _tree(name, p, seed, D, report)
        info["seconds"] = time.perf_counter() - t0
        return {s: m.predict_proba(D[s][0])[:, 1] for s in D if s != "train"}, info
    tabs, n_num, cards = D
    with _patched(name, p, tabs["val"][2], report):
        net, hist, T = deep.fit("_trial", tabs, n_num, cards, "cuda", seed=seed)
    info = {"epochs": len(hist), "params": sum(q.numel() for q in net.parameters()), "seconds": time.perf_counter() - t0}
    return {s: torch.sigmoid(deep.predict(net, *T[s][:2])).cpu().numpy().astype(float) for s in T if s != "train"}, info


def load(names, with_test=False):
    """Dữ liệu cho cây và cho mạng; chỉ đưa tập test ra khi được yêu cầu."""
    keep = ("train", "val", "test") if with_test else ("train", "val")
    _, d, masks, data = splits(TASK)
    tree, net = {s: data[s] for s in keep}, None
    if set(names) & set(NETS):
        tabs, n_num, cards = deep.prepare(d, masks, TASK)
        net = ({s: tabs[s] for s in keep}, n_num, cards)
    return tree, net


def in_turns(name, jobs):
    """Chạy lần lượt các việc; việc của mạng giữ khóa GPU từng lượt TURN_S giây rồi nhả ra."""
    jobs = list(jobs)
    while jobs:
        with gpu.heavy(f"{Path(sys.argv[0]).stem} {name}") if name in NETS else nullcontext():
            t0 = time.time()
            while jobs and time.time() - t0 < TURN_S:
                jobs.pop(0)()
        if jobs and name in NETS:
            time.sleep(REST_S)


def merge_json(file, name, row, head):
    """Ghi thêm một mô hình vào tệp kết quả để hai tiến trình (CPU, GPU) cùng góp được."""
    old = load_json(file) if (METRICS / f"{file}.json").exists() else {"models": {}}
    models = {**old["models"], name: row}
    save_json(file, {**head, "ts": time.strftime("%FT%T"), "models": {m: models[m] for m in MODELS8 if m in models}})


def tune(name, D):
    yva = (D["val"][1] if name in TREES else D[0]["val"][2]).astype(int)
    warm, every = (100, 25) if name in TREES else (4, 1)
    study = optuna.create_study(direction="maximize", sampler=optuna.samplers.TPESampler(seed=SEED, n_startup_trials=8),
                                pruner=optuna.pruners.MedianPruner(n_startup_trials=5, n_warmup_steps=warm,
                                                                   interval_steps=every))
    study.enqueue_trial(CURRENT[name])

    def objective(t):
        p = suggest(name, t)

        def report(step, v):
            t.report(v, step)
            if t.should_prune():
                raise optuna.TrialPruned
        probs, info = train(name, p, SEED, D, report)
        for k, v in info.items():
            t.set_user_attr(k, v)
        return float(average_precision_score(yva, probs["val"]))

    in_turns(name, [lambda: study.optimize(objective, n_trials=1)] * N_TRIALS[name])
    trials, best = [], -1.0
    for t in study.trials:
        done = t.state == optuna.trial.TrialState.COMPLETE
        best = max(best, t.value) if done else best
        trials.append({"n": t.number, "state": t.state.name, "val_pr_auc": t.value if done else None, "best_so_far": best,
                       "seconds": t.duration.total_seconds(), "params": t.params, **t.user_attrs})
    b, secs = study.best_trial, sum(t["seconds"] for t in trials)
    row = {"n_trials": len(trials), "n_pruned": sum(t["state"] == "PRUNED" for t in trials), "seconds": secs,
           "current_params": CURRENT[name], "current_val_pr_auc": trials[0]["val_pr_auc"], "best_trial": b.number,
           "best_params": b.params, "best_val_pr_auc": b.value, "gain_val": b.value - trials[0]["val_pr_auc"],
           "best_info": b.user_attrs, "trials": trials}
    log_run("ml_tune", TASK, name, "optuna", {"val_pr_auc": b.value}, secs, "cpu" if name in TREES else "cuda",
            {"n_trials": len(trials), **b.params})
    print(f"{name}: {trials[0]['val_pr_auc']:.5f} -> {b.value:.5f} (lượt {b.number}, cắt {row['n_pruned']}/{len(trials)}, "
          f"{secs:.0f}s) {b.params}", flush=True)
    return row


def main(names):
    optuna.logging.set_verbosity(optuna.logging.WARNING)
    gpu.cap(0.25)
    head = {"task": TASK, "objective": "PR-AUC trên val, xác suất chưa hiệu chỉnh", "sampler": "TPE", "pruner": "MedianPruner",
            "seed": SEED, "optuna": optuna.__version__, "threads": THREADS}
    with slot(4, "ml_tune"):
        tree, net = load(names)
        for name in names:
            merge_json("ml_tune", name, tune(name, tree if name in TREES else net), head)


if __name__ == "__main__":
    main(sys.argv[1:] or MODELS8)
