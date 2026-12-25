"""Bảng mẫu thật của bộ KKBox cho Chương 4: vài ngày trong tháng của một người ở lại và một người rời bỏ."""
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[3]
z = np.load(ROOT / "src/TieuLuan 01/data/seq/kkbox_seq.npz")
X, y = z["X"], z["y"]
active = X[:, :, 7].sum(1)
late = X[:, 20:, 7].sum(1)
loyal = int(np.flatnonzero((y == 0) & (active == 31))[0])
churn = int(np.flatnonzero((y == 1) & (active >= 12) & (active <= 18) & (late == 0))[0])
num = lambda v: f"{v:,.0f}".replace(",", "{.}")  # noqa: E731
rows = [r"\begin{tabular}{llrrrrrrrr}", r"\toprule",
        r"Người dùng & Ngày & <25\,\% & 25--50\,\% & 50--75\,\% & 75--98,5\,\% & Trọn bài & \makecell[r]{Bài\\khác nhau} & Số giây & Mở \\",
        r"\midrule"]
for name, i in (("Ở lại", loyal), ("Rời bỏ", churn)):
    for d in (0, 10, 30):
        r = X[i, d].astype(float)
        r[:7] = np.expm1(r[:7])                            # đặc trưng lưu ở thang log(1 + x)
        rows.append(f"{name if d == 0 else ''} & {d + 1:02d}/03 & " + " & ".join(num(v) for v in r) + r" \\")
    if name == "Ở lại":
        rows.append(r"\midrule")
rows += [r"\bottomrule", r"\end{tabular}"]
out = ROOT / "Report/TieuLuan Thi/generated/c4_sample_kkbox.tex"
out.write_text("\n".join(rows) + "\n", encoding="utf-8")
print(loyal, churn, X[churn, :, 7])
print(X[churn, 0])
