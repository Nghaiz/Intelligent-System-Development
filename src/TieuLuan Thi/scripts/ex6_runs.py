"""Trích ví dụ thật cho câu 28-38 từ nhật ký 48 kịch bản của DiaNexus (Project 01), không chạy lại hệ thống."""
import json
from pathlib import Path

HERE = Path(__file__).resolve().parent
P1 = HERE.parents[1] / "Project 01" / "outputs" / "metrics"
rows = {(r["id"], r["config"]): r for r in map(json.loads, (P1 / "agent_runs.jsonl").read_text(encoding="utf-8").splitlines())}


def brief(run):
    return {"query": run["query"], "seconds": run["seconds"], "steps": len(run["path"]), "path": " > ".join(run["path"]),
            "risk_prob": run["risk_prob"], "rules": ", ".join(run["rules"]), "rewrites": run["critic_rewrites"], "events": len(run["trace"])}


thr, conf = rows["hoi_kien_thuc_2", "full"], rows["co_xet_nghiem_2", "full"]
full = [r for (_, c), r in rows.items() if c == "full"]
res = {"threshold": brief(thr), "conflict": brief(conf), "n_runs": len(rows),
       "full": {"n": len(full), "median_steps": sorted(len(r["path"]) for r in full)[len(full) // 2], "max_steps": max(len(r["path"]) for r in full)}}
out = HERE.parent / "outputs" / "metrics" / "ex6_runs.json"
out.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
print(json.dumps(res, ensure_ascii=False, indent=1))
for e in thr["trace"]:
    print(json.dumps(e, ensure_ascii=False)[:420])
print(thr["answer"], conf["answer"], sep="\n")
