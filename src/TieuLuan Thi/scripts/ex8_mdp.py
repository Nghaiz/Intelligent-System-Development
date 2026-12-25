"""Số liệu câu 35-36: value iteration và Q-learning trên hai MDP đã dùng ở Agent 01 (mê cung) và Agent 02 (cửa hàng).

Cửa hàng: đối thủ luôn giữ giá, nên trạng thái chỉ còn nhu cầu d; phần thưởng kỳ vọng lấy từ mô hình thị trường Chương 8.
"""
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]
sys.path[:0] = [str(SRC / "TieuLuan Final"), str(SRC / "Agent 01")]
from ag1.maze import ACTIONS, MazeEnv  # noqa: E402
from tlf.ch8_market import MarketConfig, conversion_probability, customers, expected_reward, unit_reward  # noqa: E402


def value_iteration(P, R, gamma, tol=1e-10):
    """P[s,a,s'], R[s,a] -> V*, Q*, số vòng. Trạng thái kết thúc có hàng P bằng 0."""
    V, n = np.zeros(P.shape[0]), 0
    while True:
        Q = R + gamma * P @ V
        n += 1
        if np.abs(Q.max(1) - V).max() < tol:
            return Q.max(1), Q, n
        V = Q.max(1)


def shop_mdp():
    cfg = MarketConfig()
    R = np.array([[expected_reward(cfg, d, a, 0) for a in (0, 1)] for d in (0, 1)])
    return np.full((2, 2, 2), 0.5), R


def maze_mdp():
    env = MazeEnv()
    n = env.n_states
    P, R = np.zeros((n, len(ACTIONS), n)), np.zeros((n, len(ACTIONS)))
    for r in range(env.n_rows):
        for c in range(env.n_cols):
            if env.is_fire(r, c) or (r, c) == env.goal:
                continue
            for a in range(len(ACTIONS)):
                env.state = (r, c)
                s2, rew, done = env.step(a)
                R[env.to_index((r, c)), a] = rew
                if not done:
                    P[env.to_index((r, c)), a, env.to_index(s2)] = 1.0
    return env, P, R


def q_learning_shop(episodes, alpha=0.1, gamma=0.9, seed=42, steps=20):
    """Q-learning không biết P và R: rút nhu cầu và doanh số Binomial như thị trường, giảm alpha theo số lần thăm."""
    cfg, rng = MarketConfig(), np.random.default_rng(seed)
    Q, N = np.zeros((2, 2)), np.zeros((2, 2))
    for _ in range(episodes):
        d = int(rng.integers(2))
        for _ in range(steps):
            a = int(rng.integers(2)) if rng.random() < 0.2 else int(Q[d].argmax())
            r = rng.binomial(customers(cfg, d), conversion_probability(cfg, d, a, 0)) * unit_reward(cfg, a)
            d2 = int(rng.integers(2))
            N[d, a] += 1
            Q[d, a] += alpha / (1 + N[d, a] / 200) * (r + gamma * Q[d2].max() - Q[d, a])
            d = d2
    return Q


def cells(M):
    return {f"d{d}_{n}": float(M[d, a]) for d in (0, 1) for a, n in enumerate(("keep", "disc"))}


def main():
    P, R = shop_mdp()
    V, Q, n = value_iteration(P, R, 0.9)
    env, Pm, Rm = maze_mdp()
    Vm, _, nm = value_iteration(Pm, Rm, 0.95)
    ag1 = json.loads((SRC / "Agent 01" / "outputs" / "metrics" / "ch8_qlearning.json").read_text(encoding="utf-8"))
    r = ag1["result"]
    res = {"shop": {"iters": n, "V0": float(V[0]), "V1": float(V[1]), "Q": cells(Q), "R": cells(R), "episodes": 5000,
                    "ql": cells(q_learning_shop(5000))},
           "maze": {"iters": nm, "V_start": float(Vm[env.to_index(env.start)]), "V_hand": -(1 - 0.95 ** 23) / 0.05 + 100 * 0.95 ** 23,
                    "q_learned": ag1["qtable"][0]["Q(Phải)"], "n_states": env.n_states, "episodes": ag1["params"]["episodes"],
                    **{k: r[k] for k in ("path_len", "bfs_len", "greedy_reward", "first_success", "reward_first100", "reward_last100")}}}
    out = HERE.parent / "outputs" / "metrics" / "ex8_mdp.json"
    out.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False))


if __name__ == "__main__":
    main()
