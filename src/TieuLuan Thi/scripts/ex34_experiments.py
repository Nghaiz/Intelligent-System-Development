"""Số liệu bổ sung cho sup3, ex3, sup4, ex4 của Tiểu luận Thi.

Mỗi hàm ghi một tệp outputs/metrics/<tên>.json; báo cáo đọc qua macro SL với tiền tố th_.
Chạy: python ex34_experiments.py [sup3 ex3 sup4 ex4]
"""
import json
import sys
import time
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve()
SRC = HERE.parents[2]
METRICS = HERE.parents[1] / "outputs" / "metrics"
METRICS.mkdir(parents=True, exist_ok=True)
for d in ("TieuLuan Final", "TieuLuan 01"):
    sys.path.insert(0, str(SRC / d))
import tlf.common  # noqa: E402,F401  đặt cache về ổ D
import torch  # noqa: E402
import torch.nn as nn  # noqa: E402
from sklearn.metrics import average_precision_score, f1_score, precision_recall_curve, roc_auc_score  # noqa: E402

torch.set_num_threads(4)
DEV = "cuda" if torch.cuda.is_available() else "cpu"
TL01 = SRC / "TieuLuan 01"


def save(name, obj):
    f = lambda o: o.item() if hasattr(o, "item") else str(o)  # noqa: E731
    (METRICS / f"{name}.json").write_text(json.dumps(obj, ensure_ascii=False, indent=1, default=f), encoding="utf-8")
    print("->", name, json.dumps(obj, ensure_ascii=False, default=f)[:1800], flush=True)


# ---------------------------------------------------------------- 1D CNN trên hồ sơ tiểu đường
def sup3():
    """Đảo ngẫu nhiên thứ tự 15 cột rồi huấn luyện lại: tính cục bộ của Conv1D có giá trị gì trên dữ liệu bảng?"""
    from sklearn.model_selection import train_test_split
    from tl.cnn_torch import CNN1D
    from tl.common import SEED, seed_all
    from tl.data_tabular import diabetes_frame, load_diabetes
    from tl.mlp_torch import fit, predict_raw
    d = load_diabetes()
    df = diabetes_frame()
    key = lambda f: f.astype(str).agg("|".join, axis=1)  # noqa: E731
    seen = set(key(d["raw_train"]))
    fresh = ~key(d["raw_test"]).isin(seen).to_numpy()
    y = d["y_test"]
    prob_of = lambda m, X: 1 / (1 + np.exp(-predict_raw(m, X).ravel()))  # noqa: E731
    saved = CNN1D(d["X_train"].shape[1]).to(DEV)
    saved.load_state_dict(torch.load(TL01 / "models/ch3/diabetes_cnn1d.pt", map_location=DEV, weights_only=True))
    p = prob_of(saved, d["X_test"])
    out = {"n": len(df), "n_dup": int(df.duplicated().sum()), "n_test": len(y), "n_test_seen": int((~fresh).sum()),
           "f1": f1_score(y, p >= .5), "f1_fresh": f1_score(y[fresh], p[fresh] >= .5), "auc": roc_auc_score(y, p)}
    runs = {"goc": [], "dao": []}
    Xa, Xv, ya, yv = train_test_split(d["X_train"], d["y_train"], test_size=0.1, random_state=SEED, stratify=d["y_train"])
    for s in (42, 43, 44):
        for kind in ("goc", "dao"):
            order = np.arange(Xa.shape[1]) if kind == "goc" else np.random.default_rng(s).permutation(Xa.shape[1])
            seed_all(s)
            m = CNN1D(Xa.shape[1])
            fit(m, Xa[:, order], ya, Xv[:, order], yv, "binary", epochs=40, batch=256)
            p = prob_of(m, d["X_test"][:, order])
            runs[kind].append({"f1": f1_score(y, p >= .5), "auc": roc_auc_score(y, p)})
            print(kind, s, runs[kind][-1], flush=True)
    for k, r in runs.items():
        for met in ("f1", "auc"):
            v = np.array([q[met] for q in r])
            out[f"{k}_{met}"], out[f"{k}_{met}_sd"] = v.mean(), v.std(ddof=1)
    save("sup3_cnn1d", out)


