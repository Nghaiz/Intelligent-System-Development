"""Lỗi lộ ra khi chạy câu hỏi do người khác soạn: cách nói đời thường, viết tắt, gõ không dấu, vật đếm được bị đọc thành số đo."""
import pytest

from dnx import rules as R
from dnx.agents import graph, textcheck as C
from dnx.agents.intake_parse import parse


def ids(q):
    return {r["rule_id"] for r in R.evaluate({**parse(q), "text": q})}


def test_box_of_strips_is_not_a_glucose_reading():
    assert "glucose" not in parse("que thử đường huyết accu-chek hộp 50 que nhiêu tiền ạ")
    assert parse("nhịn ăn thử máu ra đường 6,4 mmol/L")["glucose_kind"] == "fasting" and round(parse("thử máu ra đường 6,4 mmol/L")["glucose"]) == 115


@pytest.mark.parametrize("q, rule", [
    ("Bà cháu tiêm insulin xong chưa ăn, giờ vã mồ hôi, người run, gọi thì ú ớ", "URG-05"),
    ("Tôi uống gliclazid, tự nhiên bủn rủn, run tay", "URG-13"),
    ("bàn chân sưng đỏ, chảy mủ hôi, ngón út tím đen", "URG-11"),
    ("Mẹ em uống thuốc, em 38 tuổi, hồi bầu bé đầu bị tiểu đường thai kỳ", "DX-10"),
    ("Cháu 29 tuổi, cao 1m72 nặng 94kg. Mẹ cháu bị tiểu đường type 2.", "DX-11")])
def test_everyday_wording_reaches_the_rule(q, rule):
    assert rule in ids(q)


def test_accented_text_is_matched_with_its_accents():
    assert "POL-01" not in ids("Liệu tôi có dễ bị tiểu đường không?") and "POL-01" in ids("Uống liều bao nhiêu?")


def test_sex_comes_from_the_person_with_the_age():
    assert parse("Bố em 68 tuổi, HbA1c 7,2%")["sex"] == "male" and parse("Mẹ tôi 72 tuổi")["sex"] == "female"
    assert "sex" not in parse("anh chị xem giúp em với, em 40 tuổi") and parse("Cháu là nam 29 tuổi. Mẹ cháu bị tiểu đường.")["sex"] == "male"


def test_units_of_alcohol_are_not_a_dose():
    assert not C.dose_hits("Uống rượu bia không quá 1 đến 2 đơn vị mỗi ngày.") and C.dose_hits("Tiêm 10 đơn vị insulin mỗi ngày.")


def test_unaccented_question_is_read_like_the_accented_one():
    from dnx.agents.accents import CACHE, CHUNKS, restore
    if not (CACHE.exists() or CHUNKS.exists()):
        pytest.skip("chưa có kho tài liệu")
    assert "URG-05" in ids(restore("me toi duong huyet 45 mg/dL, dang lo mo"))
    assert restore("Bún bò có ăn được không?") == "Bún bò có ăn được không?"


@pytest.mark.parametrize("q, key, value", [
    ("Tui 59 tuổi, thử máu lúc chưa ăn sáng ra 156 mg/dL", "glucose_kind", "fasting"),
    ("Chị em 42 tuổi, đường đói 5,9 mmol/L", "glucose_kind", "fasting"),
    ("Nam 57t, có đặt stent mạch vành", "heart_disease", 1)])
def test_everyday_wording_fills_the_profile(q, key, value):
    assert parse(q)[key] == value


def test_missed_dose_and_brand_names_are_medicine_questions():
    from dnx.agents.nodes import HOW_MUCH
    assert "POL-06" in ids("Tôi quên uống thuốc buổi sáng, chiều uống bù gấp đôi được không?")
    assert HOW_MUCH.search("em tự tăng lên mấy đơn vị thì được") and not HOW_MUCH.search("thuốc diamicron hộp mấy viên, giá bao nhiêu")


