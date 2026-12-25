"""Soạn và chạy notebook 01 (câu 1-10, 39, 40, 42): python "src/TieuLuan Thi/scripts/make_nb01.py"

Mỗi ô kiểm chứng một câu trả lời của mục Examination chương 2. Số liệu ghi ra outputs/metrics/ex2.json (báo cáo
đọc qua \\SL{th_ex2/...}), hình ghi ra Report/TieuLuan Thi/figures/ex2_train.pdf.
"""
import sys
import time
from pathlib import Path

import nbformat
from nbclient import NotebookClient
from nbformat.v4 import new_code_cell, new_markdown_cell, new_notebook

HERE = Path(__file__).resolve().parents[1]
OUT = HERE / "notebooks" / "01_ml_dl_q01_q10.ipynb"
cells = []


def md(text):
    cells.append(new_markdown_cell(text.strip()))


def code(text):
    cells.append(new_code_cell(text.strip("\n")))


md("""
# Câu 1-10, 39, 40, 42: học máy, học sâu và ứng dụng dự đoán tiểu đường
Notebook chạy lại dữ liệu, mô hình đã huấn luyện và mã của Tiểu luận Final (`tlf`) và Tiểu luận 01 (`tl`) để kiểm chứng
các câu trả lời trong báo cáo. Không có số nào gõ tay; kết quả ghi vào `outputs/metrics/ex2.json`.

Nội dung y tế chỉ để học tập, không thay chẩn đoán của bác sĩ.
""")
code("""
import json, os, subprocess, sys, time, urllib.request
from pathlib import Path

ROOT = next(p for p in [Path.cwd(), *Path.cwd().parents] if (p / "src" / "TieuLuan Thi").exists())
TL01, FINAL, THI = ROOT / "src/TieuLuan 01", ROOT / "src/TieuLuan Final", ROOT / "src/TieuLuan Thi"
sys.path[:0] = [str(FINAL), str(TL01)]
from tlf.common import limit_threads, load_json
limit_threads(4)
import numpy as np, pandas as pd, torch, matplotlib
import torch.nn.functional as F
from sklearn.metrics import confusion_matrix, f1_score, precision_score, recall_score, accuracy_score, roc_auc_score
np.set_printoptions(precision=4, suppress=True)
R = {}                       # mọi số liệu đưa sang báo cáo
print("python :", Path(sys.executable).relative_to(ROOT))
print("torch  :", torch.__version__)
""")

md("""
## Câu 1. Ba kiểu học trên dữ liệu của bài
Có giám sát: XGBoost đã huấn luyện trên CDC. Không giám sát: K-means chia hồ sơ CDC khi **không** cho xem nhãn, sau đó mới
đối chiếu tỷ lệ bệnh. Tăng cường: Q-learning của Chương 8 học giá bán từ phần thưởng.
""")
code("""
from sklearn.cluster import KMeans
from tlf.ch2_data import cdc_split, load_cdc, CDC_SCALE, CDC_BINARY
from tlf.ch8_agents import FixedAgent, QLearningAgent, RuleBasedAgent
from tlf.ch8_market import MarketConfig
from tlf.ch8_training import evaluate, train

cdc = cdc_split()                                   # chia 70/15/15, scaler chỉ fit trên train
km = KMeans(3, n_init=5, random_state=42).fit(cdc.X_tr)     # chỉ đưa X, không đưa y
g = pd.DataFrame({"cụm": km.labels_, "y": cdc.y_tr}).groupby("cụm").y.agg(["size", "mean"]).sort_values("mean")
print("K-means, tỷ lệ bệnh từng cụm (nhãn chỉ dùng để đối chiếu):"); print(g)
R["q1"] = {"cluster_rate": g["mean"].tolist(), "cluster_n": g["size"].tolist()}

cfg, rl = MarketConfig(), []
for seed in range(3):                               # chỉ có phần thưởng, không có nhãn hành động đúng
    q = QLearningAgent(alpha=0.01, seed=seed); train(cfg, [q, RuleBasedAgent()], episodes=3000, seed=seed)
    rl.append(evaluate(cfg, [q, RuleBasedAgent()])["mean"][0])
rand = evaluate(cfg, [FixedAgent("random"), RuleBasedAgent()])["mean"][0]
print("Q-learning, lợi nhuận mỗi bước khi đánh giá, 3 seed:", np.round(rl, 2), "| chọn ngẫu nhiên:", round(rand, 2))
R["q1"] |= {"rl_mean": float(np.mean(rl)), "rl_min": min(rl), "random": rand}
""")

