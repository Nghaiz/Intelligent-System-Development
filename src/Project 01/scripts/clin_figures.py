"""Hình lớp lâm sàng: đồ thị con thật lấy từ Neo4j, đếm nút và cạnh, kết quả truy xuất. Chạy: clin_figures.py [map|counts|rag ...]"""
import sys
import textwrap
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch  # noqa: E402

from dnx.common import load_json  # noqa: E402
from dnx.kb import store  # noqa: E402
from dnx.plot_style import C, plt, save, vn  # noqa: E402

W = 6.3
# Hoạt chất, điều kiện và món ăn đưa vào hình; cạnh giữa chúng do Cypher trả về, không vẽ tay
DRUGS = ["Metformin", "Gliclazid", "Dapagliflozin"]
CONDS = ["CON:egfr_lt30", "CON:egfr_30_45", "CON:alcohol", "CON:pregnant", "CON:hf", "CON:egfr_25_45", "CON:ckd"]
PRODUCTS = ["Thuốc Glucophage 850mg", "Thuốc Metformin 500mg", "Thuốc Diamicron MR 60mg", "Thuốc Forxiga 10mg"]
FOODS = ["FOOD:com_nep", "FOOD:com_trang", "FOOD:banh_mi", "FOOD:com_lut", "FOOD:xoi_ngong_lut", "FOOD:bun_tuoi", "FOOD:banh_mi_den", "FOOD:banh_mi_ngu_coc"]
FILL = {"Product": "#FDE68A", "Drug": "#BFDBFE", "DrugClass": "#93C5FD", "Condition": "#FECACA", "Test": "#DDD6FE", "Complication": "#DDD6FE", "RiskFactor": "#DDD6FE",
        "Food": "#BBF7D0", "Guideline": "#E5E7EB"}
LAB_VI = {"Product": "Sản phẩm", "Drug": "Hoạt chất", "DrugClass": "Nhóm thuốc", "Condition": "Điều kiện", "Test": "Nút có sẵn", "Food": "Thực phẩm"}
EDGE = {"DISPENSED_AS": (C["gray"], "-"), "IN_CLASS": (C["blue"], "-"), "CONTRAINDICATED_IN": (C["red"], "-"), "CAUTION_IN": (C["orange"], "-"), "RECOMMENDED_FOR": (C["green"], "-"),
        "MAPS_TO": (C["purple"], "--"), "CAN_BE_REPLACED_BY": (C["teal"], "-")}


def box(ax, x, y, text, label, w, h):
    ax.add_patch(FancyBboxPatch((x - w / 2, y - h / 2), w, h, boxstyle="round,pad=0.01,rounding_size=0.07", fc=FILL[label], ec="#475569", lw=.8, zorder=3))
    ax.text(x, y, text, ha="center", va="center", fontsize=9.6, zorder=4, linespacing=1.0)


def arrow(ax, a, b, kind, rad=0.0):
    col, ls = EDGE[kind]
    ax.add_patch(FancyArrowPatch(a, b, arrowstyle="-|>", mutation_scale=9, lw=1.35, ls=ls, color=col, alpha=.9, connectionstyle=f"arc3,rad={rad}", shrinkA=0, shrinkB=1, zorder=2))


