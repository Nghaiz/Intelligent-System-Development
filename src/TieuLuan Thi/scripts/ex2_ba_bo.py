"""Số liệu cho phần Examination chương 2 trên ba bộ dữ liệu của chương (tiểu đường, giá nhà, nhận xét): ghi outputs/metrics/ex2b.json."""
import json
import os
import sys
import time
from pathlib import Path

os.environ["CUDA_VISIBLE_DEVICES"] = ""
SRC = Path(__file__).resolve().parents[2]
T1 = SRC / "TieuLuan 01"
sys.path.insert(0, str(T1))
import joblib
import numpy as np
import torch
import torch.nn.functional as F
from sklearn.cluster import KMeans
from sklearn.metrics import confusion_matrix, r2_score
from tl import data_tabular as dt
from tl.mlp_torch import TorchMLP

torch.set_num_threads(2)
R, D = {}, dt.load_diabetes()
X, y, Xt, yt = D["X_train"], D["y_train"], D["X_test"], D["y_test"]
n = len(yt)

# cau 1: K-means trên bốn chỉ số đã chuẩn hóa, nhãn chỉ mở ra sau khi chia cụm
km = KMeans(3, n_init=5, random_state=42).fit(X[:, :4])
o = sorted(range(3), key=lambda k: y[km.labels_ == k].mean())
raw = D["raw_train"]
R["q1"] = {"rate": [float(y[km.labels_ == k].mean()) for k in o], "n": [int((km.labels_ == k).sum()) for k in o],
           "age": [float(raw.age[km.labels_ == k].mean()) for k in o], "glu": [float(raw.blood_glucose_level[km.labels_ == k].mean()) for k in o]}

# cau 6, 9: MLP PyTorch của ứng dụng
net = TorchMLP(X.shape[1])
net.load_state_dict(torch.load(T1 / "models/ch2/diabetes_mlp_torch.pt", map_location="cpu"))
net.eval()
with torch.no_grad():
    p = torch.sigmoid(net(torch.as_tensor(Xt))).numpy().ravel().astype(float)
