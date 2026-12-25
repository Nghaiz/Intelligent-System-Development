"""Phần mở rộng của luồng hỏi đáp: chào hỏi, chủ đề món ăn, nhà thuốc, vận động, và ngữ cảnh ca đã phân tích.

Nutrition, Pharmacy, Lifestyle không viết văn; chúng đưa dữ kiện đồ thị vào đầu danh sách bằng chứng để Advisor trích dẫn.
"""
import re

from ..common import vn
from . import care, menu
from .diagnosis import LAB_SAYS
from .textcheck import DOSE, DRINK
from .state import Board, Bus
from .tools import call

GREET = re.compile(r"^(?:xin chào|chào(?: (?:bạn|em|anh|chị|bác sĩ|dianexus|buổi sáng|buổi chiều|buổi tối))*|hello|hi|alo|hế lô)(?: bạn| dianexus)?[\s!.,?]*$")
THANKS = re.compile(r"^(?:cảm ơn|cám ơn|thank you|thanks|tạm biệt|bye)(?: (?:bạn|em|anh|chị|nhé|nhiều|rất nhiều|dianexus))*[\s!.,]*$")
WHO = re.compile(r"^(?:(?:xin )?chào(?: bạn)?[,. ]*)?(?:bạn là ai|bạn là gì|bạn (?:có thể )?(?:làm|giúp) được (?:gì|những gì))[^.?!]{0,20}[\s!.?]*$")
HELLO = "Chào bạn. Bạn có thể hỏi về xét nghiệm, chế độ ăn, vận động, thuốc, hoặc nhập hồ sơ để ước lượng nguy cơ đái tháo đường."
BYE = "Không có gì. Khi cần, bạn cứ quay lại hỏi tiếp."
ABOUT = ("DiaNexus tra cứu thông tin về đái tháo đường, ước lượng nguy cơ từ hồ sơ, đọc ảnh võng mạc và gợi ý món ăn, vận động. "
         "Hệ thống không kê đơn và không thay bác sĩ.")
TOPICS = {
    "nutrition": re.compile(r"\băn (?:gì|được|uống|kiêng|sáng|trưa|tối|cơm|phở|bún|nhiều|bao nhiêu|có)|món|thực phẩm|thực đơn|khẩu phần|cơm|phở|\bbún\b|xôi|\bbánh (?!răng)\w+|\bcháo\b|\bmứt\b|\bmiến\b|"
                            r"\băn [\w ]{1,24}(?:được không|có sao|có tốt|có hại|tăng đường)|trái cây|hoa quả|chỉ số đường huyết của|\bgi\b|dinh dưỡng|chế độ ăn|uống sữa|uống (?:\w+ ){0,2}cà phê|cà phê (?:sữa|đen|đá)|trà sữa|nước (?:ngọt|mía|ép)|kiêng"),
    "pharmacy": re.compile(r"nhà thuốc|hiệu thuốc|tiệm thuốc|giá (?:thuốc|bán|máy|que|của|bao nhiêu)|mua (?:thuốc|máy|que|ở)|biệt dược|bán ở đâu|máy đo đường huyết|miếng dán|cảm biến đường|cùng hoạt chất|\bshop\b|"
                           r"que thử|kim chích|sản phẩm nào|bao nhiêu tiền"),
    "lifestyle": re.compile(r"tập (?:thể dục|luyện|tạ|gym|bao|như|gì|thế|yoga|được)|vận động|đi bộ|chạy bộ|bơi|đạp xe|thể thao|lối sống|"
                            r"(?:hạ|tụt) đường huyết|(?:tự )?đo đường huyết (?:mấy|bao nhiêu|khi nào|lúc nào|thế nào|tại nhà|ở nhà)|tự đo|bàn chân")}
MENU = re.compile(r"thực đơn|khẩu phần|ăn gì|một ngày ăn|gợi ý (?:món|bữa)|bữa (?:sáng|trưa|tối) (?:nên|ăn)")
MENU_KCAL = 1500    # mức mẫu khi người hỏi chưa cho chiều cao
CARE_TOPICS = ((re.compile(r"(?:hạ|tụt) đường huyết"), "xử trí hạ đường huyết", ("hypo_step", "hypo_sign")),
               (re.compile(r"tự đo|đo đường huyết"), "tự đo đường huyết", ("monitoring",)),
               (re.compile(r"bàn chân"), "chăm sóc bàn chân", ("foot_care",)))
