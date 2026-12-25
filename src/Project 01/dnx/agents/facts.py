"""Phần trả lời do mã viết: xử trí khẩn, cảnh báo thuốc, kết quả đo, danh mục nhà thuốc, kết quả ca. Mỗi câu dẫn đúng bằng chứng của nó.

Những chỗ sai một chữ là nguy hiểm không giao cho LLM. LLM chỉ viết tiếp khi còn điều cần giải thích (b.complete = False).
"""
import re

from ..common import vn
from . import textcheck as C
from .diagnosis import LAB_SAYS, classify, conflict
from .explain import shap_text
from .intake_parse import MEDS, brands, parse
from .tools import REGISTRY, call
from .topics import CASE_ONLY, EAT_PLAN, SHOP_TITLE, TIP_TITLE, WHY, _no_dose, case_says

RULES_LIMIT, PERSONAL_LIMIT, FOODS, SWAPS = 6, 3, 2, 3
SWAP, SWAP_TO = "Món nên đổi: ", re.compile(r"Có thể thay bằng ([^(.]+?)(?: \(|\.)")
SAME_DAY, EMERGENCY = "URG-03", re.compile(r"cấp cứu ngay|115")
UNCONSCIOUS_HYPO, LEVEL_2, UNCONSCIOUS = "URG-05", "URG-04", "URG-06"
HYPO_ASK = re.compile(r"(?:hạ|tụt) đường huyết.*(?:làm (?:gì|sao)|xử (?:trí|lý)|thế nào|phải)|(?:làm gì|xử (?:trí|lý)).*(?:hạ|tụt) đường huyết")
LIMIT_ASK = re.compile(r"ngưỡng|(?:mức|chỉ số|bao nhiêu) (?:nào )?(?:là )?(?:bình thường|đái tháo đường|tiểu đường)")
HYPO_TITLE = "xử trí hạ đường huyết"
SCREENING = {"DX-08", "DX-09"}
SCREEN_AGE = "DX-09"
HISTORY = {"DX-10", "DX-11", "DX-12"}      # tiền sử thai kỳ, người thân mắc bệnh: nói cụ thể hơn lời nhắc theo tuổi và BMI
HYPO_SIGNS = "URG-13"
WOUND, WOUND_SEVERE = "URG-11", "URG-14"
STOPPING = re.compile(r"\b(?:bỏ|ngừng|ngưng|dừng|thôi)\b")
FAST_ASK, FASTING = re.compile(r"nhịn (?:ăn|đói)(?! gián đoạn)"), ("QĐ 5481/QĐ-BYT, trang 9, xét nghiệm đường huyết đói", "Đường huyết lúc đói được đo sau khi nhịn ăn ít nhất 8 giờ; trong lúc nhịn vẫn uống được nước lọc.")
NEXT = {"prediabetes": (("QĐ 5481/QĐ-BYT, trang 28, thay đổi lối sống", "Nên đi bộ khoảng 150 phút mỗi tuần, nếu thừa cân thì giảm 5 đến 10% cân nặng trong 3 đến 6 tháng."),
                        ("Quy trình lâm sàng chẩn đoán và điều trị đái tháo đường típ 2, người tiền đái tháo đường", "Người tiền đái tháo đường nên xét nghiệm lại mỗi năm.")),
        "diabetes": (("QĐ 5481/QĐ-BYT, trang 48, 49 và 51, tầm soát biến chứng", "Khi đã được chẩn đoán, cần khám mắt ngay, xét nghiệm thận và khám bàn chân ít nhất mỗi năm một lần."),),
        "normal": (("QĐ 5481/QĐ-BYT, trang 10, kết quả bình thường", "Kết quả bình thường thì xét nghiệm lại sau 1 đến 3 năm."),)}
PAINKILLER, KIDNEY = "MED-12", "MED-11"
CONTAGIOUS = (re.compile(r"\blây\b|truyền nhiễm|qua đường (?:ăn|tiếp xúc|máu|hô hấp|tình dục)"), ("QĐ 5481/QĐ-BYT, lời nói đầu", "Đái tháo đường là bệnh không lây nhiễm, nên ăn uống chung hay dùng chung bát đũa không làm lây bệnh."))
REVERSE_ASK = re.compile(r"(?:quay|trở) (?:về|lại) (?:mức )?bình thường|về bình thường|đảo ngược|hết hẳn|khỏi (?:hẳn|được)|chữa khỏi|sau gì cũng")
PREGNANCY = "POL-05"
MOTHER = (("QĐ 5481/QĐ-BYT, trang 53", "Insulin là thuốc được ưu tiên để kiểm soát đái tháo đường trong thai kỳ."),
          ("NIDDK, insulin và các thuốc điều trị đái tháo đường", "Insulin dùng được an toàn khi đang mang thai.", "https://www.niddk.nih.gov/health-information/diabetes/overview/insulin-medicines-treatments"))
