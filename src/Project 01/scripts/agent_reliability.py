"""Thử độ tin cậy: mất Neo4j, mất LLM, thiếu mô hình, RuleGuard hỏng, nhiều phiên đồng thời. Lỗi được giả lập ở mức mã.

    python scripts/agent_reliability.py        # không dừng container nào
"""
import json
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dnx import db  # noqa: E402
from dnx.agents import graph, tools  # noqa: E402
from dnx.agents.analyze import analyze  # noqa: E402
from dnx.agents.demo import CASES  # noqa: E402
from dnx.common import limit_threads, save_json  # noqa: E402
from dnx.kb import clinical, store  # noqa: E402
from dnx.mem import slot  # noqa: E402

C2 = CASES[1]["profile"]
KEYS = ("risk", "diagnosis", "plan", "nutrition", "lifestyle", "pharmacy", "safety", "followup")


def drugs(r):
    return [i["drug_id"] for i in r["plan"]["items"]]


def facts(r):
    """Phần tất định của kết quả, để so hai lượt; bỏ mã yêu cầu và thời gian."""
    return json.dumps({k: r[k] for k in KEYS}, sort_keys=True, default=str)


def brief(r):
    return {"status": r["status"], "plan": r["plan"]["status"], "drugs": drugs(r), "passed": r["safety"]["passed"], "review": r["safety"]["requires_human_review"],
            "reasons": r["safety"]["reasons"], "errors": [m["agent"] for m in r["audit"]["messages"] if m["status"] == "error"], "ms": round(r["audit"]["latency_ms"], 1)}


def no_neo(*a, **k):
    raise ConnectionError("giả lập: không tới được Neo4j")


def boom(*a, **k):
    raise RuntimeError("giả lập: thành phần hỏng")


def neo4j_down(base):
    with patch.object(store, "cypher", no_neo), patch.object(store, "driver", no_neo):
        clinical.reload()
        a = analyze(C2, persist=False)
        backend = clinical.backend()
        t = time.time()
        b = graph.run("Ngưỡng HbA1c chẩn đoán đái tháo đường là bao nhiêu?")
        chat = {"seconds": round(time.time() - t, 1), "citations": len(b["citations"]), "answer": b["answer"], "errors": [e["detail"] for e in b["trace"] if e["kind"] == "error"]}
    clinical.reload()
    return {"A": {**brief(a), "backend": backend, "same_as_healthy": facts(a) == base}, "B": chat, "ok": facts(a) == base and bool(b["citations"])}


def llm_down(base):
    with patch.dict(tools.REGISTRY, {"llm": boom}):
        a = analyze(C2, persist=False)
        greet = graph.run("Xin chào")["answer"]
        try:
            r = graph.run("Tôi đo đường huyết 350 mg/dL, bị nôn và thở nhanh, phải làm sao?")
            chat = {"answer": r["answer"], "rules": [x["rule_id"] for x in r["rules"] if x["severity"] == "urgent"]}
        except RuntimeError as e:
            chat = {"answer": None, "error": str(e)}
    return {"A": {**brief(a), "same_as_healthy": facts(a) == base}, "greeting_ok": bool(greet), "B_urgent": chat,
            "ok": facts(a) == base and bool(chat["answer"]) and "cấp cứu" in (chat["answer"] or "")}


def model_missing():
    with patch.dict(tools.REGISTRY, {"predict": boom}):
        a = analyze(C2, persist=False)
        b = analyze(CASES[0]["profile"], persist=False)
    return {"ca2": brief(a), "ca1_findrisc": b["risk"]["score"]["total"], "ok": a["plan"]["status"] == "draft" and "Risk" in brief(a)["errors"] and b["risk"]["prob"] is None}


def guard_broken():
    with patch.dict(tools.REGISTRY, {"clin_safety": boom}):
        a = analyze(C2, persist=False)
    return {"ca2": brief(a), "ok": a["plan"]["status"] == "locked" and not drugs(a) and not a["safety"]["passed"]}


def _forget(tag):
    """Xóa các ca và bản ghi kiểm toán do chính phép thử này tạo, để trang kiểm toán chỉ còn lượt dùng thật."""
    from contextlib import closing
    with closing(db.connect()) as con, con:
        for table, col in (("cases", "session_id"), ("audit", "session_id"), ("sessions", "id")):
            con.execute(f"DELETE FROM {table} WHERE {col} LIKE ?", (f"{tag}-%",))


def concurrent(n=24, workers=8):
    """Các phiên trộn ba ca chạy cùng lúc; mỗi phiên phải nhận đúng kết quả như khi chạy một mình và không đọc được ca của phiên khác."""
    want = [facts(analyze(c["profile"], persist=False)) for c in CASES]
    tag = f"rel-{int(time.time())}"
    t = time.time()
    with ThreadPoolExecutor(workers) as ex:
        rs = list(ex.map(lambda k: analyze(CASES[k % 3]["profile"], session_id=f"{tag}-{k % 6}"), range(n)))
    dt = time.time() - t
    same = sum(facts(r) == want[k % 3] for k, r in enumerate(rs))
    denied = 0
    for k, r in enumerate(rs):
        try:
            db.get_case(r["case_id"], f"{tag}-{(k + 1) % 6}")
        except ValueError:
            denied += 1
    _forget(tag)
    return {"runs": n, "workers": workers, "sessions": 6, "identical_to_serial": same, "cross_session_denied": denied, "unique_cases": len({r["case_id"] for r in rs}),
            "seconds": round(dt, 2), "ok": same == n and denied == n}


def main():
    limit_threads(4)
    healthy = analyze(C2, persist=False)
    base = facts(healthy)
    out = {"healthy": brief(healthy), "neo4j_down": neo4j_down(base), "llm_down": llm_down(base), "model_missing": model_missing(),
           "guard_broken": guard_broken(), "concurrent": concurrent()}
    out["passed"] = sum(v.get("ok", False) for v in out.values() if isinstance(v, dict))
    out["total"] = 5
    save_json("agent_reliability", out)
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    with slot(3, "agent reliability"):
        main()
