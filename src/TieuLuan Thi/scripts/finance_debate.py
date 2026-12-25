"""Hội đồng tranh luận tài chính: Kỹ thuật, Vĩ mô/KG, Rủi ro và người điều phối trên VN30 và vàng quy đổi.

Dùng lại lõi tác tử Chương 6 (Call, Note, run_to_end, LLM qua Ollama) và công cụ của Tiểu luận 02 (bảng giá thị trường,
đồ thị nhân quả tài chính). Mỗi điểm quyết định chỉ thấy dữ liệu tới hết ngày đó; nhãn là lợi suất 20 phiên sau.
Chạy:  python finance_debate.py            (toàn bộ, chạy tiếp từ tệp vết nếu bị ngắt)
       python finance_debate.py --limit 2  (thử nhanh, không ghi JSON tổng hợp)
       python finance_debate.py --score    (chỉ chấm lại từ tệp vết, không gọi LLM)
Kết quả chỉ để học tập, không phải khuyến nghị đầu tư.
"""
import argparse
import json
import math
import re
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]
sys.path[:0] = [str(SRC / "TieuLuan Final"), str(SRC / "TieuLuan 02")]
from tl2.data import market_frame  # noqa: E402
from tl2.kg_finance import build_finance_kg, impact_paths  # noqa: E402
from tlf.ch6_core import Call, Note, run_to_end  # noqa: E402

METRICS = HERE.parent / "outputs" / "metrics"
TRACE = METRICS / "finance_debate_traces.jsonl"
HORIZON = 20
# Phiên đầu tiên của mỗi tháng, sau ngày phát hành Qwen2.5 (9/2024) nên mô hình không thể nhớ sẵn diễn biến giá.
MONTHS = [f"2025-{m:02d}" for m in range(7, 13)] + [f"2026-{m:02d}" for m in range(1, 9)]
ASSETS = {"VN30": ("VN30ETF", "quỹ ETF mô phỏng chỉ số VN30", "VN30"),
          "VANG": ("GOLD_VND", "giá vàng thế giới quy đổi ra triệu đồng/lượng", "Vang_Quy_Doi")}
FACTORS = {"USD_VND": "USDVND", "DXY": "DXY"}
SEED = 42
# Giá VN30ETF của Yahoo khuyết từ 2023 tới giữa 1/2025 (bảng điền tiến nên phẳng), vì vậy thống kê rủi ro chỉ lấy từ đây.
RISK_FROM = "2025-02-03"


def vn(x, d=1, sign=False):
    return (f"{x:+.{d}f}" if sign else f"{x:.{d}f}").replace(".", ",")


# ============================================================ công cụ: chỉ nhận bảng giá đã cắt tới ngày quyết định
def technical(past, asset):
    p = past[ASSETS[asset][0]]
    ma20, ma60 = p.rolling(20).mean().iloc[-1], p.rolling(60).mean().iloc[-1]
    d = p.diff().iloc[-14:]
    gain, loss = d.clip(lower=0).mean(), -d.clip(upper=0).mean()
    rsi = 100.0 if loss == 0 else 100 - 100 / (1 + gain / loss)
    macd = p.ewm(span=12).mean() - p.ewm(span=26).mean()
    hist = (macd - macd.ewm(span=9).mean()).iloc[-1]
    ret = {k: 100 * (p.iloc[-1] / p.iloc[-1 - k] - 1) for k in (5, 20, 60)}
    text = (f"Lợi suất 5/20/60 phiên: {vn(ret[5], sign=True)}% / {vn(ret[20], sign=True)}% / {vn(ret[60], sign=True)}%. "
            f"Giá {'trên' if p.iloc[-1] > ma20 else 'dưới'} MA20 {vn(abs(100 * (p.iloc[-1] / ma20 - 1)))}%, "
            f"MA20 {'trên' if ma20 > ma60 else 'dưới'} MA60. RSI14 = {vn(rsi, 0)}. "
            f"MACD {'trên' if hist > 0 else 'dưới'} đường tín hiệu.")
    return text, {"ret20": float(ret[20]), "rsi": float(rsi)}


def macro(past, asset, kg):
    """Biến động 20 phiên của yếu tố vĩ mô ghép với dấu đường đi nhân quả trên đồ thị tri thức."""
    lines, score = [], 0.0
    for node, col in FACTORS.items():
        chg = 100 * (past[col].iloc[-1] / past[col].iloc[-21] - 1)
        r = impact_paths(kg, node, ASSETS[asset][2])
        score += np.sign(chg) * np.sign(r["net"]) if r["paths"] else 0
        best = r["paths"][0] if r["paths"] else None
        chain = " → ".join(kg.label(n) for n in best["nodes"]) if best else "không có đường"
        lines.append(f"{kg.label(node)} {vn(chg, 2, True)}% trong 20 phiên; theo đồ thị tri thức, {kg.label(node)} "
                     f"tăng thì tác động lên tài sản là {r['verdict']} (kênh: {chain}).")
    return " ".join(lines), {"kg_score": float(score)}