# Những điều hay được hỏi mà câu trả lời nằm gọn trong một dòng của văn bản: (mẫu câu hỏi, nguồn, câu trả lời)
ASKED = ((re.compile(r"mật ong|đường thốt nốt|đường phèn|đường nâu|đường mía|mứt|bánh kẹo|bánh ngọt"),
          ("QĐ 5481/QĐ-BYT, trang 29", "Nên hạn chế thức ăn nhiều đường như bánh kẹo, mứt sấy khô, mật ong.")),
         (re.compile(r"(?:type|típ|tuýp|loại) (?:mấy|1 hay|một hay)|(?:type|típ|tuýp) nào"),
          ("QĐ 5481/QĐ-BYT, trang 13", "Muốn biết là típ 1 hay típ 2, bác sĩ dựa vào tuổi, thể trạng, ceton, C-peptid và kháng thể.")))
CURE = re.compile(r"chữa (?:khỏi|hết|dứt|lành)|(?:khỏi|hết|dứt) hẳn|hết bệnh|dứt điểm|khỏi bệnh")
CURE_NOT = re.compile(r"thai kỳ|tiền (?:tiểu|đái)|võng mạc|vợ chồng|cương|loét|sinh xong")      # hỏi về bệnh khác hoặc biến chứng
CURE_SAYS = ("MedlinePlus, đái tháo đường típ 2", "Đái tháo đường típ 2 là bệnh kéo dài suốt đời và hiện chưa chữa khỏi được. Một số người giảm cân và vận động nhiều hơn thì không cần dùng thuốc nữa.", "https://medlineplus.gov/ency/article/000313.htm")
AGAIN = re.compile(r"(?:làm|đo|thử|xét nghiệm|kiểm tra) lại[^\d.?!]{0,16}(\d{1,3}(?:[.,]\d)?)|lần (?:2|hai)[^\d.?!]{0,12}(\d{2,3}(?:[.,]\d)?)")
TWICE = "Hai lần xét nghiệm ở hai ngày khác nhau cùng vượt ngưỡng là đủ tiêu chí theo QĐ 5481; bác sĩ là người kết luận"
BLOOD = re.compile(r"thiếu máu|mất máu|rong kinh|thalass|tan máu|hồng cầu")
BLOOD_SAYS = ("MedlinePlus, xét nghiệm HbA1c", "Thiếu máu hoặc bệnh về hồng cầu có thể làm HbA1c không chính xác, nên cần dựa vào xét nghiệm đường huyết.", "https://medlineplus.gov/lab-tests/hemoglobin-a1c-hba1c-test/")
KIDNEY_ASK = re.compile(r"suy thận|bệnh thận|thận (?:yếu|kém)|egfr|lọc cầu thận", re.I)
ACT_ASK = re.compile(r"cơ chế|công dụng|có tác dụng gì|tác dụng (?:như|thế|ra sao|của)|(?:hoạt động|hạ đường|giảm đường)[^.?!]{0,30}(?:thế nào|ra sao|cách nào|như nào)|để làm gì")
# Cơ chế theo Phụ lục 1 của QĐ 5481. Tài liệu viết "Thuốc làm ..." dưới tên từng nhóm nên câu trích rời dễ bị gán nhầm thuốc.
ACTS = {"metformin": (59, "giảm sản xuất glucose ở gan"), "sulfonylurea": (58, "tăng tiết insulin ở tế bào beta của tụy"), "tzd": (60, "hoạt hóa thụ thể PPAR và giảm sản xuất glucose tại gan"),
        "acarbose": (60, "làm chậm hấp thu carbohydrat từ ruột"), "dpp4": (61, "ức chế enzyme DPP-4 nên làm tăng nồng độ GLP-1 của cơ thể"),
        "glp1": (61, "tăng tiết insulin khi glucose trong máu tăng, giảm tiết glucagon, làm chậm nhu động dạ dày và phần nào gây chán ăn"), "sglt2": (63, "ức chế kênh SGLT2 ở thận nên tăng thải glucose qua đường tiểu")}