md("""
## Câu 2. Quy trình: kiểm tra trùng lặp và rò rỉ
Đếm lại từng bước trên CDC, và xác nhận bộ chuẩn hóa chỉ thấy tập train.
""")
code("""
raw = pd.read_csv(FINAL / "data/ch2/cdc_diabetes.csv").drop(columns="ID")
clean = load_cdc()
print("thô", len(raw), "| bỏ trùng còn", len(clean), "| train/val/test", len(cdc.y_tr), len(cdc.y_va), len(cdc.y_te))
print("tỷ lệ dương train/val/test:", cdc.y_tr.mean().round(4), cdc.y_va.mean().round(4), cdc.y_te.mean().round(4))
k = len(CDC_SCALE)
print("trung bình 7 cột chuẩn hóa, train:", np.abs(cdc.X_tr[:, :k].mean(0)).max().round(5),
      "| test:", np.abs(cdc.X_te[:, :k].mean(0)).max().round(5), "(khác 0: scaler không thấy test)")
def rows(a): return set(map(bytes, np.ascontiguousarray(a)))
tr, te = rows(cdc.X_tr), rows(cdc.X_te)
print("bộ đặc trưng có ở cả train và test (cùng câu trả lời, khác nhãn):", len(tr & te))
R["q2"] = {"n_train": len(cdc.y_tr), "n_val": len(cdc.y_va), "n_test": len(cdc.y_te)}
""")

md("""
## Câu 3. Phân loại và hồi quy: ba dự đoán từ ba mô hình thật
Tiểu đường trả về xác suất rồi nhãn; giá nhà và giá FPT trả về số thực.
""")
code("""
from tlf import serve_ch2, serve_ch4
d = serve_ch2.predict("ch2_diabetes", {})
h = serve_ch2.predict("ch2_housing", {})
mid, lo, hi, fpt = serve_ch4._forecast("FPT", "lstm")
last = float(fpt["target"].iloc[-1])
print("Tiểu đường :", {k: round(v, 4) for k, v in d["probs"].items()}, "| ngưỡng", round(d["threshold"], 2), "->", d["label"])
print("Giá nhà    :", h["label"], "|", h["model"])
print(f"FPT        : phiên cuối {fpt.index[-1].date()} đóng {last:,.0f} VNĐ, dự báo phiên sau {mid[0]:,.0f} VNĐ, khoảng 90% [{lo[0]:,.0f}; {hi[0]:,.0f}]")
R["q3"] = {"p_diab": d["probs"]["Tiểu đường"], "house": h["value"], "fpt_last": last, "fpt_next": float(mid[0]),
           "fpt_lo": float(lo[0]), "fpt_hi": float(hi[0])}
""")

md("""
## Câu 4. Đếm tham số của MLP và vì sao cần hàm kích hoạt
MLP PyTorch của Tiểu luận 01 (mô hình đang chạy sau ứng dụng tiểu đường). Bỏ ReLU đi thì ba tầng rút gọn thành đúng một
phép tuyến tính.
""")
code("""
from tl import data_tabular as dt
from tl.mlp_torch import TorchMLP
DIAB = dt.load_diabetes()                           # cùng cách chia, cùng bộ tiền xử lý lúc huấn luyện
net = TorchMLP(DIAB["X_train"].shape[1])
net.load_state_dict(torch.load(TL01 / "models/ch2/diabetes_mlp_torch.pt", map_location="cpu")); net.eval()
total = 0
for name, p in net.named_parameters():
    total += p.numel(); print(f"{name:14s} {tuple(p.shape)!s:12s} {p.numel():6d}")
print("tổng tham số:", total)
L1, L2, L3 = [m for m in net.net if isinstance(m, torch.nn.Linear)]
x = torch.randn(5, L1.in_features)
W = L3.weight @ L2.weight @ L1.weight
b = L3.weight @ (L2.weight @ L1.bias + L2.bias) + L3.bias
gap = (L3(L2(L1(x))) - (x @ W.T + b)).abs().max().item()
print(f"bỏ ReLU: 3 tầng = 1 phép tuyến tính, lệch lớn nhất {gap:.1e}")
R["q4"] = {"n_in": L1.in_features, "params": total, "p1": L1.weight.numel() + 128, "p2": L2.weight.numel() + 64, "p3": 65}
""")

