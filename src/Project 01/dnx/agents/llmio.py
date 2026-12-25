"""Lời gọi LLM của tác tử. Giữ khóa GPU quanh mỗi lần gọi, hoặc quanh cả lượt đánh giá qua held()."""
import threading
from contextlib import contextmanager

from ..common import LLM_NAME
from ..llm import LLM, gpu_session

_tls = threading.local()


@contextmanager
def held():
    """Giữ một phiên LLM suốt khối lệnh để nhiều lần ask() không phải chờ khóa lại; gọi lồng nhau thì không khóa thêm."""
    if getattr(_tls, "held", False):
        yield
        return
    with gpu_session(LLM_NAME):
        _tls.held = True
        try:
            yield
        finally:
            _tls.held = False


def ask(user, system=None, max_new_tokens=256, on_text=None, temperature=0.0):
    """Trả (văn bản, usage). Là điểm duy nhất gọi LLM nên kiểm thử chỉ cần thay hàm này.

    on_text nhận toàn bộ chữ đã sinh sau mỗi mảnh, để Advisor kiểm và phát từng câu khi câu vừa trọn."""
    llm = LLM(LLM_NAME)
    with held():
        if on_text is None:
            text = llm.chat(user, system=system, max_new_tokens=max_new_tokens, temperature=temperature)
        else:
            text = ""
            for piece in llm.stream(user, system=system, max_new_tokens=max_new_tokens, temperature=temperature):
                text += piece
                on_text(text)
            text = text.strip()
    return text, llm.last_usage
