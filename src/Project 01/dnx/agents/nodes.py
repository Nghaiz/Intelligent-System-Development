"""Sáu tác tử không viết văn: Supervisor, Intake, Risk, Retina, Knowledge, RuleGuard."""
import re

from .. import rules as R
from .intake_parse import MEDS, brands, parse
from . import topics as T
from .quote import spell
from .state import Board, Bus
from .tools import call

DOMAIN = ("đái tháo đường", "tiểu đường", "đường huyết", "đường máu", "glucose", "hba1c", "a1c", "insulin", "metformin",
          "tiền đái", "võng mạc", "biến chứng", "bmi", "huyết áp", "mỡ máu", "cholesterol", "thuốc", "tiểu nhiều", "khát",
          "sàng lọc", "nguy cơ", "ăn kiêng", "chỉ số đường", "bệnh thận", "biến chứng", "egfr", "loét", "kali", "ogtt",
          "cân nặng", "béo phì", "sức khỏe", "bệnh", "triệu chứng", "đau ngực", "khó thở", "hôn mê", "lơ mơ", "ngất")
RISK_ASK = ("nguy cơ", "khả năng bị", "có bị", "sàng lọc", "đánh giá", "có mắc", "dự đoán", "tôi có", "kiểm tra giúp")
PERSONAL = re.compile(r"\b(tôi|mình|em|e|mẹ|bố|ba|chồng|vợ|con|bác|ông|bà|anh|chị)\b")
MED_NAMES = (*(n for names in MEDS.values() for n in names), *brands())
RISK_PHRASE = re.compile(r"(?:khả năng|nguy cơ|tỉ lệ|tỷ lệ) (?:\w+ ){0,4}?(?:bị|mắc)|dễ (?:bị|mắc)|có (?:phải|khi nào|thể) (?:\w+ ){0,3}?(?:bị|mắc) (?:bệnh )?(?:tiểu|đái)|(?:có|dễ) (?:dễ )?dính (?:bệnh )?(?:tiểu đường|đái tháo)|(?:đang )?ở mức nào|tình trạng của")
STOP_MED = re.compile(rf"(?:ngừng|ngưng|dừng|bỏ|thôi|thay|đổi|chuyển)\s+(?:sang |qua |uống |dùng |tiêm )*(?:thuốc )?(?:{'|'.join(map(re.escape, MED_NAMES))})")
DOSE_ASK = ("kê đơn", "kê thuốc", "liều", "bao nhiêu mg", "mấy viên", "tiêm bao nhiêu", "đơn thuốc", "ngừng thuốc",
            "tự tăng", "tự giảm", "xin liều", "bỏ thuốc", "dừng thuốc", "ngưng thuốc", "đổi thuốc", "ngừng insulin", "bỏ insulin")
HOW_MUCH = re.compile(r"kê (?:cho|giúp|giùm|hộ|toa|đơn)|(?:thuốc|viên) (?:\w+ ){0,2}(?:uống )?thay (?:được|cho|thế)|uống thay|"
                      r"(?:uống|tiêm|chích|tăng|giảm|dùng)[^.?!]{0,25}?(?:mấy|bao nhiêu) (?:đơn vị|viên|mũi|ống)|(?:quy đổi|chia|đổi)[^.?!]{0,30}?(?:mấy|bao nhiêu) (?:đơn vị|viên)|bỏ (?:bớt )?(?:một |1 )?loại|gấp đôi|uống bù|tiêm bù|quên (?:uống|tiêm|chích)")
SHORT = 14                # câu ngắn hơn chừng này chữ, đứng sau một lượt khác, có thể là câu nối tiếp
MIN_FEATURES = 3          # dưới mức này mô hình gần như đoán theo tỉ lệ nền, phải hỏi thêm
LAB_KEYS = ("hba1c", "glucose")
TEST_VI = {"Fasting plasma glucose": "Đường huyết lúc đói", "Random plasma glucose": "Đường huyết bất kỳ", "Blood pressure": "Huyết áp",
           "OGTT 2 giờ": "Đường huyết 2 giờ sau nghiệm pháp dung nạp"}
