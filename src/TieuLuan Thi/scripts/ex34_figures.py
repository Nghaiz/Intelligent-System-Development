"""Vẽ hình và sinh bảng cho sup3, ex3, sup4, ex4 (PDF vector, rộng bằng vùng chữ)."""
import json
import shutil
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve()
SRC, REP = HERE.parents[2], HERE.parents[3] / "Report"
OUT = REP / "TieuLuan Thi"
sys.path.insert(0, str(SRC / "TieuLuan Final"))
from tlf.plot_style import C, plt  # noqa: E402
from tlf.texfmt import num  # noqa: E402

plt.rcParams.update({"font.size": 10.5, "axes.titlesize": 11, "axes.labelsize": 10.5, "xtick.labelsize": 10,
                     "ytick.labelsize": 10, "legend.fontsize": 9.5, "lines.linewidth": 1.8})
load = lambda n: json.loads((HERE.parents[1] / "outputs/metrics" / f"{n}.json").read_text(encoding="utf-8"))  # noqa: E731


def save(fig, name):
    fig.savefig(OUT / "figures" / f"{name}.pdf")
    plt.close(fig)
    print("->", name)


def feature_maps():
    """Bản đồ đặc trưng thật của CNN cơ bản trên một ảnh EuroSAT, bốn kênh có phương sai lớn nhất mỗi khối."""
    import torch
    from PIL import Image
    from tlf import serve_ch3
    model, mean, std, _ = serve_ch3._load("eurosat", "custom")
    img = np.asarray(Image.open(SRC / "TieuLuan Final/models/ch3/examples/eurosat_1800_lop3.png").convert("RGB"))
    x = (torch.from_numpy(img.copy()).permute(2, 0, 1)[None].float() / 255 - mean) / std
    rows = []
    with torch.no_grad():
        for j, l in enumerate(model.features):
            x = l(x)
            if j in (0, 5, 9):                  # Conv-BN-ReLU: tầng 1, tầng 4, tầng 6
                a = x[0].numpy()
                rows.append(a[np.argsort(-a.var((1, 2)))[:4]])
    fig = plt.figure(figsize=(6.4, 3.1))
    gs = fig.add_gridspec(3, 6, width_ratios=[1.9, 0.85, 1, 1, 1, 1], wspace=0.06, hspace=0.08)
    ax = fig.add_subplot(gs[:, 0])
    ax.imshow(img, interpolation="nearest"), ax.set_title("Ảnh vào 64×64")
    ax.set_xlabel("Đường cao tốc"), ax.set_xticks([]), ax.set_yticks([])
    for r, (maps, lab) in enumerate(zip(rows, ("Tầng 1\n64×64", "Tầng 4\n32×32", "Tầng 6\n16×16"))):
        for c, m in enumerate(maps):
            ax = fig.add_subplot(gs[r, c + 2])
            ax.imshow(m, cmap="viridis", interpolation="nearest"), ax.set_xticks([]), ax.set_yticks([])
            if c == 0:
                ax.set_ylabel(lab, rotation=0, ha="right", va="center", labelpad=5)
    save(fig, "ex3_feature_maps")


def gradients():
    d = load("ex4_rnn")
    fig, (a, b) = plt.subplots(1, 2, figsize=(6.4, 2.75))
    k = np.arange(1, 101)
    for key, lab, col, st in (("rnn_11", "RNN, hệ số 1,1", C["red"], "-"), ("rnn_09", "RNN, hệ số 0,9", C["blue"], "-"),
                              ("lstm_f0", "LSTM, bias quên 0", C["orange"], "--"), ("lstm_f4", "LSTM, bias quên 4", C["green"], "--")):
        a.semilogy(k, np.maximum(d["curve"][key], 1e-30), st, color=col, label=lab)
    a.set_ylim(1e-12, 1e5), a.set_xlabel("Độ trễ $k$ (bước)"), a.set_ylabel("Chuẩn Jacobi")
    a.set_title("Gradient theo độ trễ"), a.legend(loc="lower right", fontsize=8, handlelength=1.2, labelspacing=0.25)
    T = [10, 25, 50, 100]
    for key, lab, col, mk, dx in (("rnn", "RNN", C["blue"], "o", 0.97), ("lstm", "LSTM", C["green"], "s", 1.03)):
        m = [d["mem"][key][f"T{t}"] for t in T]
        mean = np.array([q["mean"] for q in m]) * 100
        lo, hi = (np.array([q[s] for q in m]) * 100 for s in ("min", "max"))
        b.errorbar(np.array(T) * dx, mean, yerr=[mean - lo, hi - mean], color=col, marker=mk, capsize=3, label=lab)
    b.axhline(50, color=C["gray"], ls=":", lw=1.2)
    b.set_xscale("log"), b.set_xticks(T, [str(t) for t in T]), b.minorticks_off(), b.set_ylim(45, 104)
    b.set_xlabel("Độ dài chuỗi $T$"), b.set_ylabel("Độ đúng (%)"), b.set_title("Nhớ phần tử đầu chuỗi"), b.legend(loc=(0.02, 0.1))
    fig.tight_layout(w_pad=1.6)
    save(fig, "ex4_gradient")


