"""LightGBM và 1D-CNN cho ba bài toán, cùng năm mô hình phục vụ cho hồ sơ thiếu một xét nghiệm.

Không huấn luyện lại sáu mô hình của ml_classic.py và ml_deep.py. Dùng: ml_extra.py [task ...]
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import limit_threads, save_json, seed_all, timer  # noqa: E402

limit_threads(8)
import joblib  # noqa: E402
import numpy as np  # noqa: E402
import torch  # noqa: E402
from ml_classic import fit_xgb  # noqa: E402

from dnx import gpu  # noqa: E402
from dnx.mem import slot  # noqa: E402
from dnx.ml import deep  # noqa: E402
from dnx.ml.boost import fit_lgbm  # noqa: E402
from dnx.ml.metrics import full_eval  # noqa: E402
from dnx.ml.tasks import MODEL_DIR, PARTIAL, PRED_DIR, SPEC, splits  # noqa: E402
from dnx.runlog import log_run  # noqa: E402


def _record(task, name, yv, pv, yt, pt, secs, framework, extra):
    pv, pt = np.asarray(pv, float), np.asarray(pt, float)
    res, _ = full_eval(yv, pv, yt, pt)
    res.update(seconds=secs, framework=framework, **extra)
    np.savez_compressed(PRED_DIR / f"{task}_{name}.npz", yv=yv, pv=pv, yt=yt, pt=pt)
    log_run("dl" if framework == "pytorch" else "ml", task, name, framework,
            {k: res["test"][k] for k in ("roc_auc", "pr_auc", "f1", "brier", "ece")}, secs,
            "cuda" if framework == "pytorch" else "cpu", {"val_pr_auc": res["val"]["pr_auc"]})
    print(task, name, f"val PR thô {res['val_raw_pr_auc']:.4f} test AUC {res['test']['roc_auc']:.4f} ({secs:.0f}s)",
          flush=True)
    return res


def trees(task, data, names):
    (Xtr, ytr), (Xva, yva), (Xte, yte) = data["train"], data["val"], data["test"]
    out = {}
    for name in names:
        t = {}
        with timer(t, "s"):
            m, grid = (fit_lgbm if name == "lightgbm" else fit_xgb)(Xtr, ytr, Xva, yva)
        if name == "lightgbm":
            m.save_model(MODEL_DIR / f"{task}_lgbm.txt")
            pv, pt = m.predict(Xva), m.predict(Xte)
        else:
            m.get_booster().save_model(MODEL_DIR / f"{task}_xgb.json")
            pv, pt = m.predict_proba(Xva)[:, 1], m.predict_proba(Xte)[:, 1]
        out[name] = _record(task, name, yva, pv, yte, pt, t["s"], name, {"grid": grid})
    return out


def nets(task, d, masks, names):
    data, n_num, cards = deep.prepare(d, masks, task)
    (MODEL_DIR / f"{task}_deep.json").write_text(json.dumps(
        {"n_num": n_num, "cards": cards, "levels": deep.cat_levels(d, masks, task)}, ensure_ascii=False), encoding="utf-8")
    out = {}
    for name in names:
        seed_all()
        torch.cuda.reset_peak_memory_stats()
        t = {}
        with timer(t, "s"):
            net, hist, T = deep.fit(name, data, n_num, cards, "cuda")
        pv, pt = (torch.sigmoid(deep.predict(net, *T[s][:2])).cpu().numpy() for s in ("val", "test"))
        torch.save(net.state_dict(), MODEL_DIR / f"{task}_{name}.pt")
        out[name] = _record(task, name, data["val"][2].astype(int), pv, data["test"][2].astype(int), pt, t["s"], "pytorch",
                            {"history": hist, "epochs_run": len(hist), "params": sum(p.numel() for p in net.parameters()),
                             "peak_vram_mb": torch.cuda.max_memory_allocated() / 2**20})
        del net, T
    return out


def main(tasks):
    if not torch.cuda.is_available():
        raise RuntimeError("Không thấy GPU cho ml_extra")
    gpu.cap(0.2)
    with slot(4, "ml_extra"):
        for task in tasks:
            part = task in PARTIAL
            pre, d, masks, data = splits(task)
            if part:
                joblib.dump(pre, MODEL_DIR / f"{task}_pre.joblib")
            models = trees(task, data, ("xgboost", "lightgbm") if part else ("lightgbm",))
            models |= nets(task, d, masks, ("mlp", "ft_transformer", "cnn1d") if part else ("cnn1d",))
            save_json(f"ml_extra_{task}", {"task": task, "ts": time.strftime("%FT%T"), "models": models})


if __name__ == "__main__":
    main(sys.argv[1:] or list(SPEC))
