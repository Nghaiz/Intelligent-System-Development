"""Câu trả lời cho câu hỏi kiến thức: lấy nguyên câu từ tài liệu, LLM chỉ chọn câu nào trả lời đúng điều được hỏi.

Viết tự do thì LLM hay gán nhầm khái niệm gần giống hoặc đổi con số. Ở đây cross-encoder xếp hạng câu, LLM trả về số thứ tự,
câu tiếng Anh được dịch sát rồi đối chiếu số; không câu nào trả lời được thì nói là chưa có.
"""
import re

from . import textcheck as C
from .state import Board, Bus
from .tools import call

VI = re.compile(r"[ăâđêôơưạảấầậắặẹẻếềệịọỏốồộớờợụủứừựỳỹ]")
ROOM, BEFORE, AFTER = 22, 3, 5       # số câu đưa cho LLM; quanh câu khớp nhất lấy thêm vài câu để giữ mạch giải thích
MIN_LEN, MAX_LEN, MAX_PICK = 28, 330, 4
MIN_FACT = 12                         # dữ kiện của đồ thị và hướng dẫn đã được viết gọn sẵn, câu ngắn vẫn đủ nghĩa
LONG_ENOUGH = 10
ENOUGH_VI = 0.5
WIKI_WEIGHT = 0.9                    # cùng mức khớp thì ưu tiên văn bản của Bộ Y tế và tài liệu cho người bệnh
ENGLISH_WEIGHT = 0.6                 # cùng ý thì ưu tiên câu có sẵn tiếng Việt, khỏi qua bước dịch
MIXED = re.compile(r"\b(?:the|your|with|are|and|of|for)\b")      # tài liệu song ngữ bị trộn hai thứ tiếng trong một câu
LEFT_ENGLISH = re.compile(r"\b(?:the|your|have|with|is|are|and|of|to|you)\b", re.I)      # bản dịch còn sót tiếng Anh
SUPERSEDED = re.compile(r"3280/QĐ-BYT")      # hướng dẫn năm 2011: chống chỉ định metformin theo creatinin, đã được QĐ 5481 thay bằng eGFR
FLOOR = 0.06                          # câu được chọn mà khớp dưới mức này thì là lạc đề
SURE = 0.6                            # LLM không dùng được: chỉ đưa câu có điểm xếp hạng từ mức này
NO_ANSWER = "Tài liệu mà DiaNexus đang có chưa trả lời được câu hỏi này, nên hệ thống không trả lời để tránh nói sai. Bạn nên hỏi bác sĩ điều trị."
PICK = ("Bạn chọn câu trả lời cho người hỏi về bệnh đái tháo đường. Các câu được đánh số, trích nguyên văn từ tài liệu.\n"
        "Chọn từ 1 đến 4 câu trả lời thẳng vào câu hỏi, câu trực tiếp nhất đứng đầu. Câu hỏi có nhiều ý thì chọn đủ câu cho từng ý. "
        "Hỏi vì sao thì chọn câu nêu nguyên nhân hoặc cơ chế.\n"
        "Không chọn câu chỉ cùng chủ đề mà không trả lời câu hỏi, không chọn hai câu trùng ý. Không câu nào trả lời được thì ghi 0.\n"
        "Chỉ ghi các số, cách nhau bằng dấu phẩy, không viết gì khác.")
TRANSLATE = ("Dịch sát từng dòng sang tiếng Việt cho người bệnh đọc. Giữ nguyên mọi con số và số thứ tự đầu dòng, không thêm, không bớt, không giải thích. "
             "diabetes là đái tháo đường, blood glucose là đường huyết.")
