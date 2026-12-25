"""Trích hồ sơ từ câu tiếng Việt bằng biểu thức chính quy: số liệu phải đúng tuyệt đối nên không giao cho LLM."""
import json
import re
from functools import lru_cache

from ..common import DATA
from ..rules import MMOL_TO_MGDL, norm_text, strip_accents

NUM = r"(\d+(?:[.,]\d+)?)"
# số đứng trước đơn vị của đại lượng khác thì không phải giá trị của nhãn đang tìm
FOREIGN = r"(?![\d.,]*\d)(?!\s*(?:kg|ký|cân|tuổi|cm|lần|ngày|tuần|tháng|năm|giờ|phút|điếu|que|viên|hộp|cái|gói|mũi|đồng|nghìn|ngàn|triệu|loại|bữa)\b)"
CHANGE = r"(?:sụt|sút|giảm|mất|tăng|lên|xuống|thêm)\s*(?:mất|đi|thêm|được|khoảng|gần|hơn|tới|cân|ký)?\s*"
MEDS = {"metformin": ("metformin", "glucophage"), "insulin": ("insulin",),
        "sglt2": ("empagliflozin", "dapagliflozin", "canagliflozin", "sglt2"),
        "sulfonylurea": ("gliclazid", "glimepirid", "glibenclamid", "sulfonylurea"),
        "acei_arb": ("lisinopril", "enalapril", "perindopril", "losartan", "valsartan", "telmisartan"),
        "dpp4": ("sitagliptin", "linagliptin", "vildagliptin", "saxagliptin", "dpp4", "dpp-4"),
        "glp1": ("semaglutid", "liraglutid", "dulaglutid", "trulicity", "victoza", "glp1", "glp-1"), "tzd": ("pioglitazon",), "acarbose": ("acarbose",),
        "nsaid": ("ibuprofen", "diclofenac", "meloxicam", "naproxen")}


FASTING = re.compile(r"lúc đói|khi đói|buổi sáng đói|đường đói|nhịn đói|nhịn ăn|chưa ăn|bụng đói|fpg|(?:huyết|máu|glucose)\s+đói")
MAX_AGE = 120
AGE = r"\d{1,3}\s*(?:tuổi|t\b)"
FEMALE = r"mẹ|má|cụ bà|bà (?:ngoại|nội|tôi|em|mình|cháu)|vợ|(?:em|chị|con) gái|cô|dì|chị|bà"
MALE = r"bố|cha|cụ ông|ông cụ|ba (?:tôi|em|mình|cháu)|ông (?:ngoại|nội|tôi|em|xã)|chồng|(?:em|anh|con|bác) trai|chú|cậu|anh|ông"
NEAR_KIN = re.compile(r"\b(?:mẹ|má|bố|cha|ba (?:tôi|em|mình|cháu)|(?:anh|chị|em) (?:ruột|trai|gái))(?: \w+){0,4}? (?:bị|mắc) (?:bệnh )?(?:tiểu đường|đái tháo đường)")
KIN_WORD = re.compile(r"\b(?:mẹ|má|bố|cha|ông|bà|chồng|vợ|(?:anh|chị|em) (?:ruột|trai|gái))\b")
GESTATIONAL = re.compile(r"(?:tiểu đường|đái tháo đường) thai kỳ")
PAST = re.compile(r"\b(?:từng|hồi|đã|lần trước|sinh|bé|trước đây)\b")


NOT_BRAND = {"thuốc", "viên", "bút", "tiêm", "nén"}


@lru_cache(maxsize=1)
def brands():
    """{tên biệt dược viết thường: nhóm thuốc}, lấy từ danh mục nhà thuốc: người bệnh nhớ "Lantus", "Diamicron", ít khi nhớ hoạt chất."""
    path = DATA / "clinical" / "pharmacy.json"
    if not path.exists():
        return {}
    out = {}
    for x in json.loads(path.read_text(encoding="utf-8"))["products"]:
        name = next((w for w in re.findall(r"[^\W\d_]{5,}", norm_text(x["name"])) if w not in NOT_BRAND), None)
        if name:
            out[name] = x["drug_id"]
    return out


def _f(s):
    return float(s.replace(",", "."))


