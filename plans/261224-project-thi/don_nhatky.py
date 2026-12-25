"""Xóa các dòng nhật ký do phiên dựng này tạo ra (từ 22:00 ngày 24/12/2026), rồi ghi lại ba ca mẫu và 14 hồ sơ NHANES thật để trang Nhật ký có dữ liệu đúng nghĩa."""
import shutil, sqlite3, sys
sys.path[:0]=[".","scripts"]
SINCE="2026-12-24T22:00"
shutil.copy2("data/dianexus.db","D:/DevCache/tmp/dianexus_truoc_don.db")
c=sqlite3.connect("data/dianexus.db",timeout=20)
for t,col in (("messages","created_at"),("agent_events","created_at"),("predictions","created_at"),("screenings","created_at"),("sessions","created_at"),("cases","created_at"),("audit","ts")):
    n=c.execute(f"delete from {t} where {col}>=?",(SINCE,)).rowcount; left=c.execute(f"select count(*) from {t}").fetchone()[0]; print(t,"xóa",n,"còn",left)
c.commit(); c.close()
from bench_nhanes import cohort, profile
from dnx.agents.analyze import analyze
from dnx.agents.demo import CASES
d,_=cohort(1500); rows=[r for _,r in d.iterrows()]
P=[profile(r) for r in rows]
def pick(f,k): return [p for p in P if f(p)][:k]
want=pick(lambda p:(p.get("creatinine") or 0)>=1.5 and "metformin" in (p.get("meds") or []),2)+pick(lambda p:(p.get("hba1c") or 0)>=9,2)+pick(lambda p:5.7<=(p.get("hba1c") or 0)<6.5,3)+pick(lambda p:(p.get("hba1c") or 9)<5.7 and (p.get("bmi") or 0)<25,2)+pick(lambda p:"insulin" in (p.get("meds") or []),2)+pick(lambda p:p.get("hypertension") and 6.5<=(p.get("hba1c") or 0)<8,3)
seen=[]
for p in want:
    if p not in seen: seen.append(p)
for i,p in enumerate(seen,1):
    r=analyze({**p,"case_name":f"Hồ sơ NHANES {i:02d}"}); print(p.get("age"),p.get("sex"),p.get("hba1c"),p.get("egfr"),p.get("meds"),"->",r["diagnosis"]["label"],r.get("requires_human_review"))
for x in CASES: analyze(x["profile"])
