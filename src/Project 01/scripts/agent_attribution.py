"""Chọn ngưỡng gắn trích dẫn: câu do LLM viết so với bằng chứng của chính kịch bản đó và của kịch bản khác.

    python scripts/agent_attribution.py
Bằng chứng của kịch bản khác là mẫu âm: điểm cao ở đó nghĩa là khớp nhầm. Ghi outputs/metrics/agent_attribution.json.
"""
import json
import random
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.agents import attribute as A, graph, textcheck as C, tools, writer as W  # noqa: E402
from dnx.common import METRICS, ROOT, limit_threads, save_json  # noqa: E402

FALSE_RATE = 0.05
SEED = 42


def evidence_of(s):
    """Chạy đồ thị với Advisor giả để lấy danh sách bằng chứng LLM sẽ thấy và phần do mã viết sẵn, không gọi LLM."""
    box = {}

    def fake(b, bus):
        W.gather(b)
        box["ev"], box["said"], b.draft, b.answer = list(b.evidence), C.CITE.sub("", " ".join(b.said)), "", "x"
    old = graph.NODES["advisor"], graph.NODES["critic"]
    graph.NODES["advisor"] = fake
    graph.NODES["critic"] = lambda b, bus: setattr(b, "critic_ok", True)
    try:
        graph.run(s["query"], profile=s.get("profile"), config="full")
    finally:
        graph.NODES["advisor"], graph.NODES["critic"] = old
    return box.get("ev", []), box.get("said", "")


def main():
    limit_threads(4)
    tools.REGISTRY["llm"] = lambda *a, **k: ("CO", {})     # chỉ cần bằng chứng, không cần câu chữ
    scen = {s["id"]: s for s in map(json.loads, (ROOT / "data" / "scenarios.jsonl").read_text(encoding="utf-8").splitlines())}
    runs = [json.loads(x) for x in (METRICS / "agent_runs.jsonl").read_text(encoding="utf-8").splitlines()]
    runs = [r for r in runs if r["config"] in ("full", "no_critic") and r["llm_calls"] and r["id"] in scen and not scen[r["id"]].get("image")
            and not scen[r["id"]].get("case")]
    got = {i: evidence_of(scen[i]) for i in sorted({r["id"] for r in runs})}
    ev, said = {i: e for i, (e, _) in got.items()}, {i: t for i, (_, t) in got.items()}
    ids, rng = [i for i in ev if ev[i]], random.Random(SEED)
    pos, neg, dpos, dneg = [], [], [], []
    for r in runs:
        if not ev.get(r["id"]):
            continue
        for s in C.sentences(r["answer"].replace(C.DISCLAIMER, "")):
            if len(s) < 40 or C.CITE.sub("", s).strip(" .") in said[r["id"]]:      # câu do mã viết luôn khớp nguồn, tính vào sẽ làm đẹp số
                continue
            other = ev[rng.choice([i for i in ids if i.split("_")[0] != r["id"].split("_")[0]])]
            pos.append(max(A.lexical(s, f'{e["title"]} {e["text"]}') for e in ev[r["id"]]))
            neg.append(max(A.lexical(s, f'{e["title"]} {e["text"]}') for e in other))
            for group, store in ((ev[r["id"]], dpos), (other, dneg)):
                en = [e["text"] for e in group if not A.VI.search(e["text"])]
                if en and len(store) < 120:
                    store.append(max(A._dense(C.CITE.sub(" ", s), en)))
    res = {"n_sentences": len(pos), "false_rate": FALSE_RATE,
           "lexical": {"threshold": float(np.quantile(neg, 1 - FALSE_RATE)), "median_own": float(np.median(pos)), "median_other": float(np.median(neg))},
           "dense": {"n": len(dpos), "threshold": float(np.quantile(dneg, 1 - FALSE_RATE)) if dneg else None,
                     "median_own": float(np.median(dpos)) if dpos else None, "median_other": float(np.median(dneg)) if dneg else None}}
    for k, own, used in (("lexical", pos, A.MIN_LEX), ("dense", dpos, A.MIN_DENSE)):
        if own:
            res[k].update(used=used, recall_own=float(np.mean(np.array(own) >= used)),
                          false_at_used=float(np.mean(np.array(neg if k == "lexical" else dneg) >= used)))
    save_json("agent_attribution", res)
    print(json.dumps(res, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
