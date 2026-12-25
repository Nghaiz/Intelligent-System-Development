"""Hình cho phần dò siêu tham số và độ ổn định qua 5 hạt giống: ml_tune.pdf, ml_seeds.pdf."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import load_json  # noqa: E402

import numpy as np  # noqa: E402
from ml_figs8 import VI, W, C, plt, save, vn, vn_axis  # noqa: E402


def fig_tune(res):
    fig, axs = plt.subplots(2, 4, figsize=(W, 4.2))
    for ax, m in zip(axs.flat, VI):
        r = res["models"][m]
        t = r["trials"]
        ok = [x for x in t if x["state"] == "COMPLETE"]
        base = r["current_val_pr_auc"]
        ax.axhline(base, color=C["gray"], ls="--", lw=1.2, label="Cấu hình đang dùng")
        ax.plot([x["n"] for x in ok], [x["val_pr_auc"] for x in ok], "o", color=C["blue"], ms=3, alpha=0.45, label="Một lượt thử")
        ax.step([x["n"] for x in t], [x["best_so_far"] for x in t], where="post", color=C["orange"], lw=1.8,
                label="Tốt nhất tới lúc đó")
        top = r["best_val_pr_auc"]
        ax.set_ylim(top - 0.0065, top + 0.0008)
        ax.set_title(VI[m])
        ax.set_yticks(np.arange(np.ceil((top - 0.0065) * 500) / 500, top + 0.0008, 0.002))
        vn_axis(ax, "y", 3)
        ax.tick_params(labelsize=9)
        ax.set_xlim(-2 * len(t) / 60, len(t))
    for ax in axs[:, 0]:
        ax.set_ylabel("PR-AUC kiểm định")
    fig.text(0.5, 0.085, "Lượt thử", ha="center")
    fig.tight_layout(w_pad=0.4, h_pad=0.6, rect=(0, 0.12, 1, 1))
    fig.legend(*axs[0, 0].get_legend_handles_labels(), loc="lower center", ncol=3, columnspacing=1.2, handletextpad=0.5)
    save(fig, "ml_tune")


def fig_seeds(res):
    fig, axs = plt.subplots(1, 2, figsize=(W, 3.9), sharey=True)
    for ax, k, title in zip(axs, ("val_pr_auc", "test_pr_auc"), ("Kiểm định", "Kiểm tra")):
        for i, m in enumerate(VI):
            for c, col, dy in (("current", C["blue"], -0.17), ("tuned", C["orange"], 0.17)):
                s = res["models"][m][c]
                ax.plot([r[k] for r in s["runs"]], [i + dy] * len(s["runs"]), "o", color=col, ms=3, alpha=0.35)
                ax.errorbar(s[k]["mean"], i + dy, xerr=s[k]["std"], fmt="D", color=col, ms=4.5, capsize=2.5, lw=1.4)
        # hồi quy logistic thấp hơn hẳn nên ghi số ở mép trái, để bảy mô hình còn lại đủ chỗ thấy chênh lệch
        ax.set_xlim({"val_pr_auc": (0.8745, 0.8950), "test_pr_auc": (0.8520, 0.8785)}[k])
        lr = res["models"]["logreg"]
        ax.text(0.03, 0, f"◄ {vn(lr['current'][k]['mean'], 4)}; {vn(lr['tuned'][k]['mean'], 4)}", va="center",
                transform=ax.get_yaxis_transform())
        ax.axvline(res["served"][k], color=C["gray"], ls="--", lw=1.2)
        ax.set_title(title)
        ax.set_xlabel("PR-AUC")
        ax.set_xticks({"val_pr_auc": [0.88, 0.885, 0.89], "test_pr_auc": [0.86, 0.87]}[k])
        vn_axis(ax, "x", 3)
    axs[0].set_yticks(range(len(VI)), list(VI.values()))
    axs[0].invert_yaxis()
    fig.tight_layout(w_pad=1.2, rect=(0, 0.07, 1, 1))
    fig.legend([plt.Line2D([], [], color=C["blue"], marker="D"), plt.Line2D([], [], color=C["orange"], marker="D"),
                plt.Line2D([], [], color=C["gray"], ls="--")],
               ["Đang dùng", "Sau dò", "XGBoost đang phục vụ"], loc="lower center", ncol=3)
    save(fig, "ml_seeds")


if __name__ == "__main__":
    fig_tune(load_json("ml_tune"))
    fig_seeds(load_json("ml_seeds"))