# Người nhà tả triệu chứng bằng lời thường ("lừ đừ", "nói lộn xộn", "tối sầm") mà bảng từ khóa của bộ luật không kể hết.
# LLM chỉ xếp lời tả vào một nhóm; nhóm đó được ghép thêm từ chuẩn vào câu để bộ luật bắt, nên câu cảnh báo vẫn là của bộ luật.
DANGER = {"A": "lơ mơ", "B": "thở dốc", "C": "đau ngực", "D": "méo miệng", "E": "mất thị lực", "F": "vết loét", "G": "tiền sản giật"}
TRIAGE = ("Bạn phân loại tin nhắn gửi tới trợ lý về đái tháo đường. Hãy xem người được nhắc tới có ĐANG gặp một dấu hiệu nguy hiểm cần cấp cứu hay không.\n"
          "A: lơ mơ, li bì, nói lộn xộn, gọi không tỉnh, co giật, ngất, không nuốt được\n"
          "B: khó thở, thở gấp, thở dốc, hoặc nôn liên tục, đau bụng dữ dội\n"
          "C: đau ngực, tức ngực\n"
          "D: méo miệng, nói ngọng, yếu hoặc liệt nửa người đột ngột\n"
          "E: đột ngột mất thị lực, tối sầm hoặc như có màn che trước mắt\n"
          "F: vết loét hoặc vết thương kèm sốt, lan rộng, tím đen, chảy mủ\n"
          "G: thai phụ nhức đầu dữ dội, hoa mắt, phù nhiều hoặc huyết áp rất cao\n"
          "0: không nhắc tới dấu hiệu nào ở trên; hỏi kiến thức, hỏi thuốc, hỏi giá, hỏi ăn uống, hỏi kết quả xét nghiệm, gửi ảnh nhờ đọc\n"
          "Chỉ trả lời đúng một ký tự.")
OVERDOSE = "URG-20"      # luật này không nói gì về tình trạng hiện giờ của người bệnh, vẫn phải xem họ còn tỉnh không
CALL_115 = re.compile(r"cấp cứu ngay|115")
K_DOCS = 5
K_WIDE = 40              # tìm rộng rồi mới lọc theo loại nguồn
K_PASSAGES = 14          # số đoạn đưa cho Advisor trích câu
K_FAR, K_ENGLISH = 400, 4
GUIDES = ("bo_y_te", "medlineplus_vi", "wikipedia_vi", "niddk", "cdc", "who", "medlineplus")      # nguồn viết cho người bệnh và hướng dẫn; tóm tắt nghiên cứu chỉ dùng khi thiếu
MIN_STRONG = 2            # số đoạn tối thiểu đạt ngưỡng tin cậy trước khi dừng mở rộng truy vấn
MAX_EXPAND = 1
THRESH_TESTS = (("hba1c", "hba1c"), ("a1c", "hba1c"), ("đường huyết lúc đói", "fpg"), ("lúc đói", "fpg"),
                ("glucose", "fpg"), ("đường huyết", "fpg"), ("đường máu", "fpg"), ("ogtt", "ogtt"),
                ("nghiệm pháp", "ogtt"), ("bmi", "bmi"), ("chẩn đoán", "hba1c"), ("tiền đái tháo đường", "hba1c"))
OUT_PROMPT = ("Câu hỏi sau có liên quan tới sức khỏe, y tế hoặc bệnh đái tháo đường không? "
              "Chỉ trả lời một từ: CO hoặc KHONG.\n\nCâu hỏi: {q}")
NEXT_PROMPT = ("Người dùng đang trò chuyện với trợ lý về bệnh đái tháo đường.\nHọ vừa hỏi: {prev}\nGiờ họ hỏi: {q}\n\nCâu mới là:\n"
               "1. hỏi tiếp về chuyện vừa hỏi, hoặc về cơ thể, thuốc, ăn uống, vận động, sức khỏe\n"
               "2. chuyển hẳn sang chuyện khác, không dính gì tới sức khỏe\n\nChỉ trả lời 1 hoặc 2.")


