"""Kiểm chứng suy luận an toàn trên Neo4j: 18 tình huống, đáp án kỳ vọng đọc từ văn bản nguồn và viết tay trước khi chạy.

Mỗi tình huống đi hai đường: truy vấn Cypher trực tiếp trên cạnh và hàm clinical.drug_safety; hai đường phải ra cùng kết quả.
"""
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import save_json  # noqa: E402
from dnx.kb import clinical as C, store  # noqa: E402

# (tên, thuốc, hồ sơ, hành động nặng nhất kỳ vọng, trần mg/ngày kỳ vọng, căn cứ)
CASES = [
    ("Metformin 2.000 mg, eGFR 38", "metformin", {"egfr": 38, "doses": {"metformin": 2000}}, "reduce", 1000, "ADA/KDIGO 2022: 1.000 mg/ngày khi eGFR 30 đến 44"),
    ("Metformin 1.000 mg, eGFR 38", "metformin", {"egfr": 38, "doses": {"metformin": 1000}}, None, None, "Liều đã trong trần"),
    ("Metformin, eGFR 25", "metformin", {"egfr": 25}, "avoid", None, "QĐ 5481 trang 59: chống chỉ định eGFR < 30"),
    ("Metformin, eGFR đúng 30", "metformin", {"egfr": 30, "doses": {"metformin": 1500}}, "reduce", 1000, "Biên 30 thuộc khoảng giảm liều"),
    ("Metformin, eGFR đúng 45", "metformin", {"egfr": 45, "doses": {"metformin": 2000}}, None, None, "Biên 45 nằm ngoài khoảng giảm liều"),
    ("Metformin, uống rượu thường xuyên", "metformin", {"egfr": 90, "alcohol": "regular"}, "caution", None, "QĐ 5481 trang 59: thận trọng khi nghiện rượu mạn"),
    ("Sulfonylurea, eGFR 22", "sulfonylurea", {"egfr": 22}, "avoid", None, "QĐ 5481 trang 59: giảm liều hay ngưng khi suy thận"),
    ("Sulfonylurea, eGFR 52", "sulfonylurea", {"egfr": 52}, "caution", None, "Nhãn FDA glimepirid"),
    ("Pioglitazon, suy tim", "tzd", {"comorbidities": ["hf"]}, "avoid", None, "QĐ 5481 trang 22"),
    ("SGLT2, suy tim, eGFR 70", "sglt2", {"egfr": 70, "comorbidities": ["hf"]}, None, None, "QĐ 5481 trang 23: được ưu tiên"),
    ("SGLT2, eGFR 38", "sglt2", {"egfr": 38}, "caution", None, "Nhãn FDA Farxiga: hạ đường huyết yếu dưới 45"),
    ("SGLT2, eGFR 18", "sglt2", {"egfr": 18}, "avoid", None, "Nhãn FDA Farxiga: không khởi trị dưới 25"),
    ("Sitagliptin 100 mg, eGFR 40", "dpp4", {"egfr": 40, "doses": {"dpp4": 100}}, "reduce", 50, "QĐ 5481 trang 61"),
    ("Sitagliptin 100 mg, eGFR 20", "dpp4", {"egfr": 20, "doses": {"dpp4": 100}}, "reduce", 25, "QĐ 5481 trang 61"),
    ("Metformin, mang thai", "metformin", {"pregnant": True}, "avoid", None, "QĐ 5481 trang 53: chỉ insulin được chấp thuận"),
    ("Insulin, mang thai", "insulin", {"pregnant": True}, None, None, "QĐ 5481 trang 53"),
    ("Ức chế men chuyển, mang thai", "acei_arb", {"pregnant": True}, "avoid", None, "QĐ 5481 trang 33"),
    ("NSAID, eGFR 24", "nsaid", {"egfr": 24}, "avoid", None, "Nhãn FDA ibuprofen"),
]
ORDER = {"avoid": 3, "reduce": 2, "caution": 1, None: 0}
CYPHER = """MATCH (d:DrugClass {id: $drug})-[r:CONTRAINDICATED_IN|CAUTION_IN]->(c:Condition)
WHERE (c.fact = 'egfr' AND $egfr IS NOT NULL AND $egfr >= coalesce(c.gte, 0) AND $egfr < c.lt)
   OR (c.fact = 'comorbidity' AND c.value IN $com) OR (c.fact = 'alcohol' AND c.value = $alcohol) OR (c.fact = 'pregnant' AND $pregnant)
WITH d, r, c WHERE r.action <> 'reduce' OR $dose IS NULL OR $dose > r.max_mg_day
RETURN r.id AS id, type(r) AS rel, c.name AS dieu_kien, r.action AS action, r.max_mg_day AS cap, r.source AS nguon ORDER BY id"""


def main():
    C.reload()
    assert C.backend() == "neo4j", "kiểm chứng này cần đọc từ Neo4j"
    rows, ms = [], []
    for name, drug, p, want, cap, why in CASES:
        t0 = time.perf_counter()
        g = store.cypher(CYPHER, drug=f"D:{drug}", egfr=p.get("egfr"), com=p.get("comorbidities", []), alcohol=p.get("alcohol"), pregnant=bool(p.get("pregnant")),
                         dose=p.get("doses", {}).get(drug))
        ms.append((time.perf_counter() - t0) * 1000)
        f = C.drug_safety([drug], **p)
        top = max(g, key=lambda x: ORDER[x["action"]], default=None)
        got = top["action"] if top else None
        ok = got == want and (cap is None or top["cap"] == cap) and {x["id"] for x in g} == {x["id"] for x in f}
        rows.append({"case": name, "expected": want, "expected_cap": cap, "got": got, "got_cap": top and top["cap"], "ok": ok, "basis": why,
                     "edges": [f"({drug})-[:{x['rel']}]->({x['dieu_kien']})" for x in g]})
        print("đạt" if ok else "SAI", name, "->", got, top and top["cap"], flush=True)
    save_json("clin_safety_eval", {"n": len(rows), "passed": sum(r["ok"] for r in rows), "negative_cases": sum(r["expected"] is None for r in rows), "ms_p50": sorted(ms)[len(ms) // 2],
                                   "cypher": CYPHER, "rows": rows})
    return all(r["ok"] for r in rows)


if __name__ == "__main__":
    raise SystemExit(0 if main() else 1)
