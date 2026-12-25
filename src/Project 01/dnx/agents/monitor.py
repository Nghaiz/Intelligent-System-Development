"""Monitor: dựng AuditRecord của một lượt chạy, ghi SQLite và outputs/logs/audit.jsonl."""
import json
import threading
import time

from ..common import LOGS, _to_py

AUDIT_FILE = LOGS / "audit.jsonl"
VERSION = "2.0"
_lock = threading.Lock()


def message(request_id, agent, status, payload=None, evidence=(), latency_ms=0.0):
    return {"request_id": request_id, "agent": agent, "status": status, "payload": payload or {}, "evidence": list(evidence),
            "version": VERSION, "latency_ms": round(latency_ms, 3)}


def record(result, flow="A"):
    """Bản ghi kiểm toán gọn: ai chạy, mất bao lâu, trạng thái, lý do cần người xem lại."""
    safety, audit = result.get("safety") or {}, result["audit"]
    return {"request_id": result["request_id"], "case_id": result.get("case_id"), "session_id": result.get("session_id"),
            "ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "flow": flow, "status": result["status"],
            "agents": [{"agent": m["agent"], "status": m["status"], "latency_ms": m["latency_ms"]} for m in audit["messages"]],
            "latency_ms": audit["latency_ms"], "requires_human_review": bool(safety.get("requires_human_review")),
            "reasons": safety.get("reasons") or [], "alerts": [a["id"] for a in safety.get("alerts") or []]}


def write(rec, result=None):
    """Ghi hồ sơ ca (nếu có) và bản ghi kiểm toán; JSONL là bản sao để đọc được khi không mở SQLite."""
    from .. import db
    if result is not None:
        db.save_case(result)
    db.save_audit(rec)
    with _lock, open(AUDIT_FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps(rec, ensure_ascii=False, default=_to_py) + "\n")
