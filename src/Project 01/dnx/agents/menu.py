"""Lập thực đơn mẫu một ngày từ danh mục món của Viện Dinh dưỡng Quốc gia: hàm thuần, tất định.

Duyệt tổ hợp món theo từng bữa, giữ các tổ hợp sát phần năng lượng của bữa rồi ghép cả ngày, chọn tổ hợp có điểm phạt nhỏ nhất.
Điểm phạt: lệch năng lượng, đường bột ngoài 50-60 %, béo ngoài 20-30 %, đạm lệch mục tiêu, natri quá 2.000 mg.
Lời giải cho mọi mức năng lượng được scripts/clin_menu.py tính sẵn vào menu_plans.json; mức chưa có trong bảng thì tính tại chỗ.
"""
import json
from copy import deepcopy
from functools import lru_cache
from itertools import combinations, product

import numpy as np

from ..common import DATA

FILE, PLANS = DATA / "clinical" / "menu_dishes.json", DATA / "clinical" / "menu_plans.json"
SLOT_VI = {"sang": "Bữa sáng", "trua": "Bữa trưa", "phu": "Bữa phụ", "toi": "Bữa tối"}
SHARE = {False: {"sang": 0.27, "trua": 0.40, "toi": 0.33}, True: {"sang": 0.24, "trua": 0.35, "phu": 0.12, "toi": 0.29}}
SNACK_RANGE = (0.10, 0.15)     # QĐ 5481, trang 32: bữa phụ 10-15 % tổng năng lượng
POOL = {"sang": 24, "trua": 60, "toi": 60, "phu": 8}
SAME_MAIN, SODIUM_MAX, OPTIONS, MAX_GAP = 3, 2000, 3, 10
FIELDS = ("kcal", "protein_g", "fat_g", "carb_g", "na_mg")


@lru_cache(maxsize=1)
def catalog():
    return json.loads(FILE.read_text(encoding="utf-8"))


def _double(d):
    n, unit = d["portion"].split(" ", 1)
    return {**d, "n": 2, "portion": f"{2 * int(n)} {unit}", **{k: round(2 * d[k], 1) if d[k] is not None else None for k in FIELDS}}


@lru_cache(maxsize=None)
def _combos(style, slot):
    """Mọi tổ hợp món của một bữa: (danh sách bộ món, ma trận giá trị, mã món chính, tập mã món)."""
    by = {}
    for d in catalog()["dishes"]:
        if style in d["styles"]:
            by.setdefault(d["role"], []).append(d)
    g = lambda role: by.get(role, [])
    fruit = [None, *g("qua")]
    sets = []
    bowls = list(product(g("to"), g("rau_song"), fruit, [None, *g("sua")]))
    if slot == "sang":
        sets += [(b, r, m) for b, r, q, m in bowls if q is None and b["kcal"] <= 460]
        if style != "mon_nuoc":
            sets = [] if style == "it_thit" else sets
            sets += [(a, e, m, r) for a, e, m, r in product(g("cu"), g("trung"), [None, *g("sua")], g("rau_song"))]
    elif slot == "phu":
        sets += [(m, q) for m, q in product(g("sua"), g("qua"))]
    elif slot == "trua" and style == "mon_nuoc":
        sets += bowls
    else:
        rice = [*g("com"), *map(_double, g("com"))]
        sets += list(product(rice, g("man"), g("rau"), [None, *g("canh")], [None, *g("qua")[:4]]))
    sets = [tuple(d for d in s if d) for s in sets]
    main = ["+".join(d["code"] for d in s if d["role"] in ("man", "to", "trung", "cu")) for s in sets]   # rỗng ở bữa phụ: không tính lặp
    val = np.array([[sum(d[k] or 0 for d in s) for k in FIELDS] for s in sets], dtype=float).reshape(-1, len(FIELDS))
    return sets, val, main


def _pool(style, slot, kcal, protein, ckd, used):
    """Các tổ hợp sát năng lượng và đạm của bữa nhất, mỗi món chính xuất hiện tối đa ba lần."""
    sets, val, main = _combos(style, slot)
    r = val[:, 1] / protein - 1
    cost = np.abs(val[:, 0] / kcal - 1) * 100 + (np.maximum(0, r) * 80 if ckd else np.abs(r) * 15) + np.abs(4 * val[:, 3] / val[:, 0] - 0.55) * 60 + val[:, 4] / 100
    keep, seen = [], {}
    for i in np.argsort(cost, kind="stable"):
        m = main[i]
        if m and (m in used or seen.get(m, 0) >= SAME_MAIN):
            continue
        seen[m] = seen.get(m, 0) + 1
        keep.append(int(i))
        if len(keep) == POOL[slot]:
            break
    return keep


def _outside(x, lo, hi):
    return np.maximum(0, lo - x) + np.maximum(0, x - hi)


