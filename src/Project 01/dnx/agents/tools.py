"""Khai báo công cụ: mỗi tác tử chỉ gọi được công cụ trong danh sách của mình, tối đa 5 công cụ."""
import base64

from .. import rules as rule_engine
from . import findrisc, intake_parse, llmio, profile


def _predict(profile):
    from ..ml.serve import predict
    return predict(profile, mode="auto")


def _grade(image):
    from ..ml.serve_retina import grade
    return grade(image)


def _search(query, k=6, mode="hybrid"):
    from ..kb.search import search
    return search(query, k=k, mode=mode)


def _rank(query, texts):
    from ..kb.search import rank
    return rank(query, texts)


def _entities(text):
    from ..kb.search import entities
    return entities(text)


def _subgraph(ids, hops=1, limit=30):
    from ..kb.search import subgraph
    return subgraph(ids, hops=hops, limit=limit)


def _thresholds(test):
    from ..kb.search import thresholds
    return thresholds(test)


def _next_question(answers):
    from ..rl.policy import next_question
    return next_question(answers)


def _clinical(name):
    """Hàm của dnx.kb.clinical, nhập lười để máy chủ web khởi động nhanh và kiểm thử thay được."""
    def fn(*a, **k):
        from ..kb import clinical
        return getattr(clinical, name)(*a, **k)
    return fn


def _recommend(state):
    from ..rl.followup import recommend
    return recommend(state)


def _audit(rec, result=None):
    from .monitor import write
    write(rec, result)
    return {"request_id": rec["request_id"]}


REGISTRY = {"parse_profile": intake_parse.parse, "rl_next_question": _next_question, "llm": llmio.ask,
            "predict": _predict, "retina_grade": _grade, "kb_search": _search, "kb_rank": _rank, "kg_entities": _entities,
            "kg_subgraph": _subgraph, "kb_thresholds": _thresholds, "rules_evaluate": rule_engine.evaluate,
            "normalize_profile": profile.normalize, "findrisc": findrisc.score, "clin_drugs": _clinical("drugs"),
            "clin_targets": _clinical("targets"), "clin_safety": _clinical("drug_safety"), "clin_find_food": _clinical("find_food"),
            "clin_foods": _clinical("foods_in_group"),
            "clin_swaps": _clinical("food_swaps"), "clin_guideline": _clinical("guideline"), "clin_products": _clinical("products"),
            "clin_devices": _clinical("devices"), "followup_q": _recommend, "audit_write": _audit}
TOOLS = {"Supervisor": ["llm", "rules_evaluate"],
         "Intake": ["parse_profile", "normalize_profile", "rl_next_question", "llm"],
         "Risk": ["predict", "findrisc"],
         "Retina": ["retina_grade"],
         "Knowledge": ["kb_search", "kg_entities", "kg_subgraph", "kb_thresholds"],
         "RuleGuard": ["rules_evaluate", "clin_safety", "llm"],
         "Treatment": ["clin_drugs", "clin_targets"],
         "Nutrition": ["clin_find_food", "clin_foods", "clin_swaps", "clin_guideline"],
         "Lifestyle": ["clin_guideline"],
         "Pharmacy": ["clin_products", "clin_devices"],
         "FollowUp": ["followup_q"],
         "Monitor": ["audit_write"],
         "Advisor": ["kb_rank", "llm", "clin_drugs", "clin_guideline"],
         "Critic": [],
         "SingleAgent": ["kb_search", "predict", "retina_grade", "llm"]}


def _brief(tool, value):
    """Tóm tắt kết quả cho Event, không đưa nguyên ảnh hay văn bản dài vào vết."""
    if tool == "retina_grade":
        return {k: v for k, v in value.items() if k != "gradcam_png_b64"}
    if tool == "kb_search":
        return {"hits": [{"title": h["title"], "score": h["score"], "retrievers": h["retrievers"]} for h in value]}
    if tool == "llm":
        return {"chars": len(value[0]), **value[1]}
    if isinstance(value, list):
        return {"count": len(value), "head": value[:5]}
    return value if isinstance(value, dict) else {"value": value}


def call(bus, agent, tool, *args, **kw):
    """Gọi công cụ thay mặt tác tử, ghi Event; lỗi công cụ được phát thành Event error rồi ném tiếp."""
    if tool not in TOOLS[agent]:
        raise PermissionError(f"{agent} không được dùng công cụ {tool}")
    kind = "llm" if tool == "llm" else "tool"
    try:
        value = REGISTRY[tool](*args, **kw)
    except Exception as e:
        bus.emit(agent, "error", f"{tool}: {type(e).__name__}: {str(e)[:200]}", {"tool": tool})
        raise
    bus.emit(agent, kind, tool, _brief(tool, value))
    return value


def image_b64(image):
    return base64.b64encode(image).decode("ascii") if image else None