def fig_map():
    q = """MATCH (a)-[r]->(b) WHERE (a.name IN $p AND b:Product) OR (a:Drug AND a.name IN $d AND (b:DrugClass OR (b:Product AND b.name IN $p)))
        OR (a:DrugClass AND b:Condition AND b.id IN $c AND EXISTS { (a)<-[:IN_CLASS]-(x:Drug) WHERE x.name IN $d }) OR (a:Condition AND a.id IN $c AND type(r) = 'MAPS_TO')
        OR (a:Food AND b:Food AND a.id IN $f AND b.id IN $f)
        RETURN a.id AS a, labels(a) AS la, a.name AS na, a.gi AS ga, type(r) AS t, b.id AS b, labels(b) AS lb, coalesce(b.name_vi, b.name) AS nb, b.gi AS gb"""
    rows = [r for r in store.cypher(q, p=PRODUCTS, d=DRUGS, c=CONDS, f=FOODS) if r["t"] in EDGE]
    node = {}
    for r in rows:
        for s in "ab":
            lab = next(x for x in r[f"l{s}"] if x != "Entity")
            node[r[s]] = (r[f"n{s}"], lab, r[f"g{s}"])
    cols = {"Product": [k for p in PRODUCTS for k, v in node.items() if v[0] == p], "Drug": [f"DR:{d}" for d in DRUGS], "DrugClass": ["D:metformin", "D:sulfonylurea", "D:sglt2"],
            "Condition": CONDS, "Ext": ["T:egfr", "R:alcohol", "X:nephropathy"]}
    x = {"Product": .55, "Drug": 1.80, "DrugClass": 3.02, "Condition": 4.55, "Ext": 5.93}
    width = {"Product": 1.06, "Drug": 1.06, "DrugClass": 1.06, "Condition": 1.10, "Ext": 1.1}
    top, bot = 5.95, 2.35
    fig, ax = plt.subplots(figsize=(W, 6.35))
    pos, ww = {}, {}
    for c, ids in cols.items():
        ys = np.linspace(top - .1, bot, len(ids)) if len(ids) > 3 else np.linspace(top - .55, bot + .45, len(ids))
        for i, y in zip(ids, ys):
            pos[i], ww[i] = (x[c], y), width[c]
    left, right = FOODS[:3], FOODS[3:]
    for i, y in zip(left, (1.36, .76, .16)):
        pos[i], ww[i] = (1.35, y), 1.9
    for i, y in zip(right, np.linspace(1.50, .02, len(right))):
        pos[i], ww[i] = (4.75, y), 2.5
    for i, (name, lab, gi) in node.items():
        if i not in pos:
            continue
        food = lab == "Food"
        name = name.replace("Thuốc ", "") if lab == "Product" else name.replace("đến < ", "đến <\u00a0")
        t = f"{name}, GI {str(gi).rstrip('0').rstrip('.').replace('.', ',') if '.' in str(gi) else gi}" if food else "\n".join(textwrap.wrap(name, 13))
        box(ax, *pos[i], t, lab, ww[i], .27 if food else .42)
    for r in rows:
        if r["a"] not in pos or r["b"] not in pos:
            continue
        a, b = r["a"], r["b"]
        if r["t"] == "DISPENSED_AS":      # hoạt chất nằm bên phải sản phẩm
            p, q2 = (pos[a][0] - ww[a] / 2, pos[a][1]), (pos[b][0] + ww[b] / 2, pos[b][1])
        else:
            p, q2 = (pos[a][0] + ww[a] / 2, pos[a][1]), (pos[b][0] - ww[b] / 2, pos[b][1])
        arrow(ax, p, q2, r["t"])
    for c, t in (("Product", "Sản phẩm"), ("Drug", "Hoạt chất"), ("DrugClass", "Nhóm thuốc"), ("Condition", "Điều kiện"), ("Ext", "Nút có sẵn")):
        ax.text(x[c], 6.27, t, ha="center", fontsize=10.5, fontweight="bold")
    ax.text(1.35, 1.76, "Món GI cao", ha="center", fontsize=10.5, fontweight="bold")
    ax.text(4.75, 1.76, "Món thay GI thấp hơn", ha="center", fontsize=10.5, fontweight="bold")
    ax.plot([0, 6.5], [2.07, 2.07], color="#CBD5E1", lw=.8)
    used = [k for k in EDGE if any(r["t"] == k for r in rows)]
    h = [plt.Line2D([], [], color=EDGE[k][0], ls=EDGE[k][1], lw=2, label=k) for k in used]
    ax.legend(handles=h, loc="upper center", bbox_to_anchor=(.5, .0), ncol=3, fontsize=9.2, handlelength=1.6, columnspacing=1.2)
    ax.set(xlim=(0, 6.5), ylim=(-.2, 6.45))
    ax.axis("off")
    fig.subplots_adjust(0, 0.09, 1, 1)
    save(fig, "kg_clinical_map")
    return len(node), len(rows)


