"""Trả dấu cho câu gõ không dấu bằng bigram đếm từ kho tài liệu, để luật, trích hồ sơ và tìm kiếm đọc được như câu có dấu."""
import gzip
import json
import math
import re
from collections import Counter, defaultdict
from functools import lru_cache

from ..common import DATA
from ..rules import norm_text, strip_accents

CACHE, CHUNKS = DATA / "kb" / "accent_bigrams.json.gz", DATA / "kb" / "chunks.jsonl"
WORD = re.compile(r"[^\W\d_]+")
VI = re.compile(r"[ăâđêôơưáàảãạắằẳẵặấầẩẫậéèẻẽẹếềểễệíìỉĩịóòỏõọốồổỗộớờởỡợúùủũụứừửữựýỳỷỹỵ]")
MIN_WORDS, MIN_COUNT, MAX_FORMS, SMOOTH = 3, 3, 12, 0.4
# Kho tài liệu viết theo văn bản y khoa, thiếu cách nói của người hỏi: các cụm này được tính thêm
SPOKEN = ("tôi bị tiểu đường", "em bị tiểu đường", "mẹ tôi bị tiểu đường", "bố tôi bị tiểu đường", "có nguy cơ bị tiểu đường không", "tôi có sao không", "có được không ạ",
          "ăn được không", "tôi nữ tuổi", "tôi nam tuổi", "em nữ tuổi", "tuổi cao nặng", "cho tôi hỏi", "giờ em có", "phải làm sao", "bao nhiêu tiền", "đường huyết của tôi", "đường đói", "đường huyết đói", "đường lúc đói",
          "sinh xong chưa đi xét nghiệm lại", "hồi bầu bé", "đang lơ mơ", "vã mồ hôi", "run tay", "có cần uống thuốc không", "thì sao", "nên ăn gì", "tôi hay ăn", "chồng tôi", "vợ tôi",
          "giá bao nhiêu", "đang uống metformin", "đang tiêm insulin", "chảy mủ", "ăn phở", "ăn bún", "ăn xôi", "ăn cơm", "nguy cơ thế nào", "như thế nào", "mấy viên", "bỏ thuốc được không")
SPOKEN_WEIGHT = 400
# Chữ đứng cạnh con số không có cụm để dựa vào nên chữa riêng
NEAR_NUMBER = ((re.compile(r"\bnăm (?=\d+ (?:tuổi|t\b))"), "nam "), (re.compile(r"\bn[aă]ng (?=\d+\s*(?:kg|ký|kí|cân))"), "nặng "))


def _build():
    one, two = Counter(), Counter()
    with open(CHUNKS, encoding="utf-8") as f:
        for line in f:
            t = norm_text(json.loads(line)["text"])
            if not VI.search(t):
                continue
            for run in re.split(r"[^\w\s]|\d", t):
                w = WORD.findall(run)
                one.update(w)
                two.update(zip(w, w[1:]))
    out = {"one": {k: v for k, v in one.items() if v >= MIN_COUNT}, "two": {" ".join(k): v for k, v in two.items() if v >= MIN_COUNT}}
    with gzip.open(CACHE, "wt", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False)
    return out


@lru_cache(maxsize=1)
def _model():
    if CACHE.exists():
        with gzip.open(CACHE, "rt", encoding="utf-8") as f:
            raw = json.load(f)
    else:
        raw = _build()
    one, two = Counter(raw["one"]), Counter(raw["two"])
    for phrase in SPOKEN:
        w = phrase.split()
        one.update({x: SPOKEN_WEIGHT for x in w})
        two.update({f"{a} {b}": SPOKEN_WEIGHT for a, b in zip(w, w[1:])})
    forms = defaultdict(list)
    for w in one:
        forms[strip_accents(w)].append(w)
    return one, two, {k: sorted(v, key=lambda x: -one[x])[:MAX_FORMS] for k, v in forms.items()}, sum(one.values())


def is_plain(text):
    """Câu tiếng Việt gõ không dấu: đủ dài mà không có chữ nào mang dấu."""
    t = norm_text(text)
    return not VI.search(t) and len(WORD.findall(t)) >= MIN_WORDS


def restore(text):
    """Câu đã có dấu thì giữ nguyên; câu không dấu thì chọn chuỗi chữ có xác suất bigram cao nhất."""
    if not is_plain(text):
        return text
    one, two, forms, total = _model()
    pieces = re.split(r"([^\W\d_]+)", norm_text(text))
    prev, back = {"": 0.0}, []
    for i, tok in enumerate(pieces):
        if i % 2 == 0:
            continue
        joined = not pieces[i - 1].strip() if i > 1 else True      # dấu câu hoặc số đứng giữa thì hai chữ không còn là một cụm
        cur, step = {}, {}
        for w in forms.get(tok, [tok]):
            uni = math.log((one[w] + 1) / total)
            best = max(prev, key=lambda p: prev[p] + _link(p, w, joined, one, two, uni))
            cur[w], step[w] = prev[best] + _link(best, w, joined, one, two, uni), best
        prev = cur
        back.append(step)
    out, w = [], max(prev, key=prev.get)
    for step in reversed(back):
        out.append(w)
        w = step[w]
    words = iter(reversed(out))
    done = "".join(next(words) if i % 2 else p for i, p in enumerate(pieces))
    for pat, instead in NEAR_NUMBER:
        done = pat.sub(instead, done)
    return done


def _link(a, b, joined, one, two, uni):
    seen = two.get(f"{a} {b}", 0) if joined and a else 0
    return math.log((1 - SMOOTH) * seen / one[a] + SMOOTH * math.exp(uni)) if seen else math.log(SMOOTH) + uni
