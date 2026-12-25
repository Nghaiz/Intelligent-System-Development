"""Độ ổn định qua 5 hạt giống: cấu hình đang dùng và cấu hình sau dò của tám mô hình, bài toán có xét nghiệm.

Siêu tham số đã chốt trong ml_tune.json trước khi kịch bản này mở tập test. Cách chia tập giữ nguyên, nên độ lệch chuẩn
chỉ phản ánh ngẫu nhiên của thuật toán học. Dùng: ml_seeds.py [mô hình ...]
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ml_tune import MODELS8, TASK, TREES, in_turns, load, merge_json, train  # noqa: E402

import numpy as np  # noqa: E402
from sklearn.metrics import average_precision_score, roc_auc_score  # noqa: E402

from dnx import gpu  # noqa: E402
from dnx.common import load_json  # noqa: E402
from dnx.mem import slot  # noqa: E402
from dnx.ml.metrics import full_eval, paired_pr_gain  # noqa: E402
from dnx.ml.tasks import PRED_DIR  # noqa: E402
from dnx.runlog import log_run  # noqa: E402

SEEDS = (42, 43, 44, 45, 46)
KEYS = ("val_pr_auc", "val_roc_auc", "val_f1", "test_pr_auc", "test_roc_auc", "test_f1")


def score(yv, pv, yt, pt):
    """val: PR-AUC và ROC-AUC trên xác suất thô (đúng tiêu chí chọn); F1 và test: sau hiệu chỉnh như ml_compare8."""
    r, _ = full_eval(yv, pv, yt, pt)
    return {"val_pr_auc": float(average_precision_score(yv, pv)), "val_roc_auc": float(roc_auc_score(yv, pv)),
            "val_f1": r["val"]["f1"], **{f"test_{k}": r["test"][k] for k in ("pr_auc", "roc_auc", "f1")}}


def stats(runs):
    return {k: {"mean": float(np.mean([r[k] for r in runs])), "std": float(np.std([r[k] for r in runs], ddof=1))}
            for k in KEYS}


def run_model(name, D, tuned, served):
    yv, yt = served["yv"], served["yt"]
    cfg = {"current": tuned["current_params"], "tuned": tuned["best_params"]}
    runs, val_tuned, test_tuned = {c: [] for c in cfg}, [], []

    def job(c, seed):
        probs, info = train(name, cfg[c], seed, D)
        runs[c].append({"seed": seed, **score(yv, probs["val"], yt, probs["test"]), **info})
        if c == "tuned":
            val_tuned.append(probs["val"])
            test_tuned.append(probs["test"])

    in_turns(name, [lambda c=c, s=s: job(c, s) for c in cfg for s in SEEDS])
    gains = [paired_pr_gain(yv, p, served["pv"]) for p in val_tuned]
    diff = [t["test_pr_auc"] - c["test_pr_auc"] for t, c in zip(runs["tuned"], runs["current"])]
    row = {c: {"params": cfg[c], **stats(runs[c]), "runs": runs[c]} for c in cfg}
    row["same_config"] = cfg["current"] == cfg["tuned"]
    row["test_pr_auc_diff"] = {"mean": float(np.mean(diff)), "std": float(np.std(diff, ddof=1)),
                               "n_better": sum(d > 0 for d in diff)}
    row["vs_served_xgboost"] = {"val": gains[0], "val_all_seeds": gains, "test": paired_pr_gain(yt, test_tuned[0], served["pt"]),
                                "replace_allowed": gains[0]["ci95"][0] > 0,
                                "n_seeds_allowed": sum(g["ci95"][0] > 0 for g in gains)}
    for c in cfg:
        log_run("ml_seeds", TASK, f"{name}_{c}", "5 seeds", {k: row[c][k]["mean"] for k in KEYS},
                sum(r["seconds"] for r in runs[c]), "cpu" if name in TREES else "cuda", cfg[c])
        print(name, c, {k: f"{row[c][k]['mean']:.4f}±{row[c][k]['std']:.4f}" for k in KEYS}, flush=True)
    g = gains[0]
    print(f"  so XGBoost đang phục vụ (val): {g['gain']:+.5f} [{g['ci95'][0]:+.5f}; {g['ci95'][1]:+.5f}], "
          f"đạt ở {row['vs_served_xgboost']['n_seeds_allowed']}/5 seed", flush=True)
    return row


def main(names):
    gpu.cap(0.25)
    tuned, z = load_json("ml_tune")["models"], np.load(PRED_DIR / f"{TASK}_xgboost.npz")
    served = {k: z[k] for k in z.files}
    head = {"task": TASK, "seeds": SEEDS, "rule": "thay XGBoost chỉ khi cận dưới CI95 của mức tăng PR-AUC trên val > 0",
            "served": {"model": "xgboost", **score(served["yv"], served["pv"], served["yt"], served["pt"])},
            "note": "std với ddof = 1; val: xác suất thô, F1 và test: sau hiệu chỉnh isotonic"}
    with slot(4, "ml_seeds"):
        tree, net = load(names, with_test=True)
        for name in names:
            merge_json("ml_seeds", name, run_model(name, tree if name in TREES else net, tuned[name], served), head)


if __name__ == "__main__":
    main(sys.argv[1:] or MODELS8)
