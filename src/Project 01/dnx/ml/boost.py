"""Huấn luyện LightGBM (lưới nhỏ trên val, dừng sớm theo PR-AUC như XGBoost trong scripts/ml_classic.py) và nạp XGBoost."""
import lightgbm as lgb
import xgboost as xgb
from sklearn.metrics import average_precision_score

from .tasks import MODEL_DIR

LGBM_GRID = [dict(num_leaves=n, min_child_samples=m) for n in (15, 63) for m in (20, 200)]


def fit_lgbm(Xtr, ytr, Xva, yva, grid=LGBM_GRID, n_jobs=8):
    """Trả (Booster tốt nhất, danh sách lượt thử)."""
    best, best_ap, trials = None, -1.0, []
    for g in grid:
        m = lgb.LGBMClassifier(n_estimators=1500, learning_rate=0.05, subsample=0.8, subsample_freq=1,
                               colsample_bytree=0.8, reg_lambda=1.0, n_jobs=n_jobs, random_state=42, verbose=-1,
                               metric="average_precision", **g)
        m.fit(Xtr, ytr, eval_X=Xva, eval_y=yva,
              callbacks=[lgb.early_stopping(50, verbose=False)])
        ap = float(average_precision_score(yva, m.predict_proba(Xva)[:, 1]))
        trials.append({**g, "best_iteration": int(m.best_iteration_), "val_pr_auc": ap})
        if ap > best_ap:
            best, best_ap = m.booster_, ap
    return best, trials


def load_xgb(task, nthread=4):
    """Booster cắt tại vòng tốt nhất. Tệp lưu cả 50 vòng chờ dừng sớm; Booster.predict mặc định cộng hết các vòng đó
    nên sẽ lệch với XGBClassifier.predict_proba, tức lệch với xác suất đã hiệu chỉnh và chấm trên test."""
    b = xgb.Booster()
    b.load_model(MODEL_DIR / f"{task}_xgb.json")
    b = b[: int(b.attr("best_iteration")) + 1]
    b.set_param({"nthread": nthread})
    return b
