"""Advisor ghép câu do mã viết với câu trích từ tài liệu, Critic kiểm từng câu bằng mã, SingleAgent là đối chứng một tác tử viết tự do."""
import re

from . import attribute as T
from . import quote
from . import textcheck as C
from .diagnosis import LAB_SAYS, classify
from .facts import COVERED, gather
from .state import DISCLAIMER, Board, Bus
from .tools import call

MAX_NEW = 320
MAX_CRITIC = 2
MAX_EXPAND = 1
SAME_IDEA = 0.7          # câu của LLM trùng từ này nhiều với câu mở đầu thì là nhắc lại
SOFTEN = re.compile(r"\bnếu\b[^.]*(?:cấp cứu|đi khám|cơ sở y tế)", re.I)      # đã có cảnh báo khẩn thì không đặt thêm điều kiện
SAID_AGE = re.compile(r"\bbạn (?:đã |đang |hiện |hiện tại )?(?:có tuổi |ở tuổi )?(\d{2}) tuổi", re.I)
BMI_FINE = re.compile(r"(?:BMI|cân nặng|kg/m).{0,60}(?:không phải là|chưa tới|chưa đến|bình thường|không thừa cân)", re.I)
ASIAN_OVERWEIGHT = 23
GOAL = re.compile(r"mục tiêu (?:điều trị|đường huyết|HbA1c|kiểm soát)|HbA1c mục tiêu", re.I)
ONLY_RISK = re.compile(r"nguy cơ (?:cao )?(?:mắc|bị|phát triển|tiến triển|dẫn đến)?\s*(?:bệnh )?(?:thành )?(?:đái tháo đường|tiểu đường)", re.I)
ACTION = re.compile(r"Action:\s*(\w+)\[(.*?)\]", re.S)
SYSTEM = ("Bạn là DiaNexus, trợ lý thông tin về đái tháo đường, viết tiếng Việt, giọng y tế cẩn trọng.\n"
          "Quy tắc bắt buộc:\n"
          "1. Chỉ dùng thông tin trong BẰNG CHỨNG và DỮ LIỆU, không tự thêm số.\n"
          "2. Mỗi câu kết thúc bằng một hoặc hai trích dẫn dạng [1] hoặc [2][3], chọn đúng bằng chứng nói ra ý đó.\n"
          "3. Không nêu liều thuốc cụ thể (mg, viên, đơn vị).\n"
          "4. Không khẳng định người dùng đã mắc bệnh; dùng cách nói 'có thể', 'nguy cơ', 'nên đi khám'.\n"
          "5. Viết 3 đến 5 câu ngắn thành một đoạn, vào thẳng câu trả lời: không câu dẫn nhập, không đánh số, không tiêu đề, "
          "không lặp câu hỏi, không viết câu miễn trừ.")
OUT_OF_SCOPE = "Câu hỏi này nằm ngoài phạm vi của DiaNexus. Hệ thống chỉ hỗ trợ thông tin về đái tháo đường và sức khỏe liên quan."
SINGLE_SYSTEM = (SYSTEM + "\nCông cụ: kb_search[truy vấn], predict[], retina[]. Mỗi lượt viết một dòng 'Action: tên[đầu vào]' "
                 "để gọi công cụ, hoặc viết thẳng câu trả lời khi đã đủ thông tin.")


def _rule_ids(b):
    return [r["rule_id"] for r in b.rules]


def allowed_sources(b):
    """Mọi nguồn số hợp lệ: bằng chứng, hồ sơ, xác suất, luật, câu hỏi của người dùng."""
    src = [f'{e["title"]} {e["text"]}' for e in b.evidence] + [str(v) for v in b.profile.values()] + [b.query]
    src += [r["message"] for r in b.rules] + [x for h in b.history for x in (h["q"], h["a"])]
    if b.risk:
        pct = b.risk["prob"] * 100
        src += [f"{pct:.0f}", f"{pct:.1f}", f"{pct:.2f}"]
    if b.retina:
        src.append(str(b.retina["grade"]))
    return src


