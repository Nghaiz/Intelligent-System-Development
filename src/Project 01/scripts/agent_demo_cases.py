"""Chạy ba ca mẫu qua luồng phân tích thật (mô hình, Neo4j) và lưu nguyên kết quả vào outputs/metrics/demo_cases.json."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from dnx.agents.analyze import analyze  # noqa: E402
from dnx.agents.catalog import graphs  # noqa: E402
from dnx.agents.demo import CASES  # noqa: E402
from dnx.common import limit_threads, save_json  # noqa: E402
from dnx.kb import clinical  # noqa: E402
from dnx.mem import slot  # noqa: E402

if __name__ == "__main__":
    limit_threads(4)
    with slot(2, "ca mẫu"):
        analyze(CASES[1]["profile"], persist=False)     # nạp mô hình trước để độ trễ ghi lại là độ trễ lúc phục vụ
        out = [{"id": c["id"], "title": c["title"], "subtitle": c["subtitle"], "result": analyze(c["profile"], persist=False)} for c in CASES]
    save_json("demo_cases", {"backend": clinical.backend(), "cases": out})
    save_json("agent_graphs_v2", graphs())
    for c in out:
        r = c["result"]
        print(c["id"], r["diagnosis"]["code"], r["plan"]["tier"], [i["drug_id"] for i in r["plan"]["items"]], r["followup"]["window"],
              r["safety"]["reasons"], round(r["audit"]["latency_ms"], 1), "ms")