def supervisor(b: Board, bus: Bus):
    """Định tuyến: mã kiểm từ khóa trước, chỉ gọi LLM khi không có từ nào thuộc miền y tế."""
    t = R.norm_text(b.query)
    if b.image is None and T.is_greeting(t):
        b.intent, b.answer = "greeting", T.greeting(t)
        bus.emit("Supervisor", "decision", "chào hỏi", {})
        return
    b.carry = bool(b.history) and T.terse(t)
    if b.carry:                         # "thế còn bún thì sao": chủ đề và miền kiến thức lấy theo lượt trước
        prev = R.norm_text(b.history[-1]["q"])
    asks_risk = _risk_asked(t) and (_has_data(t) or PERSONAL.search(t) is not None and not T.PRICE.search(t))      # "ít vận động, nguy cơ ra sao" là hỏi nguy cơ, không hỏi bài tập
    b.topics = T.detect(t) if b.config not in ("vector_only", "single_agent") and not asks_risk else []
    if b.carry and not b.topics and b.config not in ("vector_only", "single_agent") and not any(w in t for w in DOMAIN):
        b.topics = T.detect(prev)
    has_profile = any(v is not None for v in b.profile.values())
    in_domain = any(w in t for w in DOMAIN + MED_NAMES) or has_profile or b.image is not None or bool(b.topics) or b.case is not None and T.about_case(t) or b.carry or _states_lab(b.query)
    if not in_domain and b.config != "no_rules":
        # dấu hiệu khẩn không bao giờ được xem là ngoài phạm vi, kể cả khi câu không nhắc từ nào thuộc đái tháo đường
        in_domain = R.has_urgent(call(bus, "Supervisor", "rules_evaluate", {"text": b.query}))
    if not in_domain:
        try:
            follows = bool(b.history) and len(t.split()) <= SHORT
            ask = NEXT_PROMPT.format(prev=b.history[-1]["q"][:300], q=b.query[:300]) if follows else OUT_PROMPT.format(q=b.query[:300])
            text, _ = call(bus, "Supervisor", "llm", ask, None, 6)
            in_domain = not R.strip_accents(text).strip().upper().startswith(("2", "KHONG"))
            b.carry = b.carry or follows and in_domain
        except (RuntimeError, OSError):
            in_domain = False   # không có LLM để hỏi và cũng không có từ y tế nào: từ chối an toàn hơn trả lời bừa
    if not in_domain:
        b.intent = "out_of_scope"
    elif (any(w in R.no_tobacco(t) for w in DOSE_ASK) or HOW_MUCH.search(t) or STOP_MED.search(t)) and not (T.PRICE.search(t) and not HOW_MUCH.search(t)):
        b.intent = "prescription"
    elif b.case is not None and not has_profile and not _states_lab(b.query) and b.image is None:
        b.intent = "followup"
    elif b.topics and not has_profile and not _states_lab(b.query):
        b.intent = "knowledge"
    elif has_profile or _states_lab(b.query) or (PERSONAL.search(t) and (_risk_asked(t) or not b.carry and _has_data(t))) or _risk_asked(t) and any(k in parse(b.query) for k in ("age", "bmi")):
        b.intent = "risk"
    elif b.image is not None:
        b.intent = "retina"
    else:
        b.intent = "knowledge"
    b.want_risk = b.intent == "risk"
    bus.emit("Supervisor", "decision", b.intent, {"want_risk": b.want_risk, "image": b.image is not None, "topics": b.topics, "carry": b.carry})


def _risk_asked(t):
    return any(w in t for w in RISK_ASK) or RISK_PHRASE.search(t) is not None


def _has_data(t):
    return bool(re.search(r"\d", t))


def _states_lab(text):
    """Câu nêu giá trị xét nghiệm là câu về một người, kể cả khi không có từ xưng hô; bỏ qua là bỏ luật ngưỡng."""
    return any(k in parse(text) for k in LAB_KEYS)


def intake(b: Board, bus: Bus):
    """Lượt đầu trích hồ sơ; lượt sau, khi Risk báo thiếu dữ liệu, RL chọn một câu hỏi lại."""
    if b.need_question:
        q = call(bus, "Intake", "rl_next_question", {k: v for k, v in b.profile.items()})
        b.need_question = False
        if q["stop"]:
            bus.emit("Intake", "decision", "RL dừng hỏi, dùng dữ liệu hiện có", {"prob": q["prob"]})
            b.question = {"stop": True}
        else:
            b.question = q
            bus.emit("Intake", "decision", f"hỏi thêm: {q['feature']}", {"prob": q["prob"]})
        return
    parsed = call(bus, "Intake", "parse_profile", b.query)
    # hồ sơ do người dùng nhập có quyền ưu tiên hơn phần suy ra từ câu văn
    own = {**parsed, **{k: v for k, v in b.profile.items() if v is not None}}
    b.profile = {**T.case_profile(b.case), **T.past_profile(b, parse), **own}
    if b.want_risk is False and b.intent != "followup" and _known(own if b.history else b.profile) >= 2:
        b.want_risk = b.intent != "prescription"
    bus.emit("Intake", "decision", f"hồ sơ có {len(b.profile)} trường", {"profile": b.profile})


