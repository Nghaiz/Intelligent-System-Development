"""Lịch tái khám bằng Q-learning bảng trên MDP mô phỏng.

Toàn bộ ma trận chuyển, chi phí và chiết khấu ở đây là giả định thiết kế, không ước lượng từ bệnh nhân thật. Kết quả chỉ
minh họa cách học một chính sách hẹn khám và luôn nhường quyền cho cảnh báo an toàn.

Mô hình: bước nền là nửa tháng. Khi khám, bệnh nhân được điều chỉnh (ma trận VISIT); sau đó để trôi qua n bước tới lần khám kế
(ma trận DRIFT). Thưởng là âm của gánh nặng trạng thái cộng dồn có chiết khấu và chi phí một lần khám. Các hằng số được chọn
để chính sách tối ưu khác nhau ở bốn trạng thái, nhờ đó phép thử phân biệt được chính sách học đúng với chính sách cố định.
"""
import json
from functools import lru_cache

import numpy as np

from ..common import MODELS

STATES = ("Ổn định", "Cần theo dõi", "Nguy cơ cao", "Mất kiểm soát")
ACTIONS = ("A0", "A1", "A2", "A3")
ACTION_VI = {"A0": "Khám lại sau 12 tháng", "A1": "Khám lại sau 3 tháng", "A2": "Khám lại sau 1 tháng", "A3": "Khám lại trong 2 tuần"}
WINDOW = {"A0": "12 tháng", "A1": "3 tháng", "A2": "1 tháng", "A3": "2 tuần"}
STEPS = np.array([24, 6, 2, 1])      # số bước nửa tháng ứng với mỗi hành động
GAMMA = 0.985                         # chiết khấu mỗi nửa tháng, khoảng 0,70 mỗi năm
BURDEN = np.array([0.0, 0.25, 1.0, 4.0])
VISIT_COST = 4.0
DRIFT = np.array([[0.988, 0.010, 0.0015, 0.0005], [0.020, 0.960, 0.015, 0.005], [0.000, 0.030, 0.920, 0.050], [0.000, 0.000, 0.030, 0.970]])
VISIT = np.array([[1.000, 0.000, 0.000, 0.000], [0.350, 0.650, 0.000, 0.000], [0.050, 0.100, 0.850, 0.000], [0.000, 0.200, 0.500, 0.300]])
DRIFT_CDF, VISIT_CDF = (np.minimum(1, m.cumsum(1).round(12)) for m in (DRIFT, VISIT))
Q_FILE = MODELS / "rl" / "followup.json"
N = len(STATES)


def model():
    """P[s, a, s'], R[s, a], G[a] tính đúng từ các ma trận nền; dùng cho quy hoạch động."""
    P, R = np.zeros((N, len(ACTIONS), N)), np.zeros((N, len(ACTIONS)))
    for a, n in enumerate(STEPS):
        d = VISIT.copy()
        cost = np.full(N, float(VISIT_COST))
        for t in range(n):
            cost += GAMMA ** t * (d @ BURDEN)
            d = d @ DRIFT
        P[:, a], R[:, a] = d, -cost
    return P, R, GAMMA ** STEPS


def optimal(tol=1e-10):
    """Lặp giá trị tới hội tụ; trả Q*."""
    P, R, G = model()
    Q = np.zeros_like(R)
    while True:
        new = R + G * (P @ Q.max(1))
        if np.abs(new - Q).max() < tol:
            return new
        Q = new


def evaluate(policy):
    """Giá trị đúng V của một chính sách tất định, giải hệ tuyến tính."""
    P, R, G = model()
    i = np.arange(N)
    pi = np.asarray(policy)
    return np.linalg.solve(np.eye(N) - G[pi][:, None] * P[i, pi], R[i, pi])


def _step(rng, s, a):
    """Mô phỏng một lần khám rồi trôi n bước nền; người học chỉ thấy trạng thái cuối và thưởng cộng dồn."""
    u = rng.random(STEPS[a] + 1)
    s, r = int(np.searchsorted(VISIT_CDF[s], u[0], side="right")), -VISIT_COST
    for t in range(STEPS[a]):
        r -= GAMMA ** t * BURDEN[s]
        s = int(np.searchsorted(DRIFT_CDF[s], u[t + 1], side="right"))
    return s, r


def train(seed, episodes=4000, horizon=12, eps=(1.0, 0.2), power=0.8, q_star=None, log_every=50):
    """Q-learning epsilon-greedy, tốc độ học 1/(1+số lần thăm)^power; trả (Q, đường học)."""
    rng = np.random.default_rng(seed)
    q_star = optimal() if q_star is None else q_star
    g = GAMMA ** STEPS
    Q, seen, curve = np.zeros((N, len(ACTIONS))), np.zeros((N, len(ACTIONS))), []
    for ep in range(1, episodes + 1):
        e = max(eps[1], eps[0] * (1 - ep / (0.6 * episodes)))
        s = rng.integers(N)
        for _ in range(horizon):
            a = rng.integers(len(ACTIONS)) if rng.random() < e else int(Q[s].argmax())
            nxt, r = _step(rng, s, a)
            seen[s, a] += 1
            Q[s, a] += (1 + seen[s, a]) ** -power * (r + g[a] * Q[nxt].max() - Q[s, a])
            s = nxt
        if ep % log_every == 0:
            curve.append({"episode": ep, "max_error": float(np.abs(Q - q_star).max()),
                          "value": float(evaluate(Q.argmax(1)).mean())})
    return Q, curve


@lru_cache(maxsize=1)
def table():
    if not Q_FILE.exists():
        raise FileNotFoundError("Chưa có bảng Q lịch tái khám: chạy scripts/rl_followup.py")
    return np.array(json.loads(Q_FILE.read_text(encoding="utf-8"))["q"])


def recommend(state):
    """state: 0..3. Trả hành động tham lam và cả hàng Q của trạng thái."""
    row = table()[state]
    a = ACTIONS[int(row.argmax())]
    return {"state": STATES[state], "action": a, "q": {k: round(float(v), 3) for k, v in zip(ACTIONS, row)}}