md("""
## Câu 5. Lan truyền xuôi và ngược tính tay, đối chiếu autograd
Mạng 2-2-1, ReLU ở tầng ẩn, sigmoid ở đầu ra, BCE, một mẫu $x=(1,2)$, $y=1$, $\\\\eta=0{,}5$.
""")
code("""
x = np.array([1., 2.]); y = 1.; eta = 0.5
W1 = np.array([[0.5, 0.25], [-0.5, 0.5]]); b1 = np.array([0., 0.1])
w2 = np.array([0.8, -0.5]); b2 = 0.1
def forward(W1, b1, w2, b2):
    z1 = W1 @ x + b1; h = np.maximum(z1, 0); z2 = w2 @ h + b2; p = 1 / (1 + np.exp(-z2))
    return z1, h, z2, p, -(y * np.log(p) + (1 - y) * np.log(1 - p))
z1, h, z2, p, loss = forward(W1, b1, w2, b2)
print("xuôi : z1", z1, "h", h, "z2", round(z2, 4), "p", round(p, 4), "L", round(loss, 4))
d2 = p - y                                # sigmoid + BCE
d1 = w2 * d2 * (z1 > 0)                   # qua trọng số tầng ra và đạo hàm ReLU
gw2, gb2, gW1, gb1 = d2 * h, d2, np.outer(d1, x), d1
print("ngược: delta ra", round(d2, 4), "| dL/dw2", gw2, "| delta ẩn", d1); print("dL/dW1 =\\n", gW1)

T = [torch.tensor(a, dtype=torch.float64, requires_grad=True) for a in (W1, b1, w2, b2)]
z = T[2] @ torch.relu(T[0] @ torch.tensor(x) + T[1]) + T[3]
F.binary_cross_entropy_with_logits(z, torch.tensor(y, dtype=torch.float64)).backward()
gap = max(np.abs(np.asarray(a) - t.grad.numpy()).max() for a, t in zip((gW1, gb1, gw2, gb2), T))
print(f"lệch lớn nhất so với autograd: {gap:.1e}"); assert gap < 1e-12
new = (W1 - eta * gW1, b1 - eta * gb1, w2 - eta * gw2, b2 - eta * gb2)
*_, p_new, loss_new = forward(*new)
print("sau một bước: w2", new[2], "p", round(p_new, 4), "L", round(loss_new, 4))
from tlf.ch2_mlp_numpy import grad_check
err, n = grad_check(); print(f"MLP NumPy của Chương 2: sai số tương đối {err:.2e} trên {n} tham số")
R["q5"] = {"z2": z2, "p": p, "loss": loss, "d2": d2, "gw1": gw2[0], "gw2": gw2[1], "d1a": d1[0], "d1b": d1[1],
           "g11": gW1[0, 0], "g12": gW1[0, 1], "g21": gW1[1, 0], "g22": gW1[1, 1], "w1_new": new[2][0], "w2_new": new[2][1],
           "p_new": p_new, "loss_new": loss_new, "autograd_gap": gap}
""")

md("""
## Câu 6. MSE, BCE, CCE trên ví dụ nhỏ
Tính tay rồi so với PyTorch; kèm gradient theo logit khi mô hình tự tin mà sai.
""")
code("""
yr, pr = np.array([5.0, 7.0]), np.array([5.5, 6.0])                       # giá nhà, tỷ đồng
mse = np.mean((yr - pr) ** 2)
yb, pb = np.array([1., 0.]), np.array([0.9, 0.2])                          # có bệnh, không bệnh
bce = -np.mean(yb * np.log(pb) + (1 - yb) * np.log(1 - pb))
probs = np.array([0.7, 0.2, 0.1]); cce = -np.log(probs[0])                 # ba lớp cảm xúc, lớp đúng là lớp 0
T = torch.tensor
assert np.isclose(mse, F.mse_loss(T(pr), T(yr))) and np.isclose(bce, F.binary_cross_entropy(T(pb), T(yb)))
assert np.isclose(cce, F.nll_loss(T(np.log(probs))[None], T([0])))
print("MSE", round(mse, 4), "| BCE", round(bce, 4), "| CCE", round(cce, 4))
z = -4.0; ps = 1 / (1 + np.exp(-z)); y1 = 1                                # người có bệnh nhưng mô hình đoán p = 0,018
g_mse, g_bce = 2 * (ps - y1) * ps * (1 - ps), ps - y1
print(f"tự tin mà sai: p={ps:.4f}  BCE={-np.log(ps):.3f}  MSE={(ps - y1) ** 2:.3f}  dBCE/dz={g_bce:.4f}  dMSE/dz={g_mse:.4f}")
R["q6"] = {"mse": mse, "bce": bce, "cce": cce, "p_wrong": ps, "bce_wrong": -np.log(ps), "mse_wrong": (ps - y1) ** 2,
           "g_bce": abs(g_bce), "g_mse": abs(g_mse), "ratio": g_bce / g_mse}
""")

