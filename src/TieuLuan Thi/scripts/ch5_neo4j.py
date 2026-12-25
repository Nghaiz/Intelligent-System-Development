"""Nạp đồ thị tri thức y tế vào Neo4j và chạy thật các truy vấn Cypher của câu 21, 22, 23, 24, 28.

    python ch5_neo4j.py        (mật khẩu ở .env; tự tạo hoặc khởi động container tlthi-neo4j, cổng bolt 7688)

Mỗi truy vấn chỉ nằm ở CYPHER: vừa chạy, vừa ghi ra generated/c5_cy_<tên>.cypher để báo cáo in đúng bản đã chạy.
Bệnh nhân BN01 là hồ sơ giả định. Kết quả: outputs/metrics/ch5_neo4j.json.
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

from neo4j import GraphDatabase

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]
GEN = SRC.parent / "Report" / "TieuLuan Thi" / "generated"
OUT = HERE.parent / "outputs" / "metrics" / "ch5_neo4j.json"
sys.path.insert(0, str(SRC / "TieuLuan 02"))
from tl2.kg_health import build_health_kg  # noqa: E402



def _password():
    if "TLTHI_NEO4J_PW" in os.environ:
        return os.environ["TLTHI_NEO4J_PW"]
    for line in (HERE.parent / ".env").read_text(encoding="utf-8").splitlines():
        if line.startswith("TLTHI_NEO4J_PW="):
            return line.split("=", 1)[1].strip()
    raise SystemExit("thiếu TLTHI_NEO4J_PW trong biến môi trường hoặc .env")


NAME, PW = "tlthi-neo4j", _password()
CYPHER = {
    "create": """MERGE (p:Patient {id: 'BN01'})
  SET p.name = 'Nguyễn Văn A', p.age = 52, p.bmi = 26.5
MERGE (d:Disease {id: 'DTD_Tip2'})
  SET d.name = 'Đái tháo đường típ 2', d.icd10 = 'E11'
MERGE (p)-[r:MAC_BENH]->(d)
  SET r.date = date('2026-10-20'), r.guideline = 'QĐ 5481/QĐ-BYT'""",
    "read": """MATCH (p:Patient {id: 'BN01'})-[r:MAC_BENH]->(d:Disease)
RETURN p.name AS ho_ten, p.age AS tuoi, d.name AS benh,
       d.icd10 AS ma_icd, toString(r.date) AS ngay""",
    "profile": """MATCH (p:Patient {id: 'BN01'})
MATCH (h:Biomarker {id: 'HbA1c_Cao'}), (g:Biomarker {id: 'Glucose_Doi_Cao'})
MATCH (b:RiskFactor {id: 'Beo_Phi'}), (m:Drug {id: 'Metformin'})
MATCH (c:RiskSubstance {id: 'Ruou_Bia'})
MERGE (s:Symptom {id: 'Khat_Nhieu'}) SET s.name = 'Khát nhiều, tiểu nhiều'
MERGE (p)-[:CO_CHI_SO {value: 7.3, date: date('2026-10-20')}]->(h)
MERGE (p)-[:CO_CHI_SO {value: 138, date: date('2026-10-20')}]->(g)
MERGE (p)-[:CO_YEU_TO]->(b)
MERGE (p)-[:CO_TRIEU_CHUNG]->(s)
MERGE (p)-[:DANG_DUNG]->(m)
MERGE (p)-[:SU_DUNG]->(c)""",
    "design": """MATCH (p:Patient {id: 'BN01'})-[x:CO_CHI_SO]->(b:Biomarker)
      -[:TIEU_CHUAN_CHAN_DOAN]->(d:Disease)
WHERE x.value >= b.threshold
MATCH (d)-[k:KHUYEN_NGHI_AN|KHUYEN_NGHI_LOI_SONG]->(r)
RETURN d.name AS benh, collect(DISTINCT b.name) AS chi_so_vuot,
       collect(DISTINCT r.name) AS khuyen_nghi""",
    "warn": """MATCH (p:Patient {id: 'BN01'})-[:DANG_DUNG]->(t:Drug)
      -[c:CHONG_CHI_DINH_KHI|TANG_NGUY_CO]->(n:Condition)
OPTIONAL MATCH (p)-[:SU_DUNG]->(x:RiskSubstance)-[:TANG_NGUY_CO]->(n)
RETURN t.name AS thuoc, type(c) AS canh_bao, n.name AS khi,
       c.rule AS quy_tac, x.name AS trung_voi
ORDER BY canh_bao, khi""",
    "alt": """MATCH (p:Patient {id: 'BN01'})-[:MAC_BENH]->(:Disease)
      <-[:DIEU_TRI]-(t:Drug)
WHERE NOT EXISTS {
  (t)-[:TUONG_TAC_NGUY_HIEM]->(:RiskSubstance)<-[:SU_DUNG]-(p) }
RETURN t.name AS thuoc ORDER BY thuoc""",
    "ground": """MATCH (a:Entity)-[r:TUONG_TAC_NGUY_HIEM|TANG_NGUY_CO]->(b:Entity)