def _after(text, label, tail=""):
    """Số đứng sau nhãn, cho phép vài từ nối ngắn giữa nhãn và số."""
    m = re.search(rf"(?:{label})[^\d]{{0,28}}?{NUM}{FOREIGN}{tail}", text)
    return m


def _glucose(t, out):
    m = re.search(rf"(?:đường huyết|đường máu|glucose|đường trong máu)[^\d]{{0,36}}?{NUM}{FOREIGN}\s*(mmol|mg)?", t) or re.search(rf"\bđường\b[^\d]{{0,12}}?{NUM}\s*(mmol|mg)", t) \
        or re.search(rf"\b(?:đo|thử|test|máy)\b[^.?!\d]{{0,20}}?{NUM}\s*(mmol|mg/dl)", t) \
        or (re.search(r"thử máu|đo đường|thử đường|test đường", t) and re.search(rf"{NUM}\s*(mmol/l|mg/dl)", t))
    if not m:
        return
    v = _f(m[1])
    # không ghi đơn vị thì suy từ độ lớn: dưới 35 là mmol/L, trên đó là mg/dL
    if m[2] == "mmol" or (m[2] is None and v < 35):
        v = round(v * MMOL_TO_MGDL, 1)
    out["glucose"] = v
    if FASTING.search(t):
        out["glucose_kind"] = "fasting"
    elif re.search(r"nghiệm pháp|ogtt|sau uống", t):
        out["glucose_kind"] = "ogtt"
    else:
        out["glucose_kind"] = "random"


def _weight(t):
    """Cân nặng hiện tại; bỏ qua số cân tăng hoặc giảm ("sụt 3kg") và ưu tiên số đứng sau chữ "nặng"."""
    now = re.search(rf"(?:giảm|sụt|xuống|tăng|lên)? ?(?:còn|xuống) {NUM}\s*(?:kg|ký|cân)\b", t)      # "trước 80kg, giảm còn 62kg"
    if now:
        return _f(now[1])
    t = re.sub(rf"{CHANGE}{NUM}\s*(?:kg|ký|cân)\b", " ", t)
    m = re.search(rf"nặng[^\d]{{0,12}}?{NUM}\s*(?:kg|ký|cân)\b", t) or re.search(rf"{NUM}\s*(?:kg|ký|cân)\b", t)
    return _f(m[1]) if m else None


def _body(t, out):
    w = _weight(t)
    if w is not None:
        out["weight_kg"] = w
    h = re.search(r"(?<![\d.,])(1)\s*m\s*(\d{1,2})|(?<![\d.,])1[.,](\d{1,2})\s*m\b|(?<![\d.,])(1\d{2})\s*cm", t)
    waist = re.search(rf"(?:vòng eo|vòng bụng)[^\d]{{0,12}}?{NUM}", t)
    if waist:
        out["waist_cm"] = _f(waist[1])
        if h and h[4] and h.start(4) == waist.start(1):     # "vòng eo 105 cm" không phải chiều cao
            h = None
    if h:
        out["height_cm"] = int(h[4]) if h[4] else 100 + int((h[2] or h[3]).ljust(2, "0"))
    m = re.search(rf"bmi[^\d]{{0,12}}?{NUM}", t)
    if m:
        out["bmi"] = _f(m[1])
    elif w is not None and h:
        out["bmi"] = round(w / (out["height_cm"] / 100) ** 2, 1)


def _pressure(t, out):
    m = re.search(r"(?:huyết áp|ha)[^\d]{0,16}?(\d{2,3})\s*/\s*(\d{2,3})", t)
    if m:
        out["sbp"], out["dbp"] = int(m[1]), int(m[2])
        out["high_bp"] = int(out["sbp"] >= 140 or out["dbp"] >= 90)
        out["hypertension"] = out["high_bp"]
    elif re.search(r"(?:tăng|cao) (?:huyết áp|ha\b)|(?:huyết áp|\bha) cao", t) and not re.search(r"không (?:bị )?(?:tăng|cao)", t):
        out["hypertension"], out["high_bp"] = 1, 1


