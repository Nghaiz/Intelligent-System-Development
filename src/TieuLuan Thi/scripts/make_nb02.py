"""Soạn và chạy notebooks/02_cnn_rnn_q11_q18.ipynb (kernel là đúng Python đang chạy script này)."""
import json
import sys
import tempfile
from pathlib import Path

import nbformat as nbf
from jupyter_client.kernelspec import KernelSpecManager
from nbclient import NotebookClient

OUT = Path(__file__).resolve().parents[1] / "notebooks" / "02_cnn_rnn_q11_q18.ipynb"
md, code = nbf.v4.new_markdown_cell, nbf.v4.new_code_cell
cells = [
    md("# CNN và RNN: kiểm chứng câu 11 đến 18\n\nTính tay rồi đối chiếu PyTorch, sau đó nạp lại các mô hình đã huấn luyện ở "
       "`src/TieuLuan Final` để đo trên tập test."),
    code('''import json, sys
from pathlib import Path
ROOT = next(p for p in [Path.cwd(), *Path.cwd().parents] if (p / "src" / "TieuLuan Final").exists())
sys.path[:0] = [str(ROOT / "src/TieuLuan Final"), str(ROOT / "src/TieuLuan Thi/scripts")]
import tlf.common
import matplotlib.pyplot as plt
import numpy as np, torch, torch.nn as nn, torch.nn.functional as F
%matplotlib inline
torch.set_num_threads(4)
METRICS = ROOT / "src/TieuLuan Final/outputs/metrics"
print(sys.executable, "| torch", torch.__version__)'''),
    md("## Câu 12. Tích chập tính tay và `torch.nn.functional.conv2d`"),
    code('''def conv2d_tay(x, k, s=1, p=0):
    x = np.pad(x, p)
    n = k.shape[0]
    h, w = (x.shape[0] - n) // s + 1, (x.shape[1] - n) // s + 1
    return np.array([[(x[i*s:i*s+n, j*s:j*s+n] * k).sum() for j in range(w)] for i in range(h)])

anh = np.array([[1,2,0,1,3],[0,1,3,2,1],[2,3,1,0,2],[1,0,2,3,1],[3,1,0,1,2]], float)   # ví dụ của hình tích chập, Chương 3
sobel = np.array([[-1,0,1],[-2,0,2],[-1,0,1]], float)
print(conv2d_tay(anh, sobel))
for s, p in [(1,0),(1,1),(2,0),(2,1)]:
    t = F.conv2d(torch.tensor(anh)[None,None], torch.tensor(sobel)[None,None], stride=s, padding=p)[0,0].numpy()
    a = conv2d_tay(anh, sobel, s, p)
    assert np.allclose(a, t)
    print(f"stride {s}, padding {p}: {a.shape}, lệch lớn nhất {abs(a-t).max():.1e}")'''),
    md("## Câu 12. Kích thước đầu ra và số tham số\n\n`(D + 2p - k)//s + 1` và `(k²·C_vào + 1)·C_ra`, ảnh 32×32×3."),
    code('''print(" k  s  p   N | đầu ra | tham số")
for k, s, p, n in [(3,1,1,16),(3,1,0,16),(5,1,2,16),(3,2,1,16),(3,1,1,64)]:
    c = nn.Conv2d(3, n, k, s, p)
    d, q = (32 + 2*p - k)//s + 1, (k*k*3 + 1)*n
    assert c(torch.zeros(1,3,32,32)).shape[1:] == (n, d, d) and sum(w.numel() for w in c.parameters()) == q
    print(f"{k:2d} {s:2d} {p:2d} {n:3d} | {d}×{d}×{n} | {q}")'''),
    md("## Câu 11. Các tầng của CNN cơ bản đã huấn luyện trên EuroSAT"),
    code('''from tlf import serve_ch3
from tlf.ch3_data import labels
cnn, mean, std, _ = serve_ch3._load("eurosat", "custom")
x = torch.zeros(1, 3, 64, 64)
with torch.no_grad():
    for i, l in enumerate(cnn.features):
        x = l(x)
        print(f"{i:2d} {('Conv-BN-ReLU' if isinstance(l, nn.Sequential) else type(l).__name__):13s} {str(tuple(x.shape[1:])):15s} {sum(q.numel() for q in l.parameters()):7d}")
print("Phân loại:", sum(q.numel() for q in cnn.head.parameters()), "| cả mạng:", sum(q.numel() for q in cnn.parameters()))'''),
    md("## Câu 13. Bản đồ đặc trưng theo độ sâu\n\nBốn kênh có phương sai lớn nhất ở tầng tích chập 1, 4 và 6."),
    code('''from PIL import Image
img = np.asarray(Image.open(ROOT / "src/TieuLuan Final/models/ch3/examples/eurosat_1800_lop3.png").convert("RGB"))
x = (torch.from_numpy(img.copy()).permute(2,0,1)[None].float()/255 - mean)/std
fig, ax = plt.subplots(3, 5, figsize=(9, 5.4))
r = 0
with torch.no_grad():
    for i, l in enumerate(cnn.features):
        x = l(x)
        if i in (0, 5, 9):
            a = x[0].numpy(); top = np.argsort(-a.var((1,2)))[:4]
            ax[r,0].imshow(img); ax[r,0].set_title(f"{a.shape[0]} kênh, {a.shape[1]}×{a.shape[2]}", fontsize=9)
            for c, k in enumerate(top): ax[r,c+1].imshow(a[k]); ax[r,c+1].set_title(f"kênh {k}", fontsize=9)
            r += 1
for a in ax.flat: a.axis("off")
plt.tight_layout(); plt.show()'''),
    md("## Câu 14. Suy luận một ảnh qua dịch vụ của Web App, rồi đánh giá lại trên test\n\nChỉ lấy 1.000 ảnh test ngẫu nhiên cho nhanh. "
       "Số trong báo cáo đo trên toàn bộ test."),
    code('''kq = serve_ch3.predict("eurosat", {"example": "eurosat_1800_lop3.png", "model": "resnet18"})
for t in kq["top_k"]: print(f"{t['label']:15s} {t['prob']:.6f}")

DEV = "cuda" if torch.cuda.is_available() else "cpu"
ref = json.loads((METRICS / "ch3_summary.json").read_text(encoding="utf-8"))
for ds in ("eurosat", "svhn"):
    X = np.load(ROOT / f"src/TieuLuan Final/data/ch3/{ds}/x_test.npy", mmap_mode="r"); Y = np.load(ROOT / f"src/TieuLuan Final/data/ch3/{ds}/y_test.npy")
    idx = np.sort(np.random.default_rng(0).choice(len(Y), 1000, replace=False))
    for arch in ("custom", "resnet18"):
        m, mu, sd, _ = serve_ch3._load(ds, arch); m.to(DEV).eval()
        with torch.no_grad():
            p = torch.cat([m(((torch.from_numpy(X[b]).permute(0,3,1,2).float()/255 - mu)/sd).to(DEV)).argmax(1).cpu() for b in np.array_split(idx, 8)]).numpy()
        m.to("cpu"); a = (p == Y[idx]).mean(); full = ref[ds][arch]["acc"]
        print(f"{ds:8s} {arch:9s} 1.000 ảnh: {a:.4f} ± {1.96*np.sqrt(a*(1-a)/1000):.4f} | báo cáo, đủ {len(Y)} ảnh: {full:.4f}")'''),
    md("## Câu 15. RNN một chiều, tính từng bước"),
    code('''h = 0.0; hs = []
for x_t in (1.0, 0.5, -1.0):
    h = np.tanh(0.5*x_t + 0.8*h); hs.append(h)
cell = nn.RNN(1, 1, bias=False, batch_first=True).double()
with torch.no_grad(): cell.weight_ih_l0.fill_(0.5); cell.weight_hh_l0.fill_(0.8)
t = cell(torch.tensor([[[1.0],[0.5],[-1.0]]], dtype=torch.float64))[0].detach().numpy().ravel()
print("tay  :", np.round(hs, 4)); print("torch:", np.round(t, 4)); assert np.allclose(hs, t)
for c in (nn.RNN, nn.LSTM): print(c.__name__, "8 đặc trưng, 32 đơn vị:", sum(q.numel() for q in c(8, 32).parameters()), "tham số")'''),
    md("## Câu 17. Một bước LSTM tính tay và `torch.nn.LSTMCell`"),
    code('''sig = lambda z: 1/(1 + np.exp(-z))
x_t, h0, c0 = 1.0, 0.5, 0.8
W = {"i": (0.5, 0.4, 0.0), "f": (0.6, 0.2, 1.0), "g": (0.9, -0.4, 0.0), "o": (0.7, 0.6, 0.0)}   # (w_x, w_h, bias), thứ tự cổng của PyTorch
z = {k: a*x_t + b*h0 + c for k, (a, b, c) in W.items()}
f, i, g, o = sig(z["f"]), sig(z["i"]), np.tanh(z["g"]), sig(z["o"])
c1 = f*c0 + i*g; h1 = o*np.tanh(c1)
print(f"f={f:.4f} i={i:.4f} c~={g:.4f} o={o:.4f} | giữ {f*c0:.4f} + ghi {i*g:.4f} -> c={c1:.4f}, h={h1:.4f}")
lstm = nn.LSTMCell(1, 1).double()
with torch.no_grad():
    for j, k in enumerate("ifgo"):
        lstm.weight_ih[j,0], lstm.weight_hh[j,0], lstm.bias_ih[j], lstm.bias_hh[j] = W[k][0], W[k][1], W[k][2], 0.0
    T = lambda v: torch.tensor([[v]], dtype=torch.float64)
    ht, ct = lstm(T(x_t), (T(h0), T(c0)))
print("LSTMCell: c=%.4f, h=%.4f" % (ct.item(), ht.item())); assert abs(ht.item()-h1) < 1e-12 and abs(ct.item()-c1) < 1e-12'''),
    md("## Câu 16. Tiêu biến và bùng nổ gradient\n\nBên trái là chuẩn Jacobi theo độ trễ. Dưới hình là bài nhớ dấu của phần tử đầu tiên, một hạt giống; "
       "báo cáo dùng ba hạt giống và thêm chuỗi 100 bước."),
    code('''from ex34_experiments import grad_by_lag, memory_task
fig, ax = plt.subplots(figsize=(6.5, 3.2))
for kind, gain, lab in [("rnn",1.1,"RNN, hệ số 1,1"),("rnn",0.9,"RNN, hệ số 0,9"),("lstm",0.0,"LSTM, bias quên 0"),("lstm",4.0,"LSTM, bias quên 4")]:
    g = grad_by_lag(kind, gain); ax.semilogy(range(1, 101), g, label=lab); print(f"{lab:20s} sau 10 bước {g[9]:.2e}, sau 50 bước {g[49]:.2e}")
ax.set_ylim(1e-12, 1e4); ax.set_xlabel("độ trễ k"); ax.set_ylabel("chuẩn Jacobi"); ax.legend(fontsize=8); plt.show()
print("0,9^50 =", 0.9**50, "| 1,1^50 =", 1.1**50)
for T in (10, 50):
    print(f"T={T}: RNN {memory_task('rnn', T, 0):.3f}, LSTM {memory_task('lstm', T, 0):.3f}")'''),
    md("## Câu 16. Cắt gradient theo chuẩn\n\n`tlf/ch4_torch.py` gọi `clip_grad_norm_` với `CLIP_NORM`."),
    code('''from tlf.ch4_torch import CLIP_NORM
print("CLIP_NORM =", CLIP_NORM)
for g in ([3.0, 4.0], [0.3, 0.4]):
    q = nn.Parameter(torch.zeros(2)); q.grad = torch.tensor(g)
    n = nn.utils.clip_grad_norm_([q], CLIP_NORM)
    print(f"g={g}, chuẩn {n.item():.2f} -> {np.round(q.grad.numpy(), 4)}")'''),
    md("## Câu 18. Dự báo FPT bằng mô hình đã lưu, so với \"mai bằng hôm nay\""),
    code('''from tlf import serve_ch4
from tlf.ch4_data import Prepared
from tlf.ch4_torch import Windows, predict_scaled
S = json.loads((METRICS / "ch4_summary.json").read_text(encoding="utf-8"))
rmse = lambda a, b: float(np.sqrt(((a - b)**2).mean()))
for series in ("FPT", "weather"):
    P = Prepared(series); ts = P.last_index("test"); y = P.truth(ts)[:, 0]
    print(f"{series}: {len(ts)} cửa sổ test | persistence RMSE {rmse(P.persistence(ts)[:, 0], y):.4f} (báo cáo {S[series]['rmse_pers']:.4f})")
    for arch in ("rnn", "lstm", "gru", "bilstm"):
        m, _ = serve_ch4._load(series, arch)
        p = P.to_level(predict_scaled(m, Windows(P, "cpu"), ts), ts)[:, 0]
        print(f"   {arch:6s} RMSE {rmse(p, y):.4f}")
    print(f"   báo cáo chọn {S[series]['best']}, RMSE {S[series]['rmse']:.4f}")'''),
]


def main():
    nb = nbf.v4.new_notebook(cells=cells, metadata={"kernelspec": {"name": "python3", "display_name": "Python 3 (ipykernel)", "language": "python"},
                                                    "language_info": {"name": "python"}})
    with tempfile.TemporaryDirectory(dir="D:/DevCache/tmp") as d:        # kernelspec tạm trỏ về đúng .venv của repo
        spec = Path(d) / "python3"
        spec.mkdir()
        (spec / "kernel.json").write_text(json.dumps({"argv": [sys.executable, "-m", "ipykernel_launcher", "-f", "{connection_file}"],
                                                      "display_name": "Python 3 (ipykernel)", "language": "python"}))
        client = NotebookClient(nb, timeout=280, kernel_name="python3", resources={"metadata": {"path": str(OUT.parent)}})
        client.create_kernel_manager()
        client.km.kernel_spec_manager = KernelSpecManager(kernel_dirs=[d], ensure_native_kernel=False)
        client.execute()
    nbf.write(nb, OUT)
    for c in nb.cells:
        for o in c.get("outputs", []):
            print(o.get("text", f"[{o.output_type}]").strip() if o.output_type == "stream" else f"[{o.output_type}]")


if __name__ == "__main__":
    main()