md("""
## Câu 7. Batch, SGD, Mini-batch và tốc độ học
Cùng mạng 21-32-1, cùng khởi tạo, cùng 10.000 hồ sơ CDC, 5 epoch, SGD thuần (không quán tính).
""")
code("""
torch.set_num_threads(2)
Xs, ys = torch.tensor(cdc.X_tr[:10000]), torch.tensor(cdc.y_tr[:10000]).float()[:, None]
Xv, yv = torch.tensor(cdc.X_va), torch.tensor(cdc.y_va).float()[:, None]
def small():
    torch.manual_seed(0)
    return torch.nn.Sequential(torch.nn.Linear(21, 32), torch.nn.ReLU(), torch.nn.Linear(32, 1))
def val(m):
    with torch.no_grad(): return F.binary_cross_entropy_with_logits(m(Xv), yv).item()
def run(bs, lr, epochs=5):
    m = small(); opt = torch.optim.SGD(m.parameters(), lr=lr); curve = [val(m)]; steps = 0; t0 = time.perf_counter()
    gen = torch.Generator().manual_seed(1)
    for _ in range(epochs):
        for idx in torch.randperm(len(Xs), generator=gen).split(bs):
            opt.zero_grad(); F.binary_cross_entropy_with_logits(m(Xs[idx]), ys[idx]).backward(); opt.step(); steps += 1
        curve.append(val(m))
    return curve, steps, time.perf_counter() - t0
GD = {}
for name, bs in (("batch", len(Xs)), ("sgd", 1), ("mini", 64)):
    c, s, sec = run(bs, 0.05); GD[name] = c
    R.setdefault("q7", {})[name] = {"steps": s, "seconds": sec, "val": c[-1], "best": min(c)}
    print(f"{name:6s} B={bs:5d}  {s:6d} bước  {sec:5.1f}s  val sau mỗi epoch", np.round(c, 4))
LR = {}
for lr in (0.001, 0.05, 1.0, 20.0):
    c, *_ = run(64, lr); LR[lr] = c; print(f"lr={lr:<6}", np.round(c, 4))
    R["q7"][f"lr_{str(lr).replace('.', '_')}"] = c[-1]
""")

