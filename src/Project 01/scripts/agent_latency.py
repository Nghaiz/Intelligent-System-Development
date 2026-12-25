"""Độ trễ từng tác tử: luồng A đọc từ bench_nhanes.json, luồng B từ vết của các lượt chạy thật cấu hình full. Vẽ hai hình.

    python scripts/agent_latency.py
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

from dnx.common import METRICS, load_json, save_json  # noqa: E402
from dnx.plot_style import C, save, vn, vn_axis  # noqa: E402

FS = 10


def spans(trace):
    """Tổng mili giây của mỗi tác tử trong một lượt, ghép cặp start/end."""
    out, at = {}, {}
    for e in trace:
        if e["kind"] == "start":
            at[e["agent"]] = e["t"]
        elif e["kind"] == "end" and e["agent"] in at:
            out[e["agent"]] = out.get(e["agent"], 0) + 1000 * (e["t"] - at.pop(e["agent"]))
    return out


def collect():
    a = load_json("bench_nhanes")
    rows = [json.loads(x) for x in (METRICS / "agent_runs.jsonl").read_text(encoding="utf-8").splitlines()]
    rows = [r for r in rows if r["config"] == "full"]
    per = {}
    for r in rows:
        for k, v in spans(r["trace"]).items():
            per.setdefault(k, []).append(v)
    sec = np.array([r["seconds"] for r in rows])
    llm = [r for r in rows if r["llm_calls"]]
    out = {"A": {"n": a["n"], **{k: a["latency_ms"][k] for k in ("mean", "p50", "p95")}, "per_agent_ms": a["latency_ms"]["per_agent_mean"]},
           "B": {"n": len(rows), "mean_s": float(sec.mean()), "p50_s": float(np.percentile(sec, 50)), "p95_s": float(np.percentile(sec, 95)),
                 "no_llm_runs": len(rows) - len(llm), "per_agent_ms": {k: float(np.mean(v)) for k, v in per.items()},
                 "per_agent_calls": {k: len(v) for k, v in per.items()}}}
    out["B"]["speedup"] = speedup(rows)
    save_json("agent_latency", out)
    return out


def speedup(now):
    """Phiên bản đầu và bản hiện tại trên các kịch bản mà phiên bản đầu phải gọi LLM; trước đây chữ chỉ hiện khi xong cả lượt."""
    old = {r["id"]: r for r in map(json.loads, (METRICS / "agent_runs_truoc.jsonl").read_text(encoding="utf-8").splitlines()) if r["config"] == "full"}
    both = [(old[r["id"]], r) for r in now if r["id"] in old and old[r["id"]]["llm_calls"]]

    def side(rows, first):
        sec = np.array([r["seconds"] for r in rows])
        return {"mean_s": float(sec.mean()), "p50_s": float(np.percentile(sec, 50)), "p95_s": float(np.percentile(sec, 95)),
                "first_text_s": float(np.mean([first(r) for r in rows])), "rewritten": sum(r["critic_rewrites"] > 0 for r in rows), "llm_runs": sum(r["llm_calls"] > 0 for r in rows)}
    return {"n": len(both), "before": side([a for a, _ in both], lambda r: r["seconds"]), "after": side([b for _, b in both], lambda r: r["first_sentence"] or r["seconds"])}


def _bars(ax, d, unit, color):
    items = sorted(((k, v) for k, v in d.items() if v >= 0.005), key=lambda x: x[1])
    ax.barh([k for k, _ in items], [v for _, v in items], color=color, height=0.68)
    ax.set_xscale("log")
    lo, hi = items[0][1], items[-1][1]
    ax.set_xlim(lo / 2.5, hi * 25)
    for i, (_, v) in enumerate(items):
        ax.text(v * 1.25, i, vn(v, 0 if v >= 100 else 1 if v >= 1 else 3), va="center", fontsize=FS - 1)
    ax.set_xlabel(unit, fontsize=FS)
    ax.tick_params(labelsize=FS - 0.5)
    ax.set_xticks([])
    ax.minorticks_off()
    ax.spines["bottom"].set_visible(False)
    ax.grid(False)


def latency_figure(d):
    fig, ax = plt.subplots(1, 2, figsize=(6.3, 3.4))
    _bars(ax[0], d["A"]["per_agent_ms"], "Luồng phân tích (ms, trục log)", C["teal"])
    _bars(ax[1], d["B"]["per_agent_ms"], "Luồng hỏi đáp (ms, trục log)", C["blue"])
    fig.tight_layout(w_pad=1.2)
    save(fig, "agent_latency")


TIER = (("Chưa cần thuốc", ("Chưa cần",)), ("Lối sống", ("Thay đổi",)), ("Duy trì thuốc", ("Đang đạt", "Đang dùng")), ("Bậc 1", ("Bậc 1",)), ("Bậc 2", ("Bậc 2",)),
        ("Bậc 3", ("Bậc 3",)), ("Khóa thuốc", ("Đang mang thai", "Đang có dấu hiệu", "Chưa đủ", "Dưới 18")))


def bench_figure():
    d = load_json("bench_nhanes")
    cv, sr = d["curves"], d["risk"]["self_report"]
    fig, ((a, b), (c, e)) = plt.subplots(2, 2, figsize=(6.3, 5.4))
    n, edges = cv["latency_hist"]
    a.bar(edges[:-1], n, width=np.diff(edges), align="edge", color=C["teal"])
    a.set_ylim(0, max(n) * 1.3)
    for k, col in (("p50", C["navy"]), ("p95", C["orange"])):
        a.axvline(d["latency_ms"][k], color=col, ls="--", lw=1.5, label=f"{k}: {vn(d['latency_ms'][k], 1)} ms")
    a.set(xlabel="Thời gian mỗi hồ sơ (ms)", ylabel="Số hồ sơ")
    a.legend(fontsize=FS - 1, loc="upper left", frameon=True, facecolor="white", edgecolor="none", framealpha=1, borderpad=0.1)
    b.plot(cv["fpr"], cv["tpr"], color=C["blue"], label=f"Sau hiệu chỉnh, AUC {vn(sr['roc_auc'], 3)}", lw=1.8)
    if "raw_fpr" in cv:
        b.plot(cv["raw_fpr"], cv["raw_tpr"], color=C["orange"], label=f"Điểm thô, AUC {vn(sr['raw_xgb_roc_auc'], 3)}", lw=1.8)
    b.plot([0, 1], [0, 1], color=C["gray"], ls=":", lw=1.2)
    b.set(xlabel="Tỉ lệ dương tính giả", ylabel="Độ nhạy")
    b.legend(fontsize=FS - 2, loc="lower right", handlelength=1.2)
    b.set_xticks([0, 0.5, 1])
    vn_axis(b, "x", 1), vn_axis(b, "y", 1)
    pts = [(p, y, m) for p, y, m in zip(cv["calib_p"], cv["calib_y"], cv["calib_n"]) if p is not None]
    c.plot([0, 1], [0, 1], color=C["gray"], ls=":", lw=1.2)
    c.scatter([p for p, _, _ in pts], [y for _, y, _ in pts], s=[18 + 140 * m / max(x[2] for x in pts) for *_, m in pts], color=C["blue"], zorder=3)
    c.set(xlabel="Xác suất mô hình", ylabel="Tỉ lệ tự khai mắc bệnh", xlim=(-0.05, 1.05), ylim=(-0.05, 1.08))
    c.set_xticks([0, 0.5, 1])
    c.text(0.02, 0.98, f"ECE {vn(sr['ece'], 3)}", fontsize=FS - 1)
    vn_axis(c, "x", 1), vn_axis(c, "y", 1)
    cnt = [sum(v for k, v in d["plan_tier"].items() if k.startswith(pre)) for _, pre in TIER]
    assert sum(cnt) == d["n"], "có bậc phương án chưa được gom vào nhóm nào"
    e.barh([k for k, _ in TIER][::-1], cnt[::-1], color=C["navy"], height=0.68)
    for i, v in enumerate(cnt[::-1]):
        e.text(v + max(cnt) * 0.02, i, vn(v), va="center", fontsize=FS - 1)
    e.set(xlabel="Số hồ sơ", xlim=(0, max(cnt) * 1.22))
    e.grid(axis="y", visible=False)
    vn_axis(e, "x", 0), vn_axis(a, "y", 0)
    for ax in (a, b, c, e):
        ax.tick_params(labelsize=FS - 0.5)
        ax.xaxis.label.set_size(FS), ax.yaxis.label.set_size(FS)
    fig.tight_layout(h_pad=1.0, w_pad=1.0)
    save(fig, "agent_bench")


if __name__ == "__main__":
    bench_figure()
    latency_figure(collect())