WHERE a.id IN $ids
RETURN a.name AS chu_the, type(r) AS quan_he, b.name AS doi_tuong,
       r.effect AS hau_qua, r.source AS nguon
ORDER BY quan_he DESC, chu_the, doi_tuong""",
}


def container():
    have = subprocess.run(["docker", "ps", "-a", "--format", "{{.Names}}"], capture_output=True, text=True).stdout.split()
    if NAME in have:
        subprocess.run(["docker", "start", NAME], check=True, stdout=subprocess.DEVNULL)
        return
    subprocess.run(["docker", "run", "-d", "--name", NAME, "-p", "127.0.0.1:7688:7687", "-p", "127.0.0.1:7475:7474",
                    "-v", "tlthi-neo4j-data:/data", "-e", "NEO4J_AUTH", "-e", "NEO4J_server_memory_heap_initial__size=256m",
                    "-e", "NEO4J_server_memory_heap_max__size=512m", "-e", "NEO4J_server_memory_pagecache_size=128m",
                    "neo4j:5.26-community"], check=True, env={**os.environ, "NEO4J_AUTH": f"neo4j/{PW}"},
                   stdout=subprocess.DEVNULL)


def connect():
    d = GraphDatabase.driver("bolt://127.0.0.1:7688", auth=("neo4j", PW))
    for _ in range(60):
        try:
            d.verify_connectivity()
            return d
        except Exception:                      # noqa: BLE001  máy chủ đang khởi động
            time.sleep(2)
    raise SystemExit("Neo4j không khởi động được")


def load(s, kg):
    """Mỗi thực thể mang nhãn Entity cùng mọi lớp cha (Metformin: Entity, MedicalEntity, Drug, Biguanide)."""
    s.run("CREATE CONSTRAINT entity_id IF NOT EXISTS FOR (n:Entity) REQUIRE n.id IS UNIQUE").consume()
    for i, d in kg.G.nodes(data=True):
        labels, c = [], d["type"]
        while c and c != "Thing":
            labels.append(c)
            c = kg.onto.classes[c]
        props = {k: v for k, v in d.items() if k not in ("type", "label") and v is not None}
        s.run(f"MERGE (n:{labels[0]} {{id: $id}}) SET n:Entity:{':'.join(labels)}, n += $p, n.name = $name",
              id=i, p=props, name=d["label"]).consume()
    for u, p, v, d in kg.facts():
        props = {k: x for k, x in d.items() if k != "relation" and x is not None}
        s.run(f"MATCH (a:Entity {{id: $u}}), (b:Entity {{id: $v}}) MERGE (a)-[r:{p}]->(b) SET r += $p", u=u, v=v, p=props).consume()


def hits(plan):
    return plan.get("dbHits", plan.get("args", {}).get("DbHits", 0)) + sum(hits(c) for c in plan.get("children", []))


def main():
    container()
    drv, kg, res = connect(), build_health_kg(), {}
    ref = json.loads((SRC / "TieuLuan 02" / "outputs" / "kg" / "health.json").read_text(encoding="utf-8"))
    with drv.session() as s:
        s.run("MATCH (n) DETACH DELETE n").consume()
        for k in ("lan1", "lan2"):              # chạy hai lần: MERGE lần hai không tạo thêm gì
            c = s.run(CYPHER["create"]).consume().counters
            res[k] = {"nodes": c.nodes_created, "rels": c.relationships_created}
        load(s, kg)
        n = s.run("MATCH (n:Entity) RETURN count(n) AS n").single()["n"]
        r = s.run("MATCH (:Entity)-[r]->(:Entity) RETURN count(r) AS n").single()["n"]
        assert (n, r) == (len(ref["nodes"]), len(ref["edges"])), (n, r)
        res["graph"] = {"nodes": n, "rels": r,
                        "labels": s.run("MATCH (n:Entity) UNWIND labels(n) AS l RETURN count(DISTINCT l) AS n").single()["n"],
                        "types": s.run("MATCH (:Entity)-[r]->(:Entity) RETURN count(DISTINCT type(r)) AS n").single()["n"],
                        "metformin": s.run("MATCH (n {id:'Metformin'}) RETURN labels(n) AS l").single()["l"]}
        s.run(CYPHER["profile"]).consume()
        for k in ("read", "design", "warn", "alt"):
            res[k] = [dict(x) for x in s.run(CYPHER[k])]
        res["ground"] = [dict(x) for x in s.run(CYPHER["ground"], ids=["Metformin", "Ruou_Bia"])]
        res["ground_n"] = len(res["ground"])
        res["db_hits"] = {k: hits(s.run("PROFILE " + CYPHER[k]).consume().profile) for k in ("warn", "alt")}
        res["ms"] = {}
        for k in ("warn", "alt"):
            t = []
            for _ in range(50):
                t0 = time.perf_counter()
                s.run(CYPHER[k]).consume()
                t.append(1000 * (time.perf_counter() - t0))
            res["ms"][k] = round(sorted(t)[25], 2)
    drv.close()
    for k, q in CYPHER.items():
        (GEN / f"c5_cy_{k}.cypher").write_text(q + "\n", encoding="utf-8", newline="\n")
    OUT.write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    main()
