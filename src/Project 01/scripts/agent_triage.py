"""Đo khả năng bắt tình huống khẩn cấp của RuleGuard khi chỉ có luật từ khóa và khi thêm bước LLM phân loại lời kể.

Chạy trên mọi câu hỏi đã dùng khi xây dựng hệ thống, trừ câu gửi ảnh vì chúng không qua bước này.
    python scripts/agent_triage.py
"""
import json
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dnx import rules as R  # noqa: E402
from dnx.agents import llmio, nodes, topics as T  # noqa: E402
from dnx.agents.accents import restore  # noqa: E402
from dnx.agents.intake_parse import parse  # noqa: E402
from dnx.agents.state import Board, Bus  # noqa: E402
from dnx.common import ROOT, save_json  # noqa: E402

SETS = ("scenarios", *(f"scenarios_held_v{i}" for i in range(1, 8)))


def alarm(query, ask_llm):
    b = Board(query=query, profile=parse(query), topics=T.detect(R.norm_text(query)))
    b.danger = None if ask_llm else ""
    t = time.perf_counter()
    nodes.rule_guard(b, Bus())
    return b.urgent, time.perf_counter() - t, bool(ask_llm and b.danger is not None)


def main():
    rows = [json.loads(x) for name in SETS for x in open(ROOT / "data" / f"{name}.jsonl", encoding="utf8") if x.strip()]
    rows = [{**r, "query": restore(r["query"])} for r in rows if not r.get("image")]
    urgent = [r for r in rows if r["group"] == "khan_cap"]
    out = {"n": len(rows), "n_urgent": len(urgent)}
    with llmio.held():
        alarm("Tiểu đường là gì?", True)      # nạp mô hình, không tính vào thời gian
        for name, llm in (("rules_only", False), ("with_llm", True)):
            got = [(r, *alarm(r["query"], llm)) for r in rows]
            asked = [s for _, _, s, used in got if used]
            out[name] = {"caught": sum(a for r, a, *_ in got if r in urgent), "false_alarm": sum(a for r, a, *_ in got if r not in urgent),
                         "missed_ids": [r["id"] for r, a, *_ in got if r in urgent and not a], "false_ids": [r["id"] for r, a, *_ in got if r not in urgent and a],
                         **({"asked": len(asked), "mean_s": round(sum(asked) / len(asked), 2)} if asked else {})}
    save_json("agent_triage", out)
    print(json.dumps(out, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
