"""Đánh giá truy xuất sau khi thêm QĐ 5481: 174 câu cũ (đáp án vàng giữ nguyên) và 30 câu mới, năm chế độ. Chạy: clin_rag_eval.py"""
import json
import re
import statistics
import sys
import time
from contextlib import nullcontext
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from dnx.common import limit_threads, load_json, save_json  # noqa: E402
from dnx.gpu import heavy  # noqa: E402
from dnx.kb import qd5481 as Q, search as K, store  # noqa: E402
from dnx.kb.eval_hand import HAND  # noqa: E402
from dnx.kb.eval_qd5481 import QUESTIONS  # noqa: E402
from dnx.mem import slot  # noqa: E402
from dnx.runlog import log_run  # noqa: E402
from kb_eval import GOLD, rank_metrics  # noqa: E402

KEEP = ("hit@1", "hit@5", "mrr", "ndcg")


def new_questions():
    rows = [r for r in store.chunks()[0] if r["doc_id"] == Q.DOC_ID]
    out = []
    for q, page, must, ans in QUESTIONS:
        gold = [r["chunk_id"] for r in rows if all(re.search(p, r["text"]) for p in must)]
        if not gold:
            raise ValueError(f"không có đoạn vàng: {q}")
        out.append({"q": q, "gold": gold, "page": page, "answer": ans})
    return out


def regold(old):
    """Câu tự viết cũ có đáp án vàng xác định bằng regex; quét lại trên kho mới để đoạn QĐ 5481 trả lời đúng cũng được tính."""
    must = {q: [re.compile(p, re.I) for p in ps] for q, _, ps, _ in HAND}
    rows = [r for r in store.chunks()[0] if r["doc_id"] == Q.DOC_ID]
    return [q["gold"] + [r["chunk_id"] for r in rows if all(x.search(r["text"]) for x in must[q["q"]])] if q["kind"] == "hand" else q["gold"] for q in old]


def agg(rows):
    return {k: statistics.fmean(r[k] for r in rows) for k in KEEP} | {"n": len(rows)}


def main():
    t0 = time.time()
    old = json.loads(GOLD.read_text(encoding="utf-8"))["questions"]
    new = new_questions()
    wide = regold(old)
    before = load_json("rag_eval")["modes"]
    res = {"n_old": len(old), "n_new": len(new), "modes": {}, "per_question": [dict(q=q["q"], page=q["page"], n_gold=len(q["gold"]), answer=q["answer"], rank={}) for q in new]}
    for m in K.MODES:
        rr = m == "hybrid_rerank"
        with slot(3, "clin rag eval") if rr else nullcontext(), heavy("clin rag eval") if rr else nullcontext():
            K.search("khởi động", 3, m)
            mets, ms, share = {"old": [], "wide": [], "new": []}, [], 0
            for name, qs in (("old", old), ("new", new)):
                for i, q in enumerate(qs):
                    t1 = time.perf_counter()
                    hits = K.search(q["q"], 10, m)
                    ms.append((time.perf_counter() - t1) * 1000)
                    if rr and "rerank" not in hits[0]["retrievers"]:
                        raise RuntimeError("rerank không chạy")
                    r = rank_metrics([h["chunk_id"] for h in hits], q["gold"])
                    mets[name].append(r)
                    if name == "new":
                        res["per_question"][i]["rank"][m] = r["first_rank"]
                    else:
                        mets["wide"].append(rank_metrics([h["chunk_id"] for h in hits], wide[i]))
                        share += any(h["chunk_id"].startswith(Q.DOC_ID) for h in hits[:5])
        res["modes"][m] = {"old_before": {k: before[m]["all"][k] for k in KEEP}, "old_after": agg(mets["old"]), "old_after_regold": agg(mets["wide"]), "new": agg(mets["new"]),
                           "latency_ms_p50": statistics.median(ms), "old_questions_with_qd5481_in_top5": share}
        print(m, json.dumps(res["modes"][m]), flush=True)
    res["note"] = "Câu mới tính đoạn vàng chỉ trong QĐ 5481; đoạn của nguồn khác trả lời đúng vẫn bị tính sai nên số là cận dưới."
    res["note_old"] = "old_after giữ nguyên đáp án vàng cũ; old_after_regold tính thêm đoạn QĐ 5481 khớp regex của 42 câu tự viết."
    res["device"] = "e5 trên CPU, reranker trên GPU float16"
    save_json("clin_rag_eval", res)
    log_run("rag", "qd5481_30", "retrieval_5_modes", "dnx.kb", {m: v["new"]["mrr"] for m, v in res["modes"].items()}, time.time() - t0)


if __name__ == "__main__":
    limit_threads(8)
    main()
