"""Tìm cụm từ 9 chữ liên tiếp trùng với bài của hai bạn. Dùng: kiemtrung.py <pdf báo cáo>."""
import re
import subprocess
import sys
import unicodedata
from pathlib import Path

GOC = Path(__file__).resolve().parents[2]
N = 9


def doc(p: Path) -> str:
    if p.suffix == '.pdf':
        return subprocess.run(['pdftotext', '-enc', 'UTF-8', str(p), '-'], capture_output=True).stdout.decode('utf8', 'replace')
    return p.read_text('utf8', errors='replace')


def tu(s: str) -> list[str]:
    # văn bản trích từ PDF hay dính chữ sau dấu phụ, nên bỏ dấu và so theo chữ cái liền
    s = unicodedata.normalize('NFD', s.lower().replace('đ', 'd'))
    s = re.sub(r'[\u0300-\u036f]', '', s)
    return re.findall(r'[a-z0-9]+', s)


def main() -> int:
    bai = tu(doc(Path(sys.argv[1])))
    hoi = ''.join(tu((GOC / 'Report/TieuLuan Thi/preamble/questions.tex').read_text('utf8')))
    for ten in ('tieuluanThi_CT_02_tupv.txt', 'tieuluanThi_CT_03_khoipv.447.txt'):
        mau = ''.join(tu(doc(GOC / 'tmp/tieuluan' / ten)))
        doan, i = [], 0
        while i + N <= len(bai):
            g = ''.join(bai[i:i + N])
            if len(g) >= 24 and g in mau and g not in hoi:
                j = i + N
                while j < len(bai) and ''.join(bai[i:j + 1]) in mau:
                    j += 1
                doan.append(' '.join(bai[i:j])); i = j
            else:
                i += 1
        doan.sort(key=lambda x: -len(x.split()))
        print(f'== {ten}: {len(doan)} đoạn, {sum(len(d.split()) for d in doan)} từ / {len(bai)}')
        for d in doan[:40]:
            print(f'  {len(d.split()):3d}  {d[:200]}')
    return 0


if __name__ == '__main__':
    sys.exit(main())
