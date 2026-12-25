"""Kiểm lời văn một chương:  python kiemvan.py 2   (không tham số: mọi chương)
LỖI: từ bị cấm trong hợp đồng, sai dạng Examination. NHẮC: từ sáo, cần cân nhắc."""
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
T = Path(__file__).resolve().parents[2] / "Report" / "TieuLuan Thi"
CAM = [r"vấn đáp", r"buổi thi", r"notebook", r"\bsrc/", r"\boutputs/", r"\.json\b", r"\w\.py\b", r"localhost", r"127\.0\.0\.1",
       r"\bRTX\b", r"Ryzen", r"\bVRAM\b", r"\d+ luồng", r"\bWindows\b", r"GB RAM", r"RAM \d", r"máy (thực nghiệm|cá nhân)",
       r"kho (mã|lưu trữ)", r"Tiểu luận (0\d|Final|Thi)", r"\bTL0\d", r"DiaNexus", r"Project 01", r"\bAgent 0\d", r"Assignment",
       r"—", r"(?<!-)---(?!-)", r"[a-zà-ỹ)}] -- [a-zà-ỹ](?!ode|ycle)", r"hướng phát triển", r"addcontentsline", r"\\examq", r"phanthi"]
SAO = [r"vượt trội", r"hoàn hảo", r"đột phá", r"mạnh mẽ", r"then chốt", r"minh chứng", r"tuyệt đối", r"không chỉ[^.]{0,60}mà còn",
       r"đáng chú ý", r"toàn diện", r"triệt để", r"cốt lõi", r"sâu sắc", r"Điều này cho thấy", r"Nhìn chung", r"Tóm lại"]
CAUHOI = {2: [*range(1, 11), 39, 40, 42], 3: [11, 12, 13, 14], 4: [15, 16, 17, 18, 41], 5: [*range(19, 31), 37],
          6: [31, 32, 33, 34, 35, 36, 38]}


def sach(s):
    s = re.sub(r"(?<!\\)%.*", "", s)
    s = re.sub(r"\\(maNguon|maDai|ref|label|cite|SL|hinhpdf|hinhtikz|bang|anhUI|input|includegraphics)(\[[^\]]*\])?\{[^}]*\}", " ", s)
    return s


def quet(p, ten):
    loi = nhac = 0
    for i, dong in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
        d = sach(dong)
        if p.parent.name == 'tikz':
            d = re.sub(r'--', ' ', d)
        if re.fullmatch(r"\s*%?.*---+.*", dong) and dong.lstrip().startswith("%"):
            continue
        for rx in CAM:
            m = re.search(rx, d, re.I)
            if m:
                loi += 1
                print(f"LỖI  {ten}:{i}: '{m.group(0)}' ... {d.strip()[:90]}")
        for rx in SAO:
            m = re.search(rx, d, re.I)
            if m:
                nhac += 1
                print(f"NHẮC {ten}:{i}: '{m.group(0)}'")
    return loi, nhac


tong = [0, 0]
ds = [int(a) for a in sys.argv[1:]] or range(1, 10)
for n in ds:
    files = [T / "chapters" / f"{k}{n}.tex" for k in ("ch", "ex")]
    files = [f for f in files if f.exists()]
    text = "\n".join(f.read_text(encoding="utf-8") for f in files)
    phu = {T / "tikz" / f"{x}.tex" for x in re.findall(r"\\(?:hinhtikz|hinh)\{([^}]+)\}", text)}
    phu |= {T / "generated" / f"{x}{y}.tex" for x in re.findall(r"\\bang\{([^}]+)\}", text) for y in ("", "_note")}
    phu |= {T / f"{x}.tex" for x in re.findall(r"\\input\{(generated/[^}]+)\}", text)}
    for f in files + sorted(p for p in phu if p.exists()):
        a, b = quet(f, f.relative_to(T).as_posix())
        tong[0] += a
        tong[1] += b
    co = [int(x) for x in re.findall(r"\\cauhoi\{(\d+)\}", text)]
    if n in CAUHOI and co != CAUHOI[n]:
        tong[0] += 1
        print(f"LỖI  ch{n}: thứ tự câu hỏi {co}, cần {CAUHOI[n]}")
    if len(co) != len(re.findall(r"\\begin\{traloi\}", text)):
        tong[0] += 1
        print(f"LỖI  ch{n}: số \\cauhoi khác số traloi")
print(f"{tong[0]} lỗi, {tong[1]} chỗ nhắc")
sys.exit(1 if tong[0] else 0)