BUYING = re.compile(r"\b(?:lon|hộp|lọ|mua|bán|còn hàng)\b")
PRICE = re.compile(r"giá (?:bao|sao|thế|bán|khoảng|bn)|bao nhiêu tiền|nhiêu tiền|bn tiền|\bgiá\b")
WHY = re.compile(r"vì sao|tại sao|^sao |gây ra|nguyên nhân|nghĩa là|là gì|cơ chế|do đâu|có phải do")
EAT_PLAN = re.compile(r"(?<!nhịn )\băn (?:gì|uống|bao nhiêu|thế nào|ra sao|sao|kiêng|phở|bún|cơm|xôi|bánh)|nên ăn|thực đơn|\bkcal\b|năng lượng|khẩu phần")
NOT_TOPIC = re.compile(r"nấu ăn (?:ngon|cho)|công thức nấu|\blây\b|truyền nhiễm|qua đường (?:ăn|tiếp xúc|máu|hô hấp|tình dục)")
CASE_WORDS = re.compile(r"\b(?:tôi|mình|em|kết quả|phương án|ca này|hồ sơ|thuốc|chỉ số|tái khám|cảnh báo|nguy cơ|vì sao|tại sao|giải thích|xét nghiệm)\b")
CASE_KEYS = ("age", "sex", "bmi", "hba1c", "glucose", "glucose_kind", "sbp", "dbp", "hypertension", "heart_disease", "smoking", "egfr", "potassium", "meds",
             "pregnant", "alcohol", "comorbidities")
TOPIC_WORDS = {"nutrition": "món ăn", "pharmacy": "nhà thuốc", "lifestyle": "vận động, tự theo dõi"}
MAX_PRODUCTS = 4
QUOTE = 600


TERSE = re.compile(r"^(?:thế|vậy|còn|nếu|rồi|và|vì sao|tại sao|sao lại)\b|\b(?:nó|cái (?:này|đó)|thuốc (?:này|đó)|món (?:này|đó)|cách (?:này|đó)|như (?:vậy|thế)|ở trên|vừa (?:nói|rồi)|"
                   r"loại (?:này|đó))\b|thì sao|được không\W*$|bao lâu\W*$|bao nhiêu\W*$")
KIN = re.compile(r"\b(?:mẹ|bố|ba|chồng|vợ|con|bác|ông|bà|cháu|bạn tôi)\b")
TERSE_WORDS = 14
WHY_WORDS = 7            # "vì sao lại vậy" cần lượt trước; "vì sao đái tháo đường gây hại thận" tự đủ nghĩa


def terse(t):
    """Câu nói tắt, chỉ hiểu được khi đặt cạnh lượt trước."""
    m, n = TERSE.search(t), len(t.split())
    return m is not None and n <= (WHY_WORDS if m[0] in ("vì sao", "tại sao") else TERSE_WORDS)


def past_profile(b, parse):
    """Số liệu người dùng đã khai ở các lượt trước, lượt sau đè lượt trước; đổi sang hỏi cho người khác thì không mang theo."""
    who, out = set(KIN.findall(b.query.lower())), {}
    for h in b.history:
        if set(KIN.findall(h["q"].lower())) == who or (b.carry and not who):
            out.update(parse(h["q"]))
    return out


def is_greeting(t):
    return bool(GREET.match(t) or THANKS.match(t) or WHO.match(t))


def greeting(t):
    return ABOUT if WHO.match(t) else BYE if THANKS.match(t) else HELLO


def detect(t):
    if NOT_TOPIC.search(t):
        return []
    found = [k for k, pat in TOPICS.items() if pat.search(t)]
    if "pharmacy" in found and re.match(r"(?:tại |vì )?sao\b", t) and not PRICE.search(t):      # "sao que thử với máu ở viện ra hai số" là hỏi lý do, không hỏi mua
        found.remove("pharmacy")
    if "pharmacy" not in found and (PRICE.search(t) or BUYING.search(t)) and any(n in t for n in (*_drug_names(), *(m.lower() for m in MARKET))):      # "Januvia 100mg giá bn 1 hộp"
        found.append("pharmacy")
    return found


def _drug_names():
    from .intake_parse import MEDS, brands
    return (*(n for names in MEDS.values() for n in names), *brands())


def about_case(t):
    return bool(CASE_WORDS.search(t))


def case_profile(case):
    p = (case or {}).get("profile") or {}
    return {k: p[k] for k in CASE_KEYS if p.get(k) not in (None, [])}