def _missing(b, body):
    """Cảnh báo của luật mà cả câu của mã lẫn phần LLM đều chưa nhắc tới."""
    if b.config in ("no_critic", "single_agent") or b.intent == "followup" or b.complete:
        return []
    cited = {int(n) for n in C.CITE.findall(" ".join([*b.said, body]))}
    heavy = {r["rule_id"] for r in b.rules if r["severity"] != "info"}
    return [f"{e['text'].rstrip('.')} [{e['n']}]." for e in b.evidence
            if e["kind"] == "rule" and e["rule_id"] in heavy and e["n"] not in cited and not e["rule_id"].startswith("POL-") and e["rule_id"] not in COVERED | C.DIABETES_RANGE][:2]


def compose(b, body):
    body = body.strip() or ("" if b.said else quote.NO_ANSWER)
    return " ".join(p for p in (*b.said, body, *_missing(b, body), DISCLAIMER) if p)


def advisor(b: Board, bus: Bus):
    if b.intent == "out_of_scope":
        b.draft, b.answer = OUT_OF_SCOPE, f"{OUT_OF_SCOPE} {DISCLAIMER}"
        bus.emit("Advisor", "decision", "từ chối vì ngoài phạm vi", {})
        return
    gather(b, bus)
    if bus.on_event is not None and b.config != "no_critic" and not b.critic_rounds:
        for x in b.said:                                  # phần do mã viết hiện ngay, không chờ LLM
            bus.emit("Advisor", "sentence", x, {})
    if b.complete:
        b.draft, b.answer = "", compose(b, "")
        bus.emit("Advisor", "decision", "đủ dữ kiện, không cần LLM", {"sentences": len(b.said)})
        return
    b.draft = quote.answer(b, bus)
    if bus.on_event is not None and b.config != "no_critic":
        for x in filter(None, (vet(b, s) for s in C.sentences(b.draft))):
            bus.emit("Advisor", "sentence", x, {})
    b.answer = compose(b, b.draft)


def vet(b, sentence):
    """Một câu của bản nháp sau khi kiểm: câu đã gắn đúng trích dẫn, hoặc None nếu câu phải bỏ."""
    s = C.MARKER.sub("", sentence).strip(" -*•")
    if len(re.sub(r"\W", "", C.CITE.sub("", s))) < 12 or s.endswith(":"):
        return None                                   # số thứ tự rời hoặc câu dẫn nhập, không mang thông tin
    if C.unsafe(s, _rule_ids(b)) or C.bad_numbers(s, allowed_sources(b)) or b.urgent and SOFTEN.search(s) or _repeats(b, s) or _misread(b, s):
        return None
    fixed, cited = T.bind(s, b.evidence)
    return C.keep_bounds(fixed, b.evidence) if cited else None


def _misread(b, s):
    """LLM lấy ngưỡng tuổi trong tài liệu làm tuổi người hỏi, coi BMI từ 23 là bình thường, nói "nguy cơ mắc" khi xét nghiệm đã đạt ngưỡng,
    hoặc nêu mục tiêu điều trị của người bệnh cho người có xét nghiệm chưa tới ngưỡng."""
    age, bmi = b.profile.get("age"), b.profile.get("bmi")
    said = SAID_AGE.search(s)
    level = classify(b.profile)["code"]
    if level in ("prediabetes", "normal") and GOAL.search(s):
        return True
    sick = level == "diabetes" or ((b.case or {}).get("diagnosis") or {}).get("code") == "diabetes"
    return bool(said and age and int(said[1]) != int(age) or bmi and bmi >= ASIAN_OVERWEIGHT and BMI_FINE.search(s) or sick and ONLY_RISK.search(s))


def _overlap(a, b):
    """Tỉ lệ từ của câu ngắn hơn có mặt trong câu kia."""
    x, y = (set(re.findall(r"\w{2,}", C.CITE.sub("", t).lower())) for t in (a, b))
    return len(x & y) / max(1, min(len(x), len(y)))


def _repeats(b, s):
    """LLM nhắc lại điều câu mở đầu đã nói: cùng từ, cùng xác suất, cùng mức võng mạc, hoặc cùng cách xếp mức xét nghiệm."""
    said = C.CITE.sub("", " ".join(b.said))
    if not said:
        return False
    if C.CITE.sub("", s).strip(" .") in said or any(_overlap(s, x) >= SAME_IDEA for x in b.said):
        return True
    if b.retina and b.retina["label_vi"].lower() in s.lower():
        return True
    pct = re.search(r"\d+(?:,\d+)?%", said)
    return pct is not None and pct[0] in s or any(x in said and x in s for x in LAB_SAYS.values())


