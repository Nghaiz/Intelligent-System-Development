"""Luồng A: phân tích một hồ sơ, tất định, không gọi LLM.

Intake -> Risk -> Retina (nếu có ảnh) -> Treatment <-> RuleGuard (tối đa 2 vòng) -> Nutrition -> Lifestyle -> Pharmacy ->
FollowUp -> Monitor. Mỗi lượt có Run riêng nên các phiên chạy đồng thời không dùng chung trạng thái. Một tác tử lỗi thì ghi
status "error" và luồng đi tiếp ở chế độ suy giảm; riêng RuleGuard lỗi thì khóa phương án thuốc.
"""
import logging
import time
import uuid

from .. import rules as R
from . import care, diagnosis, explain, guard, treatment
from . import profile as P
from .monitor import message, record
from .state import Bus
from .tools import call

log = logging.getLogger("dnx.agents")
MAX_ROUNDS = 2
MIN_AGREEMENT = 0.6
BLOCKS = ("risk", "retina", "diagnosis", "plan", "nutrition", "lifestyle", "pharmacy", "safety", "followup")
AGENT_VI = {"Risk": "ước lượng nguy cơ", "Retina": "chấm ảnh võng mạc", "Treatment": "phương án điều trị", "RuleGuard": "soát an toàn",
            "Nutrition": "dinh dưỡng", "Lifestyle": "lối sống", "Pharmacy": "tra nhà thuốc", "FollowUp": "lịch tái khám",
            "Knowledge": "tra ngưỡng chẩn đoán", "Monitor": "ghi kiểm toán", "Intake": "tiếp nhận hồ sơ"}


class Run:
    """Trạng thái của đúng một lượt phân tích."""

    def __init__(self, session_id, on_event, image):
        self.request_id, self.case_id = f"req_{uuid.uuid4().hex[:8]}", f"case_{uuid.uuid4().hex[:10]}"
        self.session_id, self.on_event, self.image = session_id, on_event, image
        self.bus, self.t0 = Bus(), time.perf_counter()
        self.messages, self.out, self.failed, self.reasons = [], dict.fromkeys(BLOCKS), [], []
        self.p, self.symptoms, self.text = {}, [], ""
        self.first_rows = None
        self.rows, self.fired, self.conflict, self.conflict_rows = [], [], None, []
        self.alerts, self.guard_ok = [], False

    def post(self, agent, status, payload=None, evidence=(), t=None):
        ms = 0.0 if t is None else 1000 * (time.perf_counter() - t)
        msg = message(self.request_id, agent, status, payload, evidence, ms)
        self.messages.append(msg)
        if self.on_event:
            self.on_event(msg)

    def step(self, agent, fn):
        """Chạy một tác tử; fn trả (status, payload, evidence). Lỗi không làm dừng cả luồng."""
        t = time.perf_counter()
        try:
            status, payload, evidence = fn(self)
        except Exception as e:  # nguồn lỗi đa dạng (Neo4j, tệp mô hình, dữ liệu); đều phải tới được người đọc qua reasons
            log.warning("%s lỗi: %s: %s", agent, type(e).__name__, e)
            self.failed.append(agent)
            self.post(agent, "error", {"error": f"{type(e).__name__}: {str(e)[:200]}"}, (), t)
            return False
        self.post(agent, status, payload, evidence, t)
        return True


def _intake(r):
    p, val = call(r.bus, "Intake", "normalize_profile", r.raw)
    r.p, r.validation = p, val
    if not val["ok"]:
        return "veto", {"errors": len(val["errors"])}, [e["message"] for e in val["errors"]]
    r.symptoms, r.text = P.read_symptoms(p["symptoms_text"])
    r.out["diagnosis"] = diagnosis.classify(p, bool(set(r.symptoms) & P.CLASSIC))
    basis = [f"{b['test']} {str(b['value']).replace('.', ',')} {b['unit']}: {b['meaning']}" for b in r.out["diagnosis"]["basis"]]
    return "ok", {"lab_mode": P.lab_mode(p), "symptoms": r.symptoms, "diagnosis": r.out["diagnosis"]["code"]}, basis