# ---------------------------------------------------------------- CNN: kích thước, đặc trưng theo độ sâu, suy luận
def ex3():
    from tlf import serve_ch3
    from tlf.ch3_data import labels
    from sklearn.linear_model import LogisticRegression
    out = {"layers": {}, "conv": {}}
    model, mean, std, _ = serve_ch3._load("eurosat", "custom")
    # bảng tầng: kích thước đầu ra và tham số đọc từ chính mô hình đã huấn luyện
    shapes, hooks = {}, []
    for i, m in enumerate(model.features):
        hooks.append(m.register_forward_hook(lambda mod, a, o, i=i: shapes.__setitem__(i, list(o.shape[1:]))))
    with torch.no_grad():
        model(torch.zeros(1, 3, 64, 64))
    for h in hooks:
        h.remove()
    for i, m in enumerate(model.features):
        n = sum(q.numel() for q in m.parameters())
        if n:
            out["layers"][f"c{i}"] = {"out": "x".join(map(str, shapes[i])), "params": n}
    out["layers"]["head"] = {"params": sum(q.numel() for q in model.head.parameters())}
    out["layers"]["total"] = {"params": sum(q.numel() for q in model.parameters())}
    # công thức kích thước và số tham số đối chiếu với nn.Conv2d
    for name, (k, s, p, n) in {"a": (3, 1, 1, 16), "b": (3, 1, 0, 16), "c": (5, 1, 2, 16), "d": (3, 2, 1, 16), "e": (3, 1, 1, 64)}.items():
        c = nn.Conv2d(3, n, k, s, p)
        side = c(torch.zeros(1, 3, 32, 32)).shape[-1]
        par = sum(q.numel() for q in c.parameters())
        assert side == (32 + 2 * p - k) // s + 1 and par == (k * k * 3 + 1) * n
        out["conv"][name] = {"side": side, "params": par, "mac": k * k * 3 * n * side * side}
    # dò tuyến tính: hồi quy softmax trên trung bình không gian của đặc trưng sau mỗi khối
    root = SRC / "TieuLuan Final/data/ch3/eurosat"
    data = {s: (np.load(root / f"x_{s}.npy", mmap_mode="r"), np.load(root / f"y_{s}.npy")) for s in ("train", "test")}
    net = model.to(DEV)
    cuts = [3, 7, 11]                       # chỉ số tầng Dropout đóng mỗi khối
    feats = {}
    with torch.no_grad():
        for s, (x, y) in data.items():
            parts = [[] for _ in range(4)]
            for i in range(0, len(x), 256):
                b = (torch.from_numpy(np.array(x[i:i + 256])).to(DEV).permute(0, 3, 1, 2).float() / 255 - mean.to(DEV)) / std.to(DEV)
                parts[0].append(b.mean((2, 3)).cpu())
                for j, l in enumerate(net.features):
                    b = l(b)
                    if j in cuts:
                        parts[cuts.index(j) + 1].append(b.mean((2, 3)).cpu())
            feats[s] = [torch.cat(q).numpy() for q in parts]
    model.to("cpu")
    for j in range(4):
        a, t = feats["train"][j], feats["test"][j]
        mu, sd = a.mean(0), a.std(0) + 1e-6
        clf = LogisticRegression(max_iter=2000).fit((a - mu) / sd, data["train"][1])
        out[f"probe{j}"] = {"dim": a.shape[1], "acc": clf.score((t - mu) / sd, data["test"][1])}
    # một ảnh đi qua đúng dịch vụ của Web App
    ex = "eurosat_1800_lop3.png"
    r = serve_ch3.predict("eurosat", {"example": ex, "model": "resnet18"})
    ms = sorted(serve_ch3.predict("eurosat", {"example": ex, "model": "resnet18"})["latency_ms"] for _ in range(10))[5]
    out["infer"] = {"file": ex, "true": labels("eurosat")[3], "ms": ms,
                    "top": {str(i): t for i, t in enumerate(r["top_k"][:3])}}
    save("ex3_cnn", out)