SIDE = re.compile(r"tác dụng phụ|lâu (?:năm|dài|ngày)[^.?!]{0,20}(?:hại|sao|ảnh hưởng)|hại (?:gan|thận|dạ dày|bao tử)|thiếu chất")
KIN_TEST = re.compile(r"\b(?:đứa con|(?:hai|ba|bốn|các|mấy|những) con|con (?:cái|trai|gái|tôi|mình|của)|anh (?:chị )?em|chị em|(?:em|anh|chị) ruột)\b[^.?!]{0,30}(?:kiểm tra|xét nghiệm|thử đường|đo đường|đi khám|tầm soát|sàng lọc)")
KIN_SAYS = ("QĐ 5481/QĐ-BYT, trang 9", "Có bố mẹ, anh chị em ruột hoặc con đẻ bị đái tháo đường là một yếu tố nguy cơ. Người trưởng thành có yếu tố này và BMI từ 23 nên xét nghiệm tầm soát ở bất kỳ tuổi nào.")
LEVEL_WORD = {"diabetes": "đạt", "prediabetes": "trong", "normal": "dưới", "unknown": "chưa"}
REVERSE = (("NIDDK, kháng insulin và tiền đái tháo đường", "Tiền đái tháo đường có thể đảo ngược bằng ăn uống lành mạnh, vận động và giảm cân.", "https://www.niddk.nih.gov/health-information/diabetes/overview/what-is-diabetes/prediabetes-insulin-resistance"),
           ("CDC, tiền đái tháo đường: cơ hội phòng đái tháo đường típ 2", "Chương trình thay đổi lối sống giúp giảm 58% nguy cơ mắc đái tháo đường típ 2.", "https://www.cdc.gov/diabetes/prevention-type-2/prediabetes-prevent-type-2.html"))
TARGET_ASK = re.compile(r"(?:nên |cần |phải )?(?:giữ|duy trì|để|ở|đạt)[^.?!]{0,15}(?:mức|bao nhiêu)|mục tiêu|bao nhiêu (?:là|thì) (?:tốt|ổn|được|đạt|an toàn|vừa)|(?:cỡ nào|chừng nào) (?:là|thì) (?:vừa|được|ổn)|ép xuống")
TARGETS = ((re.compile(r"huyết áp"), ("QĐ 5481/QĐ-BYT, trang 19, mục tiêu huyết áp", "Huyết áp nên giữ dưới 140/90 mmHg; đã có biến chứng thận hoặc nguy cơ tim mạch cao thì dưới 130/80 mmHg.")),
           (re.compile(r"người già|lớn tuổi|cao tuổi|có tuổi"), ("QĐ 5481/QĐ-BYT, trang 19, mục tiêu ở người cao tuổi", "Người cao tuổi còn khỏe nên giữ HbA1c dưới 7,5%, có nhiều bệnh kèm thì dưới 8%, sức khỏe kém thì dưới 8,5%.")),
           (re.compile(r"đường huyết|hba1c|a1c|đường (?:lúc đói|sau ăn)"), ("QĐ 5481/QĐ-BYT, trang 19, mục tiêu đường huyết", "Với phần lớn người bệnh đái tháo đường, HbA1c nên dưới 7%, đường huyết trước ăn từ 80 đến 130 mg/dL, sau ăn 1 đến 2 giờ dưới 180 mg/dL.")))
# "X là gì": tài liệu tìm được không nhắc X thì nói là chưa có, thay vì để LLM giải thích một thứ gần giống.
DEFINE = re.compile(r"^(?:\W|dạ|vâng|cho (?:em|tôi|mình|con|cháu) hỏi|bác sĩ ơi)*(.+?)(?: (?:ở|trong|của|với|khi) .+?)? (?:là gì|là bệnh gì|là sao|nghĩa là)")
HEAD = re.compile(r"^(?:(?:hiện tượng|hội chứng|biến chứng|chỉ số|xét nghiệm|phương pháp|chế độ|bệnh|thuốc|thế nào là|khái niệm|từ) )+")
COVERED = {"DX-02", "DX-04", "DX-06", "RSK-07", "RSK-08"}      # câu xếp mức xét nghiệm và mức võng mạc đã nói
LAB_TITLE = "Kết quả theo ngưỡng của QĐ 5481/QĐ-BYT"
REFUSE = "DiaNexus không kê đơn và không nêu liều thuốc; việc chọn thuốc, liều và thay đổi điều trị do bác sĩ điều trị quyết định."
# Điều người hỏi kể thêm mà mô hình không có cột tương ứng: nhắc lại để họ biết là chưa được tính.
UNUSED = ((r"bụng (?:to|bự|phệ|mỡ)|vòng (?:eo|bụng)", "bụng to"), (r"\bg(?:út|out)\b", "bệnh gút"), (r"ngủ ngáy|ngáy (?:to|rất to)", "ngủ ngáy"), (r"ca đêm|trực đêm|thức khuya", "làm đêm"),
          (r"nước tăng lực|nước ngọt|trà sữa", "uống nhiều đồ ngọt"), (r"rượu|\bbia\b|nhậu", "uống rượu bia"), (r"triglycer|mỡ máu|cholesterol", "mỡ máu cao"), (r"ngồi (?:cả ngày|nhiều|suốt|lì)|ít vận động", "ngồi nhiều"),
          (r"cortico|prednis|dexamethason|medrol", "đang dùng thuốc corticoid"), (r"mất ngủ|khó ngủ", "mất ngủ"),
          (r"stent|đặt sten", "đã đặt stent"), (r"đột quỵ|tai biến", "từng đột quỵ"), (r"(?:sinh|đẻ) [^.?!]{0,20}nặng [45](?:[.,]\d+)? ?(?:kg|ký|cân)", "từng sinh con nặng trên 4 kg"), (r"tiểu đêm|khát nước|sụt cân|mệt mỏi", "các triệu chứng đang có"))