def _risk(r):
    score = call(r.bus, "Risk", "findrisc", r.p) if P.lab_mode(r.p) != "full" else None
    try:
        risk = call(r.bus, "Risk", "predict", {k: v for k, v in r.p.items() if k not in ("symptoms_text", "foods", "case_name")})
    except Exception:
        if score is not None:   # mất mô hình vẫn còn thang điểm đã công bố
            r.out["risk"] = {"prob": None, "label": None, "threshold": None, "mode": "score_only", "model": None, "shap": [], "models": [],
                             "ensemble_prob": None, "agreement": None, "score": score}
        raise
    risk = {**risk, "models": risk.get("models") or [], "ensemble_prob": risk.get("ensemble_prob"), "agreement": risk.get("agreement"), "score": score}
    r.out["risk"] = risk
    r.conflict = diagnosis.conflict(risk, r.out["diagnosis"])
    status = "warning" if r.conflict or (risk["agreement"] or 1) < MIN_AGREEMENT else "ok"
    top = [f"{explain.phrase(s, r.p)}: {s['contribution']:+.2f}".replace(".", ",") for s in explain.known(risk["shap"])[:3]]
    return status, {"prob": risk["prob"], "mode": risk["mode"], "agreement": risk["agreement"], "conflict": r.conflict}, top


def _retina(r):
    r.out["retina"] = call(r.bus, "Retina", "retina_grade", r.image)
    g = r.out["retina"]
    return "warning" if g["grade"] >= 2 else "ok", {"grade": g["grade"]}, [f"Mức {g['grade']}: {g['label_vi']}"]


def _knowledge(r):
    """Chỉ chạy khi mô hình và xét nghiệm mâu thuẫn: lấy ngưỡng có nguồn làm căn cứ."""
    tests = ["hba1c"] if r.p.get("hba1c") is not None else []
    tests += ["fpg"] if r.p.get("glucose_kind") == "fasting" else []
    r.conflict_rows = [row for t in tests for row in call(r.bus, "Knowledge", "kb_thresholds", t) if str(row["meaning"]).startswith("đái tháo đường")]
    return "ok", {"thresholds": len(r.conflict_rows)}, [f"{x['test']} {x['op']} {x['value']} {x['unit']}" for x in r.conflict_rows[:4]]


def _is_urgent(r):
    return any(x["rule_id"] in guard.LOCK_RULES for x in r.fired)


def _propose(r):
    r.catalog = {d["drug_id"]: d for d in call(r.bus, "Treatment", "clin_drugs")}
    target = call(r.bus, "Treatment", "clin_targets", r.p)
    r.fired = R.evaluate(P.facts(r.p, r.text))
    r.out["plan"] = treatment.propose(r.p, r.out["diagnosis"], target, r.catalog, _is_urgent(r), "sụt cân ngoài ý muốn" in r.symptoms)
    plan = r.out["plan"]
    return "ok", {"status": plan["status"], "tier": plan["tier"], "drugs": [i["drug_id"] for i in plan["items"]]}, [i["reason"] for i in plan["items"]][:3]


def _doses(r):
    """Liều người bệnh khai và trần đã sửa ở vòng trước; thuốc nào không biết liều thì không có khóa."""
    caps = {i["drug_id"]: i["cap_mg_day"] for i in r.out["plan"]["items"] if i.get("cap_mg_day")}
    return ({"metformin": r.p["metformin_mg_day"]} if r.p.get("metformin_mg_day") else {}) | caps


def _guard(r):
    plan = r.out["plan"]
    drugs = list(dict.fromkeys([i["drug_id"] for i in plan["items"]] + r.p["meds"]))
    risk, extra = r.out["risk"] or {}, {}
    if risk.get("prob") is not None:
        extra["risk_prob"] = risk["prob"]
    if r.out["retina"]:
        extra["retina_grade"] = r.out["retina"]["grade"]
    r.fired = call(r.bus, "RuleGuard", "rules_evaluate", P.facts(r.p, r.text, plan=[i["drug_id"] for i in plan["items"]], **extra))
    r.rows = call(r.bus, "RuleGuard", "clin_safety", drugs, egfr=r.p.get("egfr"), comorbidities=tuple(r.p["comorbidities"]),
                  alcohol=r.p.get("alcohol"), pregnant=bool(r.p.get("pregnant")), doses=_doses(r)) if drugs else []
    if r.first_rows is None:
        r.first_rows = r.rows
    r.violations = guard.violations(r.rows, r.fired, plan)
    r.guard_ok = True
    status = "veto" if r.violations else "warning" if r.rows or any(x["severity"] != "info" for x in r.fired) else "ok"
    return status, {"violations": [v["id"] for v in r.violations], "rules": [x["rule_id"] for x in r.fired]}, [v["path"] for v in r.violations]


def _revise(r, n):
    def fn(run):
        run.out["plan"] = treatment.revise(run.out["plan"], run.violations, run.p, run.catalog, n)
        rev = run.out["plan"]["revisions"][-1]
        return "ok", {"round": n, "changes": rev["changes"], "drugs": [i["drug_id"] for i in run.out["plan"]["items"]]}, rev["changes"]
    return r.step("Treatment", fn)