ASK_DOCTOR = re.compile(r"hỏi (?:bác sĩ|gì|những gì)|trao đổi với bác sĩ")
WHEN = re.compile(r"(?:bao lâu|khi nào|bao giờ|chừng nào)[^.?!]{0,30}(?:khám|xét nghiệm|thử|kiểm tra|quay lại|hẹn)|tái khám|lịch hẹn|(?:xét nghiệm|khám|thử máu) lại|(?:chờ|đợi|để|khoan)[^.?!]{0,30}(?:khám|xét nghiệm|thử máu)")
WAIT = re.compile(r"(?:chờ|đợi|khoan|để (?:sau|từ từ|thêm|mai|vài|mấy))[^.?!]{0,40}(?:khám|xét nghiệm|thử máu)")
WHICH_TESTS = re.compile(r"xét nghiệm (?:gì|nào|những)|(?:những|các) xét nghiệm")
NEED_DRUG = re.compile(r"(?:cần|phải|có) (?:uống|dùng) thuốc|uống thuốc (?:chưa|không)")
TWO_LABS = re.compile(r"hai (?:con số|chỉ số|kết quả|xét nghiệm|số)|(?:cái|con|số) này cao[^.?!]{0,20}(?:cái|con|số) (?:kia|đó)")
CASE_ONLY = re.compile(f"{WHEN.pattern}|{ASK_DOCTOR.pattern}|{WHICH_TESTS.pattern}|{NEED_DRUG.pattern}|{TWO_LABS.pattern}|chưa (?:gợi ý|có|kê) thuốc")      # kết quả ca trả lời trọn, LLM không cần viết thêm
DOSE_LEADS = ((r",?\s*tối đa", ""), (r"giảm còn", "giảm liều"), (r"khởi trị", "khởi trị liều thấp"))


def _drink(m):
    """Con số đang xét là lượng rượu bia trong câu chứa nó ("1 đến 2 đơn vị mỗi ngày"), không phải liều thuốc."""
    before, after = re.split(r"[.;]\s", m.string[:m.start()])[-1], re.split(r"[.;]\s", m.string[m.start():])[0]
    return "đơn vị" in m.group(0).lower() and bool(DRINK.search(before + after))


def _no_dose(text):
    """Bỏ hàm lượng và liều khỏi bằng chứng đưa cho LLM: câu trả lời không được nêu liều nên nguồn cũng không cần có."""
    for lead, instead in DOSE_LEADS:  # cụm dẫn vào con số cũng phải đi theo, nếu không câu bị cụt
        text = re.sub(lead + r"\s*" + DOSE.pattern + r"(?:\s*/\s*ngày)?", instead, text, flags=re.I)
    return re.sub(r"\s{2,}", " ", re.sub(r"[(/,+]?\s*" + DOSE.pattern + r"(?:\s*/\s*ngày)?\)?", lambda m: m.group(0) if _drink(m) else " ", text, flags=re.I)).replace(" .", ".").strip()


def _num(x):
    return vn(x, 0 if float(x) == int(x) else 1)


def _case_alerts(case):
    return [a["message"] for a in (case.get("safety") or {}).get("alerts", []) if a["severity"] != "info"][:3]


def _low(name):
    """Hạ chữ đầu của tên thường, giữ nguyên tên viết tắt như HbA1c, SGLT2."""
    return name if any(c.isupper() for c in name.split()[0][1:]) else name[0].lower() + name[1:]


def case_says(case, q):
    """Điều kết quả ca đã trả lời sẵn cho câu hỏi: cảnh báo về đúng thứ được hỏi, lịch hẹn, lý do chưa gợi ý thuốc."""
    q = q.lower()
    plan, fu, egfr = case.get("plan") or {}, case.get("followup") or {}, (case.get("profile") or {}).get("egfr")
    tests, out = ", ".join(_low(t["test"]) for t in plan.get("missing_tests", [])), []
    if WHICH_TESTS.search(q) and tests:
        out.append(f"Nên làm trước các xét nghiệm: {tests}")
    if NEED_DRUG.search(q) and plan.get("status") == "lifestyle":
        out.append("Phương án cho ca này là thay đổi lối sống, chưa cần dùng thuốc")
    if WAIT.search(q) and fu.get("window"):
        out.append(f"Nên đi khám trong khoảng {fu['window']} như lịch hẹn hệ thống gợi ý, không nên để muộn hơn" + (f"; cần làm {tests}" if tests else ""))
    elif WHEN.search(q) and fu.get("window"):
        out.append(f"Lịch hẹn mà hệ thống gợi ý cho ca này là {fu['window']}")
    if out:
        return out
    if plan.get("status") == "locked" and "thuốc" in q:
        return [f"Hệ thống chưa gợi ý thuốc vì {plan['tier'][0].lower() + plan['tier'][1:]}" + (f"; cần làm {tests}" if tests else "")]
    if TWO_LABS.search(q) and len(rows := (case.get("diagnosis") or {}).get("basis") or []) == 2:
        said = [f"{x['test'] if x['test'] == 'HbA1c' else _low(x['test'])} {vn(x['value'], 0 if x['value'] == int(x['value']) else 1)}{'%' if x['unit'] == '%' else ' ' + x['unit']} {x['meaning']}" for x in rows]
        return [f"Hai xét nghiệm của ca này {'cùng một mức' if rows[0]['meaning'] == rows[1]['meaning'] else 'không cùng mức'}: {', '.join(said)}"]
    if ASK_DOCTOR.search(q):
        want = [f"có cần chỉnh {_low(i['name'])} không" if i["role"] == "đang dùng" else f"có nên thêm {_low(i['name'])} để {i['role']} không" if i["role"].startswith("bảo vệ")
                else f"có nên dùng {_low(i['name'])} không" for i in plan.get("items", [])]
        want += [f"khi nào làm {_low(t['test'])}" for t in plan.get("missing_tests", [])]
        return [f"Với kết quả này, bạn nên hỏi bác sĩ: {'; '.join(want)}"] if want else []
    eat = case.get("nutrition") or {}
    if EAT_PLAN.search(q) and not WHY.search(q) and eat.get("kcal"):
        lab = LAB_SAYS.get((case.get("diagnosis") or {}).get("code"))
        return [(f"Xét nghiệm của ca này {lab}, mức" if lab else "Mức") + f" ăn gợi ý là {_num(eat['kcal'])} kcal mỗi ngày"]
    asked = [i["name"].lower() for i in plan.get("items", []) + plan.get("avoided", []) if i["name"].lower() in q or "thuốc" in q]
    about_drug = re.search(r"thuốc|metformin|uống|dùng tiếp", q) is not None
    asked += [w for pat, w, ok in (("rượu|bia", "rượu", True), ("thận|egfr", "egfr", about_drug)) if ok and re.search(pat, q)]
    out = []
    for m in map(_no_dose, _case_alerts(case)):
        if any(w in m.lower() for w in asked):
            m = m.rstrip(".")
            out.append(f"{m}, và eGFR của bạn là {_num(egfr)}" if egfr and "eGFR từ" in m else m)
    return out + ([x.rstrip(".") for x in _drink_note(case)] if re.search("rượu|bia", q) else [])


