"""Luồng hỏi đáp mở rộng: chào hỏi, chủ đề món ăn và nhà thuốc, hỏi tiếp theo ca, lịch tái khám."""
import numpy as np
import pytest

from dnx.agents import analyze, graph, topics
from dnx.agents.demo import CASES
from dnx.rl import followup

GOOD = "Có thể thay bằng món có chỉ số thấp hơn [1]."


@pytest.mark.parametrize("q", ["Xin chào", "chào bạn!", "Cảm ơn bạn nhiều", "Bạn là ai?"])
def test_greeting_answers_without_llm_or_alerts(stubs, q):
    r = graph.run(q)
    assert r["path"] == ["supervisor"] and r["rules"] == [] and not stubs["prompts"] and r["answer"]


def test_greeting_with_symptom_is_not_greeting(stubs):
    r = graph.run("Xin chào, tôi đau ngực và khó thở")
    assert any(x["severity"] == "urgent" for x in r["rules"])


def test_food_question_cites_graph_fact_first(stubs):
    stubs["replies"][:] = [GOOD]
    r = graph.run("Người tiểu đường ăn phở được không?")
    assert "nutrition" in r["path"] and r["citations"][0]["title"] == "Thực phẩm: Phở"


def test_pharmacy_evidence_has_no_strength(stubs):
    r = graph.run("Giá thuốc metformin ở nhà thuốc bao nhiêu?")
    assert "pharmacy" in r["path"] and r["answer"].startswith("Nhà thuốc có ")
    assert topics._no_dose("Glucophage XR 1000mg Merck") == "Glucophage XR Merck"
    assert topics._no_dose("HbA1c 8,4 %, đường huyết 168 mg/dL") == "HbA1c 8,4 %, đường huyết 168 mg/dL"


def test_case_followup_reuses_analysis(stubs, monkeypatch):
    monkeypatch.setattr(followup, "table", lambda: followup.optimal())
    case = analyze.analyze(CASES[1]["profile"], persist=False)
    stubs["replies"][:] = ["1"]
    r = graph.run("Vì sao cần xem lại thuốc của tôi?", case=case)
    assert "risk" not in r["path"] and r["risk"]["prob"] == case["risk"]["prob"] and r["case_id"] == case["case_id"]
    assert "Kết quả theo xét nghiệm" in stubs["prompts"][-1] and r["citations"] and r["profile"]["egfr"] == 38
    assert r["answer"].startswith("Metformin vượt trần [1]. Rượu và metformin [1].")
    n = len(stubs["prompts"])
    stubs["replies"][:] = ["0"]      # LLM không chọn được câu nào, câu của ca vẫn đủ trả lời nên không tìm lại
    r = graph.run("Vì sao cần xem lại metformin của tôi?", case=case)
    assert len(stubs["prompts"]) == n + 1 and "500" not in r["answer"] and r["answer"].startswith("Metformin vượt trần [1].")


def test_new_number_in_question_beats_case(stubs, monkeypatch):
    monkeypatch.setattr(followup, "table", lambda: followup.optimal())
    case = analyze.analyze(CASES[1]["profile"], persist=False)
    r = graph.run("HbA1c mới của tôi là 7,1%, có tốt hơn không?", case=case)
    assert r["profile"]["hba1c"] == 7.1 and r["profile"]["age"] == 62


def test_q_learning_beats_fixed_schedules():
    q_star = followup.optimal()
    Q, _ = followup.train(0, episodes=1500, q_star=q_star)
    value = followup.evaluate(Q.argmax(1)).mean()
    fixed = max(followup.evaluate([a] * 4).mean() for a in range(4))
    best = followup.evaluate(q_star.argmax(1)).mean()
    assert fixed < value <= best + 1e-9
    P, _, _ = followup.model()
    assert np.allclose(P.sum(-1), 1)


def test_llm_down_still_answers_urgent_with_citation(stubs, monkeypatch):
    from dnx.agents import tools

    def down(*a, **k):
        raise RuntimeError("Ollama tắt")
    monkeypatch.setitem(tools.REGISTRY, "llm", down)
    r = graph.run("Tôi đo đường huyết 350 mg/dL và bị nôn, thở nhanh")
    assert r["answer"].startswith("Đường huyết rất cao") and r["citations"] and r["path"][-2:] == ["advisor", "critic"]


