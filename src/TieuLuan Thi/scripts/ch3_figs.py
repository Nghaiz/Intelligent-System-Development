"""Hình độ trễ của bốn kiến trúc Chương 3, và vẽ lại các hình có chú giải đè lên cột. Chỉ đọc số đo đã có.

    python "src/TieuLuan Thi/scripts/ch3_figs.py"
"""
import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

ROOT = Path(__file__).resolve().parents[3]
T1 = ROOT / "src" / "TieuLuan 01"
FIG = ROOT / "Report" / "TieuLuan Thi" / "figures"
C = {"blue": "#0072B2", "orange": "#E69F00", "green": "#009E73", "red": "#D55E00", "purple": "#CC79A7", "gray": "#7F7F7F"}
ARCH = {"custom": ("Custom CNN", C["gray"]), "vgg11": ("VGG-11", C["blue"]),
        "mobilenetv2": ("MobileNetV2", C["orange"]), "resnet18": ("ResNet-18", C["green"])}
plt.rcParams.update({
    "font.family": "DejaVu Sans", "font.size": 8, "axes.titlesize": 8.5, "axes.labelsize": 8, "xtick.labelsize": 7.5,
    "ytick.labelsize": 7.5, "legend.fontsize": 7.2, "axes.spines.top": False, "axes.spines.right": False, "axes.grid": True,
    "grid.alpha": 0.3, "legend.frameon": False, "savefig.bbox": "tight", "savefig.pad_inches": 0.02, "pdf.fonttype": 42})


def metric(name):
    return json.loads((T1 / "outputs" / "metrics" / f"{name}.json").read_text(encoding="utf-8"))


def save(fig, name):
    fig.savefig(FIG / f"{name}.pdf")
    plt.close(fig)
    print("->", name)


def latency():
    b = metric("bench")
    fig, axs = plt.subplots(1, 3, figsize=(6.3, 2.35))
    k = np.arange(4)
    for ax, key, t in zip(axs, ("gpu_ms", "cpu_ms", "fps"),
                          ("Độ trễ GPU, lô 1 (ms)", "Độ trễ CPU, lô 1 (ms)", "Thông lượng GPU (nghìn ảnh/s)")):
        for ds, off, hatch in (("svhn", -0.2, None), ("eurosat", 0.2, "///")):
            v = [b[f"ch3/{ds}/{a}"][key] / (1000 if key == "fps" else 1) for a in ARCH]
            bars = ax.bar(k + off, v, 0.4, color=[c for _, c in ARCH.values()], hatch=hatch, edgecolor="white",
                          label="SVHN" if ds == "svhn" else "EuroSAT")
            ax.bar_label(bars, [f"{q:.1f}".replace(".", ",") for q in v], fontsize=6, padding=1)
        ax.set_xticks(k, ["Cơ bản", "VGG-11", "MobileNet", "ResNet"], rotation=25)
        ax.set_title(t)
    fig.text(0.5, -0.02, "cột đặc: SVHN 32×32, cột gạch chéo: EuroSAT 64×64", ha="center", fontsize=7.5)
    fig.tight_layout()
    save(fig, "c3_latency")


latency()


def redraw():
    """Gọi lại hàm vẽ gốc, chỉ dời chú giải ra chỗ trống và đổi nhãn trục epoch thành số nguyên."""
    import sys
    sys.path.insert(0, str(ROOT / "src" / "TieuLuan Final"))
    sys.path.insert(0, str(ROOT / "src" / "TieuLuan Final" / "scripts"))
    import ch3_figures as g

    def out(fig, name, ext="pdf", dpi=200):
        ax = fig.axes[0]
        if name.endswith("_dist"):
            x = ax.get_xlim()[1]
            ax.set_xlim(0, x * 1.32)
            ax.xaxis.set_major_locator(plt.MultipleLocator(1000 if x < 5000 else 5000))
        elif name == "ch3_time":
            ax.set_ylim(0, 190)
            ax.legend(fontsize=9, ncol=2, loc="upper center")
        elif name == "ch3_wrong":
            for a in fig.axes:
                a.set_title(a.get_title(), fontsize=8.5, fontweight="normal", pad=2)
        elif name == "ch3_curves":
            for a in fig.axes:
                n = a.get_xlim()[1]
                a.xaxis.set_major_locator(plt.MultipleLocator(2 if n < 10 else 5 if n < 20 else 10))
        fig.savefig(FIG / f"{name}.{ext}", dpi=dpi)
        plt.close(fig)
        print("->", name)

    g.save = out
    for ds in ("svhn", "eurosat", "pathmnist"):
        g.fig_dist(ds)
    g.fig_time()
    g.fig_curves()
    g.fig_wrong()


redraw()