def _drink_note(case):
    return [n["text"] for n in (case.get("nutrition") or {}).get("notes", []) if n["text"].startswith("Rượu bia")]


def case_text(case):
    """Tóm tắt ca thành một bằng chứng; mọi số lấy nguyên từ kết quả phân tích, không nêu liều."""
    dx, plan, fu, risk = (case.get(k) or {} for k in ("diagnosis", "plan", "followup", "risk"))
    parts = [f"Kết quả theo xét nghiệm: {dx.get('label', 'chưa rõ')}."]
    if plan.get("status") == "locked":
        tests = ", ".join(t["test"] for t in plan.get("missing_tests", []))
        parts.append(f"Hệ thống chưa gợi ý thuốc vì: {plan['tier'][0].lower() + plan['tier'][1:]}." + (f" Cần làm: {tests}." if tests else ""))
    parts += [f"{b['test']} {_num(b['value'])} {b['unit']} ({b['meaning']})." for b in dx.get("basis", [])]
    if risk.get("prob") is not None:
        parts.append(f"Mô hình ước lượng nguy cơ {vn(100 * risk['prob'], 1)}%.")
    if (case.get("profile") or {}).get("egfr"):
        parts.append(f"eGFR {_num(case['profile']['egfr'])} mL/phút/1,73 m².")
    if plan.get("items"):
        parts.append("Nhóm thuốc tham khảo để trao đổi với bác sĩ: " + "; ".join(f"{i['name']} ({i['role']})" for i in plan["items"]) + ".")
    if plan.get("missing_tests") and plan.get("status") != "locked":
        parts.append("Xét nghiệm còn thiếu: " + ", ".join(t["test"] for t in plan["missing_tests"]) + ".")
    if plan.get("avoided"):
        parts.append("Cần tránh: " + "; ".join(f"{a['name']}, vì {a['reason']}" for a in plan["avoided"]))
    parts += _case_alerts(case)
    parts += _drink_note(case)
    if (case.get("nutrition") or {}).get("kcal"):
        parts.append(f"Mức ăn gợi ý {_num(case['nutrition']['kcal'])} kcal mỗi ngày.")
    if fu.get("window"):
        parts.append(f"Lịch hẹn gợi ý: {fu['window']}.")
    return _no_dose(" ".join(parts))[:QUOTE + 300]


def add_case(b: Board):
    if b.case is None:
        return
    for k in ("risk", "retina"):    # hỏi tiếp dùng lại kết quả đã có, không chấm lại
        if getattr(b, k) is None and b.intent == "followup" and (b.case.get(k) or {}).get("prob" if k == "risk" else "grade") is not None:
            setattr(b, k, b.case[k])
    if not b.profile:
        b.profile = case_profile(b.case)
    b.evidence.append({"n": 1, "title": "Kết quả phân tích của ca này", "url": "", "text": case_text(b.case), "kind": "case", "retrievers": ["case"]})


def _put_first(b, rows):
    """Dữ kiện đồ thị đứng ngay sau bằng chứng về ca, trước các đoạn văn bản; đánh số lại vì chưa có câu trả lời nào trích dẫn."""
    head = [e for e in b.evidence if e["kind"] == "case"]
    rest = [e for e in b.evidence if e["kind"] != "case"]
    facts = [{"title": t, "url": u, "text": x if t == SHOP_TITLE else x[:QUOTE], "kind": "graph", "retrievers": ["graph"]} for t, u, x in rows]
    b.evidence = [{**e, "n": i} for i, e in enumerate(head + facts + rest, 1)]


