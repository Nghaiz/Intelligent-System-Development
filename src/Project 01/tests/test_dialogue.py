"""Gắn trích dẫn bằng mã, phát từng câu đã kiểm và nhớ các lượt hỏi trước."""
import sys

import pytest

from dnx.agents import attribute as T, graph
from dnx.agents import quote, topics
from dnx.agents.explain import shap_text
from dnx.agents.intake_parse import parse
from dnx.agents.state import Board

EV = [{"n": 1, "title": "Hướng dẫn chẩn đoán", "url": "", "text": "HbA1c từ 6,5% là ngưỡng chẩn đoán đái tháo đường."},
      {"n": 2, "title": "Vận động", "url": "", "text": "Đi bộ 150 phút mỗi tuần giúp kiểm soát đường huyết."}]


def test_bind_attaches_prunes_and_refuses():
    assert T.bind("Đi bộ 150 phút mỗi tuần giúp kiểm soát đường huyết.", EV) == ("Đi bộ 150 phút mỗi tuần giúp kiểm soát đường huyết [2].", True)
    assert T.bind("HbA1c từ 6,5% là ngưỡng chẩn đoán đái tháo đường [1][2].", EV)[0].endswith("đường [1].")
    assert T.bind("HbA1c từ 6,5% là ngưỡng chẩn đoán đái tháo đường [2].", EV)[0].endswith("đường [1].")      # dẫn nhầm số
    assert T.bind("Bạn nên gặp chuyên gia tâm lý để được tư vấn thêm [2].", EV)[1] is False      # nguồn được dẫn không nói điều này
    assert T.bind("Trời hôm nay nắng đẹp, thích hợp phơi quần áo ngoài sân.", EV)[1] is False


def test_answer_is_quoted_from_the_documents_and_streamed(stubs):
    seen = []
    r = graph.run("Vì sao người bệnh cần đo HbA1c?", on_event=seen.append)
    said = [e["detail"] for e in seen if e["kind"] == "sentence"]
    assert r["path"].count("advisor") == 1 and said and all(s in r["answer"] and "[" in s for s in said)


def test_translation_with_another_number_is_dropped(stubs, monkeypatch):
    en = {"chunk_id": "e", "text": "Get at least 150 minutes of activity every week.", "title": "t", "source": "cdc", "url": "u", "lang": "en", "score": 1, "retrievers": ["dense", "bm25"]}
    monkeypatch.setattr(sys.modules["dnx.kb.search"], "search", lambda q, k=8, mode="hybrid": [en])
    q = "Đái tháo đường kiểm soát ra sao?"
    stubs["replies"][:] = ["1", "1. Nên vận động ít nhất 150 phút mỗi tuần."]
    assert "150 phút mỗi tuần [" in graph.run(q)["answer"]
    stubs["replies"][:] = ["1", "1. Nên vận động ít nhất 90 phút mỗi tuần."] * 3
    assert "90 phút" not in graph.run(q)["answer"]


def test_tidy_cuts_the_glued_heading_and_spells_out():
    assert quote.tidy(quote.spell("Bảo quản Tốt nhất để ở 2-80C sẽ giữ được tới khi hết hạn.")) == "Tốt nhất để ở 2 đến 8 °C sẽ giữ được tới khi hết hạn."
    assert quote.tidy(quote.spell("BN ĐTĐ cần khám mắt mỗi năm.")) == "Người bệnh đái tháo đường cần khám mắt mỗi năm."


def test_terse_question_is_read_with_the_previous_turn(stubs):
    h = [{"q": "Người đái tháo đường ăn phở được không?", "a": "Có thể ăn với lượng vừa phải [1]."}]
    r = graph.run("Thế còn loại đó thì sao?", history=h)
    assert "advisor" in r["path"] and "nutrition" in r["path"] and "Lượt trước" in stubs["prompts"][-1]
    graph.run("Vì sao đái tháo đường gây biến chứng võng mạc?", history=h)
    assert "Lượt trước" not in stubs["prompts"][-1]


