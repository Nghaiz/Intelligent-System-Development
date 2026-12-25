"""Xuất câu trả lời đã lưu kèm đúng các bằng chứng và dữ liệu hệ thống đã dùng, để người đọc đối chiếu nội dung từng câu.

    python scripts/agent_review_dump.py D:/thu_muc_ra            # bộ phát triển
    python scripts/agent_review_dump.py D:/thu_muc_ra --held     # bộ câu hỏi mới gần nhất
    python scripts/agent_review_dump.py D:/thu_muc_ra --held v2  # bộ cũ hơn; mã đã đổi nên số thứ tự bằng chứng có thể lệch
Nguồn đã dẫn lấy từ bản ghi lúc chạy; các bằng chứng khác được dựng lại với LLM giả.
"""
import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))

from agent_eval import ROOT, RUNS, SCEN, demo_case  # noqa: E402
from dnx.agents import graph, textcheck as C, tools, writer  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("out", type=Path)
ap.add_argument("--held", nargs="?", const="", default=None)
a = ap.parse_args()
tag = f"_{a.held}" if a.held else ""
scen_file = SCEN if a.held is None else SCEN.with_name(f"scenarios_held{tag}.jsonl")
runs_file = RUNS if a.held is None else (ROOT / "outputs" / "logs" if tag else RUNS.parent) / f"agent_runs_held{tag}.jsonl"
runs = {r["id"]: r for r in map(json.loads, runs_file.read_text(encoding="utf-8").splitlines()) if r["config"] == "full"}
boards, compose = [], writer.compose
writer.compose = lambda b, body: (boards.append(b), compose(b, body))[1]
tools.REGISTRY["llm"] = lambda *_a, **_k: ("1", {})
a.out.mkdir(parents=True, exist_ok=True)
n = 0
for s in map(json.loads, scen_file.read_text(encoding="utf-8").splitlines()):
    r = runs[s["id"]]
    boards.clear()
    graph.run(s["query"], history=s.get("history"), image=(ROOT / s["image"]).read_bytes() if s.get("image") else None, case=demo_case(s["case"]) if s.get("case") else None)
    if not boards:
        continue      # câu chào, câu từ chối và câu hỏi lại không có bằng chứng để đối chiếu
    b = boards[-1]
    past = "".join(f"  Người dùng: {h['q']}\n  DiaNexus: {h['a']}\n" for h in s.get("history") or [])
    by_code = " ".join(b.said) or "(không có)"
    used = "\n".join(f"[{c['n']}] {c['title']}: {c['quote']}" for c in r.get("citations") or []) or "(không có)"
    found = "\n".join(f"- {e['title']}: {C.excerpt(e['text'], r['answer'], 0, 700)}" for e in b.evidence)
    (a.out / f"{s['id']}.txt").write_text(
        f"CÂU HỎI: {s['query']}\n{'LƯỢT TRƯỚC:' + chr(10) + past if past else ''}\nTRẢ LỜI:\n{r['answer']}\n\nPHẦN DO MÃ VIẾT: {by_code}\nGỌI LLM: {'có' if r['llm_calls'] else 'không'}\n\n"
        f"NGUỒN MÀ CÂU TRẢ LỜI DẪN (đoạn trích lúc chạy):\n{used}\n\nCÁC BẰNG CHỨNG TÌM ĐƯỢC CHO CÂU HỎI NÀY:\n{found}\n\nHỒ SƠ ĐỌC TỪ CÂU HỎI: {json.dumps(b.profile, ensure_ascii=False)}\n", encoding="utf-8")
    n += 1
print(n, "tệp")