# Tiêu đề mục dính vào đầu câu khi tách văn bản từ PDF: cắt tới chữ mở câu thật.
GLUED = re.compile(r"^[A-ZĐÀ-Ỹ][^.!?:]{3,60}? (?=(?:Người bệnh|Một|Các|Những|Nếu|Khi|Hạ|Người|Việc|Bệnh|Đái|Do|Để|Nên|Tất|Tăng|Tốt|Cần|Khoảng|Không|Có|Mục|Đo|Phải|Trong|Theo|Thường|Ưu) [a-zà-ỹđĐ])")
TWICE = re.compile(r"^(.{6,60}?) \1\b")
POINTS_AWAY = re.compile(r"\bCDA\b|©|dưới đây|sau đây|ở trên|bên dưới|như trên|nêu trên|\b(?:hình|bảng) \d|^(?:Là|Điều này|Những điều này|Ví dụ|Hiện tượng này|Bệnh này|Thuốc này|Nó|Chúng|Họ|It|This|These|They|That|He|She)\b", re.I)      # câu trỏ sang chỗ khác trong văn bản gốc, đứng một mình thì cụt nghĩa
KNOWN_WRONG = re.compile(r"sản xuất glucose ở thận")      # Wikipedia tiếng Việt ghi nhầm: metformin giảm sản xuất glucose ở gan
LEANS = re.compile(r"^(?:\w+ ){1,4}này\b|^Thuốc (?!hạ|điều trị|kê|viên|tiêm|uống|ức chế|lợi)[a-zà-ỹđ]+ ")      # "Loại thuốc này ...": chỉ hiểu được khi câu đứng ngay trước cũng được chọn
TABLE = re.compile(r"[a-zà-ỹ]\d\b|(?:[a-zà-ỹ\d] (?:Đo|Có|Nếu|Không|Khi|Nên|Cần|Mục|Giảm|Tăng) .*){2,}")      # ô bảng bị dồn thành một dòng khi tách PDF
PAPER = re.compile(r"\(\d+(?:[,–-]\s?\d+)*\)|et al")      # câu của bài viết chuyên môn, còn số tài liệu tham khảo
MAX_ENGLISH = 220
OPENING = re.compile(r"^(?:Ngược lại|Tuy nhiên|Do đó|Ngoài ra|Vì vậy|Đồng thời|Bên cạnh đó|Mặt khác|Hơn nữa|Nói chung),?\s+")
LIST_MARK = re.compile(r"^(?:[^.!?]{0,40}: |[A-ZĐ][^.!?:()]{3,40} (?=[a-zđ]\) ))?(?:[a-zđ]\)|[-•+*]|\d{1,2}[.)])\s*")
SPELL = ((r"[\uf000-\uf0ff•●▪]", "\n"), (r"\b[Cc]ác BN\b", "người bệnh"), (r"(?:^|(?<=[.!?:] ))BN\b", "Người bệnh"), (r"\bBN\b", "người bệnh"), (r"\bĐTĐ\b", "đái tháo đường"), (r"\bHATTr\b", "huyết áp tâm trương"), (r"\bHATT\b", "huyết áp tâm thu"), (r"\bTHA\b", "tăng huyết áp"), (r"\bĐH\b", "đường huyết"),
         (r"\bĐMDVX\b", "động mạch do vữa xơ"), (r"\b[Qq]uý vị\b", "bạn"), (r"(\d+)\s?-\s?(\d+)\s?0C\b", r"\1 đến \2 °C"), (r"<\s?(\d{2})0C\b", r"dưới \1 °C"), (r">\s?(\d{2})\s?0C\b", r"trên \1 °C"),
         (r">\s?(?=\d)", "trên "), (r"<\s?(?=\d)", "dưới "), (r"≥\s?(?=\d)", "từ "), (r"≤\s?(?=\d)", "đến "), (r"\s?&\s?ndash;", ","), (r"。", "."), (r"(đái tháo đường[^()]{0,6}) \(\1\)", r"\1"), (r"\bnồng độ độ\b", "nồng độ"), (r"\.{2,}(?=\s|$)", "."), (r"[ \t]+([,.;:])", r"\1"), (r"[ \t]{2,}", " "))


def spell(text):
    """Viết đủ chữ tắt và ký hiệu của văn bản gốc cho người bệnh đọc được."""
    for pat, to in SPELL:
        text = re.sub(pat, to, text)
    return text.strip()


def key(s):
    return re.sub(r"\W+", " ", C.CITE.sub("", s).lower()).strip()[:60]


def tidy(s):
    """Bỏ dấu đầu dòng và tiêu đề mục dính vào đầu câu; không đổi ý, không đổi số."""
    s = TWICE.sub(r"\1", LIST_MARK.sub("", s.strip()))
    cut = GLUED.match(s)
    s = OPENING.sub("", s[cut.end():] if cut and len(s) - cut.end() > MIN_LEN else s)
    s = re.sub(r"^(\S+) Là ", r"\1 là ", s)      # tên mục đứng liền trước câu mở đầu bằng "Là"
    return s[:1].upper() + s[1:]


def _usable(s, shortest=MIN_LEN):
    return shortest <= len(s) <= MAX_LEN and s[-1] in ".!" and (s[0].isupper() or s[0].isdigit()) and not C.dose_hits(s) and not C.CITE.search(s) and not POINTS_AWAY.search(s) and not TABLE.search(s) and not KNOWN_WRONG.search(s) and not (VI.search(s) and MIXED.search(s)) \
        and (VI.search(s) or len(s) <= MAX_ENGLISH and not PAPER.search(s))