def _review_loop(r):
    """Treatment đề xuất, RuleGuard soát, tối đa hai vòng sửa; còn sót thì bỏ hẳn thuốc vi phạm và báo người xem."""
    if not r.step("Treatment", _propose):
        r.out["plan"] = treatment.empty("locked", "Không lập được phương án", None, treatment.missing_tests(r.p))
    for n in range(1, MAX_ROUNDS + 1):
        if not r.step("RuleGuard", _guard):
            r.guard_ok = False
            r.out["plan"] = treatment.empty("locked", "Không soát được an toàn thuốc nên khóa phương án", None, treatment.missing_tests(r.p))
            return
        if not r.violations:
            return
        if not _revise(r, n):
            r.out["plan"] = treatment.empty("locked", "Không sửa được phương án theo vi phạm", None, treatment.missing_tests(r.p))
            return
    if r.step("RuleGuard", _guard) and r.violations:
        bad = {v["drug_id"] for v in r.violations}
        r.out["plan"]["items"] = [i for i in r.out["plan"]["items"] if i["drug_id"] not in bad]
        r.reasons.append("Sau hai vòng soát vẫn còn vi phạm, đã bỏ các thuốc liên quan.")


def _nutrition(r):
    foods = [x for f in r.p["foods"] for x in call(r.bus, "Nutrition", "clin_find_food", f)]
    names = list(dict.fromkeys(foods)) or None
    swaps = call(r.bus, "Nutrition", "clin_swaps", names, limit=care.MAX_FOODS)
    r.out["nutrition"] = care.nutrition(r.p, r.out["diagnosis"], swaps, r.symptoms)
    n = r.out["nutrition"]
    return "ok", {"kcal": n["kcal"], "swaps": len(swaps), "menus": sum(len(m["options"]) for m in n["menus"])}, [f"{s['food']} -> {s['swap'] or 'giữ món, chỉnh khẩu phần'}" for s in swaps]


def _lifestyle(r):
    guide = {t: call(r.bus, "Lifestyle", "clin_guideline", t) for t in ("hypo_sign", "hypo_step", "foot_care")}
    r.out["lifestyle"] = care.lifestyle(r.p, r.out["diagnosis"], r.symptoms, r.out["plan"], guide, (r.out["plan"] or {}).get("target"))
    m = r.out["lifestyle"]["monitoring"]
    return "ok", {"items": len(r.out["lifestyle"]["items"]), "self_test_per_week": m["times_per_week"], "hypo_risk": r.out["lifestyle"]["hypo"]["at_risk"]}, sorted({i["source"] for i in r.out["lifestyle"]["items"]})


def _pharmacy(r):
    plan = r.out["plan"]
    ids = [i["drug_id"] for i in plan["items"]] if plan["status"] == "draft" else []
    products = call(r.bus, "Pharmacy", "clin_products", ids) if ids else []
    strips = ((r.out["lifestyle"] or {}).get("monitoring") or {}).get("strips_per_month", 0)
    r.out["pharmacy"] = care.pharmacy(plan, products, call(r.bus, "Pharmacy", "clin_devices"), strips, r.p)
    return "ok", {"locked": r.out["pharmacy"]["locked"], "products": len(products), "monthly_vnd": r.out["pharmacy"]["cost"]["range_vnd"]}, [x["name"] for x in products[:3]]


def _followup(r):
    r.out["followup"] = care.followup(r.p, r.out["diagnosis"], r.out["risk"], r.out["plan"], r.alerts, r.symptoms, r.conflict,
                                      lambda s: call(r.bus, "FollowUp", "followup_q", s))
    f = r.out["followup"]
    return "ok", {"action": f["action"], "overridden": f["overridden"]}, [f["override_reason"]] if f["override_reason"] else []


def _collect_alerts(r):
    extra = [guard.conflict_alert(r.conflict, r.conflict_rows)] if r.conflict else []
    # cảnh báo tính trên thuốc đang dùng (vòng đầu) để người đọc thấy cả vi phạm đã được sửa
    keep = {x["id"]: x for x in [*(r.first_rows or []), *r.rows]}
    return guard.alerts(list(keep.values()), r.fired, extra)


