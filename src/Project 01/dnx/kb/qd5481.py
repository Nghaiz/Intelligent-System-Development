"""Đọc văn bản QĐ 5481/QĐ-BYT (PDF 77 trang): sửa chữ mất dấu do phông, trả từng trang kèm số trang in trên văn bản."""
import re

from ..common import DATA
from .text import nfc

PDF = DATA / "clinical" / "qd5481.pdf"
DOC_ID = "bo_y_te:qd5481"
TITLE = "Hướng dẫn chẩn đoán và điều trị đái tháo đường típ 2 (QĐ 5481/QĐ-BYT, 2020)"
SOURCE = "QĐ 5481/QĐ-BYT ngày 30/12/2020, Bộ Y tế"
# Trang công khai có đăng văn bản; cơ quan ban hành là Bộ Y tế
URL = "https://hoatieu.vn/phap-luat/quyet-dinh-5481-qd-byt-huong-dan-chan-doan-va-dieu-tri-dai-thao-duong-tip-2-205232"
PAGE_OFFSET = 2        # trang PDF = trang in + 2
FIGURE2_PAGE = 23      # Hình 2 là ảnh, không có lớp chữ
# Phông nhúng trong PDF không ánh xạ được vài chữ (ỡ, ộ, ồ, ĂN...) nên lớp chữ bị khuyết; khôi phục theo từ
FIXES = [(r"\b(dư|ngư) ng\b", r"\1@ng"), (r"dư@ng", "dưỡng"), (r"ngư@ng", "ngưỡng"),
         (r"(?<![\w(])m(?=\s{2}|\s*[,.]|\s*\n)", "mỡ"), (r"\bm (?=tạng|dưới da|động vật|cá,)", "mỡ "), (r"\bT NG\b", "TĂNG"),
         (r"\bN I TRÖ\b", "NỘI TRÚ"), (r"PHÕNG", "PHÒNG"), (r"\bTHU C\b", "THUỘC"), (r"\bđ ng (?=trương)", "đồng "), (r"\bđ ng (?=đường huyết)", "đồng "),
         (r"\bb ng (?=thuốc|chế độ)", "bằng "), (r"\bd ng (?=glucocorticoid|các)", "dùng ")]
# Nội dung chữ của Hình 2, chép từ ảnh trang 21 của văn bản
FIGURE2 = """Hình 2: Lược đồ lựa chọn thuốc và phương pháp điều trị ĐTĐ típ 2.
Điều trị đầu tay bằng metformin và thay đổi lối sống toàn diện (bao gồm kiểm soát cân nặng và hoạt động thể chất).
Người bệnh có nguy cơ cao hoặc đã có bệnh tim mạch do xơ vữa, bệnh thận mạn hay suy tim: cân nhắc độc lập với HbA1c ban đầu hay mục tiêu HbA1c được cá thể hóa.
Bệnh tim mạch do xơ vữa chiếm ưu thế: ưu tiên GLP-1 RA với lợi ích trên tim mạch đã được chứng minh hoặc SGLT2i với lợi ích trên tim mạch đã được chứng minh nếu eGFR phù hợp.
Suy tim hay bệnh thận mạn chiếm ưu thế: ưu tiên SGLT2i với bằng chứng giảm tiến triển suy tim và/hoặc bệnh thận mạn nếu eGFR phù hợp, hoặc bổ sung GLP-1 RA nếu không dung nạp hoặc chống chỉ định SGLT2i, hoặc eGFR không phù hợp.
Tránh TZD khi có suy tim. DPP-4i (trừ saxagliptin) khi có suy tim, nếu không đang dùng GLP-1 RA.
Nếu HbA1c cao hơn mục tiêu và cần giảm thiểu nguy cơ hạ đường huyết: DPP-4i, GLP-1 RA, SGLT2i hoặc TZD.
Cần hạn chế tăng cân hoặc ưu tiên giảm cân: GLP-1 RA hiệu quả giảm cân tốt hoặc SGLT2i.
Chi phí là vấn đề chính: SU hoặc TZD, sau đó insulin có chi phí thấp nhất.
Đánh giá lại và điều chỉnh phương án điều trị định kỳ 3-6 tháng."""


def clean(text):
    text = nfc(text).replace("\u200e", "").replace("\xa0", " ")
    text = re.sub(r"[ \t]+\n", "\n", text)
    for pat, rep in FIXES:
        text = re.sub(pat, rep, text)
    return text


def pages():
    """[(trang PDF, trang in, văn bản đã sửa)]."""
    import pymupdf
    out = []
    with pymupdf.open(PDF) as d:
        for i, p in enumerate(d, 1):
            t = FIGURE2 if i == FIGURE2_PAGE else clean(p.get_text())
            out.append((i, i - PAGE_OFFSET, t))
    return out


def squash(s):
    """Bỏ khác biệt khoảng trắng và dấu gạch để đối chiếu câu trích với văn bản."""
    return re.sub(r"\s+", " ", nfc(s)).replace("–", "-").strip().lower()