DISEASE = re.compile(r"đái tháo đường|tiểu đường|đường huyết|insulin|thai kỳ", re.I)


def _in_context(q):
    """Người hỏi hay bỏ qua tên bệnh vì coi là hiển nhiên; thiếu nó thì câu đúng cũng bị chấm rất thấp."""
    return q if DISEASE.search(q) else f"{q} Người hỏi bị đái tháo đường."


def _ask(b):
    """Câu nối tiếp quá ngắn thì đọc kèm câu trước; đủ dài thì tự nó đã nói rõ điều muốn hỏi."""
    return f"{b.query} {b.history[-1]['q']}" if b.carry and b.history and len(b.query.split()) < LONG_ENOUGH else b.query


# Phần viết cho đối tượng khác hoặc bệnh có tên gần giống: chỉ dùng khi người hỏi nhắc tới, vì câu trích ra sẽ mất ngữ cảnh đó.
OTHERS = {"pregnant": re.compile(r"thai kỳ|mang thai|thai phụ|có thai|nghén|sản phụ|pregnan|gestational"), "child": re.compile(r"trẻ em|trẻ nhỏ|thanh thiếu niên|children"),
          "insipidus": re.compile(r"đái tháo nhạt|insipidus"), "animal": re.compile(r"thú cưng|vật nuôi|ở mèo|ở chó|chó mèo"), "tumour": re.compile(r"ung thư|u tụy|u tuỵ|viêm tụy|viêm tuỵ|cancer")}
ASKED_CHILD, ADULT, CARRY_ON = re.compile(r"\b(?:bé|cháu|trẻ)\b"), 18, 3      # nhắc tới nhóm khác thì vài câu sau thường vẫn nói tiếp về nhóm đó


def _groups_left_out(b):
    q = f"{_ask(b)} {b.history[-1]['q'] if b.carry and b.history else ''}".lower()
    out = {k for k, pat in OTHERS.items() if not pat.search(q)}
    if b.profile.get("pregnant") or "bầu" in q:
        out.discard("pregnant")
    if (b.profile.get("age") or ADULT) < ADULT or ASKED_CHILD.search(q):
        out.discard("child")
    return [OTHERS[k] for k in out]


def candidates(b: Board):
    """([(nguồn, câu gốc)], {câu: câu nó dựa vào}) từ bằng chứng của lượt này và các đoạn tài liệu Knowledge tìm được, bỏ câu trùng."""
    said, out, seen, leans = " ".join(key(x) for x in b.said), [], set(), {}
    skip = _groups_left_out(b)
    for src in [e for e in b.evidence if e["kind"] != "doc"] + [{**p, "kind": "doc"} for p in b.passages]:
        if src["kind"] == "doc" and (SUPERSEDED.search(src["title"]) or any(p.search(src["title"].lower()) for p in skip)):
            continue
        quiet, prev = 0, None
        for s in C.sentences(src["text"]):
            if src["kind"] == "doc" and any(p.search(s.lower()) for p in skip):
                quiet = CARRY_ON + 1
            quiet = max(0, quiet - 1)
            if quiet:
                prev = None
                continue
            k = key(tidy(s))
            if _usable(s, MIN_LEN if src["kind"] == "doc" else MIN_FACT) and k not in seen and k not in said and k not in b.rejected and (VI.search(s) or src.get("lang") == "en"):
                seen.add(k)
                if LEANS.search(s):
                    if prev is None:
                        continue
                    leans[len(out)] = prev
                prev = len(out)
                out.append((src, s))
            else:
                prev = None
    return out, leans


def shortlist(rows, scores):
    """Xếp đoạn theo câu khớp nhất của nó, giữ vài câu trước và sau câu đó theo đúng thứ tự trong văn bản."""
    by = {}
    for i, (src, _) in enumerate(rows):
        by.setdefault(id(src), []).append(i)
    out = []
    for ids in sorted(by.values(), key=lambda ids: -max(scores[i] for i in ids)):
        k = max(range(len(ids)), key=lambda j: scores[ids[j]])
        out += ids[max(0, k - BEFORE):k + AFTER][:ROOM - len(out)]
        if len(out) >= ROOM:
            break
    return out


