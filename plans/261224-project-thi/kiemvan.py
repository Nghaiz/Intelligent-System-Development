"""Kiểm lời văn báo cáo Project Thi: từ cấm (LỖI), từ sáo (NHẮC), câu lặp giữa các tệp."""
import re
import sys
from pathlib import Path

sys.stdout.reconfigure(encoding="utf-8")
T = Path(__file__).resolve().parents[2] / "Report" / "Project Thi"
CAM = [r"vấn đáp", r"buổi thi", r"notebook", r"\bsrc/", r"\boutputs/", r"\w\.py\b", r"localhost", r"127\.0\.0\.1", r"\bRTX\b", r"Ryzen", r"\bVRAM\b",
       r"\bWindows\b", r"GB RAM", r"\bGPU\b", r"\bCPU\b", r"máy (thực nghiệm|cá nhân|tính của)", r"kho (mã|lưu trữ)", r"Tiểu luận", r"\bTL0\d", r"Project 01", r"Assignment",
       r"tupv|khoipv|DiaAgent", r"—", r"(?<!-)---(?!-)", r"[a-zà-ỹ)}] -- [a-zà-ỹ]", r"thầy|giảng viên"]
SAO = [r"vượt trội", r"hoàn hảo", r"đột phá", r"mạnh mẽ", r"then chốt", r"mấu chốt", r"minh chứng", r"tuyệt đối", r"không chỉ[^.]{0,60}mà còn", r"đáng chú ý", r"toàn diện",
       r"triệt để", r"cốt lõi", r"sâu sắc", r"Điều này cho thấy", r"Nhìn chung", r"Tóm lại", r"đóng vai trò", r"đáng kể", r"bức tranh", r"liền mạch", r"tối ưu hóa", r"không phải[^.]{0,50}mà là", r"tận dụng"]


def sach(s):
    s = re.sub(r"(?<!\\)%.*", "", s)
    return re.sub(r"\\(maNguon|ref|label|cite|SL|hinhpdf|hinhtikz|bang|input)\{[^}]*\}", " ", s)


loi = nhac = 0
cau = {}
files = sorted((T / "chapters").glob("*.tex")) + sorted((T / "tikz").glob("*.tex")) + sorted((T / "generated").glob("p*.tex"))
used = "\n".join(p.read_text(encoding="utf-8") for p in (T / "chapters").glob("*.tex"))
for p in files:
    if p.parent.name == "tikz" and "{" + p.stem + "}" not in used:
        continue
    for i, d in enumerate(p.read_text(encoding="utf-8").splitlines(), 1):
        d = sach(d)
        if p.parent.name == "tikz":
            d = re.sub(r"\((?:cpu|gpu)[.\w]*\)", " ", d.replace("--", " "))
        for rx in CAM:
            for m in re.finditer(rx, d, re.I):
                loi += 1
                print(f"LỖI  {p.name}:{i}: '{m.group(0)}' ... {d.strip()[max(0, m.start() - 40):m.start() + 60]}")
        for rx in SAO:
            m = re.search(rx, d, re.I)
            if m:
                nhac += 1
                print(f"NHẮC {p.name}:{i}: '{m.group(0)}'")
        if p.parent.name == "chapters":
            for s in re.split(r"(?<=[.!?])\s+", d):
                s = re.sub(r"\W+", " ", s.lower()).strip()
                if len(s) > 60:
                    cau.setdefault(s, []).append(f"{p.name}:{i}")
for s, w in cau.items():
    if len(w) > 1:
        nhac += 1
        print("LẶP ", w, s[:80])
co = [int(x) for x in re.findall(r"\\cauhoi\{(\d+)\}", used)]
if co != list(range(43, 52)):
    loi += 1
    print("LỖI  câu hỏi", co)
print(f"{loi} lỗi, {nhac} chỗ nhắc")