def _attempt(b, bus, agent, fn):
    """Đồ thị hỏng thì trả lời tiếp bằng văn bản; Event lỗi đã được call() phát."""
    try:
        rows = fn()
    except Exception as e:
        bus.emit(agent, "error", f"không lấy được dữ kiện: {type(e).__name__}", {})
        return
    _put_first(b, rows)
    bus.emit(agent, "decision", f"thêm {len(rows)} dữ kiện", {"titles": [r[0] for r in rows]})


def _src(row):
    """(nhãn nguồn, url) từ trường source, vốn có thể là chuỗi trích dẫn hoặc địa chỉ."""
    s = str(row.get("source") or "")
    return s, s if s.startswith("http") else ""


def _menu_rows(b):
    """Mỗi kiểu thực đơn một bằng chứng: lấy từ ca đã phân tích, chưa có ca thì lập theo hồ sơ hoặc mức mẫu."""
    p = {**case_profile(b.case), **b.profile}
    if p.get("pregnant") or (p.get("age") or care.ADULT) < care.ADULT:
        return []
    menus, kcal = ((b.case or {}).get("nutrition") or {}).get("menus"), ((b.case or {}).get("nutrition") or {}).get("kcal")
    if not menus:
        ckd = "ckd" in (p.get("comorbidities") or [])
        kcal, pct = care.energy(p["height_cm"], p.get("bmi"), ckd)[2:] if p.get("height_cm") else (MENU_KCAL, {"protein_pct": care.PROTEIN_PCT})
        menus = menu.build(kcal, pct["protein_pct"], ckd, bool(set(p.get("meds") or ()) & care.HYPO_DRUGS))
    rows = []
    for m in menus:
        o = m["options"][0]
        day = " ".join(f"{x['label']}: {', '.join(i['name'] + ' (' + i['portion'] + ')' for i in x['items'])}." for x in o["meals"])
        rows.append((f"Thực đơn mẫu: {m['label']}", menu.catalog()["url"], f"Thực đơn {m['label']} khoảng {_num(o['total']['kcal'])} kcal mỗi ngày. {day}"))
    return rows


FRUIT = re.compile(r"trái cây|hoa quả")
VEGETARIAN = re.compile(r"\b(?:ăn|đồ|món|bữa) chay\b|chay trường|thuần chay|đạm thực vật")
PLANT_FOOD = re.compile(r"^(?:Đậu phụ (?!nhồi)|Sữa đậu nành)")
GI_LOW, GI_HIGH = 55, 70


def _fruit_row(bus):
    """Trái cây trong bảng xếp theo GI, để câu hỏi chung về trái cây không bị trả lời bằng ví dụ LLM tự nghĩ."""
    fruits = sorted((f for f in call(bus, "Nutrition", "clin_foods", "trái cây") if f["gi"] is not None), key=lambda f: f["gi"])
    name = lambda rows: ", ".join(f"{f['name']} (GI {_num(f['gi'])})" for f in rows)
    low, high = [f for f in fruits if f["gi"] <= GI_LOW], [f for f in fruits if f["gi"] >= GI_HIGH]
    text = f"Trái cây có GI thấp: {name(low)}." + (f" Trái cây có GI cao, nên ăn ít: {name(high)}." if high else "") + " Vẫn cần tính khẩu phần trong tổng lượng đường bột."
    return ("Trái cây theo chỉ số đường huyết", low[0]["url"], text) if low else None


def _plant_row(bus):
    """Đạm cho người ăn chay: món từ đậu trong danh mục món và nhóm đậu trong bảng chỉ số đường huyết."""
    dishes = "; ".join(f"{d['name'].lower()} ({_num(d['protein_g'])} g đạm mỗi {d['portion'].split(' ', 1)[1]})" for d in menu.catalog()["dishes"] if PLANT_FOOD.search(d["name"]))
    beans = ", ".join(f"{f['name'].lower()} (GI {_num(f['gi'])})" for f in call(bus, "Nutrition", "clin_foods", "đậu") if f["gi"] is not None)
    return ("Đạm cho người ăn chay", menu.catalog()["url"], f"Món chay giàu đạm: {dishes}. Các loại đậu có chỉ số đường huyết thấp: {beans}.")


TIP_TITLE = "QĐ 5481/QĐ-BYT, dinh dưỡng"


