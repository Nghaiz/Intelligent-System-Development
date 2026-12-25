"""SQLite dùng chung `data/dianexus.db` (WAL): bảng dữ liệu do scripts/data_load.py nạp, bảng vận hành do DDL dưới đây.

Mỗi lời gọi ghi mở rồi đóng kết nối riêng nên an toàn giữa nhiều luồng/tiến trình của web và tác tử.
"""
import json
import sqlite3
import threading
import time
from contextlib import closing

from .common import DATA, _to_py

DB_PATH = DATA / "dianexus.db"
DATA_TABLES = ("patients_lab", "brfss", "hospital", "pima", "frankfurt")
_init_lock = threading.Lock()
OPS_TABLES = ("sessions", "messages", "predictions", "agent_events", "screenings", "feedback", "cases", "audit")

_DDL = """
CREATE TABLE IF NOT EXISTS sessions(
  id TEXT PRIMARY KEY, created_at TEXT NOT NULL, title TEXT);
CREATE TABLE IF NOT EXISTS messages(
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT NOT NULL REFERENCES sessions(id),
  role TEXT NOT NULL, content TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS predictions(
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT REFERENCES sessions(id),
  payload TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS agent_events(
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT REFERENCES sessions(id),
  t REAL, agent TEXT, kind TEXT, detail TEXT, data TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS screenings(
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT REFERENCES sessions(id),
  payload TEXT NOT NULL, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS feedback(
  id INTEGER PRIMARY KEY AUTOINCREMENT, session_id TEXT REFERENCES sessions(id),
  rating INTEGER, comment TEXT, payload TEXT, created_at TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS cases(
  case_id TEXT PRIMARY KEY, session_id TEXT REFERENCES sessions(id), request_id TEXT NOT NULL, created_at TEXT NOT NULL,
  case_name TEXT, status TEXT NOT NULL, diagnosis TEXT, lab_mode TEXT, prob REAL, requires_human_review INTEGER,
  latency_ms REAL, result TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS audit(
  request_id TEXT PRIMARY KEY, case_id TEXT, session_id TEXT REFERENCES sessions(id), ts TEXT NOT NULL, flow TEXT NOT NULL,
  status TEXT NOT NULL, agents TEXT NOT NULL, latency_ms REAL, requires_human_review INTEGER, reasons TEXT, alerts TEXT);
CREATE INDEX IF NOT EXISTS ix_cases_time ON cases(created_at);
CREATE INDEX IF NOT EXISTS ix_audit_time ON audit(ts);
CREATE INDEX IF NOT EXISTS ix_messages_session ON messages(session_id, id);
CREATE INDEX IF NOT EXISTS ix_events_session ON agent_events(session_id, id);
CREATE INDEX IF NOT EXISTS ix_predictions_session ON predictions(session_id, id);
"""


def _now():
    return time.strftime("%Y-%m-%dT%H:%M:%S")


def _dumps(obj):
    return json.dumps(obj, ensure_ascii=False, default=_to_py)


def connect():
    """Kết nối mới, bật WAL và khóa ngoại, bảo đảm đủ bảng vận hành; hàng trả về dạng sqlite3.Row."""
    con = sqlite3.connect(DB_PATH, timeout=60, check_same_thread=False)
    con.row_factory = sqlite3.Row
    with _init_lock:  # chuyển sang WAL không chờ timeout: nhiều luồng cùng mở tệp mới thì SQLite báo khóa ngay
        con.execute("PRAGMA journal_mode=WAL")
        con.executescript(_DDL)
    con.execute("PRAGMA synchronous=NORMAL")
    con.execute("PRAGMA foreign_keys=ON")
    return con


def _ensure_session(con, session_id):
    if session_id is not None:
        con.execute("INSERT OR IGNORE INTO sessions(id, created_at) VALUES(?, ?)", (session_id, _now()))


def _write(session_id, sql, args):
    with closing(connect()) as con, con:
        _ensure_session(con, session_id)
        return con.execute(sql, args).lastrowid


def log_event(session_id, event):
    """Ghi một Event của tác tử: {"t", "agent", "kind", "detail", "data"}."""
    return _write(session_id,
                  "INSERT INTO agent_events(session_id, t, agent, kind, detail, data, created_at) VALUES(?,?,?,?,?,?,?)",
                  (session_id, event.get("t"), event.get("agent"), event.get("kind"), event.get("detail"),
                   _dumps(event.get("data") or {}), _now()))