def risk(past, asset):
    p = past[ASSETS[asset][0]].loc[RISK_FROM:].iloc[-250:]
    r = np.log(p).diff()
    vol, vol_all = r.iloc[-20:].std() * math.sqrt(250) * 100, r.std() * math.sqrt(250) * 100
    dd = 100 * (p.iloc[-1] / p.max() - 1)
    r20 = 100 * (p / p.shift(HORIZON) - 1).dropna()
    text = (f"Độ biến động 20 phiên quy năm {vn(vol)}% (cả {len(p)} phiên gần nhất {vn(vol_all)}%). Đang thấp hơn đỉnh "
            f"của {len(p)} phiên này {vn(abs(dd))}%. Trong giai đoạn đó, lợi suất 20 phiên dương ở "
            f"{vn(100 * (r20 > 0).mean(), 0)}% số cửa sổ, phân vị xấu 5% là {vn(np.percentile(r20, 5), sign=True)}%.")
    return text, {"vol20": float(vol)}


# ============================================================ tác tử
FORMAT = ('Viết tối đa ba câu lập luận bằng tiếng Việt, rồi một dòng JSON đúng mẫu: '
          '{"huong": "TANG" hoặc "GIAM", "ty_trong": số nguyên 0-100, "ly_do": "một câu"}. '
          '"huong" là dự đoán giá sau 20 phiên so với hôm nay; "ty_trong" là phần trăm vốn đặt vào tài sản, còn lại giữ tiền mặt.')
ROLES = {"Kỹ thuật": "Bạn là chuyên viên phân tích kỹ thuật, chỉ dựa vào giá và chỉ báo.",
         "Vĩ mô/KG": "Bạn là chuyên viên vĩ mô, dựa vào tỷ giá, USD và quan hệ nhân quả trong đồ thị tri thức.",
         "Rủi ro": "Bạn là chuyên viên quản trị rủi ro, ưu tiên bảo toàn vốn nhưng phải nêu xác suất công bằng."}
JSON_RE = re.compile(r"\{[^{}]*\}", re.S)


def parse(text):
    for m in reversed(JSON_RE.findall(text or "")):
        try:
            d = json.loads(m)
        except json.JSONDecodeError:
            continue
        h = str(d.get("huong", "")).upper().replace("Ă", "A").replace("Ả", "A")
        if h in ("TANG", "GIAM"):
            try:
                w = min(100, max(0, int(float(d.get("ty_trong", 0)))))
            except (TypeError, ValueError):
                continue
            return {"huong": h, "ty_trong": w, "ly_do": str(d.get("ly_do", ""))}
    return None


def ask(sender, to, system, user, max_new=260):
    """Một lượt gọi, không ra JSON hợp lệ thì hỏi lại đúng một lần; token của lượt hỏi lại vẫn được ghi."""
    text = yield Call(sender, to, system, user, max_new)
    if parse(text) is None:
        text = yield Call(sender, to, system, f"{user}\n\nBản nháp:\n{text[-500:]}\n\nChỉ viết lại một dòng JSON đúng mẫu.", 120)
    return text


def header(item):
    return f"Tài sản: {ASSETS[item['asset']][1]}. Thời điểm: hôm nay, không cho biết ngày. Chân trời: 20 phiên."


def single(item):
    user = f"{header(item)}\nKỹ thuật: {item['obs']['Kỹ thuật']}\nVĩ mô: {item['obs']['Vĩ mô/KG']}\nRủi ro: {item['obs']['Rủi ro']}"
    text = yield from ask("Tác tử đơn", "Người dùng", f"Bạn là nhà phân tích đầu tư. {FORMAT}", user)
    return {"answer": parse(text), "rounds": 1}