def _safety(r):
    reasons = list(r.reasons)
    reasons += [f"Thiếu kết quả {AGENT_VI[a]} do tác tử {a} lỗi." for a in dict.fromkeys(r.failed)]
    if any(a["severity"] == "urgent" for a in r.alerts):
        reasons.append("Có cảnh báo khẩn.")
    if r.conflict:
        reasons.append("Mô hình và ngưỡng xét nghiệm cho kết luận khác nhau.")
    risk, plan = r.out["risk"] or {}, r.out["plan"]
    if risk.get("agreement") is not None and risk["agreement"] < MIN_AGREEMENT:
        reasons.append("Các mô hình nguy cơ không đồng thuận.")
    if any(a.get("was_current") for a in plan["avoided"]):
        reasons.append("Thuốc đang dùng có chống chỉ định với hồ sơ này.")
    if any(i["role"] == "đang dùng" and i.get("cap_mg_day") and (r.p.get(f"{i['drug_id']}_mg_day") or 0) > i["cap_mg_day"] for i in plan["items"]):
        reasons.append("Liều đang dùng vượt trần theo chức năng thận.")
    if any(i["drug_id"] == "insulin" and i["role"] != "đang dùng" for i in plan["items"]):
        reasons.append("Phương án có gợi ý cân nhắc insulin.")
    if r.out["diagnosis"]["code"] == "unknown" and set(r.symptoms) & P.CLASSIC:
        reasons.append("Có triệu chứng gợi ý tăng đường huyết nhưng chưa có xét nghiệm.")
    if r.p.get("pregnant") or (r.p.get("age") or 99) < 18:
        reasons.append("Thuộc nhóm ngoài phạm vi phác đồ người lớn không mang thai.")
    # passed chỉ nói về phương án: đã soát được và không còn vi phạm
    r.out["safety"] = {"passed": r.guard_ok and not r.reasons, "alerts": r.alerts, "requires_human_review": bool(reasons), "reasons": reasons}


def _result(r, status, lab):
    ms = 1000 * (time.perf_counter() - r.t0)
    per = {}
    for m in r.messages:
        per[m["agent"]] = round(per.get(m["agent"], 0) + m["latency_ms"], 3)
    return {"request_id": r.request_id, "case_id": r.case_id, "session_id": r.session_id, "status": status, "lab_mode": lab,
            "validation": r.validation, "profile": r.p, "symptoms": r.symptoms, **r.out,
            "audit": {"messages": r.messages, "latency_ms": round(ms, 3), "per_agent": per}}


def _finish(r, status, lab, persist):
    """Monitor chạy cuối nên bản ghi gồm cả chính nó; ghi hỏng thì kết quả vẫn trả về kèm lý do."""
    if not persist:
        r.post("Monitor", "skipped", {"persist": False})
        return _result(r, status, lab)
    t = time.perf_counter()
    r.post("Monitor", "ok", {"case_id": r.case_id}, [], t)
    res = _result(r, status, lab)
    try:
        call(r.bus, "Monitor", "audit_write", record(res), res)
    except Exception as e:
        log.warning("Monitor lỗi: %s", e)
        r.messages[-1].update(status="error", payload={"error": f"{type(e).__name__}: {str(e)[:200]}"})
        if res["safety"]:
            res["safety"]["reasons"].append(f"Thiếu kết quả {AGENT_VI['Monitor']} do tác tử Monitor lỗi.")
    r.messages[-1]["latency_ms"] = round(1000 * (time.perf_counter() - t), 3)
    res["audit"]["per_agent"]["Monitor"] = r.messages[-1]["latency_ms"]
    return res


def analyze(profile, session_id=None, on_event=None, image=None, persist=True):
    """Trả kết quả theo mục 4 của hợp đồng. persist=False dùng cho benchmark: không ghi SQLite và JSONL."""
    r = Run(session_id, on_event, image)
    r.raw, r.validation = profile, {"ok": False, "errors": [], "notes": []}
    t = time.perf_counter()
    r.post("Supervisor", "ok", {"flow": "A", "image": image is not None}, [], t)
    if not r.step("Intake", _intake):
        r.validation["errors"].append({"field": "profile", "value": None, "message": "Không đọc được hồ sơ."})
    if not r.validation["ok"]:
        r.out = dict.fromkeys(BLOCKS)
        return _finish(r, "invalid", P.lab_mode(r.p), persist)
    r.step("Risk", _risk)
    r.step("Retina", _retina) if image is not None else r.post("Retina", "skipped", {"why": "không có ảnh"})
    if r.conflict:
        r.step("Knowledge", _knowledge)
    _review_loop(r)
    r.alerts = _collect_alerts(r)
    for agent, fn in (("Nutrition", _nutrition), ("Lifestyle", _lifestyle), ("Pharmacy", _pharmacy), ("FollowUp", _followup)):
        r.step(agent, fn)
    _safety(r)
    return _finish(r, "ok", P.lab_mode(r.p), persist)