md("""
## Câu 8. Quá khớp, dropout, weight decay và dừng sớm
Cố ý lấy ít dữ liệu (1.500 hồ sơ) và mạng lớn (256-256) để quá khớp hiện rõ.
""")
code("""
Xf, yf = Xs[:1500], ys[:1500]
def fit(drop, wd, epochs=60):
    torch.manual_seed(0)
    m = torch.nn.Sequential(torch.nn.Linear(21, 256), torch.nn.ReLU(), torch.nn.Dropout(drop),
                            torch.nn.Linear(256, 256), torch.nn.ReLU(), torch.nn.Dropout(drop), torch.nn.Linear(256, 1))
    opt = torch.optim.AdamW(m.parameters(), lr=1e-3, weight_decay=wd); tr, va = [], []
    for _ in range(epochs):
        m.train()
        for idx in torch.randperm(1500).split(64):
            opt.zero_grad(); F.binary_cross_entropy_with_logits(m(Xf[idx]), yf[idx]).backward(); opt.step()
        m.eval()
        with torch.no_grad(): tr.append(F.binary_cross_entropy_with_logits(m(Xf), yf).item())
        va.append(val(m))
    return tr, va
OV = {"none": fit(0.0, 0.0), "reg": fit(0.5, 0.05)}
R["q8"] = {}
for k, (tr, va) in OV.items():
    e = int(np.argmin(va))
    R["q8"][k] = {"train_end": tr[-1], "val_end": va[-1], "val_best": va[e], "epoch_best": e + 1}
    print(f"{k:5s} train cuối {tr[-1]:.4f} | val cuối {va[-1]:.4f} | val tốt nhất {va[e]:.4f} ở epoch {e + 1}")
""")
code("""
# Hình cho câu 7 và 8
from tlf import plot_style as P
plt = P.plt
with plt.rc_context({"font.size": 10, "axes.titlesize": 10.5, "axes.labelsize": 10, "xtick.labelsize": 9.5, "ytick.labelsize": 9.5,
                     "legend.fontsize": 9, "lines.linewidth": 1.8}):
    fig, ax = plt.subplots(1, 3, figsize=(6.9, 2.45), layout="constrained")
    for k, lb, c in (("batch", "Batch", "gray"), ("sgd", "SGD (B = 1)", "orange"), ("mini", "Mini-batch 64", "blue")):
        ax[0].plot(GD[k], "o-", ms=3, color=P.C[c], label=lb)
    ax[0].set(title="(a) Cỡ lô, η = 0,05", xlabel="epoch", ylabel="BCE validation", yticks=[.3, .4, .5, .6, .7])
    for lr, c in zip(LR, ("gray", "blue", "green", "red")):
        ax[1].plot(LR[lr], "o-", ms=3, color=P.C[c], label=f"η = {P.vn(lr, 3 if lr < .01 else 2 if lr < 1 else 0)}")
    ax[1].set(title="(b) Tốc độ học, B = 64", xlabel="epoch", yscale="log")
    ax[1].minorticks_off(); ax[1].set_yticks([.4, .6, 1, 1.8])
    for k, lb, c in (("none", "không", "red"), ("reg", "có", "blue")):
        tr, va = OV[k]; e = range(1, len(tr) + 1)
        ax[2].plot(e, tr, "--", color=P.C[c], label=f"train, {lb}"); ax[2].plot(e, va, color=P.C[c], label=f"val, {lb}")
    e = int(np.argmin(OV["none"][1])); ax[2].plot(e + 1, OV["none"][1][e], "v", color="black", ms=6, label="dừng sớm")
    ax[2].set(title="(c) Dropout + L2", xlabel="epoch", ylim=(-.05, 1.9))
    for a in ax: a.yaxis.set_major_formatter(matplotlib.ticker.FuncFormatter(lambda v, _: f"{v:.1f}".replace(".", ",")))
    for a in ax: a.legend(handlelength=1.4, labelspacing=.2, loc="upper left" if a is not ax[0] else "best")
    fig.savefig(ROOT / "Report/TieuLuan Thi/figures/ex2_train.pdf")
    plt.close(fig)
from IPython.display import display
display(fig)
""")

md("""
## Câu 9. Ma trận nhầm lẫn và bẫy accuracy trên CDC
Nạp Pipeline XGBoost đã huấn luyện, chấm lại toàn bộ tập test, rồi đổi ngưỡng.
""")
code("""
import joblib
pipe = joblib.load(FINAL / "models/ch2/cdc_best.joblib")
p = pipe["model"].predict_proba(cdc.X_te)[:, 1]; yt = cdc.y_te
saved = np.load(FINAL / "models/ch2/pred_cdc.npz")["xgb_p"]
print("lệch xác suất so với lần huấn luyện:", float(np.abs(p - saved).max()))
def score(pred):
    (tn, fp), (fn, tp) = confusion_matrix(yt, pred)
    return {"tn": int(tn), "fp": int(fp), "fn": int(fn), "tp": int(tp), "acc": accuracy_score(yt, pred),
            "prec": precision_score(yt, pred, zero_division=0), "rec": recall_score(yt, pred), "f1": f1_score(yt, pred)}
thr = load_json("ch2_res_cdc_classic")["best"]["threshold"]
R["q9"] = {"dummy": score(np.zeros_like(yt)), "t50": score((p >= .5).astype(int)), "best": score((p >= thr).astype(int)),
           "t15": score((p >= .15).astype(int)), "auc": roc_auc_score(yt, p), "thr": thr, "n": len(yt), "pos": int(yt.sum())}
display(pd.DataFrame({k: R["q9"][k] for k in ("dummy", "t50", "best", "t15")}).T.round(4))
s = load_json("ch2_summary")["cdc"]["xgb"]
print("khớp báo cáo:", np.isclose(s["accuracy"], R["q9"]["best"]["acc"]), np.isclose(s["recall_pos"], R["q9"]["best"]["rec"]))
""")