def fig_counts():
    s = load_json("clin_graph")
    fig, ax = plt.subplots(1, 2, figsize=(W, 3.7), gridspec_kw={"width_ratios": [1, 1]})
    for a, d, col, xl in ((ax[0], s["labels"], C["teal"], "Số nút (thang log)"), (ax[1], s["relations"], C["purple"], "Số cạnh (thang log)")):
        n = sorted(d, key=lambda k: -d[k])
        y = np.arange(len(n))
        a.barh(y, [d[k] for k in n], color=col, height=.68)
        a.set_yticks(y, n, fontsize=8.6 if a is ax[1] else 10)
        a.invert_yaxis()
        a.grid(axis="y", visible=False)
        a.tick_params(axis="x", labelsize=10)
        a.set_xlabel(xl, fontsize=11)
        a.set_xscale("log")
        a.set_xlim(.7, max(d.values()) * 4)
        for i, k in enumerate(n):
            a.text(d[k], i, f" {vn(d[k])}", va="center", fontsize=10)
    fig.tight_layout(w_pad=.8)
    save(fig, "kg_clinical_counts")


MODE_VI = {"bm25": "BM25", "dense": "Dense (e5)", "graph": "Graph", "hybrid": "Hybrid", "hybrid_rerank": "Hybrid + rerank"}


def fig_rag():
    m = load_json("clin_rag_eval")["modes"]
    names = list(MODE_VI)
    y = np.arange(len(names))
    fig, ax = plt.subplots(1, 2, figsize=(W, 3.6), sharey=True)
    for j, (k, lab, col) in enumerate((("hit@1", "Hit@1", C["sky"]), ("hit@5", "Hit@5", C["blue"]), ("mrr", "MRR", C["orange"]))):
        v = [m[n]["new"][k] for n in names]
        ax[0].barh(y + (j - 1) * .26, v, height=.24, color=col, label=lab)
        for i, t in enumerate(v):
            ax[0].text(t + .01, i + (j - 1) * .26, vn(t, 2), va="center", fontsize=9)
    for j, (k, lab, col) in enumerate((("old_before", "Trước", C["gray"]), ("old_after", "Sau", C["orange"]), ("old_after_regold", "Sau, đáp án mở rộng", C["green"]))):
        v = [m[n][k]["mrr"] for n in names]
        ax[1].barh(y + (j - 1) * .26, v, height=.24, color=col, label=lab)
        for i, t in enumerate(v):
            ax[1].text(t + .01, i + (j - 1) * .26, vn(t, 2), va="center", fontsize=9)
    ax[0].set_yticks(y, [MODE_VI[n] for n in names], fontsize=10.5)
    ax[0].invert_yaxis()
    for a, t in ((ax[0], "30 câu về QĐ 5481"), (ax[1], "MRR trên 174 câu cũ")):
        a.set_xlabel(t, fontsize=11)
        a.set_xlim(0, 1.12)
        a.set_xticks([0, .5, 1], ["0", "0,5", "1"], fontsize=10)
        a.grid(axis="y", visible=False)
        a.legend(fontsize=9, loc="lower center", bbox_to_anchor=(.5, 1.0), ncol=3, handlelength=.9, columnspacing=.7, handletextpad=.4)
    fig.tight_layout(w_pad=.6)
    save(fig, "rag_5481")


if __name__ == "__main__":
    for a in sys.argv[1:] or ["map", "counts", "rag"]:
        print(a, globals()[f"fig_{a}"]())
