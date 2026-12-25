"""Mục 7.6.2: đoán ngành của 30 mã VN30 từ đồ thị tương quan lợi suất ngày, kiểu leave-one-out.

    .venv/Scripts/python.exe "src/TieuLuan Thi/scripts/ch7_vn30.py"

Cạnh: mỗi mã nối với K mã có tương quan lợi suất cao nhất, rồi đối xứng hóa. Mỗi lượt giấu nhãn một mã,
học trên 29 mã còn lại. Siêu tham số đặt sẵn, không dò trên kết quả; quét K chỉ để xem độ nhạy.
Ghi outputs/metrics/ch7_vn30.json.
"""
import json
import os
import sys
import time
from pathlib import Path

os.environ["CUDA_VISIBLE_DEVICES"] = ""
SRC = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(SRC / "TieuLuan Final"))
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
import torch  # noqa: E402
import torch.nn.functional as F  # noqa: E402
from sklearn.metrics import f1_score  # noqa: E402
from tlf.ch5_data import RAW, VN30  # noqa: E402

torch.set_num_threads(2)
K, ALPHA, HIDDEN, EPOCHS, SEEDS = 4, 0.9, 16, 200, 5


def correlation():
    px = pd.read_csv(RAW / "vn30_prices.csv", parse_dates=["Date"])
    ret = px.pivot_table(index="Date", columns="Ticker", values="Close").sort_index().pct_change(fill_method=None)
    tick = [v[0] for v in VN30]
    return tick, ret[tick], ret[tick].corr(min_periods=250).to_numpy()


def knn_graph(rho, k):
    r = rho.copy()
    np.fill_diagonal(r, -np.inf)
    a = np.zeros_like(rho)
    for i in range(len(r)):
        a[i, np.argsort(-r[i])[:k]] = 1
    return np.maximum(a, a.T)


def norm_adj(a, loops=True):
    a = a + np.eye(len(a)) if loops else a
    d = a.sum(1) ** -0.5
    return d[:, None] * a * d[None]


def lp_loo(a, y, c):
    """Lan truyền nhãn dạng đóng (I - αS)^-1 Y, mỗi lượt xóa nhãn một nút."""
    n = len(y)
    inv = np.linalg.inv(np.eye(n) - ALPHA * norm_adj(a, loops=False))
    pred = np.empty(n, int)
    for i in range(n):
        Y = np.eye(c)[y]
        Y[i] = 0
        pred[i] = (inv @ Y)[i].argmax()
    return pred


def gcn_loo(adj, X, y, c, seed):
    """GCN hai lớp; n lượt leave-one-out chạy song song bằng chiều lô đầu tiên. adj = I cho ra MLP."""
    g = torch.Generator().manual_seed(seed)
    n, d = X.shape
    A, X, y = (torch.as_tensor(v, dtype=t) for v, t in ((adj, torch.float32), (X, torch.float32), (y, torch.long)))

    def glorot(a, b):
        lim = (6 / (a + b)) ** 0.5
        return ((torch.rand(n, a, b, generator=g) * 2 - 1) * lim).requires_grad_()

    W0, W1 = glorot(d, HIDDEN), glorot(HIDDEN, c)
    opt = torch.optim.Adam([W0, W1], lr=0.01, weight_decay=5e-4)
    mask = 1 - torch.eye(n)                              # lượt i không thấy nhãn nút i
    AX = A @ X
    for _ in range(EPOCHS):
        opt.zero_grad()
        h = F.relu(AX @ W0)
        h = h * (torch.rand(h.shape, generator=g) > 0.5) * 2
        z = A @ h @ W1
        ce = F.cross_entropy(z.reshape(-1, c), y.repeat(n), reduction="none").view(n, n)
        ((ce * mask).sum(1) / (n - 1)).sum().backward()
        opt.step()
    with torch.no_grad():
        z = A @ F.relu(AX @ W0) @ W1
    return z[torch.arange(n), torch.arange(n)].argmax(1).numpy()


def main():
    t0 = time.perf_counter()
    tick, ret, rho = correlation()
    names = sorted({v[2] for v in VN30})
    y = np.array([names.index(v[2]) for v in VN30])
    c, n = len(names), len(y)
    size = np.bincount(y, minlength=c)
    peer = size[y] > 1                                    # ngành chỉ có một mã thì giấu nhãn là không thể đoán đúng
    bank = y == names.index("Ngân hàng")
    X = (rho - rho.mean(0)) / rho.std(0)                  # đặc trưng nút: vector tương quan với 30 mã

    def score(p):
        return {"correct": int((p == y).sum()), "acc": float((p == y).mean()),
                "acc_peer": float((p == y)[peer].mean()), "nonbank_correct": int((p == y)[peer & ~bank].sum()),
                "f1_macro": float(f1_score(y, p, average="macro", zero_division=0))}

    def mean(rows):
        out = {k: float(np.mean([r[k] for r in rows])) for k in rows[0]}
        return out | {"acc_std": float(np.std([r["acc"] for r in rows]))}

    a = knn_graph(rho, K)
    maj = np.array([np.bincount(np.delete(y, i), minlength=c).argmax() for i in range(n)])
    lp = lp_loo(a, y, c)
    gcn = [gcn_loo(norm_adj(a), X, y, c, s) for s in range(SEEDS)]
    i, j = np.nonzero(np.triu(a))
    off = rho[np.triu_indices(n, 1)]
    same = (y[:, None] == y[None])[np.triu_indices(n, 1)]
    res = {
        "n": n, "classes": c, "banks": int(bank.sum()), "singletons": int((~peer).sum()), "with_peer": int(peer.sum()),
        "k": K, "edges": len(i), "homophily": float((y[i] == y[j]).mean()), "seeds": SEEDS,
        "sessions": int(len(ret)), "start": str(ret.index[0].date()), "end": str(ret.index[-1].date()),
        "rho_same": float(off[same].mean()), "rho_diff": float(off[~same].mean()),
        "random_homophily": float(same.mean()),
        "nonbank_peer": int((peer & ~bank).sum()),
        "majority": score(maj), "lp": score(lp), "gcn": mean([score(p) for p in gcn]),
        "mlp": mean([score(gcn_loo(np.eye(n), X, y, c, s)) for s in range(SEEDS)]),
        "k_scan": {str(k): score(lp_loo(knn_graph(rho, k), y, c))["correct"] for k in (2, 3, 4, 5, 6, 8)},
        "lp_wrong": ", ".join(tick[t] for t in np.nonzero((lp != y) & peer)[0]),
    }
    res["seconds"] = round(time.perf_counter() - t0, 1)
    out = SRC / "TieuLuan Thi" / "outputs" / "metrics" / "ch7_vn30.json"
    out.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False, indent=1))
    for t, p, q in zip(tick, lp, gcn[0]):
        print(t, "|", names[y[tick.index(t)]], "| LP:", names[p], "| GCN:", names[q])


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