def _food_tips(bus, fruit):
    """Lời khuyên của Bộ Y tế đúng nhóm món được hỏi; hỏi chung về ăn uống (fruit là None) thì lấy các nguyên tắc chính."""
    rows = call(bus, "Nutrition", "clin_guideline", "nutrition")
    want = "trái cây" if fruit else "nguyên hạt" if fruit is False else "nguyên hạt|Glucid|Muối|Chất xơ|ba bữa"
    keep = [x for x in rows if re.search(want, x["text"], re.I)] or rows[:1]
    return [(TIP_TITLE, _src(keep[0])[1], " ".join(x["text"] for x in keep))]


def nutrition(b: Board, bus: Bus):
    def fn():
        if FRUIT.search(b.query.lower()) and not call(bus, "Nutrition", "clin_find_food", b.query) and (row := _fruit_row(bus)):
            return [row, *_food_tips(bus, True)]
        if VEGETARIAN.search(b.query.lower()):
            return [_plant_row(bus), *_food_tips(bus, False)]
        if MENU.search(b.query.lower()) and (rows := _menu_rows(b)):
            return rows
        names = call(bus, "Nutrition", "clin_find_food", b.query)
        if not names and b.case:
            names = [s["food"] for s in ((b.case.get("nutrition") or {}).get("swaps") or [])]
        rows = []
        for s in call(bus, "Nutrition", "clin_swaps", names or None, limit=3):
            # chỉ nêu tải đường huyết khi có đủ hai vế, nếu không LLM tự suy ra phép so sánh không có số liệu
            pair = s.get("gl") is not None and (s.get("swap") is None or s.get("swap_gl") is not None)
            gl = f", tải đường huyết {_num(s['gl'])}" if pair else ""
            sgl = f", tải đường huyết {_num(s['swap_gl'])}" if pair and s.get("swap") else ""
            gi = f"có chỉ số đường huyết GI {_num(s['gi'])}{gl}" if s.get("gi") is not None else "chưa có chỉ số GI trong nguồn"
            sw = f" (GI {_num(s['swap_gi'])}{sgl})" if s.get("swap_gi") is not None else ""
            cite, url = _src(s)
            tip = f"Có thể thay bằng {s['swap']}{sw}." if s.get("swap") else s.get("note") or ""
            rows.append((f"{'Thực phẩm' if names else 'Món nên đổi'}: {s['food']}", s.get("url") or url, f"{s['food']} {gi}. {tip} Nguồn: {cite}"))
        fruit = {f["name"] for f in call(bus, "Nutrition", "clin_foods", "trái cây")}
        return rows + _food_tips(bus, bool(fruit & set(names))) if names else _food_tips(bus, None) + rows
    _attempt(b, bus, "Nutrition", fn)


LANCET = re.compile(r"kim (?:chích|lấy|lancet)|bút (?:chích|lấy) máu")
OTHERS = ((re.compile(r"kim tiêm|bơm tiêm|ống tiêm|xi ?lanh|đầu kim"), "kim tiêm insulin"), (re.compile(r"(?:viên|kẹo|gel|bột|đường) (?:đường |uống )?glucose|gel đường|viên đường"), "viên glucose và gel đường"))
NO_LANCET = "Danh mục nhà thuốc đang tra được chỉ có máy đo và que thử, chưa có kim chích và bút lấy máu; nên hỏi trực tiếp nhà thuốc."


def _devices(rows, q):
    """Hỏi que thử thì chỉ đưa que, hỏi máy thì chỉ đưa máy, hỏi cả hai thì đưa cả hai; có gọi tên hãng thì chọn đúng hãng nếu danh mục có."""
    kinds = {k for k, w in (("strip", "que"), ("meter", "máy")) if w in q} or {"meter", "strip"}
    out, flat = [], re.sub(r"[\W_]", "", q)
    for k in ("meter", "strip"):
        mine = sorted((x for x in rows if k in kinds and x.get("kind", k) == k), key=lambda x: x.get("price_vnd") or float("inf"))
        brand = [x for x in mine if any(re.sub(r"[\W_]", "", w) in flat for w in re.findall(r"[a-z][\w-]{5,}", x["name"].lower()) if w.isascii())]
        out += brand or mine
    return out


MAX_KINDS = 8
SHOP_TITLE = "Nhà thuốc: các sản phẩm tìm thấy"


def _brand(name):
    """Tên biệt dược bỏ hàm lượng và chữ "Thuốc", "Viên nén", "Bút tiêm" đứng đầu."""
    return re.sub(r"^(?:Thuốc tiêm|Viên nén|Bút tiêm|Thuốc)\s+", "", _no_dose(name)).strip()


def _price(x):
    if x.get("price_vnd"):
        return f"giá niêm yết {vn(x['price_vnd'])} đồng mỗi {x['unit']}"
    if x.get("declared_price_vnd"):
        day = "/".join(reversed(x["declared_date"].split("-")))
        return f"giá bán buôn kê khai với Cục Quản lý Dược {vn(x['declared_price_vnd'])} đồng mỗi {x['declared_unit']} (công bố ngày {day}), giá bán lẻ có thể khác"
    return "không có giá niêm yết"