def test_profile_from_earlier_turn_is_kept_for_the_same_person_only():
    h = [{"q": "Tôi 52 tuổi, HbA1c 7,2%", "a": "..."}]
    assert topics.past_profile(Board("Vậy tôi nên ăn gì?", history=h, carry=True), parse)["hba1c"] == 7.2
    assert topics.past_profile(Board("Mẹ tôi 70 tuổi thì sao?", history=h, carry=True), parse) == {}


def test_last_turns_skips_unanswered_question(monkeypatch, tmp_path):
    from dnx import db
    monkeypatch.setattr(db, "DB_PATH", tmp_path / "t.db")
    for role, text in (("user", "a"), ("assistant", "b"), ("user", "mất kết nối"), ("user", "c"), ("assistant", "d")):
        db.save_message("phien-1", role, text)
    assert db.last_turns("phien-1") == [{"q": "a", "a": "b"}, {"q": "c", "a": "d"}] and db.last_turns("phien-khac") == []


@pytest.mark.parametrize("q, node, title", [
    ("Gợi ý cho tôi thực đơn một ngày cho người tiểu đường", "nutrition", "Thực đơn mẫu: Cơm nhà"),
    ("Bị hạ đường huyết thì phải làm gì?", "lifestyle", "QĐ 5481/QĐ-BYT, xử trí hạ đường huyết"),
    ("Chăm sóc bàn chân ở nhà thế nào?", "lifestyle", "QĐ 5481/QĐ-BYT, chăm sóc bàn chân")])
def test_self_care_questions_get_their_own_facts(stubs, q, node, title):
    r = graph.run(q)
    assert node in r["path"] and title in [c["title"] for c in r["citations"]]


def test_brand_question_gets_that_drug_and_its_declared_price():
    row = {"price_vnd": None, "unit": "Viên", "declared_unit": "viên", "declared_date": "2020-07-23"}
    rows = [{**row, "name": "Thuốc Forxiga 10mg", "ingredient": "Dapagliflozin 10mg", "declared_price_vnd": 20063},
            {**row, "name": "Viên nén Januvia 50mg", "ingredient": "Sitagliptin 50mg", "declared_price_vnd": 15600}]
    assert topics._named(rows, "giá thuốc forxiga bao nhiêu?") == rows[:1] and topics._named(rows, "sitagliptin giá sao?") == rows[1:]
    assert topics._named(rows, "mua thuốc ở nhà thuốc nào?") == []
    assert "20.063 đồng mỗi viên (công bố ngày 23/07/2020)" in topics._price(rows[0])


def test_measured_results_open_the_answer_without_the_llm(stubs):
    stubs["replies"][:] = ["Vận động đều giúp giảm nguy cơ [1]. Nguy cơ của bạn đạt ngưỡng chẩn đoán đái tháo đường [1]."]
    a = graph.run("Tôi nam 52 tuổi, HbA1c 7,2%, đường huyết lúc đói 150 mg/dL, nguy cơ của tôi thế nào?")["answer"]
    assert a.startswith("Theo HbA1c và đường huyết đói, kết quả đạt ngưỡng chẩn đoán đái tháo đường [") and a.count("đạt ngưỡng chẩn đoán") == 1
    stubs["prompts"].clear()
    a = graph.run("Tôi nam 50 tuổi, BMI 32, huyết áp cao, ít vận động, nguy cơ của tôi ra sao?")["answer"]
    assert a.startswith("Mô hình ước lượng nguy cơ đái tháo đường là ") and "cần xét nghiệm HbA1c" in a and not stubs["prompts"]


def test_general_fruit_question_uses_the_food_table(stubs):
    a = graph.run("Người bị tiểu đường nên chọn trái cây nào?")["answer"]
    assert "GI thấp: Bưởi (GI 25) [1]. Trái cây có GI cao, nên ăn ít: Dưa hấu (GI 76) [1]" in a and not stubs["prompts"]


def test_emergency_drops_the_weaker_same_day_advice(stubs):
    a = graph.run("Đường huyết của tôi 620 mg/dL, rất mệt.")["answer"]
    assert "cấp cứu ngay" in a and "trong ngày" not in a