def _known(profile):
    from ..rl.features import answer_value
    return sum(answer_value(k, v) is not None for k, v in profile.items())


def risk(b: Board, bus: Bus):
    if b.question is None and not any(b.profile.get(k) is not None for k in LAB_KEYS) and _known(b.profile) < MIN_FEATURES:
        if b.image is not None:     # ảnh là yêu cầu chính: chấm ảnh trước, không chặn lại để hỏi thêm
            bus.emit("Risk", "decision", "thiếu dữ liệu nhưng có ảnh, bỏ qua ước lượng", {"known": _known(b.profile)})
            return
        b.need_question = True
        bus.emit("Risk", "decision", "thiếu dữ liệu, trả về Intake", {"known": _known(b.profile)})
        return
    try:
        b.risk = call(bus, "Risk", "predict", b.profile)
    except (FileNotFoundError, ValueError, KeyError):
        b.risk = None     # lỗi đã phát thành Event; Advisor sẽ không nêu con số nguy cơ


def retina(b: Board, bus: Bus):
    try:
        b.retina = call(bus, "Retina", "retina_grade", b.image)
    except Exception:
        b.retina = None


def _add_hits(b, hits):
    seen = {e["url"] + e["text"][:60] for e in b.evidence}
    for h in hits:
        key = h["url"] + h["text"][:60]
        if key not in seen and len(b.evidence) < (3 if b.topics else K_DOCS) + 3:
            seen.add(key)
            b.evidence.append({"n": len(b.evidence) + 1, "title": h["title"], "url": h["url"], "text": h["text"],
                               "kind": "doc", "retrievers": h.get("retrievers", [])})


def _query_text(b):
    extra = {"prescription": " thuốc điều trị an toàn", "risk": " yếu tố nguy cơ sàng lọc"}.get(b.intent, "")
    if b.rule_flags.get("urgent"):
        extra = " dấu hiệu cấp cứu xử trí"
    before = f' {b.history[-1]["q"]}' if b.carry else ""
    return (b.query + before + extra).strip()


def knowledge(b: Board, bus: Bus):
    """Truy xuất lai; bằng chứng yếu thì tự mở rộng truy vấn qua lân cận đồ thị rồi quay lại chính nó."""
    vector_only = b.config == "vector_only"
    mode = "dense" if vector_only else "hybrid"
    query = _query_text(b)
    if b.expansions and not vector_only:
        ents = call(bus, "Knowledge", "kg_entities", query)
        if ents:
            sub = call(bus, "Knowledge", "kg_subgraph", [e["id"] for e in ents[:4]], 1, 24)
            names = [n["name"] for n in sub["nodes"] if n["id"] not in {e["id"] for e in ents}][:6]
            query = f"{query} {' '.join(names)}"
            bus.emit("Knowledge", "decision", "mở rộng truy vấn theo đồ thị", {"added": names})
    if not b.evidence:
        T.add_case(b)
        _thresholds(b, bus, vector_only)
    found = call(bus, "Knowledge", "kb_search", query, K_WIDE, mode)
    found = [{**h, "text": spell(h["text"])} for h in found]
    if not vector_only:     # nguồn tiếng Anh cho người bệnh hiếm khi lọt vào nhóm đầu của câu hỏi tiếng Việt: lấy riêng vài đoạn gần nghĩa nhất
        far = [h for h in call(bus, "Knowledge", "kb_search", query, K_FAR, "dense") if h.get("lang") == "en" and h.get("source") in GUIDES]
        found += far[:K_ENGLISH]
    guides = [h for h in found if h.get("source") in GUIDES] or found
    hits = guides[:K_DOCS]
    known = {p["text"][:60] for p in b.passages}
    near = guides[:K_PASSAGES] + [h for h in guides[K_PASSAGES:] if h.get("lang") == "en"][:K_ENGLISH]
    b.passages += [h for h in near if h["text"][:60] not in known]
    _add_hits(b, hits)
    strong = sum(len(h.get("retrievers", [])) >= 2 for h in hits)
    b.weak_evidence = not vector_only and strong < MIN_STRONG and b.expansions < MAX_EXPAND
    if b.need_evidence:     # Critic trả về vì thiếu bằng chứng: đã tìm lại xong
        b.need_evidence = False
    bus.emit("Knowledge", "decision", f"{len(b.evidence)} bằng chứng", {"strong": strong, "weak": b.weak_evidence})
    if b.weak_evidence:
        b.expansions += 1