GENERIC = {"thuốc", "viên", "bút", "tiêm", "metformin", "insulin", "dung", "dịch", "hộp"}


def _named(rows, q):
    """Sản phẩm được gọi đích danh trong câu hỏi, theo tên biệt dược hoặc hoạt chất."""
    words = set(re.findall(r"\w{5,}", q))
    brand = [x for x in rows if (set(re.findall(r"\w{5,}", x["name"].lower())) - GENERIC) & words]
    size = re.search(r"(\d+)\s*mg", q)      # hỏi đúng hàm lượng thì chỉ đưa hàm lượng đó
    brand = size and [x for x in brand if re.search(rf"\b{size[1]}\s*mg", x["name"].lower())] or brand
    return brand or [x for x in rows if set(re.findall(r"\w{5,}", (x.get("ingredient") or "").lower())) & words]


def _shop_text(found, device):
    """Có những gì, giá bao nhiêu, có cần đơn không: ba điều người hỏi nhà thuốc cần, viết sẵn từ danh mục."""
    groups = {}
    for x in found:
        value, unit = (x["price_vnd"], x["unit"]) if x.get("price_vnd") else (x.get("declared_price_vnd"), x.get("declared_unit"))
        groups.setdefault((_brand(x["name"]), (unit or "").lower()), []).append(value)
    prices = []
    for (name, unit), values in groups.items():
        known = sorted(v for v in values if v)
        if known:
            span = vn(known[0]) if known[0] == known[-1] else f"{vn(known[0])} đến {vn(known[-1])}"
            prices.append((known[0], f"{name} {span} đồng mỗi {unit}" + (" tùy hàm lượng" if known[0] != known[-1] and not device else "")))
    prices = "; ".join(t for _, t in sorted(prices)[:MAX_KINDS])
    if device and len({x.get("kind") for x in found}) == 2:
        both = [_shop_text([x for x in found if x.get("kind") == k], True).split("niêm yết: ")[-1].rstrip(".") for k in ("meter", "strip")]
        return f"Nhà thuốc có bán, không cần đơn, máy và que tính riêng. Giá máy đo: {both[0]}. Giá que thử: {both[1]}."
    if device:
        kinds = ", ".join(dict.fromkeys(_brand(x["name"]) for x in found[:MAX_KINDS]))
        return (f"Nhà thuốc có bán, không cần đơn. Giá niêm yết: {prices}." if prices else f"Nhà thuốc có {kinds}, không cần đơn.")
    kinds = dict.fromkeys(f"{_brand(x['name'])} (hoạt chất {_no_dose(x.get('ingredient') or 'không rõ')})" for x in found)
    listed = any(x.get("price_vnd") for x in found)
    note = "Giá niêm yết" if listed else "Giá bán buôn kê khai với Cục Quản lý Dược, giá bán lẻ có thể khác"
    return f"Nhà thuốc có {'; '.join(list(kinds)[:MAX_KINDS])}." + (f" {note}: {prices}." if prices else "") + " Đều là thuốc kê đơn, cần đơn của bác sĩ."


# Tên hay được hỏi mà danh mục có thể không có: nói thẳng là chưa có, đừng để người hỏi tưởng sản phẩm khác là thứ họ cần.
MARKET = ("Glucerna", "Beurer", "Actrapid", "Omron", "Toujeo", "NovoMix", "Humalog", "Humulin", "Ryzodeg", "Levemir", "Apidra", "Victoza", "Trulicity", "Rybelsus", "Mounjaro", "Saxenda", "Xigduo", "Galvus Met",
          "Janumet", "Komboglyze", "Synjardy", "FreeStyle Libre", "Dexcom", "Contour", "Sinocare", "OneTouch")
SENSOR = re.compile(r"miếng dán|cảm biến|\bcgm\b|freestyle|libre|dexcom")
SAME = re.compile(r"cùng hoạt chất|(?:loại|thuốc|cái) (?:nào|khác)[^.?!]{0,20}(?:rẻ|thay)|rẻ hơn|tương đương")
DELIVER = re.compile(r"giao (?:về|hàng|tận|tới|đến)|\bship\b")
BUDGET = re.compile(r"(?:dưới|tầm|khoảng|không quá|tối đa)\s*(?:dưới )?(\d+(?:[.,]\d+)?)\s*(triệu|tr|nghìn|ngàn|k)\b")
FEATURE = re.compile(r"(?:đọc|nói|phát)[^.?!]{0,20}(?:giọng nói|tiếng nói|thành tiếng)|giọng nói|bluetooth|màn hình (?:to|lớn)|dễ dùng")
ORIGIN = re.compile(r"hàng (?:nhập|ngoại|nội|trong nước)|nước nào|xuất xứ|của hãng|sản xuất ở")
NO_DELIVERY = "DiaNexus chỉ tra danh mục, không bán và không giao hàng."


