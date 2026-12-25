"""Huấn luyện Q-learning lịch tái khám nhiều hạt giống, so với quy hoạch động và chính sách cố định; xuất bảng Q, JSON, hình.

    python scripts/rl_followup.py [--seeds 10] [--episodes 20000]
"""
import argparse
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import numpy as np  # noqa: E402

from dnx.common import load_json, save_json  # noqa: E402
from dnx.rl import followup as F  # noqa: E402
from dnx.runlog import log_run  # noqa: E402


def _one(args):
    seed, episodes = args
    Q, curve = F.train(seed, episodes)
    return seed, Q.tolist(), curve


def main(n_seeds, episodes):
    t0 = time.time()
    q_star = F.optimal()
    pi_star = q_star.argmax(1)
    with ProcessPoolExecutor(5) as ex:
        runs = list(ex.map(_one, [(s, episodes) for s in range(n_seeds)]))
    v_star = float(F.evaluate(pi_star).mean())
    rows = []
    for seed, Q, curve in runs:
        Q = np.array(Q)
        pi = Q.argmax(1)
        rows.append({"seed": seed, "policy": [F.ACTIONS[a] for a in pi], "agree": float((pi == pi_star).mean()),
                     "value": float(F.evaluate(pi).mean()), "max_error": float(np.abs(Q - q_star).max()),
                     "greedy_error": float(np.abs(Q.max(1) - q_star.max(1)).max()), "curve": curve})
    # bảng phục vụ là trung bình các hạt giống, không chọn hạt giống đẹp nhất
    q_mean = np.mean([r[1] for r in runs], axis=0)
    pi_mean = q_mean.argmax(1)
    fixed = {a: float(F.evaluate([i] * F.N).mean()) for i, a in enumerate(F.ACTIONS)}
    P, R, G = F.model()
    val = np.array([r["value"] for r in rows])
    out = {"simulation_only": True, "states": F.STATES, "actions": F.ACTION_VI, "gamma_half_month": F.GAMMA, "steps": F.STEPS,
           "burden": F.BURDEN, "visit_cost": F.VISIT_COST, "drift": F.DRIFT, "visit": F.VISIT, "P": P.round(4), "R": R.round(4),
           "episodes": episodes, "n_seeds": n_seeds, "q_star": q_star.round(3), "q_mean": q_mean.round(3),
           "policy_star": [F.ACTIONS[a] for a in pi_star], "policy_mean": [F.ACTIONS[a] for a in pi_mean],
           "value_star": v_star, "value_mean_table": float(F.evaluate(pi_mean).mean()),
           "value_ql": {"mean": val.mean(), "std": val.std(ddof=1), "min": val.min(), "max": val.max()},
           "agree_mean": float(np.mean([r["agree"] for r in rows])), "max_error_mean": float(np.mean([r["max_error"] for r in rows])),
           "greedy_error_mean": float(np.mean([r["greedy_error"] for r in rows])),
           "value_fixed": fixed, "best_fixed": max(fixed, key=fixed.get), "seeds": rows, "seconds": time.time() - t0}
    save_json("rl_followup", out)
    F.Q_FILE.parent.mkdir(parents=True, exist_ok=True)
    F.Q_FILE.write_text(json.dumps({"q": q_mean.tolist(), "episodes": episodes, "seeds": n_seeds}), encoding="utf-8")
    log_run("rl", "mdp_mo_phong", "q_learning_followup", "numpy", {"value": val.mean(), "value_star": v_star, "agree": out["agree_mean"]}, out["seconds"])
    print(json.dumps({k: out[k] for k in ("policy_star", "policy_mean", "value_star", "value_mean_table", "value_ql", "value_fixed", "agree_mean",
                                          "max_error_mean", "greedy_error_mean", "seconds")}, ensure_ascii=False, indent=1))


def figure():
    import matplotlib.pyplot as plt

    from dnx.plot_style import C, save, vn, vn_axis
    d = load_json("rl_followup")
    fig, (a, b) = plt.subplots(1, 2, figsize=(6.3, 3.1), gridspec_kw={"width_ratios": [1.15, 1]})
    x = [c["episode"] / 1000 for c in d["seeds"][0]["curve"]]
    for key, color, label in (("err", C["orange"], "Sai số lớn nhất của bảng Q"), ("gap", C["blue"], "Giá trị kém tối ưu")):
        m = np.array([[c["max_error"] if key == "err" else d["value_star"] - c["value"] for c in s["curve"]] for s in d["seeds"]])
        m = np.maximum(m, 0.02)     # trục log: chính sách trùng tối ưu có khoảng cách 0, vẽ ở sàn
        mean = m.mean(0)
        if key == "err":
            a.fill_between(x, m.min(0), m.max(0), color=color, alpha=0.15, lw=0)
        a.plot(x, mean, color=color, label=label, lw=1.8)
    a.axhline(d["value_star"] - d["value_fixed"][d["best_fixed"]], color=C["gray"], ls=":", lw=1.8, label=f"Cố định tốt nhất ({d['best_fixed']})")
    a.set_yscale("log")
    a.set_yticks([0.1, 1, 10, 100], ["0,1", "1", "10", "100"])
    a.minorticks_off()
    a.set_ylim(0.03, 3000)
    a.set_xlabel("Nghìn lượt mô phỏng", fontsize=10.5)
    a.set_ylabel("Khoảng cách tới lời giải tối ưu", fontsize=10.5)
    vn_axis(a, "x", 0)
    a.legend(fontsize=8.8, loc="upper right", handlelength=1.4)
    q = np.array(d["q_mean"])
    gap = q - q.max(1, keepdims=True)
    b.imshow(np.maximum(gap, -12), cmap="Blues", aspect="auto", vmin=-12, vmax=10)
    star = [F.ACTIONS.index(z) for z in d["policy_star"]]
    for i in range(4):
        for j in range(4):
            top = j == int(q[i].argmax())
            b.text(j, i, vn(q[i, j], 1).replace("-", "−") + ("*" if j == star[i] else ""), ha="center", va="center", fontsize=9.5,
                   color="#0b2a5b" if top else "#374151", fontweight="bold" if top else "normal")
    b.set_xticks(range(4), ["12\ntháng", "3\ntháng", "1\ntháng", "2\ntuần"], fontsize=9.5)
    b.set_yticks(range(4), ["Ổn định", "Theo dõi", "Nguy cơ\ncao", "Mất\nkiểm soát"], fontsize=9.5)
    b.grid(False)
    b.tick_params(length=0)
    for ax in (a, b):
        ax.tick_params(labelsize=9.5)
    fig.tight_layout(w_pad=0.8)
    save(fig, "rl_followup")


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--seeds", type=int, default=10)
    ap.add_argument("--episodes", type=int, default=20000)
    ap.add_argument("--figure-only", action="store_true")
    z = ap.parse_args()
    if not z.figure_only:
        main(z.seeds, z.episodes)
    figure()