md("""
## Câu 39. Mô hình học sâu của ứng dụng tiểu đường
Chấm lại MLP PyTorch của Tiểu luận 01 trên tập test 20.000 hồ sơ. Bộ 100.000 hồ sơ có dòng trùng và bài đó **không** bỏ trùng
trước khi chia, nên kiểm luôn mức ảnh hưởng.
""")
code("""
def proba(X):
    with torch.no_grad(): return torch.sigmoid(net(torch.as_tensor(X))).numpy().ravel()
yd, pd_ = DIAB["y_test"], proba(DIAB["X_test"]); pred = (pd_ >= .5).astype(int)
res = {"acc": accuracy_score(yd, pred), "prec": precision_score(yd, pred), "rec": recall_score(yd, pred), "f1": f1_score(yd, pred), "auc": roc_auc_score(yd, pd_)}
old = json.loads((TL01 / "outputs/metrics/ch2_mlp_torch.json").read_text(encoding="utf-8"))["diabetes"]
print({k: round(v, 4) for k, v in res.items()}); print("lưu lúc huấn luyện:", {k: round(old[k], 4) for k in ("acc", "precision", "recall", "f1", "auc")})
frame = dt.diabetes_frame(); print("dòng trùng khít trong 100.000:", int(frame.duplicated().sum()))
key = lambda a, y: pd.util.hash_pandas_object(a.assign(y=y), index=False)
seen = np.isin(key(DIAB["raw_test"], yd), key(DIAB["raw_train"], DIAB["y_train"]))
u = ~seen
print("hồ sơ test đã có trong train:", int(seen.sum()), "| F1 trên phần còn lại:", round(f1_score(yd[u], pred[u]), 4), "recall", round(recall_score(yd[u], pred[u]), 4))
mlp_np = load_json("ch2_summary")["cdc"]
R["q39"] = {**res, "n_dup": int(frame.duplicated().sum()), "seen": int(seen.sum()), "f1_unseen": f1_score(yd[u], pred[u]),
            "auc_unseen": roc_auc_score(yd[u], pd_[u]), "n_train": len(DIAB["y_train"]), "n_test": len(yd), "pos": float(frame.diabetes.mean())}
""")

md("""
## Câu 42. Lần theo một mẫu mới qua từng tầng (phần tính tại chỗ)
Mẫu tự nhập, kiểm tra trước là không có trong dữ liệu.
""")
code("""
SAMPLE = {"gender": "Female", "age": 67, "hypertension": 0, "heart_disease": 1, "smoking_history": "never", "bmi": 33.5,
          "HbA1c_level": 6.2, "blood_glucose_level": 145}
print("số dòng trùng mẫu trong dữ liệu:", int((frame[list(SAMPLE)] == pd.Series(SAMPLE)).all(axis=1).sum()))
row = pd.DataFrame([{k: SAMPLE[k] for k in dt.DIAB_NUM + dt.DIAB_BIN + dt.DIAB_CAT}])
pre, sc = DIAB["pre"], DIAB["pre"].named_transformers_["num"]
v = pre.transform(row).astype(np.float32)
print(pd.DataFrame({"thô": row[dt.DIAB_NUM].iloc[0].values, "trung bình train": sc.mean_, "độ lệch chuẩn": sc.scale_, "z": v[0, :4]}, index=dt.DIAB_NUM).round(4))
print("vectơ", v.shape, dict(zip(DIAB["feature_names"], v[0].round(3).tolist())))
with torch.no_grad():
    a1 = net.net[:3](torch.as_tensor(v)); a2 = net.net[3:6](a1); logit = net.net[6](a2).item()
prob = 1 / (1 + np.exp(-logit))
print(f"tầng 1: {int((a1 > 0).sum())}/128 nơ-ron bật | tầng 2: {int((a2 > 0).sum())}/64 | logit {logit:.4f} | sigmoid {prob:.4f}")
R["q42"] = {"mean": dict(zip(dt.DIAB_NUM, sc.mean_)), "sd": dict(zip(dt.DIAB_NUM, sc.scale_)), "z": dict(zip(dt.DIAB_NUM, v[0, :4].tolist())),
            "n_vec": v.shape[1], "on1": int((a1 > 0).sum()), "on2": int((a2 > 0).sum()), "logit": logit, "p": prob}
""")