def _missing(rows, q):
    """Câu báo những tên được hỏi mà danh mục không có."""
    have = " ".join(x["name"].lower() for x in rows).replace(" ", "")
    lost = [m for m in MARKET if re.search(rf"\b{m.lower().split()[0]}\b", q) and (len(m.split()) == 1 or m.lower().split()[1] in q) and m.lower().replace(" ", "") not in have]
    if SENSOR.search(q) and not lost:
        lost = ["máy theo dõi đường huyết liên tục"]
    lost += [name for pat, name in OTHERS if pat.search(q)]
    return f"Danh mục nhà thuốc đang tra được chưa có {', '.join(lost)}; nên hỏi trực tiếp nhà thuốc." if lost else ""


def _same(rows, named, q):
    """Hỏi loại rẻ hơn hoặc cùng hoạt chất: đưa thêm mọi sản phẩm cùng thuốc, đúng hàm lượng nếu có hỏi."""
    ids, size = {x["drug_id"] for x in named}, re.search(r"(\d+)\s*mg", q)
    more = [x for x in rows if x["drug_id"] in ids and (not size or re.search(rf"\b{size[1]}\s*mg", x["name"].lower()))]
    return more or named


def pharmacy(b: Board, bus: Bus):
    def fn():
        from .intake_parse import MEDS, parse
        q = b.query.lower()
        device = re.search(r"máy đo|que thử|thiết bị", q) is not None or LANCET.search(q) is not None
        rows = call(bus, "Pharmacy", "clin_products")
        named = [] if device else _named(rows, q)
        named = _same(rows, named, q) if named and SAME.search(q) else named
        note = " ".join(x for x in (_missing(rows + (call(bus, "Pharmacy", "clin_devices") if device or SENSOR.search(q) else []), q), NO_DELIVERY if DELIVER.search(q) else "") if x)
        if (m := FEATURE.search(q)) and device:
            note = f"{note} Danh mục không ghi máy nào có đặc điểm “{m[0]}”; nên hỏi trực tiếp nhà thuốc.".strip()
        only_others = any(pat.search(q) for pat, _ in OTHERS) and not re.search(r"máy đo|que thử", q)
        if SENSOR.search(q) or only_others and not named:
            return [(SHOP_TITLE, "", note)]
        meds = [m for m in parse(b.query).get("meds", []) if m in MEDS] or [i["drug_id"] for i in ((b.case or {}).get("plan") or {}).get("items", [])]
        if device or not (named or meds):
            found = _devices(call(bus, "Pharmacy", "clin_devices"), q)
        else:
            found = named or call(bus, "Pharmacy", "clin_products", meds)
        if (m := BUDGET.search(q)):
            top = float(m[1].replace(",", ".")) * (1_000_000 if m[2].startswith("tr") else 1000)
            found = [x for x in found if (x.get("price_vnd") or x.get("declared_price_vnd") or 0) <= top] or found
        if ORIGIN.search(q) and found:
            makers = dict.fromkeys(f"{_brand(x['name'])} do {x['manufacturer']} ({x['country']}) sản xuất" for x in found if x.get("manufacturer") and x.get("country"))
            note = f"{note} {'; '.join(list(makers)[:3])}.".strip() if makers else note
        if LANCET.search(q):
            return [(SHOP_TITLE, "", NO_LANCET)]
        device = device or bool(found) and all(x.get("kind") for x in found)
        rows = [(SHOP_TITLE, found[0]["url"], f"{note} {_shop_text(found, device)}".strip())] if found else [(SHOP_TITLE, "", note)] if note else []
        for x in found[:MAX_PRODUCTS]:
            rx = "Thuốc kê đơn, chỉ mua khi có đơn của bác sĩ." if x.get("rx") else "Không cần đơn."
            ing = f", hoạt chất {x['ingredient']}" if x.get("ingredient") else ""
            day = "/".join(reversed(str(x.get("fetched_at") or "")[:10].split("-"))) or "không rõ"
            name = _no_dose(x["name"])
            rows.append((f"Nhà thuốc: {name}", x["url"], f"{name}{_no_dose(ing)}, {_price(x)}, tra ngày {day}. {rx}"))
        return rows
    _attempt(b, bus, "Pharmacy", fn)


def lifestyle(b: Board, bus: Bus):
    def fn():
        q = b.query.lower()
        rows = [(f"QĐ 5481/QĐ-BYT, {title}", "", " ".join(x["text"] for t in names for x in call(bus, "Lifestyle", "clin_guideline", t)))
                for pat, title, names in CARE_TOPICS if pat.search(q)]
        return rows or [("QĐ 5481/QĐ-BYT, vận động", _src(x)[1], x["text"]) for x in call(bus, "Lifestyle", "clin_guideline", "lifestyle")[:3]]
    _attempt(b, bus, "Lifestyle", fn)