MODEL_HAS = {"mỡ máu cao": ("high_chol", "cholesterol", "chol"), "uống rượu bia": ("alcohol", "hvy_alcohol_consump"), "đã đặt stent": ("heart_disease", "heart_disease_or_attack")}
DENIED = re.compile(r"(?:không|chưa|chẳng|hết) (?:\w+ ){0,3}$")
EYE = "QĐ 5481/QĐ-BYT, trang 48, biến chứng mắt"
EYE_SAYS = (("Lần tầm soát bình thường thì tầm soát lại mỗi 1 đến 2 năm một lần.",),
            ("Đã có tổn thương thì bác sĩ chuyên khoa mắt quyết định lịch theo dõi sát hơn.", "Kiểm soát tốt đường huyết và huyết áp giúp bệnh tiến triển chậm lại."),
            ("Đây là biến chứng nặng, có thể gây mù: cần khám bác sĩ chuyên khoa mắt sớm.", "Kiểm soát tốt đường huyết và huyết áp giúp bệnh tiến triển chậm lại."))
EYE_PREGNANT = ("MedlinePlus, đái tháo đường và bệnh mắt", "Người đái tháo đường đang mang thai cần khám mắt thường xuyên hơn, trong suốt thai kỳ và trong một năm sau sinh.", "https://medlineplus.gov/ency/article/001212.htm")
SEVERE = 3
STOP_INSULIN = ("QĐ 5481/QĐ-BYT, trang 46, ngừng insulin", "Ngừng insulin đột ngột có thể gây thiếu insulin cấp, làm đường huyết tăng cao và nhiễm toan ceton.")
CHOOSE_DRUG = ("QĐ 5481/QĐ-BYT, trang 20 và 21, lựa chọn thuốc", "Khi chọn thuốc, bác sĩ cân nhắc mức đường huyết, nguy cơ hạ đường huyết, cân nặng, bệnh tim mạch và chức năng thận.")
NEED_TEST = "Đây là ước lượng từ thông tin đã khai; muốn biết chắc cần xét nghiệm HbA1c hoặc đường huyết lúc đói."
FAT_RULES = {"DX-08", "RSK-02"}
ENOUGH = 3
EAT_GENERAL = re.compile(r"ăn (?:gì|những gì)|ăn uống (?:thế nào|ra sao|làm sao|sao cho|gì)|chế độ ăn|kiêng (?:gì|những|món)|nên ăn (?:uống|thế nào|ra sao)|khẩu phần|\bkcal\b|năng lượng")      # hỏi ăn uống chung mới trả lời bằng định mức; hỏi chuyện cụ thể thì tìm trong tài liệu
MENU_TITLE = "Thực đơn mẫu: "


def alerts(b):
    """Luật dùng cho câu trả lời: cảnh báo nặng thay cảnh báo nhẹ cùng loại; đã có xét nghiệm hoặc đang hỏi về ca thì bỏ lời nhắc đi sàng lọc."""
    ids = {r["rule_id"] for r in b.rules}
    drop = set()
    if any(r["severity"] == "urgent" and r["rule_id"] != SAME_DAY and EMERGENCY.search(r["message"]) for r in b.rules):
        drop.add(SAME_DAY)
    if UNCONSCIOUS_HYPO in ids:
        drop |= {LEVEL_2, UNCONSCIOUS, HYPO_SIGNS}
    if WOUND_SEVERE in ids:
        drop.add(WOUND)
    if ids & HISTORY:
        drop |= SCREENING
    if "RSK-02" in ids:      # đã nói béo phì thì không nói thêm BMI từ 23
        drop.add("DX-08")
    if b.case is not None or any(b.profile.get(k) is not None for k in ("hba1c", "glucose")):
        drop |= SCREENING
    return [r for r in b.rules if r["rule_id"] not in drop]


def _ask(bus, tool, *args):
    """Thiếu dữ liệu lâm sàng thì bỏ câu đó; Event lỗi đã do call() phát."""
    try:
        return call(bus, "Advisor", tool, *args) if bus else REGISTRY[tool](*args)
    except Exception:
        return []


def _add(b, title, text, url="", kind="graph", rule_id=None):
    b.evidence.append({"n": len(b.evidence) + 1, "title": title, "url": url or "", "text": text, "kind": kind, "retrievers": [kind], "rule_id": rule_id})
    return b.evidence[-1]["n"]


