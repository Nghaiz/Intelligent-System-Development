"""Hình cho phần mô hình bảng của Project Thi: EDA, so tám mô hình, ma trận nhầm lẫn, đường học, SHAP một ca."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import limit_threads, load_json  # noqa: E402

limit_threads(4)
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

from dnx.ml.tasks import TASKS, frame  # noqa: E402
from dnx.plot_style import C, save, vn, vn_axis  # noqa: E402

plt.rcParams.update({"font.size": 10.5, "axes.labelsize": 10.5, "xtick.labelsize": 10, "ytick.labelsize": 10,
                     "legend.fontsize": 10.5, "axes.titlesize": 10.5, "axes.titleweight": "normal"})
W = 6.3
NEG, POS = C["blue"], C["orange"]
VI = {"logreg": "Hồi quy logistic", "random_forest": "Rừng ngẫu nhiên", "xgboost": "XGBoost", "lightgbm": "LightGBM",
      "mlp": "MLP", "resnet": "ResNet bảng", "ft_transformer": "FT-Transformer", "cnn1d": "1D-CNN"}
T_VI = {"full": "Có xét nghiệm", "screening": "Sàng lọc", "readmission": "Tái nhập viện"}
CASE2 = {"age": 62, "sex": "male", "bmi": 71 / 1.65**2, "hba1c": 8.4, "glucose": 168, "hypertension": 1}


def fig_hist(d):
    spec = [("age", "Tuổi (năm)", np.arange(0, 85, 5)), ("bmi", "BMI (kg/m²)", np.arange(10, 61, 2.5)),
            ("hba1c", "HbA1c (%)", np.arange(3.25, 9.5, 0.5)), ("glucose", "Đường huyết (mg/dL)", np.arange(70, 311, 20))]
    fig, axs = plt.subplots(2, 2, figsize=(W, 4.6))
    for ax, (c, name, bins) in zip(axs.flat, spec):
        for lab, col, txt in ((0, NEG, "Không mắc"), (1, POS, "Mắc bệnh")):
            v = d.loc[d["diabetes"] == lab, c]
            ax.hist(v, bins=bins, weights=np.full(len(v), 100 / len(v)), color=col, alpha=0.55, label=txt)
        ax.set_xlabel(name)
    for ax in axs[:, 0]:
        ax.set_ylabel("% trong nhóm")
    fig.tight_layout(rect=(0, 0.06, 1, 1))
    fig.legend(*axs[0, 0].get_legend_handles_labels(), loc="lower center", ncol=2)
    save(fig, "ml_eda_hist")


def fig_label_corr(d):
    fig, axs = plt.subplots(1, 2, figsize=(W, 3.3), gridspec_kw={"width_ratios": [1, 1.9]})
    n = d["diabetes"].value_counts().sort_index().values
    axs[0].bar(["Không mắc", "Mắc bệnh"], n, color=[NEG, POS], width=0.62)
    for i, v in enumerate(n):
        axs[0].text(i, v, f"{vn(int(v))}\n({vn(100 * v / n.sum(), 1)} %)", ha="center", va="bottom")
    axs[0].set(ylim=(0, n.max() * 1.2), xlim=(-0.6, 1.6), ylabel="Số hồ sơ", yticks=[])
    axs[0].grid(False)
    cols = ["age", "bmi", "hba1c", "glucose", "hypertension", "heart_disease", "diabetes"]
    name = ["Tuổi", "BMI", "HbA1c", "Đường huyết", "Tăng huyết áp", "Bệnh tim", "Nhãn"]
    m = d[cols].astype(float).corr().values
    axs[1].imshow(m, cmap="Blues", vmin=0, vmax=0.6)
    for i in range(len(cols)):
        for j in range(len(cols)):
            axs[1].text(j, i, vn(m[i, j], 2), ha="center", va="center", fontsize=9,
                        color="white" if m[i, j] > 0.35 else "#111827")
    axs[1].set_xticks(range(len(cols)), name, rotation=40, ha="right")
    axs[1].set_yticks(range(len(cols)), name)
    axs[1].grid(False)
    fig.tight_layout()
    save(fig, "ml_eda_label_corr")


def fig_compare(res):
    order = list(VI)
    fig, axs = plt.subplots(1, 3, figsize=(W, 3.5), sharey=True)
    for ax, t in zip(axs, TASKS):
        r = res["tasks"][t]
        for i, m in enumerate(order):
            lo, hi = r[m]["roc_auc_ci95"]
            col = C["orange"] if m in ("mlp", "resnet", "ft_transformer", "cnn1d") else C["blue"]
            ax.plot([lo, hi], [i, i], color=col, lw=1.6)
            ax.plot(r[m]["roc_auc"], i, "o", color=col, ms=6)
            ax.text(1.04, i, vn(r[m]["roc_auc"], 3), va="center", transform=ax.get_yaxis_transform())
        ax.set_title(T_VI[t])
        ax.set_xticks({"full": [0.96, 0.98], "screening": [0.81, 0.82], "readmission": [0.66, 0.69]}[t])
        vn_axis(ax, "x", 2)
    axs[0].set_yticks(range(len(order)), [VI[m] for m in order])
    axs[0].invert_yaxis()
    axs[1].set_xlabel("ROC-AUC trên test, khoảng tin cậy 95 %")
    fig.tight_layout(w_pad=2.2, rect=(0, 0.07, 0.97, 1))
    fig.legend([plt.Line2D([], [], color=C[c], marker="o") for c in ("blue", "orange")], ["Học máy cổ điển", "Học sâu"],
               loc="lower center", ncol=2)
    save(fig, "ml_compare8")


def fig_confusion(res):
    fig, axs = plt.subplots(2, 4, figsize=(W, 3.9), sharex=True, sharey=True)
    for r, t in enumerate(("full", "screening")):
        for ax, name in zip(axs[r], ("xgboost", "lightgbm", "ft_transformer", "cnn1d")):
            c = res["tasks"][t][name]["confusion"]
            m = np.array([[c["tn"], c["fp"]], [c["fn"], c["tp"]]])
            n = m / m.sum(1, keepdims=True)
            ax.imshow(n, cmap="Blues", vmin=0, vmax=1)
            for i in range(2):
                for j in range(2):
                    ax.text(j, i, f"{vn(int(m[i, j]))}\n{vn(100 * n[i, j], 1)} %", ha="center", va="center", fontsize=9.5,
                            color="white" if n[i, j] > 0.6 else "#111827")
            if r == 0:
                ax.set_title(VI[name])
            ax.grid(False)
        axs[r, 0].set_ylabel(f"{T_VI[t]}\nThực tế")
    axs[0, 0].set_yticks([0, 1], ["Âm", "Dương"])
    for ax in axs[1]:
        ax.set_xticks([0, 1], ["Âm", "Dương"])
    fig.text(0.56, 0.0, "Dự đoán", ha="center")
    fig.tight_layout(w_pad=0.5, h_pad=0.6)
    save(fig, "ml_confusion4")


def fig_curves():
    fig, axs = plt.subplots(2, 3, figsize=(W, 4.3), sharey="row")
    for r, t in enumerate(("full", "screening")):
        h = {**load_json(f"dl_{t}")["models"], **load_json(f"ml_extra_{t}")["models"]}
        for ax, m in zip(axs[r], ("cnn1d", "ft_transformer", "mlp")):
            hist = h[m]["history"]
            ep, va = [x["epoch"] for x in hist], [x["val_loss"] for x in hist]
            ax.plot(ep, [x["train_loss"] for x in hist], color=C["gray"], ls="--", lw=1.6, label="Train")
            ax.plot(ep, va, color=C["blue"], lw=1.8, label="Val")
            k = int(np.argmin(va))
            ax.plot(ep[k], va[k], "o", color=C["orange"], ms=6, label="Epoch được giữ")
            if r == 0:
                ax.set_title(VI[m])
                ax.set_ylim(0.075, 0.13)
            else:
                ax.set_ylim(0.32, 0.36)
                ax.set_xlabel("Epoch")
            vn_axis(ax, "y", 2)
        axs[r, 0].set_ylabel(f"{T_VI[t]}\nBCE")
    fig.tight_layout(rect=(0, 0.07, 1, 1))
    fig.legend(*axs[0, 0].get_legend_handles_labels(), loc="lower center", ncol=3)
    save(fig, "dl_curves")


def fig_shap_case():
    from dnx.ml.serve import predict
    r = predict(CASE2)
    val = {"sex": "nam", "hypertension": "có", "smoking": "không rõ", "heart_disease": "không rõ"}
    rows = r["shap"]
    fig, ax = plt.subplots(figsize=(W, 3.1))
    v = [s["contribution"] for s in rows]
    ax.barh(range(len(v)), v, color=[POS if x > 0 else NEG for x in v], height=0.62)
    for i, x in enumerate(v):
        ax.annotate(("+" if x > 0 else "−") + vn(abs(x), 2), (x, i), xytext=(4 if x > 0 else -4, 0),
                    textcoords="offset points", va="center", ha="left" if x > 0 else "right")
    ax.set_yticks(range(len(v)), [f"{s['label_vi'].split(' (')[-1].rstrip(')')} = "
                                  f"{val.get(s['feature']) or vn(s['value'], 1 if s['feature'] in ('bmi', 'hba1c') else 0)}"
                                  for s in rows])
    ax.invert_yaxis()
    ax.set_xlim(min(v) - 1.4, max(v) + 0.9)
    ax.axvline(0, color="#374151", lw=1)
    ax.set_xlabel("Đóng góp SHAP (log-odds): cam đẩy nguy cơ lên, lam kéo xuống")
    ax.grid(False, axis="y")
    save(fig, "ml_shap_case")
    print("Ca 2:", r["base_value"], sum(v), r["raw_prob"], r["prob"])


def main():
    d, res = frame("full"), load_json("ml_compare8")
    fig_hist(d)
    fig_label_corr(d)
    fig_compare(res)
    fig_confusion(res)
    fig_curves()
    fig_shap_case()


if __name__ == "__main__":
    main()
