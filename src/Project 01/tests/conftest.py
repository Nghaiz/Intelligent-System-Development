"""Stub theo hợp đồng cho KB, mô hình và LLM: kiểm thử chạy nhanh, xác định, không cần GPU hay Neo4j."""
import sys
import types
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

DOC = {"chunk_id": "c1", "text": "HbA1c từ 6,5% là ngưỡng chẩn đoán đái tháo đường. Vận động đều giúp giảm nguy cơ.",
       "title": "Hướng dẫn chẩn đoán", "source": "stub", "url": "http://stub/a", "lang": "vi", "score": 0.9,
       "retrievers": ["bm25", "dense"]}


def fake_search(query, k=8, mode="hybrid"):
    return [dict(DOC, chunk_id=f"c{i}", url=f"http://stub/{i}") for i in range(min(k, 3))]


DRUGS = {"metformin": "Metformin", "sglt2": "Ức chế SGLT2", "glp1": "Đồng vận GLP-1", "dpp4": "Ức chế DPP-4", "insulin": "Insulin",
         "tzd": "Pioglitazon", "sulfonylurea": "Sulfonylurea"}


def fake_safety(drug_ids, egfr=None, comorbidities=(), alcohol=None, pregnant=False, doses=None):
    """Ba cạnh đủ để thử vòng soát: metformin theo eGFR, metformin với rượu, SGLT2 khi eGFR dưới 20."""
    rows, doses = [], doses or {}

    def add(drug, action, severity, message, path, cap=None):
        rows.append({"id": f"{drug}-{action}", "drug_id": drug, "severity": severity, "action": action, "max_mg_day": cap, "message": message,
                     "path": path, "source": "stub"})
    if "metformin" in drug_ids and egfr is not None and egfr < 30:
        add("metformin", "avoid", "urgent", "Metformin chống chỉ định", "(Metformin)-[:CONTRAINDICATED_IN]->(eGFR < 30)")
    elif "metformin" in drug_ids and egfr is not None and egfr < 45 and doses.get("metformin", 9999) > 1000:
        add("metformin", "reduce", "warning", "Metformin vượt trần", "(Metformin)-[:CAUTION_IN]->(eGFR 30-44)", 1000)
    if "metformin" in drug_ids and alcohol == "regular":
        add("metformin", "caution", "warning", "Rượu và metformin", "(Metformin)-[:CAUTION_IN]->(Rượu)")
    if "sglt2" in drug_ids and egfr is not None and egfr < 20:
        add("sglt2", "avoid", "warning", "SGLT2 không khởi trị", "(SGLT2)-[:CONTRAINDICATED_IN]->(eGFR < 20)")
    return rows


def fake_clinical():
    m = types.ModuleType("dnx.kb.clinical")
    m.drugs = lambda: [{"drug_id": k, "name": v, "drug_class": v, "dose_note": "Trần 1 viên theo nguồn", "risks": ["rối loạn tiêu hóa"], "source": "stub"} for k, v in DRUGS.items()]
    m.targets = lambda p: {"hba1c": "< 7,0 %", "fpg": "80-130 mg/dL", "hba1c_max": 7.0, "fpg_max": 130, "source": "stub"}
    m.drug_safety = fake_safety
    m.products = lambda ids=None: [{"id": f"p-{i}", "drug_id": i, "name": f"Thuốc {i}", "ingredient": DRUGS.get(i, i), "manufacturer": "Stub", "price_vnd": 1000,
                               "unit": "viên", "rx": True, "url": "http://stub/p", "fetched_at": "2026-12-24"} for i in ids or DRUGS]
    m.devices = lambda: [{"id": "d1", "drug_id": None, "name": "Máy đo đường huyết", "ingredient": None, "manufacturer": "Stub", "price_vnd": None,
                          "unit": "bộ", "rx": False, "url": "http://stub/d", "fetched_at": "2026-12-24"}]
    m.find_food = lambda text: [x for x in ("Phở", "Cơm trắng") if x.lower() in text.lower()]
    m.food_swaps = lambda names=None, limit=4: [{"food": n, "gi": 73, "gl": 30, "swap": "Gạo lứt", "swap_gi": 55, "swap_gl": 20, "source": "stub"}
                                                for n in (names or ["Cơm trắng"])][:limit]
    m.foods_in_group = lambda g: [{"name": "Dưa hấu", "gi": 76, "gl": 4, "url": "stub"}, {"name": "Bưởi", "gi": 25, "gl": None, "url": "stub"}]
    m.guideline = lambda topic: [{"text": "Đi bộ 150 phút mỗi tuần.", "page": 28, "source": "stub"}]
    return m


@pytest.fixture
def stubs(monkeypatch):
    """Thay kb.search, ml.serve, ml.serve_retina, rl.policy và LLM. Trả dict ghi các prompt LLM đã nhận."""
    kb = types.ModuleType("dnx.kb.search")
    kb.search = fake_search
    kb.rank = lambda query, texts: [1.0 - i / 100 for i in range(len(texts))]
    kb.entities = lambda text: [{"id": "e1", "name": "HbA1c", "label": "Test"}]
    kb.subgraph = lambda ids, hops=1, limit=120: {"nodes": [{"id": "e2", "name": "Glucose", "label": "Test"}], "links": []}
    kb.thresholds = lambda test="": [{"test": "HbA1c", "op": ">=", "value": 6.5, "unit": "%", "meaning": "đái tháo đường",
                                      "evidence": "ADA", "url": "http://stub/t", "aliases": ["hba1c"]}]
    serve = types.ModuleType("dnx.ml.serve")
    serve.predict = lambda profile, mode="auto": {
        "mode": "full", "prob": 0.62, "label": 1, "threshold": 0.5, "model": "stub", "calibrated": True,
        "shap": [{"feature": "hba1c", "label_vi": "HbA1c", "value": 7, "contribution": 1.0}]}
    ret = types.ModuleType("dnx.ml.serve_retina")
    ret.grade = lambda b: {"grade": 2, "label_vi": "Trung bình", "probs": [0, 0, 1, 0, 0], "gradcam_png_b64": "x"}
    pol = types.ModuleType("dnx.rl.policy")
    pol.next_question = lambda a: {"stop": False, "feature": "age", "question_vi": "Bạn bao nhiêu tuổi?",
                                   "options": [{"value": 1, "label": "18–24"}], "prob": 0.15, "q_values": {}}
    for name, mod in (("dnx.kb.search", kb), ("dnx.ml.serve", serve), ("dnx.ml.serve_retina", ret), ("dnx.rl.policy", pol)):
        monkeypatch.setitem(sys.modules, name, mod)
    monkeypatch.setitem(sys.modules, "dnx.kb.clinical", fake_clinical())
    import dnx.kb
    monkeypatch.setattr(dnx.kb, "clinical", sys.modules["dnx.kb.clinical"], raising=False)
    log = {"prompts": [], "replies": [], "triage": [], "danger": "0"}

    def fake_ask(user, system=None, max_new_tokens=256, on_text=None, temperature=0.0):
        if "Ký tự:" in user:      # câu phân loại dấu hiệu nguy hiểm của RuleGuard
            log["triage"].append(user)
            return log["danger"], {}
        log["prompts"].append(user)
        text = log["replies"].pop(0) if log["replies"] else "1, 2"
        return text, {"prompt_tokens": 1, "completion_tokens": 1, "seconds": 0.0}

    from dnx.agents import llmio, tools
    monkeypatch.setattr(llmio, "ask", fake_ask)
    monkeypatch.setitem(tools.REGISTRY, "llm", fake_ask)
    return log