def test_imputed_features_never_reach_the_writer():
    from dnx.agents.explain import shap_text
    shap = [{"feature": "high_bp", "label_vi": "Huyết áp cao", "value": None, "contribution": -0.9},
            {"feature": "bmi", "label_vi": "Chỉ số khối cơ thể (BMI)", "value": 27.8, "contribution": 0.4},
            {"feature": "high_chol", "label_vi": "Cholesterol cao", "value": 0, "contribution": -0.3}]
    risk, profile = {"prob": 0.05, "mode": "screening", "shap": shap}, {"age": 47, "bmi": 27.8}
    text = shap_text(risk, profile)
    assert "huyết áp cao" not in text.lower() and "đẩy nguy cơ lên: BMI 27,8" in text and "không có cholesterol cao" in text
    assert not shap_text({**risk, "shap": shap[:1]}, profile)


def test_locked_case_states_reason_and_tests(stubs, monkeypatch):
    monkeypatch.setattr(followup, "table", lambda: followup.optimal())
    text = topics.case_text(analyze.analyze(CASES[0]["profile"], persist=False))
    assert "chưa gợi ý thuốc vì: chưa đủ xét nghiệm" in text and "HbA1c" in text


def test_chat_drops_profile_when_case_is_open(monkeypatch):
    """Gửi kèm hồ sơ thì Điều phối tưởng hồ sơ mới và chạy lại Nguy cơ, nên hồ sơ trong ca phải thắng."""
    import contextlib
    import time
    from types import SimpleNamespace

    from web.api import chat
    got, profile = [], {"age": 62, "egfr": 38}
    mods = {"dnx.db": SimpleNamespace(save_message=lambda *a: None, last_turns=lambda sid: [], get_case=lambda cid, sid: {"case_id": cid, "status": "ok"}),
            "dnx.agents.graph": SimpleNamespace(run=lambda **k: got.append(k) or {"answer": "x"})}
    monkeypatch.setattr(chat, "need", mods.__getitem__)
    monkeypatch.setattr(chat, "heavy_turn", lambda *a: contextlib.nullcontext())
    for case_id in ("case_1", None):
        run = chat.get(chat.start("Vì sao cần xem lại metformin?", profile=profile, case_id=case_id))
        end = time.time() + 5
        while (not run.done or chat._busy.locked()) and time.time() < end:
            time.sleep(.01)
    assert not got[0]["profile"] and got[0]["case"]["case_id"] == "case_1"
    assert got[1]["profile"] == profile and got[1]["case"] is None


def test_case_answers_come_from_the_case():
    from dnx.agents.topics import case_says
    case = {"profile": {"egfr": 38}, "followup": {"window": "3 tháng"},
            "plan": {"status": "draft", "items": [{"name": "Metformin", "role": "đang dùng"}, {"name": "Ức chế SGLT2", "role": "bảo vệ tim thận"}], "missing_tests": [{"test": "HbA1c"}]},
            "safety": {"alerts": [{"severity": "warning", "message": "Metformin cần giảm liều khi eGFR từ 30 đến dưới 45, tối đa 1.000 mg/ngày."},
                                  {"severity": "warning", "message": "Uống rượu nhiều làm tăng nguy cơ nhiễm toan lactic khi dùng metformin."}]}}
    why = case_says(case, "Vì sao cần xem lại metformin của tôi?")
    assert why[0].endswith("eGFR của bạn là 38") and "1.000" not in why[0] and len(why) == 2
    assert case_says(case, "Tôi uống bia cuối tuần thì sao?") == why[1:]
    assert "3 tháng" in case_says(case, "Bao lâu tôi nên xét nghiệm lại?")[0]
    assert case_says(case, "Tôi nên hỏi bác sĩ những gì?") == ["Với kết quả này, bạn nên hỏi bác sĩ: có cần chỉnh metformin không; có nên thêm ức chế SGLT2 để bảo vệ tim thận không; khi nào làm HbA1c"]
    assert case_says(case, "Ăn phở được không?") == []