# ---------------------------------------------------------------- KKBox churn: xếp hạng, mốc không dùng thứ tự
def sup4():
    from sklearn.ensemble import HistGradientBoostingClassifier
    from sklearn.linear_model import LogisticRegression
    from tl.data_seq import churn_data
    d = churn_data()
    y = d["y_test"]
    flat = lambda X: X.reshape(len(X), -1)  # noqa: E731
    t0 = time.perf_counter()
    lr = LogisticRegression(max_iter=1000).fit(d["X_train"].mean(1), d["y_train"])
    gb = HistGradientBoostingClassifier(random_state=42, early_stopping=True).fit(flat(d["X_train"]), d["y_train"])
    print("mốc", round(time.perf_counter() - t0, 1), "giây")
    prob = {"lr_mean": (lr.predict_proba(d["X_val"].mean(1))[:, 1], lr.predict_proba(d["X_test"].mean(1))[:, 1]),
            "hgb_flat": (gb.predict_proba(flat(d["X_val"]))[:, 1], gb.predict_proba(flat(d["X_test"]))[:, 1])}
    tl = json.loads((TL01 / "outputs/metrics/ch4_torch.json").read_text(encoding="utf-8"))
    tl = {k.split("/")[1]: v for k, v in tl.items() if k.startswith("churn/")}
    for c in ("rnn", "lstm", "gru", "bilstm"):
        prob[c] = (None, np.load(TL01 / f"outputs/metrics/ch4_churn_prob_torch_{c}.npy").ravel())
    rng = np.random.default_rng(42)
    boot = [rng.integers(0, len(y), len(y)) for _ in range(300)]
    k = len(y) // 10
    out = {"n_test": len(y), "n_pos": int(y.sum()), "base": y.mean(), "acc_major": 1 - y.mean(), "k": k, "m": {}}
    for name, (pv, p) in prob.items():
        if pv is None:
            thr = tl[name]["threshold"]
        else:
            pr, rc, th = precision_recall_curve(d["y_val"], pv)
            thr = th[np.argmax(2 * pr * rc / np.maximum(pr + rc, 1e-12))]
        hat = p >= thr
        top = np.argsort(-p)[:k]
        aucs = [roc_auc_score(y[b], p[b]) for b in boot]
        tp = int((hat & (y == 1)).sum())
        out["m"][name] = {"auc": roc_auc_score(y, p), "lo": np.percentile(aucs, 2.5), "hi": np.percentile(aucs, 97.5),
                          "ap": average_precision_score(y, p), "acc": (hat == y).mean(), "thr": thr,
                          "precision": tp / hat.sum(), "recall": tp / y.sum(), "f1": f1_score(y, hat),
                          "hit10": y[top].mean(), "lift10": y[top].mean() / y.mean(), "rec10": y[top].sum() / y.sum()}
        if name in tl:
            assert abs(out["m"][name]["f1"] - tl[name]["f1"]) < 2e-3, (name, out["m"][name]["f1"], tl[name]["f1"])
    d_auc = [roc_auc_score(y[b], prob["gru"][1][b]) - roc_auc_score(y[b], prob["hgb_flat"][1][b]) for b in boot]
    out["gru_minus_hgb"] = {"mean": np.mean(d_auc), "lo": np.percentile(d_auc, 2.5), "hi": np.percentile(d_auc, 97.5)}
    save("sup4_churn", out)


# ---------------------------------------------------------------- RNN/LSTM: ví dụ tính tay, gradient, bài nhớ xa
def lstm_forget_bias(rnn, value):
    """PyTorch xếp cổng theo thứ tự i, f, c, o và cộng hai bias, nên đặt một nửa cho mỗi bên."""
    h = rnn.hidden_size
    with torch.no_grad():
        for b in (rnn.bias_ih_l0, rnn.bias_hh_l0):
            b[h:2 * h] = value / 2


def grad_by_lag(kind, gain, T=100, h=32, seed=0):
    """Chuẩn phổ của dh_T/dh_{T-k} (RNN) hoặc dc_T/dc_{T-k} (LSTM), nhập nhiễu nhỏ."""
    torch.manual_seed(seed)
    dt = torch.float64
    x = 0.1 * torch.randn(T, 1, 4, dtype=dt)
    if kind == "rnn":
        cell = nn.RNNCell(4, h).double()
        nn.init.orthogonal_(cell.weight_hh, gain)
        nn.init.zeros_(cell.bias_ih), nn.init.zeros_(cell.bias_hh)
        with torch.no_grad():
            cell.weight_ih.mul_(0.1)
        s, J, norms = torch.zeros(1, h, dtype=dt), torch.eye(h, dtype=dt), []
        states = []
        for t in range(T):
            s = cell(x[t], s)
            states.append(s.detach()[0])
        for t in range(T - 1, -1, -1):
            J = J @ (torch.diag(1 - states[t] ** 2) @ cell.weight_hh.detach())
            norms.append(torch.linalg.matrix_norm(J, 2).item())
        return norms
    cell = nn.LSTMCell(4, h).double()
    with torch.no_grad():
        for b in (cell.bias_ih, cell.bias_hh):
            b.zero_()
            b[h:2 * h] = gain / 2
    hs, cs, jac = torch.zeros(1, h, dtype=dt), torch.zeros(1, h, dtype=dt), []
    for t in range(T):
        f = lambda c: cell(x[t], (hs, c))[1][0]  # noqa: E731
        jac.append(torch.autograd.functional.jacobian(f, cs)[:, 0].detach())
        hs, cs = (v.detach() for v in cell(x[t], (hs, cs)))
    J, norms = torch.eye(h, dtype=dt), []
    for t in range(T - 1, -1, -1):
        J = J @ jac[t]
        norms.append(torch.linalg.matrix_norm(J, 2).item())
    return norms