def _sex(t):
    """Nói thẳng nam, nữ thì theo lời khai; không thì theo người được nêu cùng tuổi ("bố em 68 tuổi"). Từ xưng hô đứng một mình không cho biết giới."""
    t = t.replace("việt nam", " ")
    for sex, words in (("female", r"nữ|phụ nữ|đàn bà|con gái|cụ bà"), ("male", r"nam|đàn ông|con trai|cụ ông")):
        if re.search(rf"\b(?:{words})\b", t):
            return sex
    who = re.search(rf"\b(?:({FEMALE})|({MALE}))\b[^.?!,;\d]{{0,18}}?{AGE}", t)
    if who is None:      # "Chị là công nhân may ở Bình Dương, 41 tuổi": người mở đầu câu có tuổi
        own = next((x for x in re.split(r"[.?!;\n]\s*", t) if re.search(AGE, x)), "")
        who = re.match(rf"(?:dạ |ạ )?(?:({FEMALE})|({MALE}))(?= (?:là|làm|đang|bị|năm|mới|có|hay|cao|nặng|chưa)\b|,? *\d)", own)
    return None if who is None else "female" if who[1] else "male"


def _history(t, out):
    """Tiền sử thai kỳ của chính người hỏi, và người thân cận kề mắc bệnh: câu nói về người thân phải khác câu khai tuổi của người hỏi."""
    if GESTATIONAL.search(t) and PAST.search(t) and not out.get("pregnant"):
        out["gdm_history"] = True
    parts = re.split(r"[.?!;\n]\s+", t)
    age, kin = re.search(AGE, t), NEAR_KIN.search(t)
    after = age and kin and kin.start() > age.end() and not KIN_WORD.search(t[:age.start()])      # "Tôi 38 tuổi, …, bố và anh ruột đều bị tiểu đường"
    if after or any(NEAR_KIN.search(x) and not re.search(AGE, x) for x in parts) and any(re.search(AGE, x) for x in parts):
        out["near_kin_dm"] = True


def _flags(t, out):
    sex = _sex(t)
    if sex:
        out["sex"] = sex
    if re.search(r"không hút thuốc|chưa hút thuốc", t):
        out["smoking"] = "never"
    elif re.search(r"(?:bỏ thuốc lá|cai thuốc lá|đã cai thuốc|từng hút thuốc)", t):
        out["smoking"] = "former"
    elif re.search(r"hút thuốc|hút \d+ điếu", t):
        out["smoking"] = "current"
    if re.search(r"mỡ máu (?:cũng )?(?:cao|có)|cao mỡ máu|máu nhiễm mỡ|cholesterol cao|rối loạn mỡ máu|thuốc (?:hạ |trị |giảm )?(?:mỡ|cholesterol)", t):
        out["high_chol"] = 1
    if re.search(r"bệnh tim|nhồi máu cơ tim|mạch vành|\bstent\b", t) and "không" not in t.split("bệnh")[0][-12:]:
        out["heart_disease"] = 1
    if re.search(r"mang thai|có thai|có bầu|đang bầu|mang bầu|trước khi bầu|thai kỳ tuần|bác sĩ sản", t):
        out["pregnant"] = True
    if re.search(r"ít vận động|không tập|không vận động", t):
        out["phys_activity"] = 0
    elif re.search(r"tập thể dục|chạy bộ|đi bộ mỗi|bơi", t):
        out["phys_activity"] = 1


def parse(text):
    """Trả dict hồ sơ đúng khóa hợp đồng; chỉ có khóa nào câu văn thật sự nêu."""
    t, out = norm_text(text), {}
    bare = strip_accents(t)
    m = re.search(r"(\d{1,3})\s*(?:tuổi|t\b)", t)
    if m and int(m[1]) < MAX_AGE:
        out["age"] = int(m[1])
    m = _after(t, r"hba1c|a1c|hemoglobin a1c")
    if m:
        out["hba1c"] = _f(m[1])
    _glucose(t, out)
    _body(t, out)
    _pressure(t, out)
    _flags(t, out)
    _history(t, out)
    for key, label in (("egfr", "egfr"), ("creatinine", "creatinin\\w*"), ("potassium", "kali(?: máu)?")):
        m = _after(t, label)
        if m:
            out[key] = _f(m[1])
    words = set(re.findall(r"\w+", t))
    meds = [k for k, names in MEDS.items() if any(n in bare for n in names) or any(d == k and name in words for name, d in brands().items())]
    if meds:
        out["meds"] = meds
    return out