miss = np.sort(p[(yt == 1) & (p < .5)])
pw = float(miss[len(miss) // 10])
R["q6"] = {"p": pw, "g_bce": 1 - pw, "g_mse": 2 * (1 - pw) * pw * (1 - pw), "ratio": 1 / (2 * pw * (1 - pw)), "l_bce": -float(np.log(pw)), "l_mse": (1 - pw) ** 2}


def cm(pred):
    (tn, fp), (fn, tp) = confusion_matrix(yt, pred).tolist()
    return {"tn": tn, "fp": fp, "fn": fn, "tp": tp, "acc": (tp + tn) / n, "prec": tp / (tp + fp) if tp + fp else 0.0,
            "rec": tp / (tp + fn), "f1": 2 * tp / (2 * tp + fp + fn)}


R["q9"] = {"dummy": cm(np.zeros(n, int)), "t50": cm((p >= .5).astype(int)), "t30": cm((p >= .3).astype(int)), "n": n, "pos": int(yt.sum())}

# cau 7: cùng mạng 15-32-1, cùng 10.000 hồ sơ, 5 epoch, SGD thuần
Xs, ys = torch.tensor(X[:10000]), torch.tensor(y[:10000]).float()[:, None]
Xv, yv = torch.tensor(X[72000:]), torch.tensor(y[72000:]).float()[:, None]


def run(bs, lr, epochs=5):
    torch.manual_seed(0)
    m = torch.nn.Sequential(torch.nn.Linear(15, 32), torch.nn.ReLU(), torch.nn.Linear(32, 1))
    opt, gen, steps, t0 = torch.optim.SGD(m.parameters(), lr=lr), torch.Generator().manual_seed(1), 0, time.perf_counter()
    val = lambda: F.binary_cross_entropy_with_logits(m(Xv), yv).item()
    c = [val()]
    for _ in range(epochs):
        for i in torch.randperm(10000, generator=gen).split(bs):
            opt.zero_grad()
            F.binary_cross_entropy_with_logits(m(Xs[i]), ys[i]).backward()
            opt.step()
            steps += 1
        c.append(val())
    print(bs, lr, np.round(c, 4))
    return {"steps": steps, "seconds": time.perf_counter() - t0, "start": c[0], "val": c[-1], "best": min(c), "max": max(c)}


R["q7"] = {"batch": run(10000, .05), "sgd": run(1, .05), "mini": run(64, .05)} | {f"lr{k}": run(64, v) for k, v in (("001", .001), ("1", 1.), ("20", 20.))}

# cau 8: chưa khớp (OLS) và quá khớp (Random Forest) trên giá nhà, mất mát của MLP trên nhận xét
H = dt.load_house()
print([f.name for f in (T1 / "models/ch2").iterdir()])
R["q8"] = {}
for k in ("ols", "rf"):
    m = joblib.load(T1 / f"models/ch2/house_{k}.joblib")
    m.named_steps["model"].n_jobs = 2 if k == "rf" else None
    R["q8"][k] = {"train": r2_score(H["y_train"], m.predict(H["raw_train"])), "test": r2_score(H["y_test"], m.predict(H["raw_test"]))}
h = json.loads((T1 / "outputs/metrics/ch2_mlp_torch.json").read_text(encoding="utf-8"))["reviews"]
h = h["hist"]
va, tr = h["val_loss"], h["loss"]
R["q8"]["rev"] = {"tr_end": tr[-1], "va_end": va[-1], "va_best": min(va), "ep_best": int(np.argmin(va)) + 1, "ep": len(va)}

# cau 3: căn nhà ở ảnh chụp giao diện
import pandas as pd
row = pd.DataFrame([{"log_area": np.log1p(52.), "Frontage": 4.5, "Access Road": 3., "Floors": 5., "Bedrooms": 4., "Bathrooms": 4., "province": "Hà Nội",
                     "district": "Cầu Giấy", "Legal status": "Have certificate", "Furniture state": "Full", "House direction": None}])
R["q3"] = {"house_rf": float(joblib.load(T1 / "models/ch2/house_rf.joblib").predict(row)[0])}
# số lẻ dùng trong thảo luận: nhận đúng lớp trung tính, dung lượng tệp, cau ở ảnh giao diện, kích thước dữ liệu
sk = json.loads((T1 / "outputs/metrics/ch2_sklearn.json").read_text(encoding="utf-8"))
RV = dt.load_reviews()
mlp = TorchMLP(RV["X_train"].shape[1], 3)
mlp.load_state_dict(torch.load(T1 / "models/ch2/reviews_mlp_torch.pt", map_location="cpu"))
mlp.eval()
lr = joblib.load(T1 / "models/ch2/reviews_logreg.joblib")


def prob(X):
    with torch.no_grad():
        return torch.softmax(mlp(torch.as_tensor(X.toarray().astype(np.float32))), 1).numpy()


neu = RV["y_test"] == 1
cau = ["Love the color and the fabric is soft, but the sizing runs small so I had to exchange it. Still a cute top for summer."]
R["rev"] = {"neu_mlp": float((prob(RV["X_test"]).argmax(1)[neu] == 1).mean()), "neu_lr": float((lr.predict(RV["raw_test"])[neu] == 1).mean()),
            "ui_mlp": float(prob(RV["pre"].transform(cau))[0, 2]), "ui_lr": float(lr.predict_proba(cau)[0, 2])}
R["mb"] = {"rf_diab": round(sk["diabetes/rf"]["size_kb"] / 1024, 1), "rf_rev": round(sk["reviews/rf"]["size_kb"] / 1024, 1),
           "data_diab": round((dt.TAB / "diabetes_prediction_dataset.csv").stat().st_size / 2**20, 2),
           "data_rev": round((dt.TAB / "womens_ecommerce_reviews.csv").stat().st_size / 2**20, 2)}
out = SRC / "TieuLuan Thi/outputs/metrics/ex2b.json"
out.write_text(json.dumps(R, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(R, indent=1))