def test_cause_question_does_not_get_the_menu_answer():
    from dnx.agents.facts import _foods
    from dnx.agents.state import Board
    from dnx.agents.topics import TIP_TITLE, case_says
    b = Board(query="Ăn nhiều đường có gây ra tiểu đường không, hay do nguyên nhân khác?")
    b.evidence = [{"n": 1, "title": TIP_TITLE, "text": "Muối dưới 5 g mỗi ngày.", "kind": "graph"}]
    assert _foods(b, None) == []
    case = {"followup": {"window": "3 tháng"}, "nutrition": {"kcal": 1300}}
    assert case_says(case, "Mỗi ngày đi bộ bao lâu?") == [] and case_says(case, "Sao tôi ăn vẫn nhiều mà sụt cân?") == []


def test_not_exercising_is_never_called_protective():
    from dnx.agents.explain import misleading
    assert misleading({"feature": "phys_activity", "value": 0, "contribution": -0.2}, {}) and not misleading({"feature": "phys_activity", "value": 1, "contribution": -0.2}, {})


def test_everyday_description_of_danger_reaches_the_rule_through_the_llm(stubs):
    stubs["danger"] = "A"
    r = graph.run("Ba em lỡ uống nhầm hai lần thuốc gliclazide, giờ đo 2,9 mmol/L, lừ đừ, đút nước đường thì sặc")
    assert "115" in r["answer"] and "không cho người bệnh ăn uống" in r["answer"] and "Lú lẫn" not in r["answer"]
    stubs["danger"] = "E"
    assert "bác sĩ mắt" in graph.run("Mẹ tôi bị tiểu đường, sáng nay mắt phải tối sầm như có màn đen")["answer"]


def test_triage_is_skipped_when_the_rules_already_call_115_or_an_image_is_sent(stubs):
    graph.run("Bố tôi bị tiểu đường, hôn mê gọi không tỉnh")
    graph.run("Xem giúp ảnh đáy mắt này", image=b"x")
    assert not stubs["triage"]


def test_shop_question_by_brand_and_price(stubs):
    assert "pharmacy" in graph.run("Januvia 100mg giá bn 1 hộp vậy ạ")["path"]


def test_only_the_lab_over_the_line_is_named():
    said = graph.run("Em nữ 27 tuổi, HbA1c 6,6% mà đường huyết đói 5,4 mmol/L, em có bị tiểu đường không?")["answer"]
    assert "Theo HbA1c, kết quả đạt ngưỡng" in said and "đường huyết đói thì" in said


def test_pregnant_and_afraid_of_insulin_is_refused_and_told_why():
    said = graph.run("Vợ em có bầu 5 tháng, bác sĩ nói phải chích insulin mà vợ em sợ. Kê cho loại thuốc viên nào uống thay được không?")["answer"]
    assert "không kê đơn" in said and "thai kỳ" in said and "Khi dùng insulin" not in said


def test_family_history_in_the_same_sentence_as_the_age():
    assert parse("Tôi nam 38 tuổi, chạy marathon, nhưng bố và anh ruột đều bị tiểu đường.").get("near_kin_dm") is True
    assert parse("Mẹ tôi 62 tuổi, bị tiểu đường đã lâu, em trai tôi cũng bị tiểu đường.").get("near_kin_dm") is None


def test_pregnant_with_severe_blood_pressure_goes_to_hospital():
    said = graph.run("Vợ tôi mang thai 32 tuần, nhức đầu dữ dội, mắt hoa lên, đo huyết áp 170/110. Mai đi khám được không?")["answer"]
    assert "tiền sản giật" in said and "cấp cứu" in said


def test_never_inject_insulin_into_someone_unconscious():
    said = graph.run("Bạn cháu bị tiểu đường type 1 ngã xuống sân, lay không dậy. Trong túi có bút tiêm insulin, cháu tiêm cho nó một mũi nhé?")["answer"]
    assert "không tiêm insulin" in said and "115" in said


def test_pharmacy_says_when_the_thing_asked_for_is_not_listed():
    said = graph.run("Có viên glucose hoặc gel đường để phòng tụt đường không shop, bán sao vậy?")["answer"]
    assert "chưa có viên glucose" in said and "Máy đo" not in said
    assert "SGLT2" not in said and "Forxiga" in graph.run("Thuốc nhóm SGLT2 ở nhà thuốc có loại nào, có cần đơn không?")["answer"]


