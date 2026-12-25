"""Luồng A: kiểm biên, ghi chú triệu chứng, khóa thuốc, vòng soát, mâu thuẫn, suy giảm, kiểm toán theo phiên."""
import sys
from concurrent.futures import ThreadPoolExecutor

import pytest

from dnx.agents import analyze as A
from dnx.agents import findrisc
from dnx.agents.demo import CASES
from dnx.agents.intake_parse import parse

C1, C2, C3 = (c["profile"] for c in CASES)


@pytest.fixture
def flow(stubs, monkeypatch):
    from dnx.rl import followup
    monkeypatch.setattr(followup, "table", lambda: followup.optimal())
    return lambda p, **k: A.analyze(p, persist=False, **k)


def _drugs(r):
    return [i["drug_id"] for i in r["plan"]["items"]]


def test_no_labs_locks_prescription(flow):
    r = flow(C1)
    assert r["status"] == "ok" and r["lab_mode"] == "none" and r["diagnosis"]["code"] == "unknown"
    assert r["plan"]["status"] == "locked" and not r["plan"]["items"] and r["pharmacy"]["locked"] and not r["pharmacy"]["products"]
    assert {"HbA1c", "Đường huyết lúc đói"} <= {t["test"] for t in r["plan"]["missing_tests"]}
    assert r["risk"]["score"]["total"] >= 12 and r["followup"]["action_id"] == "A3"


def test_note_never_overwrites_measurements(flow):
    r = flow(C1)
    assert r["profile"]["weight_kg"] == 66 and r["profile"]["bmi"] == 27.8 and "sụt cân ngoài ý muốn" in r["symptoms"]


def test_parse_ignores_weight_change_and_foreign_units():
    assert parse("Tôi cao 1m54 nặng 66kg, sụt 3kg trong một tháng")["bmi"] == 27.8
    assert parse("Tôi sụt 3kg, cao 1m54, nặng 66 kg")["weight_kg"] == 66
    out = parse("Đường huyết cao, sụt 3 kg, HbA1c chưa đo, 47 tuổi")
    assert "glucose" not in out and "hba1c" not in out and "bmi" not in out and out["age"] == 47


def test_negated_symptoms_are_not_read(flow):
    r = flow({**C3, "symptoms_text": "không khát nước, không đau ngực"})
    assert r["symptoms"] == [] and not any(a["severity"] == "urgent" for a in r["safety"]["alerts"])


def test_out_of_range_stops_at_intake(flow):
    r = flow({**C2, "hba1c": 84})
    assert r["status"] == "invalid" and r["risk"] is None and r["plan"] is None
    assert r["validation"]["errors"][0]["field"] == "hba1c" and [m["agent"] for m in r["audit"]["messages"]][:2] == ["Supervisor", "Intake"]


def test_dose_over_renal_cap_is_sent_back(flow):
    r = flow(C2)
    met = next(i for i in r["plan"]["items"] if i["drug_id"] == "metformin")
    assert met["cap_mg_day"] == 1000 and "sglt2" in _drugs(r)
    rounds = r["plan"]["revisions"]
    assert len(rounds) == 1 and rounds[0]["violations"][0]["path"].startswith("(Metformin)")
    assert [m["status"] for m in r["audit"]["messages"] if m["agent"] == "RuleGuard"] == ["veto", "warning"]
    assert r["safety"]["passed"] and r["safety"]["requires_human_review"]


def test_contraindicated_drugs_are_replaced(flow):
    r = flow({**C2, "egfr": 18})
    assert {a["drug_id"] for a in r["plan"]["avoided"]} == {"metformin", "sglt2"} and "glp1" in _drugs(r)
    assert not {"metformin", "sglt2"} & set(_drugs(r))


def test_same_mechanism_is_removed(flow):
    r = flow({**C2, "egfr": 18, "meds": ["metformin", "dpp4"]})
    assert not {"dpp4", "glp1"} <= set(_drugs(r))