def _cite(text, n):
    return [f"{s.rstrip('.')} [{n}]." for s in C.sentences(text)]


def gather(b, bus=None):
    """Đưa luật khớp, kết quả mô hình và dữ kiện tra được vào danh sách bằng chứng, rồi viết sẵn b.said. Chạy một lần mỗi lượt."""
    if b.data_cited:
        return
    b.data_cited = True
    results = _results(b)
    b.said, b.complete = _say(b, bus, results, _rules(b))


def _results(b):
    at = {}
    if b.risk:
        why = shap_text(b.risk, b.profile) or ""
        dx = classify(b.profile)
        text = f'Mô hình ước lượng nguy cơ {vn(b.risk["prob"] * 100, 1)}%, ngưỡng của mô hình {vn(b.risk["threshold"] * 100, 0)}%. {why} {NEED_TEST if dx["code"] == "unknown" else ""}'
        at["model"] = _add(b, "Kết quả mô hình nguy cơ của DiaNexus", " ".join(text.split()), kind="model")
        if dx["code"] != "unknown":
            tests = "; ".join(f"{x['test']} {vn(x['value'], 0 if x['value'] == int(x['value']) else 1)} {x['unit']}" for x in dx["basis"])
            at["lab"] = _add(b, LAB_TITLE, f"{dx['label']}: {tests}. {dx['confirm_note']}".strip(), kind="lab")
    if b.retina:
        at["retina"] = _add(b, "Kết quả đọc ảnh đáy mắt của DiaNexus", f"Mô hình đọc ảnh xếp mức {b.retina['grade']} trên thang 0 đến 4: {b.retina['label_vi']}.", kind="retina")
    return at


def _rules(b):
    """[(luật, số bằng chứng)]: hai xét nghiệm đã xác nhận lẫn nhau thì không nhắc xét nghiệm lại."""
    settled = sum(x["meaning"].startswith("đạt") for x in classify(b.profile)["basis"]) >= 2
    keep = [r for r in alerts(b) if not (settled and r["rule_id"] in C.DIABETES_RANGE)][:RULES_LIMIT]
    return [(r, _add(b, r["source"], r["message"], r.get("url"), "rule", r["rule_id"])) for r in keep]