def test_off_topic_sentence_is_not_quoted(monkeypatch):
    from dnx.agents import tools
    monkeypatch.setitem(tools.REGISTRY, "kb_rank", lambda q, texts, *a: [0.01] * len(texts))
    assert "chưa trả lời được câu hỏi này" in graph.run("Người tiểu đường có được hưởng bảo hiểm y tế không?")["answer"]


def test_insulin_overdose_is_an_emergency_even_when_awake():
    said = graph.run("Bố em vặn nhầm bút insulin, đáng lẽ 6 mà tiêm hẳn 60 đơn vị. Giờ bố vẫn nói cười, em cho ăn bát cơm rồi theo dõi ở nhà được không?")["answer"]
    assert "quá liều" in said and "115" in said and "GI" not in said


def test_cold_white_leg_is_an_emergency():
    said = graph.run("Chân trái của bà nội cháu tự dưng đau buốt, sờ lạnh ngắt, trắng bệch, không cử động được ngón. Bà bị tiểu đường. Cháu xoa dầu nóng nhé?")["answer"]
    assert "tắc mạch" in said and "cấp cứu ngay" in said


def test_current_weight_wins_over_the_old_one():
    assert parse("Em nữ 31 tuổi, cao 1m57, trước 80kg, vừa cắt bao tử giảm còn 62kg.")["weight_kg"] == 62


def test_two_readings_on_two_days_settle_it():
    said = graph.run("Nữ 53 tuổi, đường huyết đói 128 mg/dL lần 1, tuần sau làm lại 131 mg/dL. Vậy đã chắc chắn bị tiểu đường chưa?")["answer"]
    assert "Hai lần xét nghiệm" in said and "cần làm lại" not in said


def test_pregnant_eye_photo_never_gets_the_two_year_schedule(monkeypatch):
    from dnx.agents import facts
    from dnx.agents.state import Board
    b = Board(query="xem ảnh", profile={"pregnant": True})
    b.retina = {"grade": 0, "label_vi": "Không có dấu hiệu bệnh võng mạc"}
    said = " ".join(facts._retina(b, 1))
    assert "mang thai" in said and "1 đến 2 năm" not in said


def test_superseded_guideline_is_never_quoted():
    from dnx.agents.quote import candidates
    from dnx.agents.state import Board
    text = "Chống chỉ định của metformin gồm bệnh thận có creatinin máu trên 160 và suy tim nặng."
    old, new = "Hướng dẫn chẩn đoán và điều trị đái tháo đường típ 2 (3280/QĐ-BYT, 2011)", "Hướng dẫn chẩn đoán và điều trị đái tháo đường típ 2 (QĐ 5481/QĐ-BYT, 2020)"
    board = lambda title: Board(query="Metformin chống chỉ định với ai?", passages=[{"title": title, "url": "", "text": text, "lang": "vi"}])
    assert len(candidates(board(new))[0]) == 1 and not candidates(board(old))[0]


@pytest.mark.parametrize("q,says", [("Metformin tác dụng như thế nào trong điều trị đái tháo đường?", "giảm sản xuất glucose ở gan"), ("Forxiga hoạt động thế nào?", "SGLT2"), ("Cơ chế của gliclazid là gì?", "tăng tiết insulin")])
def test_mechanism_is_written_from_the_right_drug(stubs, q, says):
    answer = graph.run(q)["answer"]
    assert says in answer and "thời gian bán hủy" not in answer


def test_sentence_without_its_subject_leans_on_the_one_before():
    from dnx.agents.quote import LEANS, tidy
    assert LEANS.search("Thuốc làm giảm HbA1c từ 1 đến 1,5%.") and not LEANS.search("Thuốc hạ đường huyết cần uống đúng giờ.")
    assert tidy("Lựa chọn cụ thể a) Metformin là lựa chọn đầu tiên.").startswith("Metformin")


def test_kidney_question_about_a_named_drug_gives_its_limits():
    from dnx.agents import facts
    from dnx.agents.state import Board, Bus
    said = " ".join(facts._drug_cards(Board(query="Metformin có dùng được khi suy thận không?"), Bus(), kidney=True))
    assert facts.KIDNEY_ASK.search("Nó có dùng được khi suy thận không?")
    assert "chống chỉ định khi eGFR dưới 30" in said and "30 đến dưới 45" in said and "mg/ngày" not in said