class Memory(nn.Module):
    def __init__(self, kind, h=32):
        super().__init__()
        self.rnn = (nn.RNN if kind == "rnn" else nn.LSTM)(1, h, batch_first=True)
        if kind == "lstm":
            lstm_forget_bias(self.rnn, 2.0)
        self.out = nn.Linear(h, 1)

    def forward(self, x):
        return self.out(self.rnn(x)[0][:, -1]).squeeze(1)


def memory_task(kind, T, seed, steps=800, batch=256):
    """Dấu của phần tử đầu tiên là nhãn, các bước sau chỉ là nhiễu: mạng phải nhớ qua T-1 bước."""
    torch.manual_seed(seed)
    m = Memory(kind).to(DEV)
    opt = torch.optim.Adam(m.parameters(), 2e-3)

    def draw(n):
        y = torch.randint(0, 2, (n,), device=DEV).float()
        x = 0.5 * torch.randn(n, T, 1, device=DEV)
        x[:, 0, 0] = 2 * y - 1
        return x, y
    for _ in range(steps):
        x, y = draw(batch)
        opt.zero_grad()
        nn.functional.binary_cross_entropy_with_logits(m(x), y).backward()
        nn.utils.clip_grad_norm_(m.parameters(), 1.0)
        opt.step()
    m.eval()
    with torch.no_grad():
        x, y = draw(4000)
        return ((m(x) > 0) == (y > 0.5)).float().mean().item()


def lstm_one_step():
    """Một ô LSTM một chiều với số tròn, tính tay rồi đối chiếu nn.LSTMCell."""
    sig = lambda v: 1 / (1 + np.exp(-v))  # noqa: E731
    x, h0, c0 = 1.0, 0.5, 0.8
    w = {"i": (0.5, 0.4, 0.0), "f": (0.6, 0.2, 1.0), "g": (0.9, -0.4, 0.0), "o": (0.7, 0.6, 0.0)}
    z = {k: a * x + b * h0 + c for k, (a, b, c) in w.items()}
    i, f, o, g = sig(z["i"]), sig(z["f"]), sig(z["o"]), np.tanh(z["g"])
    c = f * c0 + i * g
    h = o * np.tanh(c)
    cell = nn.LSTMCell(1, 1).double()
    with torch.no_grad():
        for j, k in enumerate("ifgo"):
            cell.weight_ih[j, 0], cell.weight_hh[j, 0], cell.bias_ih[j], cell.bias_hh[j] = *w[k][:2], w[k][2], 0.0
        ht, ct = cell(*(lambda a, b, d: (a, (b, d)))(*(torch.tensor([[v]], dtype=torch.float64) for v in (x, h0, c0))))
    err = max(abs(ht.item() - h), abs(ct.item() - c))
    return {"zf": z["f"], "zi": z["i"], "zg": z["g"], "zo": z["o"], "f": f, "i": i, "g": g, "o": o, "c": c, "h": h, "err": err}


def ex4():
    out = {"lstm": lstm_one_step(), "p09": 0.9 ** 50, "p11": 1.1 ** 50}
    h1 = np.tanh(0.5 * 1.0)
    h2 = np.tanh(0.5 * 0.5 + 0.8 * h1)
    out["rnn"] = {"h1": h1, "h2": h2, "h3": np.tanh(0.5 * -1.0 + 0.8 * h2)}
    out["curve"] = {"rnn_09": grad_by_lag("rnn", 0.9), "rnn_11": grad_by_lag("rnn", 1.1), "lstm_f0": grad_by_lag("lstm", 0.0),
                    "lstm_f4": grad_by_lag("lstm", 4.0)}
    out["at50"] = {k: v[49] for k, v in out["curve"].items()}
    out["mem"] = {k: {} for k in ("rnn", "lstm")}
    for kind in out["mem"]:
        for T in (10, 25, 50, 100):
            v = [memory_task(kind, T, s) for s in range(3)]
            out["mem"][kind][f"T{T}"] = {"mean": np.mean(v), "min": min(v), "max": max(v)}
            print(kind, T, v, flush=True)
    for c in ("rnn", "lstm"):
        r = (nn.RNN if c == "rnn" else nn.LSTM)(8, 32)
        out[f"params_{c}"] = sum(q.numel() for q in r.parameters())
    save("ex4_rnn", out)


if __name__ == "__main__":
    for job in sys.argv[1:] or ["sup3", "ex3", "sup4", "ex4"]:
        t = time.perf_counter()
        globals()[job]()
        print(f"[{job}] {time.perf_counter() - t:.0f} giây", flush=True)