def _say(b, bus, at, rules):
    urgent = [f"{r['message'].rstrip('.')} [{n}]." for r, n in rules if r["severity"] == "urgent"][:3]
    ids = {r["rule_id"] for r, _ in rules}
    if any(i.startswith("URG-") for i in ids) and b.intent != "followup":
        return urgent + (_hypo_steps(b, bus) if ids & {LEVEL_2, HYPO_SIGNS} else []), True
    out, done = urgent, False
    if b.intent == "prescription" or b.rule_flags.get("no_dose") and ids & {"POL-02", "POL-06", "POL-07"}:
        policy = next((n for r, n in rules if r["rule_id"] in ("POL-01", "POL-02", "POL-06", "POL-07")), None)
        out.append(f"{REFUSE[:-1]} [{policy}]." if policy else REFUSE)
        out += [f"{r['message'].rstrip('.')} [{n}]." for r, n in rules if r["rule_id"] in ("POL-02", "POL-06", "POL-07")]
    if b.intent == "prescription" and PREGNANCY in ids:      # thuốc cho thai phụ khác người thường: nói điều Bộ Y tế ưu tiên thay vì tác dụng phụ chung
        about = [x for src in MOTHER for x in _cite(src[1], _add(b, *src))] if "insulin" in b.query.lower() or not parse(b.query).get("meds") else _drug_cards(b, bus)
        return out + about + [f"{r['message'].rstrip('.')} [{n}]." for r, n in rules if r["rule_id"] == PREGNANCY], True
    if b.intent == "prescription":
        stopping = "POL-02" in ids
        return out + (_drug_cards(b, bus, stopping and STOPPING.search(b.query.lower()) is not None) or ([] if stopping or ids & {"POL-06", "POL-07"} else _cite(CHOOSE_DRUG[1], _add(b, *CHOOSE_DRUG)))), True
    goals = _goals(b)
    out += goals
    if PAINKILLER in ids and b.intent in ("followup", "knowledge"):
        return out + [f"{r['message'].rstrip('.')} [{n}]." for r, n in rules if r["rule_id"] in (PAINKILLER, KIDNEY)], True
    if CONTAGIOUS[0].search(b.query.lower()) and b.intent == "knowledge":
        return out + _cite(CONTAGIOUS[1][1], _add(b, *CONTAGIOUS[1])), True
    if KIN_TEST.search(b.query.lower()) and b.intent in ("followup", "knowledge"):
        return out + _cite(KIN_SAYS[1], _add(b, *KIN_SAYS)), True
    if REVERSE_ASK.search(b.query.lower()) and _prediabetes(b):
        return out + [x for src in (*REVERSE, *NEXT["prediabetes"]) for x in _cite(src[1], _add(b, *src))], True
    if b.intent == "followup" and ASKED[1][0].search(b.query.lower()):
        return out + _cite(ASKED[1][1][1], _add(b, *ASKED[1][1])), True
    if b.intent == "followup":
        told, foods = [f"{x} [1]." for x in case_says(b.case, b.query)], _foods(b, bus)
        if FAST_ASK.search(b.query.lower()):
            told += _cite(FASTING[1], _add(b, *FASTING))
        return out + told + foods, bool(told) and CASE_ONLY.search(b.query.lower()) is not None or len(foods) >= ENOUGH
    if "lab" in at or "model" in at:
        out += _risk(b, at) + _personal(rules, b.profile.get("bmi"))
        if "lab" not in at:      # chưa xét nghiệm: việc tiếp theo luôn là đi xét nghiệm, không cần LLM viết
            out += _left_out(b, at["model"]) + [f"{NEED_TEST.rstrip('.')} [{at['model']}]."]
        else:
            extra = [BLOOD_SAYS] * (b.profile.get("hba1c") is not None and BLOOD.search(b.query.lower()) is not None) + [src for pat, src in ASKED[1:] if pat.search(b.query.lower())]
            out += _left_out(b, at["lab"]) + [x for src in extra for x in _cite(src[1], _add(b, *src))] + [x for src in NEXT[classify(b.profile)["code"]] for x in _cite(src[1], _add(b, *src))]
        done = True
    if "retina" in at:
        out += _retina(b, at["retina"])
        done = done or not b.risk
    if HYPO_ASK.search(_asked(b)) and (steps := _hypo_steps(b, bus)):
        return out + steps, True
    shop = next((e for e in b.evidence if e["title"] == SHOP_TITLE), None)
    if shop:
        return out + _cite(shop["text"], shop["n"]), True
    asked = [src for pat, src in ASKED if pat.search(b.query.lower())]
    asked += [CURE_SAYS] * (CURE.search(b.query.lower()) is not None and not CURE_NOT.search(_asked(b)))
    if asked and b.intent == "knowledge":
        return out + [x for src in asked for x in _cite(src[1], _add(b, *src))] + _foods(b, bus), True
    if b.intent == "knowledge" and ACT_ASK.search(b.query.lower()) and (acts := _acts(b)):
        return out + acts + _drug_cards(b, bus, text=_asked(b)), True
    if b.intent == "knowledge" and KIDNEY_ASK.search(b.query) and (cards := _drug_cards(b, bus, text=_asked(b), kidney=True)):
        return out + cards, True
    if b.intent == "knowledge" and SIDE.search(b.query.lower()) and (cards := _drug_cards(b, bus, text=_asked(b))):
        return out + cards, True
    if b.intent == "knowledge" and LIMIT_ASK.search(b.query.lower()):
        levels = [x for e in b.evidence if e["kind"] == "threshold" for x in _cite(e["text"], e["n"])]
        return out + levels, bool(levels)
    unknown = _unknown(b) if b.intent == "knowledge" and not out else ""
    if unknown:
        return [unknown], True
    foods = _foods(b, bus)
    return out + foods, done or len(foods) >= ENOUGH


def _left_out(b, n):
    q, told = b.query.lower(), " ".join(m["message"] for m in b.rules).lower()
    known = {k for k, v in b.profile.items() if v not in (None, "", False)}
    rows = (["có người thân ruột thịt bị đái tháo đường"] if b.profile.get("near_kin_dm") and "bố, mẹ hoặc anh chị em" not in told else []) + [name for pat, name in UNUSED if (m := re.search(pat, q)) and not DENIED.search(q[:m.start()]) and not known & set(MODEL_HAS.get(name, ())) and name not in told]
    if not rows:
        return []
    listed = rows[0] if len(rows) == 1 else f"{', '.join(rows[:-1])} và {rows[-1]}"
    return [f"Bạn còn kể {listed}; kết quả trên chưa tính tới điều này, nên nói với bác sĩ khi đi khám [{n}]."]


def _goals(b):
    """Mức cần giữ theo Quyết định 5481. Người có xét nghiệm chưa tới ngưỡng thì không nêu mục tiêu điều trị của người bệnh."""
    q = _asked(b)
    if not TARGET_ASK.search(q) or b.intent not in ("knowledge", "followup"):
        return []
    code = ((b.case or {}).get("diagnosis") or {}).get("code") or classify(b.profile)["code"]
    hits = [src for pat, src in TARGETS if pat.search(q) and (code not in ("prediabetes", "normal") or pat is TARGETS[0][0])]
    return [x for src in hits[:2] for x in _cite(src[1], _add(b, *src))]