def council(item):
    """Vòng 1 độc lập, mỗi vai chỉ thấy dữ liệu của mình; bất đồng về hướng thì đọc chéo một vòng; điều phối chốt JSON."""
    said = {}
    for name, role in ROLES.items():
        yield Note(f"Công cụ {name}", name, item["obs"][name])
        said[name] = yield from ask(name, "Hội đồng", f"{role} {FORMAT}", f"{header(item)}\nDữ liệu của bạn: {item['obs'][name]}")
    first = {k: parse(v) for k, v in said.items()}
    dirs = {v["huong"] for v in first.values() if v}
    rounds, last = 1, dict(first)
    if len(dirs) > 1:
        rounds, new = 2, {}
        for name, role in ROLES.items():
            others = "\n".join(f"{k}: {v}" for k, v in said.items() if k != name)
            user = (f"{header(item)}\nDữ liệu của bạn: {item['obs'][name]}\nÝ kiến trước của bạn: {said[name]}\n\n"
                    f"Ý kiến các vai khác:\n{others}\n\nNêu điểm yếu nhất trong lập luận của họ, rồi giữ hoặc đổi ý kiến.")
            new[name] = yield from ask(name, "Hội đồng", f"{role} {FORMAT}", user)
        said, last = new, {k: parse(v) for k, v in new.items()}
    record = "\n\n".join(f"{k}: {v}" for k, v in said.items())
    text = yield from ask("Điều phối", "Người dùng",
                          "Bạn là người điều phối hội đồng đầu tư, cân nhắc bằng chứng chứ không đếm phiếu. " + FORMAT,
                          f"{header(item)}\nBiên bản hội đồng:\n{record}\n\nRa quyết định cuối.")
    return {"answer": parse(text), "rounds": rounds, "first": first, "last": last}


SYSTEMS = {"single": single, "council": council}


# ============================================================ dữ liệu
def items():
    df, kg = market_frame(), build_finance_kg()
    out = []
    for month in MONTHS:
        day = df.loc[month].index[0]
        i = df.index.get_loc(day)
        past = df.iloc[:i + 1]
        for asset, (col, _, _) in ASSETS.items():
            t, ft = technical(past, asset)
            m, fm = macro(past, asset, kg)
            r, fr = risk(past, asset)
            fwd = float(df[col].iloc[i + HORIZON] / df[col].iloc[i] - 1)
            out.append({"id": f"{asset}-{day:%Y-%m-%d}", "asset": asset, "date": f"{day:%Y-%m-%d}",
                        "end": f"{df.index[i + HORIZON]:%Y-%m-%d}",
                        "obs": {"Kỹ thuật": t, "Vĩ mô/KG": m, "Rủi ro": r}, "facts": {**ft, **fm, **fr}, "fwd": fwd})
    return out


# ============================================================ chấm
def wilson(k, n, z=1.96):
    p, d = k / n, 1 + z * z / n
    c, h = (p + z * z / (2 * n)) / d, z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / d
    return [c - h, c + h]