def test_prediabetes_is_lifestyle_only(flow):
    r = flow(C3)
    assert r["diagnosis"]["code"] == "prediabetes" and r["plan"]["status"] == "lifestyle" and not r["plan"]["items"]
    assert {s["food"] for s in r["nutrition"]["swaps"]} == {"Phở", "Cơm trắng"}


@pytest.mark.parametrize("label,labs,code", [(0, {"hba1c": 6.7, "glucose": 130}, "CONFLICT-01"), (1, {"hba1c": 5.4, "glucose": 92}, "CONFLICT-02")])
def test_model_lab_conflict(flow, monkeypatch, label, labs, code):
    serve = sys.modules["dnx.ml.serve"]
    monkeypatch.setattr(serve, "predict", lambda p, mode="auto": {"mode": "full", "prob": 0.2 + 0.6 * label, "label": label, "threshold": 0.5,
                                                                  "model": "stub", "shap": []})
    r = flow({**C3, **labs, "glucose_kind": "fasting"})
    assert code in {a["id"] for a in r["safety"]["alerts"]} and r["safety"]["requires_human_review"]
    assert r["diagnosis"]["code"] == ("diabetes" if label == 0 else "normal")     # kết luận theo ngưỡng, không theo xác suất
    assert "Knowledge" in {m["agent"] for m in r["audit"]["messages"]}


def test_risk_failure_degrades(flow, monkeypatch):
    monkeypatch.setattr(sys.modules["dnx.ml.serve"], "predict", lambda *a, **k: (_ for _ in ()).throw(FileNotFoundError("mất mô hình")))
    r = flow(C2)
    assert r["status"] == "ok" and r["plan"]["status"] == "draft" and any("Risk" in x for x in r["safety"]["reasons"])


def test_guard_failure_locks_plan(flow, monkeypatch):
    monkeypatch.setattr(sys.modules["dnx.kb.clinical"], "drug_safety", lambda *a, **k: (_ for _ in ()).throw(RuntimeError("đồ thị hỏng")))
    r = flow(C2)
    assert r["plan"]["status"] == "locked" and not r["plan"]["items"] and r["pharmacy"]["locked"] and not r["safety"]["passed"]


def test_urgent_shortens_followup(flow):
    r = flow({**C3, "symptoms_text": "đau ngực dữ dội"})
    assert r["plan"]["status"] == "locked" and r["followup"]["overridden"] and r["followup"]["window"] == "Trong ngày hôm nay"


def test_sessions_are_isolated_and_audited(flow, stubs, monkeypatch, tmp_path):
    from dnx import db
    from dnx.agents import monitor
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "t.db")
    monkeypatch.setattr(monitor, "AUDIT_FILE", tmp_path / "audit.jsonl")
    with ThreadPoolExecutor(4) as ex:
        rs = list(ex.map(lambda k: A.analyze([C1, C2][k % 2], session_id=f"session-{k % 2}"), range(8)))
    assert all(r["lab_mode"] == ("none", "full")[i % 2] for i, r in enumerate(rs))
    assert len(db.list_cases()) == 8 and len(monitor.AUDIT_FILE.read_text(encoding="utf-8").splitlines()) == 8
    assert db.get_case(rs[0]["case_id"], "session-0")["lab_mode"] == "none"
    with pytest.raises(ValueError):
        db.get_case(rs[0]["case_id"], "session-1")


def test_findrisc_published_points():
    s = findrisc.score({"age": 60, "sex": "male", "bmi": 31, "waist_cm": 105, "phys_activity": 0, "fruits": 0, "veggies": 0, "bp_meds": 1,
                        "high_glucose_history": 1, "family_history": 1, "meds": []})
    assert s["total"] == 3 + 3 + 4 + 2 + 1 + 2 + 5 + 5 and s["band"] == "high" and s["complete"]