def _prediabetes(b):
    code = (b.case.get("diagnosis") or {}).get("code") if b.case else classify(b.profile)["code"]
    return code == "prediabetes" or "tiền" in b.query.lower()


def _unknown(b):
    """Câu hỏi định nghĩa mà không bằng chứng nào nhắc tới thứ được hỏi."""
    m = DEFINE.search(b.query.lower())
    term = HEAD.sub("", m[1].strip()) if m else ""
    if not term or len(term.split()) > 4 or b.carry:
        return ""
    said = " ".join(f"{e['title']} {e['text']}" for e in b.evidence).lower()
    words = term.split()
    parts = [" ".join(words[i:i + 2]) for i in range(len(words) - 1)] or words
    return "" if any(p in said for p in parts) else f"Tài liệu mà DiaNexus đang có chưa giải thích {m[1].strip()}, nên hệ thống không trả lời để tránh nói sai. Bạn nên hỏi bác sĩ điều trị."


def _risk(b, at):
    if "lab" not in at:
        why = [f"{s.rstrip('.')} [{at['model']}]." for s in C.sentences(shap_text(b.risk, b.profile) or "")]
        side = "trên" if b.risk["label"] else "dưới"
        return [f"Mô hình ước lượng nguy cơ đái tháo đường là {vn(b.risk['prob'] * 100, 1)}%, {side} ngưỡng {vn(b.risk['threshold'] * 100, 0)}% của mô hình [{at['model']}].", *why]
    dx = classify(b.profile)
    names = [(x["test"] if x["test"] == "HbA1c" else _lower(x["test"]), x["meaning"]) for x in dx["basis"]]
    main = next((m for _, m in names if m.startswith(LEVEL_WORD[dx["code"]])), names[0][1])      # chỉ kể xét nghiệm thực sự đưa tới mức này
    rest = "".join(f"; {n} thì {m}" for n, m in names if m != main)
    out = [f"Theo {' và '.join(n for n, m in names if m == main)}, kết quả {LAB_SAYS[dx['code']]}{rest} [{at['lab']}]."]
    clash = conflict(b.risk, dx)
    if clash:
        level = "thấp hơn" if clash == "model_low_lab_high" else "cao hơn"
        out.append(f"Mô hình cho xác suất {vn(b.risk['prob'] * 100, 1)}%, {level} ngưỡng của nó và trái với xét nghiệm; hãy theo xét nghiệm và nhờ bác sĩ xem lại [{at['model']}].")
    again = AGAIN.search(b.query.lower())
    cuts = [x["threshold"] for x in dx["basis"] if x["meaning"].startswith("đạt")]
    if again and len(cuts) == 1 and float((again[1] or again[2]).replace(",", ".")) >= cuts[0]:
        out.append(f"{TWICE} [{at['lab']}].")
    elif dx["confirm_note"]:
        out.append(f"{dx['confirm_note'].rstrip('.')} [{at['lab']}].")
    return out


def _personal(rules, bmi=None):
    """Cảnh báo gắn với chính người hỏi: huyết áp, cân nặng, thuốc lá, thận. Câu xếp mức xét nghiệm đã nói thì thôi."""
    rows = [(r, n) for r, n in sorted(rules, key=lambda x: (x[0]["severity"] != "warn", x[0]["rule_id"].startswith("DX-"))) if r["severity"] != "urgent" and not r["rule_id"].startswith("POL-") and r["rule_id"] not in COVERED | C.DIABETES_RANGE]
    rows = rows[:PERSONAL_LIMIT] + [x for x in rows[PERSONAL_LIMIT:] if x[0]["rule_id"] in HISTORY | {SCREEN_AGE}]      # lời nhắc sàng lọc không bị cắt vì nhiều cảnh báo khác
    return [f"{f'BMI hiện tại là {vn(bmi, 0 if bmi == int(bmi) else 1)}; ' if bmi and r['rule_id'] in FAT_RULES else ''}{r['message'].rstrip('.')} [{n}]." for r, n in rows]


def _retina(b, n):
    name, grade = b.retina["label_vi"], b.retina["grade"]
    advice = " ".join(EYE_SAYS[0 if grade == 0 else 2 if grade >= SEVERE else 1])
    said = _cite(EYE_PREGNANT[1], _add(b, *EYE_PREGNANT)) if b.profile.get("pregnant") else []      # lịch 1 đến 2 năm không dành cho thai phụ
    said += [] if said and grade == 0 else _cite(advice, _add(b, EYE, advice))
    return [f"Mô hình đọc ảnh xếp ảnh đáy mắt này ở mức {grade} trên thang 0 đến 4: {name[0].lower() + name[1:]} [{n}].",
            *said, f"Đây là gợi ý của mô hình, cần bác sĩ mắt khám trực tiếp để kết luận [{n}]."]


