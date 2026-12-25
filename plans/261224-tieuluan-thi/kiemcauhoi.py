"""Kiểm phần Examination.

1. Nguyên văn 42 câu hỏi trong báo cáo so với đề gốc (PDF).
2. Mỗi câu nằm đúng chương, đúng thứ tự như bài mẫu tupv, có đúng một khung hỏi và một khung trả lời.
3. Độ dài câu trả lời so với bài mẫu và số ý nhãn đậm.
"""
import re
import subprocess
import sys
from pathlib import Path

GOC = Path(__file__).resolve().parents[2]
T = GOC / 'Report' / 'TieuLuan Thi'
THU_TU = {2: [*range(1, 11), 39, 40, 42], 3: [11, 12, 13, 14], 4: [15, 16, 17, 18, 41],
          5: [*range(19, 31), 37], 6: [31, 32, 33, 34, 35, 36, 38]}


def chuan(s: str) -> str:
    s = re.sub(r'\\(textbf|textit|emph|texttt|text)\{', '', s)
    s = re.sub(r'\\[a-zA-Z]+', ' ', s)
    return re.sub(r'[^a-z0-9]+', '', s.lower())


def chu_pdf(p: Path) -> str:
    return subprocess.run(['pdftotext', '-enc', 'UTF-8', str(p), '-'], capture_output=True).stdout.decode('utf8', 'replace')


def de_goc() -> str:
    """Toàn văn đề, bỏ số trang và dòng đầu trang chen giữa câu."""
    t = chu_pdf(GOC / 'tmp/tieuluan/examination_50_questions_v2.pdf')
    t = re.sub(r'(?m)^\s*(\d{1,2}|Intelligent System Development.*|.*Oral Examination.*)\s*$', ' ', t)
    return chuan(t)


def cau_bao_cao() -> dict[int, str]:
    s = (T / 'preamble/questions.tex').read_text('utf8')
    out = {}
    for m in re.finditer(r'examtext@(\d+)\\endcsname\s*\{', s):
        i, sau = m.end(), 1
        j = i
        while sau:
            sau += {'{': 1, '}': -1}.get(s[j], 0); j += 1
        out[int(m[1])] = s[i:j - 1]
    return out


def tu_mau() -> dict[int, int]:
    t = (GOC / 'tmp/tieuluan/tieuluanThi_CT_02_tupv.txt').read_text('utf8')
    t = re.sub(r'(?m)^(#### PDFPAGE.*|Nhóm lớp:.*|Tiểu Luận:.*|\d{1,3})\s*$', '', t)
    out = {}
    for m in re.finditer(r'(?ms)^Question (\d+)\s*$(.*?)(?=^Question \d+\s*$|^Chương \d+\s*$|\Z)', t):
        than = re.split(r'Trả\s*lời:', m[2], maxsplit=1)
        if len(than) == 2:
            out[int(m[1])] = len(than[1].split())
    return out


def main() -> int:
    loi = 0
    goc, bc, mau = de_goc(), cau_bao_cao(), tu_mau()
    if len(goc) < 5000 or len(bc) < 42:
        print(f'KHÔNG đọc đủ: đề {len(goc)} ký tự, báo cáo {len(bc)} câu'); return 2
    for n in range(1, 43):
        if chuan(bc[n]) not in goc or str(n) + chuan(bc[n]) not in goc:
            loi += 1
            print(f'LỆCH câu {n}: {" ".join(bc[n].split())[:230]}')
    print('nguyên văn: đã so 42 câu')
    chi = [int(x) for x in sys.argv[1:]] or list(THU_TU)
    for ch in chi:
        p = T / f'chapters/ex{ch}.tex'
        if not p.exists():
            print(f'ch{ch}: chưa có'); continue
        s = re.sub(r'(?m)(?<!\\)%.*$', '', p.read_text('utf8'))
        thay = [int(x) for x in re.findall(r'\\cauhoi\{(\d+)\}', s)]
        if thay != THU_TU[ch]:
            loi += 1; print(f'ch{ch}: thứ tự {thay} khác mẫu {THU_TU[ch]}')
        khoi = re.split(r'\\cauhoi\{(\d+)\}', s)
        if not re.fullmatch(r'\s*(\\needspace\{[^{}]*\}\s*)?\\section\{Examination\}(\\label\{[^}]*\})?\s*', khoi[0]):
            loi += 1; print(f'ch{ch}: có chữ thừa trước câu đầu: {khoi[0].strip()[:90]}')
        for i in range(1, len(khoi), 2):
            n, th = int(khoi[i]), khoi[i + 1]
            th = re.sub(r'\\needspace\{[^{}]*\}', '', th)   # lệnh giữ trang, không phải chữ
            if len(re.findall(r'\\begin\{traloi\}', th)) != 1 or th.split(r'\end{traloi}')[-1].strip():
                loi += 1; print(f'ch{ch} câu {n}: khung trả lời không đúng một khung, hoặc có chữ ngoài khung')
            tu = len(re.sub(r'\\[a-zA-Z]+(\[[^\]]*\])?|[{}$&\\]', ' ', th).split())
            dam = len(re.findall(r'\\textbf\{', th)); y = len(re.findall(r'\\item\b', th))
            m = mau.get(n, 0)
            ghi = '' if 0.75 * m <= tu <= 1.8 * m and y >= 2 else '   <- xem lại'
            print(f'ch{ch} câu {n:2d}: {tu:4d} từ (mẫu {m:4d}) · {y:2d} ý · {dam:2d} nhãn đậm{ghi}')
    print(f'{loi} lỗi')
    return 1 if loi else 0


if __name__ == '__main__':
    sys.exit(main())
