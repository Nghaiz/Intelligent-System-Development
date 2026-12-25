"""Gắn trích dẫn theo độ khớp giữa câu và bằng chứng, thay cho việc bắt LLM viết lại cả đoạn vì quên ghi [n].

Độ khớp là phần từ nội dung của câu có mặt trong bằng chứng, số tính gấp đôi; bằng chứng tiếng Anh thì so bằng véc-tơ e5.
Ngưỡng lấy từ scripts/agent_attribution.py: đo trên bằng chứng của các kịch bản, không chọn tay.
"""
import re
from functools import lru_cache

from . import textcheck as C

MIN_LEX = 0.6
MIN_DENSE = 0.83
MIN_KEEP = 0.35                     # nguồn tiếng Việt khớp dưới mức này thì không chống đỡ câu, dù LLM đã dẫn
MAX_CITES = 2
SWITCH = 0.25                       # bằng chứng khác khớp hơn hẳn mức này thì LLM đã dẫn nhầm số
CITE_RUN = re.compile(r"(?:\s*\[\d+\])+")
WORD = re.compile(r"\d+(?:[.,]\d+)?|[^\W\d_]{2,}")
VI = re.compile(r"[ăâđêôơưạảấầậắặẹẻếềệịọỏốồộớờợụủứừựỳỹ]")
STOP = set("và là của có các cho với được không một những khi này đó để từ trong ở về đến tới thì cũng nên cần bạn tôi bị do vì như hoặc hay "
           "đã đang sẽ rất ra vào theo trên dưới bằng nếu mà lại còn thể phải việc người nhiều hơn mức qua sau trước giữa cả mỗi đều "
           "ngoài tuy nhiên đồng thời vậy gồm bao tăng giảm bác sĩ".split())


def words(text):
    return {w.replace(",", ".") for w in WORD.findall(text.lower())} - STOP


def lexical(sentence, text):
    """Phần từ nội dung của câu có trong bằng chứng, từ 0 đến 1."""
    ws = words(C.CITE.sub(" ", sentence))
    if not ws:
        return 0.0
    have = words(text)
    weight = {w: 2.0 if w[0].isdigit() else 1.0 for w in ws}
    return sum(v for w, v in weight.items() if w in have) / sum(weight.values())


@lru_cache(maxsize=256)
def _vec(text):
    from ..kb import store
    return store.encode_query(text)


def _dense(sentence, texts):
    q = _vec(sentence)
    return [float(q @ _vec(t[:500])) for t in texts]


def scores(sentence, evidence, dense=None):
    """Điểm khớp quy về thang chung: từ 1 trở lên là đủ căn cứ để dẫn."""
    out = [lexical(sentence, f'{e["title"]} {e["text"]}') / MIN_LEX for e in evidence]
    foreign = [i for i, e in enumerate(evidence) if not VI.search(e["text"])]
    if foreign and max(out, default=0) < 1:
        for i, d in zip(foreign, (dense or _dense)(C.CITE.sub(" ", sentence), [evidence[i]["text"] for i in foreign])):
            out[i] = max(out[i], 1.0 if d >= MIN_DENSE else 0.0)
    return out


def _prune(m, clause, evidence):
    """Một cụm [1][2][3]... chỉ giữ tối đa MAX_CITES nguồn khớp nhất với vế câu đứng trước nó."""
    ids = list(dict.fromkeys(int(x) for x in C.CITE.findall(m) if 1 <= int(x) <= len(evidence)))
    if not ids:
        return ""
    s = {i: lexical(clause, f'{evidence[i - 1]["title"]} {evidence[i - 1]["text"]}') for i in ids}
    best = max(range(1, len(evidence) + 1), key=lambda i: lexical(clause, f'{evidence[i - 1]["title"]} {evidence[i - 1]["text"]}'))
    top = sorted(ids, key=lambda i: -s[i])
    keep = [i for i in top[:MAX_CITES] if s[i] >= 0.6 * s[top[0]]]
    if best not in ids and lexical(clause, f'{evidence[best - 1]["title"]} {evidence[best - 1]["text"]}') >= max(MIN_LEX, s[top[0]] + SWITCH):
        keep = [best]
    if all(VI.search(evidence[i - 1]["text"]) for i in ids) and max(s[top[0]], *(lexical(clause, f'{evidence[i - 1]["title"]} {evidence[i - 1]["text"]}') for i in keep)) < MIN_KEEP:
        return ""
    return " " + "".join(f"[{i}]" for i in sorted(keep))


def bind(sentence, evidence, dense=None):
    """(câu đã có trích dẫn đúng, True) hoặc (câu, False) khi không bằng chứng nào đủ khớp để dẫn."""
    parts, last, out = list(CITE_RUN.finditer(sentence)), 0, []
    for m in parts:
        clause = sentence[last:m.start()]
        out += [clause, _prune(m[0], clause, evidence)]
        last = m.end()
    fixed = re.sub(r"\s+([.,;!?])", r"\1", "".join(out) + sentence[last:]).strip()
    if C.CITE.search(fixed):
        return fixed, True
    if not evidence:
        return fixed, False
    sc = scores(fixed, evidence, dense)
    best = max(range(len(sc)), key=sc.__getitem__)
    if sc[best] < 1:
        return fixed, False
    body, end = (fixed[:-1], fixed[-1]) if fixed[-1:] in ".!?" else (fixed, ".")
    return f"{body} [{best + 1}]{end}", True