def _hypo_steps(b, bus):
    rows = _ask(bus, "clin_guideline", "hypo_step")
    if not rows:
        return []
    text = " ".join(r["text"] for r in rows)
    have = next((e["n"] for e in b.evidence if e["title"].endswith(HYPO_TITLE)), None)
    return _cite(text, have or _add(b, f"{rows[0]['source']}, {HYPO_TITLE}", text))


def _acts(b):
    """Cơ chế của thuốc được gọi tên, lấy đúng mục của nhóm thuốc đó trong Phụ lục 1."""
    out, q = [], _asked(b)
    for i in [m for m in parse(q).get("meds", []) if m in ACTS][:2]:
        said = next((n for n in MEDS[i] if n in q), None) or next((n for n, k in brands().items() if k == i and n in q), i)
        page, does = ACTS[i]
        text = f"{said[0].upper() + said[1:]} hạ đường huyết bằng cách {does}."
        out += _cite(text, _add(b, f"QĐ 5481/QĐ-BYT, trang {page}, Phụ lục 1", text))
    return out


def _drug_cards(b, bus, stopping=False, text="", kidney=False):
    """Thuốc được gọi tên trong câu hỏi: thuộc nhóm nào, cần để ý gì, giới hạn theo thận. Không nêu liều.

    stopping: người hỏi đang muốn bỏ hay đổi thuốc; kể tác dụng phụ lúc này chỉ củng cố ý định đó, nên nói hậu quả của việc tự ngừng."""
    q, out = text or b.query.lower(), []
    table = {d["drug_id"]: d for d in _ask(bus, "clin_drugs")}
    for i in [m for m in parse(q).get("meds", []) if m in table][:2]:
        d = table[i]
        said = next((n for n in MEDS[i] if n in q), None) or next((n.capitalize() for n, k in brands().items() if k == i and n in q), i)
        name = said[0].upper() + said[1:]
        family = d["drug_class"] if d["drug_class"].isupper() else d["drug_class"][0].lower() + d["drug_class"][1:]
        parts = [f"{name} thuộc nhóm {family}."] if said.lower() != d["drug_class"].lower() else []
        if stopping and i == "insulin":
            out += _cite(STOP_INSULIN[1], _add(b, *STOP_INSULIN))
            continue
        if d.get("risks") and not stopping and not kidney:
            parts.append(f"Khi dùng {said}, cần để ý {', '.join(d['risks'])}.")
        parts += [_no_dose(r["message"]) for r in (d.get("renal") or [])[:None if kidney else 1]]
        if parts:
            out += _cite(" ".join(parts), _add(b, f"{d['name']}: {d['source']}", " ".join(parts)))
    return out


def _foods(b, bus):
    """Món được hỏi: chỉ số đường huyết và món thay, rồi một lời khuyên của Bộ Y tế đúng nhóm món đó."""
    q = b.query.lower()
    if WHY.search(q):      # hỏi nguyên nhân, cơ chế: bảng món ăn không trả lời được, để LLM giải thích từ tài liệu
        return []
    menus = [e for e in b.evidence if e["title"].startswith(MENU_TITLE)]
    if menus:
        others = ", ".join(_lower(e["title"].removeprefix(MENU_TITLE)) for e in menus[1:])
        return _cite(menus[0]["text"], menus[0]["n"]) + ([f"Ngoài kiểu này còn có {others} {''.join(f'[{e['n']}]' for e in menus[1:])}."] if others else [])
    rows = [e for e in b.evidence if e["kind"] == "graph" and (e["title"].startswith("Thực phẩm: ") or e["title"].startswith(("Trái cây theo", "Đạm cho người ăn chay")))][:FOODS]
    out = []
    for e in rows:
        out += _cite(e["text"].split(" Nguồn: ")[0], e["n"])
    if not rows and not EAT_GENERAL.search(_asked(b)):
        return []
    tip = next((e for e in b.evidence if e["title"] == TIP_TITLE), None)
    swaps = [e for e in b.evidence if e["title"].startswith(SWAP) and (m := SWAP_TO.search(e["text"]))][:SWAPS]
    if swaps:      # hỏi ăn uống chung: ngoài định mức còn cần món cụ thể để đổi
        pairs = ", ".join(f"{_lower(e['title'].removeprefix(SWAP))} bằng {_lower(SWAP_TO.search(e['text'])[1])}" for e in swaps)
        tail = [f"Có thể thay {pairs} {''.join(f'[{e['n']}]' for e in swaps)}."]
    else:
        tail = []
    return out + (_cite(tip["text"], tip["n"]) if tip else []) + tail


def _asked(b):
    """Câu hỏi để so mẫu: câu nối tiếp được đọc cùng câu trước."""
    return f"{b.history[-1]['q']} {b.query}".lower() if b.carry and b.history else b.query.lower()


def _lower(name):
    return name[:1].lower() + name[1:]