def tables():
    m = load("sup4_churn")["m"]
    rows = [("lr_mean", "LogReg, trung bình 31 ngày"), ("hgb_flat", "HistGB, 248 cột duỗi thẳng"), ("rnn", "RNN"), ("lstm", "LSTM"),
            ("gru", "GRU"), ("bilstm", "BiLSTM")]
    cols = ("auc", "ap", "precision", "recall", "f1", "lift10")
    best = {c: max(m[r][c] for r, _ in rows) for c in cols}
    t = [r"\begin{tabular}{lrrrrrrr}", r"\toprule",
         r"Mô hình & AUC & KTC 95\,\% & AP & Precision & Recall & F1 & Lift@10\,\% \\", r"\midrule"]
    for r, lab in rows:
        f = {c: num(m[r][c], 2 if c == "lift10" else 3) for c in cols}
        f = {c: rf"\textbf{{{v}}}" if m[r][c] == best[c] else v for c, v in f.items()}
        t.append(f"{lab} & {f['auc']} & [{num(m[r]['lo'], 3)}; {num(m[r]['hi'], 3)}] & " + " & ".join(f[c] for c in cols[1:]) + r" \\")
        if r == "hgb_flat":
            t.append(r"\midrule")
    t += [r"\bottomrule", r"\end{tabular}"]
    (OUT / "generated/sup4_churn.tex").write_text("\n".join(t) + "\n", encoding="utf-8", newline="\n")
    print("\n".join(t))


def churn():
    """Quỹ đạo trung bình theo ngày của hai nhóm, đường lợi ích tích lũy và bốn ma trận nhầm lẫn."""
    t1 = SRC / "TieuLuan 01"
    z = np.load(t1 / "data/seq/kkbox_seq.npz")
    X, y, te = z["X"], z["y"], z["idx_test"]
    fig, (a, b) = plt.subplots(1, 2, figsize=(6.4, 2.6))
    day = np.arange(1, X.shape[1] + 1)
    for v, lab, col in ((0, "Ở lại", C["blue"]), (1, "Rời bỏ", C["orange"])):
        s = X[y == v][:, :, 7]                          # cờ có hoạt động trong ngày
        m, e = 100 * s.mean(0), 196 * s.std(0) / np.sqrt(len(s))
        a.plot(day, m, color=col, label=lab), a.fill_between(day, m - e, m + e, color=col, alpha=0.25, lw=0)
    a.set_xlabel("Ngày trong tháng 3/2017"), a.set_ylabel("Người có nghe nhạc (%)"), a.set_title("Quỹ đạo hoạt động"), a.legend()
    yt = y[te]
    x = 100 * np.arange(1, len(yt) + 1) / len(yt)
    for c, lab, col in (("gru", "GRU", C["green"]), ("rnn", "RNN", C["purple"])):
        p = np.load(t1 / f"outputs/metrics/ch4_churn_prob_torch_{c}.npy").ravel()
        b.plot(x, 100 * np.cumsum(yt[np.argsort(-p)]) / yt.sum(), color=col, label=lab)
    b.plot([0, 100], [0, 100], ":", color=C["gray"], label="Chọn ngẫu nhiên")
    b.set_xlabel("Khách được liên hệ (%)"), b.set_ylabel("Người rời bỏ bắt được (%)"), b.set_title("Lợi ích tích lũy"), b.legend(loc="lower right")
    fig.tight_layout(w_pad=1.5)
    save(fig, "sup4_churn")
    d = json.loads((t1 / "outputs/metrics/ch4_torch.json").read_text(encoding="utf-8"))
    fig, axs = plt.subplots(1, 4, figsize=(6.4, 1.95))
    for ax, (c, lab) in zip(axs, (("rnn", "RNN"), ("lstm", "LSTM"), ("gru", "GRU"), ("bilstm", "BiLSTM"))):
        cm = np.array(d[f"churn/{c}"]["confusion"])
        r = cm / cm.sum(1, keepdims=True)
        ax.imshow(r, cmap="Blues", vmin=0, vmax=1), ax.grid(False), ax.set_title(lab)
        for i in range(2):
            for j in range(2):
                n = f"{cm[i, j]:,}".replace(",", ".")
                ax.text(j, i, n + chr(10) + f"{100 * r[i, j]:.1f}%".replace(".", ","),
                        ha="center", va="center", fontsize=9, color="white" if r[i, j] > 0.6 else "black")
        ax.set_xticks([0, 1], ["Ở lại", "Rời bỏ"], fontsize=9)
        ax.set_yticks([0, 1], ["Ở lại", "Rời bỏ"] if c == "rnn" else ["", ""], fontsize=9)
    axs[0].set_ylabel("Thực tế")
    fig.supxlabel("Dự đoán", fontsize=10.5)
    fig.tight_layout(w_pad=0.6)
    save(fig, "sup4_cm")
    shutil.copy2(REP / "TieuLuan 01/assets/ui/ui_churn.png", OUT / "assets/ui/sup4_churn.png")


if __name__ == "__main__":
    for f in (feature_maps, gradients, tables, churn):
        f()