def _best(style, kcal, protein, ckd, snack, used):
    share = SHARE[snack]
    slots = [s for s in SLOT_VI if s in share]
    pools = {s: _pool(style, s, kcal * share[s], protein * share[s], ckd, used) for s in slots}
    if not all(pools.values()):
        return None
    tot = np.zeros((1,) * len(slots) + (len(FIELDS),))
    for ax, s in enumerate(slots):
        shape = [1] * len(slots) + [len(FIELDS)]
        shape[ax] = len(pools[s])
        tot = tot + _combos(style, s)[1][pools[s]].reshape(shape)
    k, p, f, c, na = (tot[..., i] for i in range(len(FIELDS)))
    cost = np.abs(k / kcal - 1) * 200 + _outside(400 * c / k, 50, 60) + _outside(900 * f / k, 20, 30) + np.maximum(0, na - SODIUM_MAX) / 50
    r = p / protein
    cost = cost + (np.maximum(0, r - 1.1) * 200 + np.maximum(0, 0.8 - r) * 60 if ckd else np.maximum(0, 0.95 - r) * 200 + np.maximum(0, r - 1.35) * 60)
    for x, y in combinations([s for s in slots if s != "phu"], 2):   # các bữa chính trong ngày không lặp món, trừ cơm
        cx, cy = ([{d["code"] for d in _combos(style, s)[0][i] if d["role"] not in ("com", "sua")} for i in pools[s]] for s in (x, y))
        shape = [1] * len(slots)
        shape[slots.index(x)], shape[slots.index(y)] = len(cx), len(cy)
        cost = cost + 1000 * np.array([[bool(i & j) for j in cy] for i in cx]).reshape(shape)
    if snack:
        q = _combos(style, "phu")[1][pools["phu"]][:, 0] / kcal
        shape = [1] * len(slots)
        shape[slots.index("phu")] = len(q)
        cost = cost + (_outside(q, *SNACK_RANGE) * 300).reshape(shape)
    at = np.unravel_index(int(np.argmin(cost)), cost.shape)
    return {s: _combos(style, s)[0][pools[s][i]] for s, i in zip(slots, at)}, {_combos(style, s)[2][pools[s][i]] for s, i in zip(slots, at)} - {""}


def _item(d):
    return {"name": d["name"], "kcal": round(d["kcal"]), "protein_g": round(d["protein_g"], 1), "fat_g": round(d["fat_g"], 1), "carb_g": round(d["carb_g"], 1),
            "code": d["code"], "portion": d["portion"]}


def _render(meals, kcal, protein, ckd):
    flat = [d for s in meals.values() for d in s]
    k, p, f, c = (sum(d[x] for d in flat) for x in FIELDS[:4])
    known = sum(d["na_mg"] or 0 for d in flat)
    return {"meals": [{"slot": s, "label": SLOT_VI[s], "kcal": sum(round(d["kcal"]) for d in ds), "items": [_item(d) for d in ds]} for s, ds in meals.items()],
            "total": {"kcal": round(k), "protein_g": round(p, 1), "fat_g": round(f, 1), "carb_g": round(c, 1), "carb_pct": round(400 * c / k),
                      "protein_pct": round(400 * p / k), "fat_pct": round(900 * f / k), "sodium_mg": round(known)},
            "fit": {"kcal_gap_pct": round(100 * (k / kcal - 1), 1) + 0.0, "protein_ok": bool(p <= 1.1 * protein if ckd else p >= 0.9 * protein)}}


def solve(kcal, protein_pct, ckd, snack):
    """{kiểu: [phương án]}, mỗi phương án là {bữa: [[mã món, số khẩu phần]]}. Phương án vượt đạm khi có bệnh thận hoặc lệch quá 10 % bị bỏ."""
    protein, out = kcal * protein_pct / 400, {}
    for st in catalog()["styles"]:
        used, found = set(), []
        for _ in range(2 * OPTIONS):
            hit = _best(st["id"], kcal, protein, ckd, snack, frozenset(used))
            if hit is None:
                break
            fit = _render(hit[0], kcal, protein, ckd)["fit"]
            found.append((fit["protein_ok"] and abs(fit["kcal_gap_pct"]) <= MAX_GAP, hit[0]))
            used |= hit[1]
            if sum(ok for ok, _ in found) == OPTIONS:
                break
        good = [m for ok, m in found if ok] or [m for _, m in found[:1]]
        out[st["id"]] = [{s: [[d["id"], d.get("n", 1)] for d in ds] for s, ds in m.items()} for m in good]
    return out


def key(kcal, protein_pct, snack):
    return f"{int(kcal)}|{int(protein_pct)}|{int(snack)}"


@lru_cache(maxsize=1)
def _plans():
    return json.loads(PLANS.read_text(encoding="utf-8"))["plans"] if PLANS.exists() else {}


@lru_cache(maxsize=1024)
def _build(kcal, protein_pct, ckd, snack):
    by = {d["id"]: d for d in catalog()["dishes"]}
    plan = _plans().get(key(kcal, protein_pct, snack)) or solve(kcal, protein_pct, ckd, snack)
    get = lambda i, n: _double(by[i]) if n == 2 else by[i]
    return [{**st, "options": [_render({s: [get(*x) for x in ds] for s, ds in m.items()}, kcal, kcal * protein_pct / 400, ckd) for m in plan[st["id"]]]}
            for st in catalog()["styles"]]


def build(kcal, protein_pct, ckd=False, snack=False):
    """Ba kiểu thực đơn, mỗi kiểu tối đa ba phương án không trùng món chính. Trả bản sao nên người gọi sửa được."""
    return deepcopy(_build(int(kcal), int(protein_pct), bool(ckd), bool(snack)))