md("""
## Câu 40 và 42. Khởi chạy web thật và gửi đúng mẫu đó
Bật `app/app.py` của Tiểu luận 01 ở cổng 8090, gửi `POST /api/diabetes` như trình duyệt, đo độ trễ, rồi tắt đúng tiến trình vừa mở.
""")
code("""
URL = "http://127.0.0.1:8090"
def post(payload):
    req = urllib.request.Request(URL + "/api/diabetes", json.dumps(payload).encode(), {"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=30) as r: return json.loads(r.read())
log = open(THI / "outputs/web8090.log", "w", encoding="utf-8")
t0 = time.perf_counter()
srv = subprocess.Popen([sys.executable, "app/app.py"], cwd=TL01, stdout=log, stderr=log)
try:
    while True:
        try: urllib.request.urlopen(URL, timeout=2).read(); break
        except OSError:
            assert srv.poll() is None and time.perf_counter() - t0 < 180, "web không lên, xem web8090.log"
            time.sleep(.5)
    boot = time.perf_counter() - t0
    out = post(SAMPLE); print(json.dumps(out, ensure_ascii=False, indent=1))
    ts = []
    for _ in range(50):
        t = time.perf_counter(); post(SAMPLE); ts.append((time.perf_counter() - t) * 1000)
    whatif = [(k, val_, post({**SAMPLE, k: val_})["p_mlp"]) for k, val_ in (("HbA1c_level", 5.8), ("HbA1c_level", 6.8), ("blood_glucose_level", 220))]
    try: post({k: v_ for k, v_ in SAMPLE.items() if k != "bmi"}); missing = 200
    except urllib.error.HTTPError as e: missing = e.code
    neg = post({**SAMPLE, "age": -5})["p_mlp"]
finally:
    srv.terminate(); srv.wait(20); log.close()
print("khởi động", round(boot, 1), "s | độ trễ HTTP trung vị", round(np.median(ts), 1), "ms, p95", round(np.percentile(ts, 95), 1), "ms")
print("thử đổi chỉ số:", whatif); print("thiếu BMI -> HTTP", missing, "| tuổi -5 -> vẫn trả p =", round(neg, 4))
assert abs(out["p_mlp"] - prob) < 1e-5, "web và phép tính tại chỗ phải trùng"
R["q42"] |= {"p_web": out["p_mlp"], "p_rf": out["p_rf"], "level": out["level"], "a58": whatif[0][2], "a68": whatif[1][2], "g220": whatif[2][2]}
R["q40"] = {"boot": boot, "med_ms": float(np.median(ts)), "p95_ms": float(np.percentile(ts, 95)), "missing_code": missing, "neg_age_p": neg}
""")

md("""
## Câu 10. Lệch tiền xử lý giữa huấn luyện và phục vụ
Hai lỗi triển khai hay gặp, đo trên chính MLP đó: quên chuẩn hóa, và nhập đường huyết theo mmol/L thay vì mg/dL.
""")
code("""
Xraw = DIAB["X_test"].copy(); Xraw[:, :4] = DIAB["raw_test"][dt.DIAB_NUM].to_numpy(np.float32)
noscale = (proba(Xraw) >= .5).astype(int)
mm = DIAB["raw_test"].assign(blood_glucose_level=DIAB["raw_test"].blood_glucose_level / 18)
unit = (proba(pre.transform(mm).astype(np.float32)) >= .5).astype(int)
out = {}
for k, pr_ in (("ok", pred), ("noscale", noscale), ("unit", unit)):
    out[k] = {"acc": accuracy_score(yd, pr_), "rec": recall_score(yd, pr_), "prec": precision_score(yd, pr_, zero_division=0), "alarm": float(pr_.mean())}
display(pd.DataFrame(out).T.round(4))
R["q10"] = out
""")
code("""
(THI / "outputs/metrics/ex2.json").write_text(json.dumps(R, ensure_ascii=False, indent=1, default=lambda o: o.item()), encoding="utf-8")
print("đã ghi outputs/metrics/ex2.json:", list(R))
""")

nb = new_notebook(cells=cells, metadata={"kernelspec": {"name": "python3", "display_name": "Python 3 (.venv)", "language": "python"}})
t0 = time.time()
try:
    NotebookClient(nb, timeout=280, kernel_name="python3", resources={"metadata": {"path": str(OUT.parent)}}).execute()
finally:
    nbformat.write(nb, OUT)
print(f"xong {time.time() - t0:.0f}s", sys.executable)