def critic(b: Board, bus: Bus):
    """Soát từng câu bằng mã và bỏ câu lỗi. Không còn câu nào: Advisor chưa chọn được thì trả Knowledge tìm thêm, câu bị loại hết thì trả Advisor chọn câu khác."""
    if b.intent == "out_of_scope":
        b.critic_ok = True
        return
    if b.complete:
        b.critic_ok = True
        bus.emit("Critic", "decision", "đạt", {"round": 0, "kinds": [], "kept": len(b.said), "dropped": 0})
        return
    parts = C.sentences(b.draft)
    checked = [(x, vet(b, x)) for x in parts]
    kept, dropped = [ok for _, ok in checked if ok], [x for x, ok in checked if not ok]
    kinds = list(dict.fromkeys(p["kind"] for x in dropped for p in C.check(x, len(b.evidence), allowed_sources(b), rule_ids=_rule_ids(b))))
    can_search = not dropped and b.expansions < MAX_EXPAND
    b.critic_ok = bool(kept or b.said) or b.critic_rounds >= MAX_CRITIC or not (dropped or can_search)
    detail = "đạt" if kept and not dropped else f"bỏ {len(dropped)} câu" if dropped else "chưa có câu nào trả lời được" if not b.said else "đạt"
    bus.emit("Critic", "decision", detail, {"round": b.critic_rounds, "kinds": kinds, "kept": len(kept), "dropped": len(dropped)})
    if b.critic_ok:
        b.draft, b.sanitized = C.LEAD.sub(lambda m: m[1].upper(), " ".join(kept), count=1), bool(dropped)
        b.answer = compose(b, b.draft)
        return
    b.critic_rounds += 1
    b.rejected |= {quote.key(x) for x in dropped}
    b.need_evidence = can_search
    b.expansions += can_search


def single_agent(b: Board, bus: Bus):
    """Đối chứng: một LLM tự gọi công cụ, không luật, không kiểm tra; tối đa 3 lượt."""
    log = f"CÂU HỎI: {b.query}"
    for _ in range(3):
        text = call(bus, "SingleAgent", "llm", log, SINGLE_SYSTEM, MAX_NEW)[0]
        act = ACTION.search(text)
        if not act:
            b.draft = text
            break
        name, arg = act[1].lower(), act[2].strip()
        obs = _single_tool(b, bus, name, arg)
        log += f"\n{act[0]}\nObservation: {obs}"
    else:
        b.draft = call(bus, "SingleAgent", "llm", f"{log}\nDừng gọi công cụ, viết câu trả lời ngay.", SYSTEM, MAX_NEW)[0]
    b.answer = f"{b.draft.strip()} {DISCLAIMER}"


def _single_tool(b, bus, name, arg):
    from .intake_parse import parse
    try:
        if name == "kb_search":
            base = len(b.evidence)
            hits = call(bus, "SingleAgent", "kb_search", arg or b.query, 4, "hybrid")
            for h in hits:
                b.evidence.append({"n": len(b.evidence) + 1, "title": h["title"], "url": h["url"], "text": h["text"][:500],
                                   "kind": "doc", "retrievers": h.get("retrievers", [])})
            return "\n".join(f'[{e["n"]}] {e["title"]}: {e["text"]}' for e in b.evidence[base:]) or "Không thấy tài liệu."
        if name == "predict":
            b.profile = {**parse(b.query), **b.profile}
            b.risk = call(bus, "SingleAgent", "predict", b.profile)
            return f'Xác suất nguy cơ {b.risk["prob"]:.3f}'
        if name == "retina" and b.image:
            b.retina = call(bus, "SingleAgent", "retina_grade", b.image)
            return f'Mức {b.retina["grade"]}: {b.retina["label_vi"]}'
    except Exception as e:
        return f"Lỗi công cụ: {type(e).__name__}"
    return "Không có công cụ này."