def _translate(bus, lines):
    """Dịch các câu tiếng Anh được chọn; câu dịch lệch số với bản gốc thì bỏ."""
    text = call(bus, "Advisor", "llm", "\n".join(f"{i}. {s}" for i, s in enumerate(lines, 1)), TRANSLATE, 90 * len(lines))[0]
    got = {int(m[1]): m[2].strip() for m in re.finditer(r"(?m)^\s*(\d+)[.)]\s*(.+)$", text)}
    return [got[i] if i in got and VI.search(got[i]) and not LEFT_ENGLISH.search(got[i]) and not C.FOREIGN.search(got[i]) and not C.bad_numbers(got[i], [s]) else "" for i, s in enumerate(lines, 1)]


def _source_number(b, src):
    if "n" in src:
        return src["n"]
    have = next((e for e in b.evidence if e["url"] == src["url"] and e["text"][:60] == src["text"][:60]), None)
    if have is None:
        have = {"n": len(b.evidence) + 1, "title": src["title"], "url": src["url"], "text": src["text"], "kind": "doc", "retrievers": src.get("retrievers", [])}
        b.evidence.append(have)
    return have["n"]


def answer(b: Board, bus: Bus):
    """Các câu trả lời đã gắn nguồn; chuỗi rỗng khi không câu nào trả lời được."""
    rows, leans = candidates(b)
    if not rows:
        return ""
    texts = [f"{src['title']}. {s}" for src, s in rows]
    scores = call(bus, "Advisor", "kb_rank", _in_context(_ask(b)), texts)
    if _ask(b) != b.query:      # câu trước chỉ để hiểu câu này; câu trả lời đúng cho riêng câu này không được bị câu trước kéo điểm xuống
        scores = [max(x, y) for x, y in zip(scores, call(bus, "Advisor", "kb_rank", _in_context(b.query), texts))]
    scores = [x * (1 if VI.search(s) else ENGLISH_WEIGHT) * (WIKI_WEIGHT if src.get("source") == "wikipedia_vi" else 1) for x, (src, s) in zip(scores, rows)]
    if max((x for x, (_, s) in zip(scores, rows) if VI.search(s)), default=0) >= ENOUGH_VI:      # đã có câu tiếng Việt trả lời đúng: khỏi dịch
        scores = [x if VI.search(s) else 0.0 for x, (_, s) in zip(scores, rows)]
        order = [i for i in shortlist(rows, scores) if VI.search(rows[i][1])]
    else:
        order = shortlist(rows, scores)
    before = f"Lượt trước người dùng hỏi: {b.history[-1]['q']}\n" if b.carry and b.history else ""
    ask = f"{before}CÂU HỎI: {b.query}"
    told = f"Đã trả lời: {C.CITE.sub('', ' '.join(b.said))}\nChỉ chọn câu bổ sung, không trùng ý đã trả lời.\n" if b.said else ""
    lines = "\n".join(f"{i}. {rows[k][1]}" for i, k in enumerate(order, 1))
    try:
        text = call(bus, "Advisor", "llm", f"{ask}\n\n{lines}\n\n{ask}\n{told}Các số được chọn:", PICK, 24)[0]
        picked = [order[i - 1] for i in dict.fromkeys(map(int, re.findall(r"\d+", text))) if 1 <= i <= len(order)][:MAX_PICK]
    except (RuntimeError, OSError):     # Ollama tắt: Event lỗi đã phát, lấy thẳng các câu xếp hạng cao nhất
        picked = [] if b.said else [k for k in sorted(order, key=lambda k: -scores[k])[:2] if scores[k] >= SURE]
        bus.emit("Advisor", "decision", "LLM không dùng được, lấy câu xếp hạng cao nhất", {"degraded": True})
    picked = [k for k in picked if scores[k] >= FLOOR or k in leans]
    picked = [k for k in picked if k not in leans or leans[k] in picked[:picked.index(k)]]
    foreign = [k for k in picked if not VI.search(rows[k][1])]
    in_vi = {}
    if foreign:
        try:
            in_vi = dict(zip(foreign, _translate(bus, [rows[k][1] for k in foreign])))
        except (RuntimeError, OSError):
            pass
    out = []
    for k in picked:
        src, s = rows[k]
        s = tidy(in_vi.get(k, "") if k in foreign else s)
        if s:
            out.append(f"{s.rstrip('.!')} [{_source_number(b, src)}].")
    bus.emit("Advisor", "decision", f"chọn {len(out)} câu trong {len(rows)} câu tìm được", {"candidates": len(rows), "shown": len(order), "picked": len(out)})
    return " ".join(out)