def score(data):
    from scipy.stats import binomtest
    rows = [json.loads(s) for s in TRACE.read_text(encoding="utf-8").splitlines()]
    got = {(r["id"], r["system"]): r for r in rows}
    data = [d for d in data if all((d["id"], s) in got for s in SYSTEMS)]
    fwd = np.array([d["fwd"] for d in data])
    up = fwd > 0
    dec = {}
    for s in SYSTEMS:
        a = [got[d["id"], s]["answer"] for d in data]
        dec[s] = (np.array([x["huong"] == "TANG" if x else False for x in a]), np.array([x["ty_trong"] / 100 if x else 0 for x in a]),
                  sum(x is None for x in a))
    mom = np.array([d["facts"]["ret20"] > 0 for d in data])
    dec["momentum"] = (mom, mom.astype(float), 0)
    dec["hold"] = (np.ones(len(data), bool), np.ones(len(data)), 0)
    votes = [[v["huong"] == "TANG" for v in got[d["id"], "council"]["first"].values() if v] for d in data]
    vote = np.array([sum(v) * 2 > len(v) for v in votes])
    dec["vote"] = (vote, vote.astype(float), 0)
    out = {"n": len(data), "n_dates": len(MONTHS), "horizon": HORIZON, "model": "qwen2.5:7b",
           "first_date": data[0]["date"], "last_date": data[-1]["date"], "up": int(up.sum()), "up_rate": float(up.mean()),
           "fwd_mean": float(fwd.mean()), "systems": {}}
    for s, (d, w, bad) in dec.items():
        hit, pnl = d == up, w * fwd
        r = {"hits": int(hit.sum()), "acc": float(hit.mean()), "wilson": wilson(int(hit.sum()), len(hit)), "said_up": int(d.sum()),
             "weight": float(w.mean()), "ret": float(pnl.mean()), "worst": float(pnl.min()),
             # mua hết khi đoán TANG, giữ tiền khi đoán GIAM: so được với quán tính, không phụ thuộc cách LLM hiểu ty_trong
             "ret_sig": float((d * fwd).mean()), "worst_sig": float((d * fwd).min()), "down_heavy": int((~d & (w >= 0.5)).sum()), "sd": float(pnl.std(ddof=1)), "bad_json": bad}
        for a in ASSETS:
            m = np.array([x["asset"] == a for x in data])
            r[a] = {"hits": int(hit[m].sum()), "n": int(m.sum()), "acc": float(hit[m].mean()), "ret": float(pnl[m].mean()), "up": int(up[m].sum())}
        if s in SYSTEMS:
            t = [got[x["id"], s] for x in data]
            r.update(tokens=float(np.mean([x["tokens"] for x in t])), seconds=float(np.mean([x["seconds"] for x in t])),
                     calls=float(np.mean([x["llm_calls"] for x in t])))
        out["systems"][s] = r
    c, base = dec["council"], out["systems"]
    base["council"]["tokens_x"] = base["council"]["tokens"] / base["single"]["tokens"]
    base["council"]["seconds_x"] = base["council"]["seconds"] / base["single"]["seconds"]
    rng = np.random.default_rng(SEED)
    out["pairs"] = {}
    for s in ("single", "momentum", "hold"):
        a, b = c[0] == up, dec[s][0] == up
        win, lose = int((a & ~b).sum()), int((~a & b).sum())
        diff = (c[0] * 1.0 - dec[s][0]) * fwd
        # lấy mẫu lại theo ngày: hai tài sản cùng ngày không độc lập
        days = np.array([x["date"] for x in data])
        g = np.array([diff[days == d].mean() for d in np.unique(days)])
        boot = g[rng.integers(0, len(g), (5000, len(g)))].mean(1)
        out["pairs"][s] = {"win": win, "lose": lose, "p": float(binomtest(win, win + lose).pvalue) if win + lose else 1.0,
                           "ret_diff": float(diff.mean()), "ci_lo": float(np.percentile(boot, 2.5)), "ci_hi": float(np.percentile(boot, 97.5))}
    cr = [got[d["id"], "council"] for d in data]
    deb = [i for i, r in enumerate(cr) if r["rounds"] > 1]
    flips = {n: sum(bool(cr[i]["first"][n] and cr[i]["last"][n] and cr[i]["first"][n]["huong"] != cr[i]["last"][n]["huong"]) for i in deb) for n in ROLES}
    out["process"] = {"debated": len(deb), "flips": dict(zip(("tech", "macro", "risk"), flips.values())), "flips_all": sum(flips.values()),
                      "agree_after": sum(len({v["huong"] for v in cr[i]["last"].values() if v}) == 1 for i in deb),
                      "against_vote": int((c[0] != vote).sum()), "against_vote_right": int(((c[0] != vote) & (c[0] == up)).sum()),
                      "same_as_single": int((c[0] == dec["single"][0]).sum())}
    out["roles"] = {}
    for key, n in zip(("tech", "macro", "risk"), ROLES):
        v = np.array([bool(r["first"][n] and r["first"][n]["huong"] == "TANG") for r in cr])
        out["roles"][key] = {"hits": int((v == up).sum()), "acc": float((v == up).mean()), "said_up": int(v.sum())}
    out["rows"] = [{"id": d["id"], "asset": d["asset"], "date": d["date"], "end": d["end"], "fwd": d["fwd"], "ret20": d["facts"]["ret20"],
                    **{s: {k: v for k, v in (got[d["id"], s]["answer"] or {}).items()} for s in SYSTEMS}, "rounds": got[d["id"], "council"]["rounds"]}
                   for d in data]
    (METRICS / "finance_debate.json").write_text(json.dumps(out, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps({k: v for k, v in out.items() if k != "rows"}, ensure_ascii=False, indent=1))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit", type=int)
    ap.add_argument("--score", action="store_true")
    a = ap.parse_args()
    data = items()
    if a.score:
        return score(data)
    from tlf.ch6_llm import gpu_session, open_llm
    METRICS.mkdir(parents=True, exist_ok=True)
    trace = TRACE if not a.limit else TRACE.with_name("finance_debate_smoke.jsonl")
    done = {(r["id"], r["system"]) for r in map(json.loads, trace.read_text(encoding="utf-8").splitlines())} if trace.exists() else set()
    with gpu_session("qwen2.5-7b"):
        llm = open_llm("qwen2.5-7b")
        for d in data[:a.limit]:
            for name, arch in SYSTEMS.items():
                if (d["id"], name) in done:
                    continue
                run = run_to_end(arch(d), llm)
                row = {"id": d["id"], "system": name, "date": d["date"], "fwd": d["fwd"], **run.result,
                       "tokens": run.meter["tokens_in"] + run.meter["tokens_out"], "llm_calls": run.meter["llm_calls"],
                       "seconds": round(run.wall_s, 2), "messages": run.messages}
                with open(trace, "a", encoding="utf-8") as f:
                    f.write(json.dumps(row, ensure_ascii=False) + "\n")
                print(d["id"], name, run.result["answer"], f"{100 * d['fwd']:+.1f}%", run.wall_s, flush=True)
    if not a.limit:
        score(data)


if __name__ == "__main__":
    main()
