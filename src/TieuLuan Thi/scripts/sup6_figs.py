"""Hình và bảng cho mục tranh luận VN30, vàng; đọc outputs/metrics/finance_debate.json và ghi vào báo cáo Tiểu luận Thi."""
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]
sys.path.insert(0, str(SRC / "TieuLuan Final"))
from tlf.plot_style import C, plt  # noqa: E402

REPORT = SRC.parent / "Report" / "TieuLuan Thi"
D = json.loads((HERE.parent / "outputs" / "metrics" / "finance_debate.json").read_text(encoding="utf-8"))
plt.rcParams.update({"font.size": 10.5, "axes.titlesize": 11, "axes.labelsize": 10.5, "xtick.labelsize": 9.5, "ytick.labelsize": 9.5, "legend.fontsize": 9.5})


def num(x, d=1, sign=False):
    return (f"{x:+.{d}f}" if sign else f"{x:.{d}f}").replace(".", "{,}").replace("-", r"$-$").replace("+", r"$+$")


def figure():
    fig, axes = plt.subplots(1, 2, figsize=(6.5, 2.9), sharey=True)
    for ax, (asset, name) in zip(axes, (("VN30", "VN30 (ETF)"), ("VANG", "Vàng quy đổi"))):
        rows = [r for r in D["rows"] if r["asset"] == asset]
        y = np.array([100 * r["fwd"] for r in rows])
        x = np.arange(len(y))
        ax.bar(x, y, color=[C["green"] if v > 0 else C["red"] for v in y], alpha=0.35, width=0.75)
        for key, off, color, lab in (("council", 23, C["navy"], "Hội đồng"), ("single", 19, C["orange"], "Một tác tử")):
            up = np.array([r[key]["huong"] == "TANG" for r in rows])
            ok = up == (y > 0)
            for i in x:
                ax.plot(i, off, marker="^" if up[i] else "v", ms=6, mfc=color if ok[i] else "white", mec=color, mew=1.2)
            ax.text(len(y) - 0.2, off, lab, color=color, va="center", fontsize=9)
        ax.axhline(0, color="black", lw=0.8)
        ax.set_title(name)
        ax.set_xticks(x[::3], [f"{r['date'][5:7]}/{r['date'][2:4]}" for r in rows][::3])
        ax.set_xlim(-0.7, len(y) + 5)
        ax.set_ylim(-16, 26)
        ax.grid(axis="x", visible=False)
    axes[0].set_ylabel("Lợi suất 20 phiên sau (%)")
    fig.tight_layout()
    fig.savefig(REPORT / "figures" / "sup6_decisions.pdf")


def table():
    names = {"council": "Hội đồng ba vai và điều phối", "single": "Một tác tử thấy đủ dữ liệu", "vote": "Đa số phiếu vòng 1, bỏ điều phối",
             "momentum": "Quán tính: 20 phiên qua tăng thì đoán tăng", "hold": "Luôn đoán tăng (mua và giữ)"}
    out = [r"\begin{tabular}{lrrrrrr}", r"\toprule",
           r"Cách quyết định & Đúng hướng & Wilson 95\% & VN30 & Vàng & Lợi suất TB & Token \\", r"\midrule"]
    n = D["n"]
    for k, lab in names.items():
        s = D["systems"][k]
        tok = f"{s['tokens']:,.0f}".replace(",", ".") if "tokens" in s else ""
        out.append(f"{lab} & {s['hits']}/{n} & {num(100 * s['wilson'][0], 0)}--{num(100 * s['wilson'][1], 0)}\\% & {s['VN30']['hits']}/{s['VN30']['n']} & "
                   f"{s['VANG']['hits']}/{s['VANG']['n']} & {num(100 * s['ret_sig'], 2, True)}\\% & {tok} \\\\")
    out += [r"\bottomrule", r"\end{tabular}", ""]
    (REPORT / "generated" / "sup6_results.tex").write_text("\n".join(out), encoding="utf-8", newline="\n")


figure()
table()