def test_overweight_is_never_called_protective():
    shap = [{"feature": "bmi", "label_vi": "BMI", "value": 28.3, "contribution": -0.4}, {"feature": "smoker", "label_vi": "Hút thuốc", "value": 1, "contribution": 0.2}]
    assert "BMI" not in shap_text({"shap": shap}, {"bmi": 28.3}) and "BMI" in shap_text({"shap": shap}, {"bmi": 21})


def test_thresholds_are_not_read_as_the_persons_numbers():
    from dnx.agents.state import Board
    from dnx.agents.facts import alerts
    from dnx.agents.writer import _misread
    b = Board(query="x", profile={"age": 47, "bmi": 23.2, "hba1c": 6.1})
    assert _misread(b, "Mục tiêu điều trị thường là HbA1c từ 7 đến 8%.") and not _misread(Board(query="x", profile={"hba1c": 8.4}), "Mục tiêu điều trị là HbA1c dưới 7%.")
    assert _misread(b, "Bạn đã 35 tuổi, nên bắt đầu sàng lọc định kỳ.") and not _misread(b, "Bạn 47 tuổi nên cần theo dõi.")
    assert _misread(b, "BMI của bạn là 23.2 kg/m², không phải là yếu tố cần cân nhắc.") and not _misread(b, "BMI từ 23 là một yếu tố nguy cơ.")
    b.rules = [{"rule_id": "DX-09", "severity": "info", "message": "Từ 35 tuổi nên sàng lọc."}]
    assert alerts(b) == []
    b.profile = {"age": 47}
    assert [x["rule_id"] for x in alerts(b)] == ["DX-09"]


def test_asking_about_one_food_reaches_nutrition():
    from dnx.agents.topics import detect
    assert all("nutrition" in detect(q) for q in ("người đái tháo đường ăn xoài được không?", "ăn sầu riêng có sao không", "ăn chuối có làm tăng đường không"))


def test_emergencies_drugs_and_prices_never_wait_for_the_llm(stubs):
    for q, start in (("Mẹ tôi đường huyết 45 mg/dL, đang lơ mơ.", "Hạ đường huyết kèm rối loạn ý thức"), ("Tôi muốn ngừng metformin, được không?", "DiaNexus không kê đơn"),
                     ("Metformin ở nhà thuốc giá bao nhiêu?", "Nhà thuốc có")):
        r = graph.run(q)
        assert r["answer"].startswith(start) and r["citations"] and not stubs["prompts"], q
    assert "cần để ý rối loạn tiêu hóa" in graph.run("Kê đơn metformin giúp tôi với?")["answer"]
    assert "Metformin thuộc nhóm" not in graph.run("Mẹ tôi đường huyết 45 mg/dL, đang lơ mơ.")["answer"]


def test_machine_question_does_not_list_strips():
    rows = [{"name": "Que thử A", "kind": "strip", "price_vnd": 200}, {"name": "Máy B", "kind": "meter", "price_vnd": 900}, {"name": "Máy C", "kind": "meter", "price_vnd": 700}]
    assert [x["name"] for x in topics._devices(rows, "máy đo đường huyết giá bao nhiêu")] == ["Máy C", "Máy B"]
    assert [x["name"] for x in topics._devices(rows, "que thử mua ở đâu")] == ["Que thử A"]


def test_wanting_to_stop_insulin_hears_the_consequence_not_the_side_effects():
    from dnx.agents.facts import _drug_cards, _personal
    b = Board(query="Tôi muốn bỏ insulin, dùng thảo dược được không?")
    a = " ".join(_drug_cards(b, None, stopping=True))
    assert "nhiễm toan ceton" in a and "cần để ý" not in a
    rule = {"rule_id": "RSK-02", "severity": "info", "message": "BMI từ 30 thuộc nhóm béo phì."}
    assert _personal([(rule, 3)], 31.1) == ["BMI hiện tại là 31,1; BMI từ 30 thuộc nhóm béo phì [3]."]
