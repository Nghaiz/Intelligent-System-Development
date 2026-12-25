"""API v1: phân tích hồ sơ, thẻ tác tử, ca đã lưu, kiểm toán, nhà thuốc, thực phẩm, tình trạng thành phần."""
import asyncio
import json
import queue
import re
import threading

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel
from sse_starlette.sse import EventSourceResponse

from dnx.common import MODELS
from dnx.rules import norm_text, strip_accents

from . import chat, graph, system
from .lazy import heavy_turn, jsonable, need, present, serving

router = APIRouter(prefix="/v1")
ANALYZE_GB = 2     # XGBoost và các mô hình đối chiếu cho lần nạp đầu
CASE_RE = re.compile(r"^case_[0-9a-f]{10}$")
QUEUE_POLL_S = 0.02


class AnalyzeIn(BaseModel):
    profile: dict
    session_id: str | None = None
    image_b64: str | None = None


def _run(body, on_event=None):
    if body.session_id and not chat.SID_RE.match(body.session_id):
        raise ValueError("Mã phiên không hợp lệ.")
    image = chat.decode_image(body.image_b64)
    with heavy_turn("analyze", ANALYZE_GB, "phân tích hồ sơ"):
        return jsonable(need("dnx.agents.analyze").analyze(body.profile, session_id=body.session_id, on_event=on_event, image=image))


@router.post("/analyze")
@serving
def analyze(body: AnalyzeIn):
    return _run(body)


@router.post("/analyze/stream")
async def analyze_stream(body: AnalyzeIn, request: Request):
    q = queue.Queue()

    def work():
        try:
            q.put(("result", _run(body, lambda m: q.put(("agent", jsonable(m))))))
        except Exception as e:  # lỗi phải tới được giao diện nguyên văn, luồng SSE không có mã HTTP để báo
            q.put(("error", {"error": f"{type(e).__name__}: {e}"}))
        q.put((None, None))

    async def events():
        while not await request.is_disconnected():
            try:
                name, data = q.get_nowait()
            except queue.Empty:
                await asyncio.sleep(QUEUE_POLL_S)
                continue
            if name is None:
                return
            yield {"event": name, "data": json.dumps(data, ensure_ascii=False)}

    threading.Thread(target=work, daemon=True).start()
    return EventSourceResponse(events(), ping=10)


@router.get("/agents")
def agents():
    return jsonable(need("dnx.agents.catalog").agents(need("dnx.db").agent_usage()))


@router.get("/agents/graph")
def agent_graph():
    return need("dnx.agents.catalog").graphs()


@router.get("/cases")
def cases(limit: int = Query(50, ge=1, le=500)):
    return jsonable(need("dnx.db").list_cases(limit))


@router.get("/cases/{case_id}")
def case(case_id: str):
    row = need("dnx.db").get_case(case_id) if CASE_RE.match(case_id) else None
    if row is None:
        raise HTTPException(404, "Không có ca này.")
    return row


@router.get("/audit")
def audit(limit: int = Query(50, ge=1, le=500)):
    return jsonable(need("dnx.db").list_audit(limit))


def _match(q, *fields):
    want = strip_accents(norm_text(q))
    return not want or any(want in strip_accents(norm_text(f)) for f in fields if f)


@router.get("/pharmacy")
@serving
def pharmacy(drug_id: str | None = Query(None, max_length=40), q: str | None = Query(None, max_length=100)):
    kb = need("dnx.kb.clinical")
    ids = [drug_id] if drug_id else [d["drug_id"] for d in kb.drugs()]
    keep = [x for x in kb.products(ids) if _match(q or "", x["name"], x.get("ingredient"), x.get("manufacturer"))]
    devices = [] if drug_id else [x for x in kb.devices() if _match(q or "", x["name"], x.get("manufacturer"))]
    return jsonable({"products": keep, "devices": devices})


@router.get("/foods")
@serving
def foods(q: str | None = Query(None, max_length=100), limit: int = Query(60, ge=1, le=200)):
    kb = need("dnx.kb.clinical")
    names = (kb.search_food(q) or kb.find_food(q)) if q else None
    if q and not names:
        return {"swaps": [], "found": []}
    return jsonable({"swaps": kb.food_swaps(names, limit=limit), "found": names or []})


@router.get("/menu")
@serving
def menu(height_cm: float = Query(ge=120, le=210), weight_kg: float = Query(ge=30, le=200), ckd: bool = False):
    """Thực đơn không cần ca: chỉ cần số đo cơ thể và cờ bệnh thận."""
    profile = {"height_cm": height_cm, "weight_kg": weight_kg, "bmi": round(weight_kg / (height_cm / 100) ** 2, 1),
               "comorbidities": ["ckd"] if ckd else [], "hypertension": 0}
    n = need("dnx.agents.care").nutrition(profile, None, [])
    return jsonable({k: n.get(k) for k in ("kcal", "kcal_basis", "macros", "menus", "menu_source", "menu_url", "menu_why")})


@router.get("/drugs")
@serving
def drugs():
    return jsonable(need("dnx.kb.clinical").drugs())


@router.get("/demo-cases")
def demo_cases():
    return need("dnx.agents.demo").CASES


def _part(ok, detail=""):
    return {"ok": bool(ok), "detail": detail}


@router.get("/health")
async def health():
    s = await run_in_threadpool(system.status)
    neo, llm = s["neo4j"], s["ollama"]
    parts = {"neo4j": _part(neo["ok"], f"{neo.get('nodes')} nút" if neo["ok"] else neo.get("error", "")),
             "ollama": _part(llm["ok"], ", ".join(llm.get("loaded") or []) or llm.get("error", "sẵn sàng, chưa nạp mô hình")),
             "sqlite": _part(s["db"]["ok"], f"{s['db'].get('rows', 0)} dòng dữ liệu"),
             "models": _part((MODELS / "ml" / "full_meta.json").exists(), "mô hình nguy cơ trên đĩa"),
             "retina": _part((MODELS / "retina" / "selected.txt").exists(), "mô hình võng mạc trên đĩa"),
             "followup": _part((MODELS / "rl" / "followup.json").exists(), "bảng Q lịch tái khám"),
             "clinical_kb": _part(present("dnx.kb.clinical"), "tri thức lâm sàng QĐ 5481"),
             "rules": _part(True, f"{len(need('dnx.rules').load_rules())} luật")}
    core = all(parts[k]["ok"] for k in ("sqlite", "models", "rules", "clinical_kb"))
    return {"status": "ok" if all(p["ok"] for p in parts.values()) else "degraded" if core else "down", "components": parts}