def save_message(session_id, role, content):
    return _write(session_id, "INSERT INTO messages(session_id, role, content, created_at) VALUES(?,?,?,?)",
                  (session_id, role, content, _now()))


def last_turns(session_id, limit=3):
    """Các lượt hỏi đáp gần nhất của phiên, cũ trước mới sau; câu hỏi chưa có trả lời thì bỏ."""
    rows = _rows("SELECT role, content FROM messages WHERE session_id=? ORDER BY id DESC LIMIT ?", (session_id, 2 * limit + 2))[::-1]
    pairs = [{"q": a["content"], "a": b["content"]} for a, b in zip(rows, rows[1:]) if (a["role"], b["role"]) == ("user", "assistant")]
    return pairs[-limit:]


def save_prediction(session_id, payload):
    return _write(session_id, "INSERT INTO predictions(session_id, payload, created_at) VALUES(?,?,?)",
                  (session_id, _dumps(payload), _now()))


def save_screening(session_id, payload):
    return _write(session_id, "INSERT INTO screenings(session_id, payload, created_at) VALUES(?,?,?)",
                  (session_id, _dumps(payload), _now()))


def save_feedback(session_id, rating, comment="", payload=None):
    return _write(session_id, "INSERT INTO feedback(session_id, rating, comment, payload, created_at) VALUES(?,?,?,?,?)",
                  (session_id, rating, comment, _dumps(payload or {}), _now()))


def save_case(r):
    """Ảnh chụp nguyên kết quả phân tích, khóa theo case_id."""
    with closing(connect()) as con, con:
        _ensure_session(con, r.get("session_id"))
        con.execute("INSERT INTO cases VALUES(?,?,?,?,?,?,?,?,?,?,?,?)",
                    (r["case_id"], r.get("session_id"), r["request_id"], _now(), (r.get("profile") or {}).get("case_name"), r["status"],
                     (r.get("diagnosis") or {}).get("label"), r.get("lab_mode"), (r.get("risk") or {}).get("prob"),
                     int(bool((r.get("safety") or {}).get("requires_human_review"))), r["audit"]["latency_ms"], _dumps(r)))


def save_audit(rec):
    with closing(connect()) as con, con:
        _ensure_session(con, rec.get("session_id"))
        con.execute("INSERT INTO audit VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                    (rec["request_id"], rec.get("case_id"), rec.get("session_id"), rec["ts"], rec["flow"], rec["status"], _dumps(rec["agents"]),
                     rec["latency_ms"], int(rec["requires_human_review"]), _dumps(rec["reasons"]), _dumps(rec["alerts"])))


def _rows(sql, args=()):
    with closing(connect()) as con:
        return [dict(r) for r in con.execute(sql, args)]


def list_cases(limit=50):
    rows = _rows("SELECT case_id, session_id, created_at, case_name, status, diagnosis, lab_mode, prob, requires_human_review, latency_ms "
                 "FROM cases ORDER BY rowid DESC LIMIT ?", (limit,))
    return [{**r, "requires_human_review": bool(r["requires_human_review"])} for r in rows]


def get_case(case_id, session_id=None):
    """Kết quả đã lưu; ca gắn với phiên khác thì từ chối để hai phiên không đọc hồ sơ của nhau. None khi không có ca."""
    rows = _rows("SELECT session_id, result FROM cases WHERE case_id = ?", (case_id,))
    if not rows:
        return None
    if session_id is not None and rows[0]["session_id"] not in (None, session_id):
        raise ValueError("Ca này thuộc một phiên khác.")
    return json.loads(rows[0]["result"])


def list_audit(limit=50):
    rows = _rows("SELECT * FROM audit ORDER BY rowid DESC LIMIT ?", (limit,))
    return [{**r, "requires_human_review": bool(r["requires_human_review"]), **{k: json.loads(r[k] or "[]") for k in ("agents", "reasons", "alerts")}}
            for r in rows]


def agent_usage(limit=5000):
    """Số lượt và thời gian trung bình của từng tác tử, tính từ các bản ghi kiểm toán gần nhất."""
    total = {}
    for r in _rows("SELECT agents FROM audit ORDER BY rowid DESC LIMIT ?", (limit,)):
        for a in json.loads(r["agents"]):
            if a["status"] != "skipped":
                n, ms = total.get(a["agent"], (0, 0.0))
                total[a["agent"]] = (n + 1, ms + (a["latency_ms"] or 0.0))
    return {k: {"calls_total": n, "avg_ms": round(ms / n, 2)} for k, (n, ms) in total.items()}