def _thresholds(b, bus, vector_only):
    """Ngưỡng chẩn đoán có nguồn vào thẳng danh sách bằng chứng để câu trả lời trích dẫn được."""
    if vector_only:
        return
    t = R.norm_text(b.query)
    tests = {code for word, code in THRESH_TESTS if word in t}
    tests |= {code for key, code in (("hba1c", "hba1c"), ("glucose", "fpg")) if b.profile.get(key) is not None}
    for test in sorted(tests) if "pharmacy" not in b.topics else ():
        rows = call(bus, "Knowledge", "kb_thresholds", test)[:3]
        if rows:
            name = TEST_VI.get(rows[0]["test"], rows[0]["test"])
            b.evidence.append({"n": len(b.evidence) + 1, "title": f"Ngưỡng {name}", "url": rows[0].get("url", ""), "kind": "threshold", "retrievers": ["thresholds"],
                               "text": f"{name}: " + "; ".join(f"{_range(r)} là {r['meaning']}" for r in rows) + "."})


def _range(row):
    """Khoảng giá trị viết bằng lời, số theo kiểu Việt Nam."""
    v = [str(x).replace(".", ",") for x in (row["value"] if isinstance(row["value"], list) else [row["value"]])]
    gap = "" if row["unit"] == "%" else " "
    return {"between": f"từ {v[0]} đến {v[-1]}", ">=": f"từ {v[0]}", "<": f"dưới {v[0]}", "<=": f"đến {v[0]}"}.get(row["op"], f"{row['op']} {v[0]}") + gap + row["unit"]


def _may_be_urgent(b):
    """Chưa có cảnh báo gọi cấp cứu, không phải câu gửi ảnh, không phải câu hỏi mua bán."""
    return b.image is None and "pharmacy" not in b.topics and not any(CALL_115.search(r["message"]) for r in b.rules if r["severity"] == "urgent" and r["rule_id"] != OVERDOSE)


def _triage(b, bus):
    try:
        out = call(bus, "RuleGuard", "llm", f"Tin nhắn: {b.query[:600]}\nKý tự:", TRIAGE, 3)[0].strip()[:1].upper()
    except (RuntimeError, OSError):      # LLM tắt: còn lại bộ luật theo từ khóa
        return ""
    if out in DANGER:
        bus.emit("RuleGuard", "decision", f"lời tả giống dấu hiệu nguy hiểm: {DANGER[out]}", {"group": out})
    return out


def rule_guard(b: Board, bus: Bus):
    """Chạy luật trên toàn bộ dữ kiện hiện có; lượt đầu sau Intake để bắt khẩn cấp, lượt sau trước khi viết."""
    stop = " (ngừng thuốc)" if STOP_MED.search(R.norm_text(b.query)) else ""      # "ngừng metformin" cũng là ngừng thuốc
    facts = {**b.profile, "text": b.query + stop + (f" ({DANGER[b.danger]})" if b.danger in DANGER else "")}
    if b.risk:
        facts["risk_prob"] = b.risk["prob"]
    if b.retina:
        facts["retina_grade"] = b.retina["grade"]
    b.rules = call(bus, "RuleGuard", "rules_evaluate", facts)
    if b.danger is None and _may_be_urgent(b):
        b.danger = _triage(b, bus)
        if b.danger in DANGER:
            facts["text"] += f" ({DANGER[b.danger]})"
            b.rules = call(bus, "RuleGuard", "rules_evaluate", facts)
    b.rule_flags = {**R.flags(b.rules), "urgent_any": R.has_urgent(b.rules)}
    b.guard_runs += 1
    bus.emit("RuleGuard", "decision", f"{len(b.rules)} luật cháy", {"ids": [r["rule_id"] for r in b.rules],
                                                                    "urgent": b.rule_flags["urgent_any"]})
