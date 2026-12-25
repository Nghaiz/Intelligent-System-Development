"""Chạy thật các truy vấn Cypher của phần thi Chương 5 trên đồ thị DiaNexus và sinh bảng kết quả cho báo cáo.

Chỉ đọc. Ví dụ tạo Patient (câu 22) chạy trong một transaction rồi rollback, sau đó đếm lại để chắc chắn không còn gì.
Bảng GI món ăn Việt (mục bổ sung) đọc từ đồ thị y tế của Tiểu luận 02. Truy vấn nằm một chỗ ở CYPHER, vừa chạy vừa in vào bài.
"""
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
SRC = HERE.parents[1]
GEN = SRC.parent / "Report" / "TieuLuan Thi" / "generated"
OUT = HERE.parent / "outputs" / "metrics"
sys.path[:0] = [str(SRC / "Project 01"), str(SRC / "TieuLuan 02")]
from dnx.kb.store import cypher, driver  # noqa: E402

T2D = "type 2 diabetes mellitus"
CYPHER = {
    "create": """MERGE (p:Patient {id: 'BN-07'})
  SET p.name = 'Người mẫu 07', p.age = 61, p.hba1c = 8.1
MERGE (d:Disease {id: 'DEMO-E11'})
  SET d.name = 'Đái tháo đường típ 2', d.icd10 = 'E11'
MERGE (p)-[r:HAS_DISEASE]->(d) SET r.since = 2023""",
    "read": """MATCH (p:Patient {id: 'BN-07'})-[r:HAS_DISEASE]->(d:Disease)
RETURN p.name AS ho_so, p.hba1c AS hba1c, d.name AS chan_doan,
       r.since AS phat_hien_nam, p.age AS tuoi_nay""",
    "check": """MATCH (p:Patient {id: 'BN-07'}),
      (:Test {name: 'HbA1c'})-[:HAS_THRESHOLD]->(h:Threshold)
WHERE h.unit = '%' AND h.op = '>=' AND p.hba1c >= h.value
RETURN p.id AS id, p.hba1c AS hba1c, h.value AS nguong, h.meaning AS y_nghia""",
    "threshold": """MATCH (f:Feature {name: 'hba1c'})-[:MAPS_TO]->(t:Test)
      -[:HAS_THRESHOLD]->(h:Threshold)-[:EVIDENCED_BY]->(c:Chunk)
WHERE h.unit = '%'
RETURN t.name AS xet_nghiem, h.op AS dau, h.value AS gia_tri,
       h.meaning AS y_nghia, c.source AS nguon""",
    "gene": """MATCH (d:Disease {name: 'type 2 diabetes mellitus'})<-[:TREATS]-(c:Compound)
      -[:BINDS]->(g:Gene)<-[:ASSOCIATES]-(d)
WITH c, collect(DISTINCT g.name) AS gen
RETURN c.name AS thuoc, size(gen) AS so_gen, gen ORDER BY so_gen DESC, thuoc LIMIT 5""",
}
TRIPLES = [("Metformin", "TREATS", T2D), ("Tobacco smoking", "RISK_FACTOR_FOR", T2D), (T2D, "DIAGNOSED_BY", "HbA1c"),
           ("HbA1c", "HAS_THRESHOLD", "HbA1c >= 6.5 %"), ("retinopathy", "COMPLICATION_OF", T2D),
           (T2D, "ASSOCIATES", "KCNJ11"), ("Gliclazide", "BINDS", "KCNJ11")]


def tex(v):
    if isinstance(v, list):
        return ", ".join(tex(x) for x in v)
    if isinstance(v, float):
        return f"{v:g}".replace(".", "{,}")
    s = str(v).replace("_", r"\_").replace("%", r"\%")
    return s.replace("~", "khoảng ").replace(">=", r"$\ge$").replace("<", "$<$")


def table(name, rows, cols, spec):
    body = "\n".join(" & ".join(tex(r[c]) for c in cols) + r" \\" for r in rows)
    head = " & ".join(r"\texttt{%s}" % tex(c) for c in cols)
    write(name, "\\begin{tabular}{%s}\n\\toprule\n%s \\\\\n\\midrule\n%s\n\\bottomrule\n\\end{tabular}\n" % (spec, head, body))


def write(name, text):
    (GEN / name).write_text(text, encoding="utf-8", newline="\n")
    print("->", name)


def patient_demo():
    """Tạo, đọc lại, đối chiếu ngưỡng rồi rollback; trả kết quả và số nút Patient còn lại (phải là 0)."""
    with driver().session() as s:
        tx = s.begin_transaction()
        try:
            c = tx.run(CYPHER["create"]).consume().counters
            read = [r.data() for r in tx.run(CYPHER["read"])]
            check = [r.data() for r in tx.run(CYPHER["check"])]
        finally:
            tx.rollback()
    left = cypher("MATCH (p:Patient) RETURN count(p) AS n")[0]["n"] + cypher("MATCH (d:Disease {id:'DEMO-E11'}) RETURN count(d) AS n")[0]["n"]
    assert left == 0, "rollback không sạch"
    return read, check, {"nodes_created": c.nodes_created, "rels_created": c.relationships_created, "props_set": c.properties_set, "left": left}


def triples():
    rows = []
    for s, p, o in TRIPLES:
        r = cypher(f"MATCH (a {{name:$s}})-[r:{p}]->(b {{name:$o}}) RETURN r.origin AS origin, r.chunk_id AS chunk, r.url AS url LIMIT 1", s=s, o=o)
        assert r, (s, p, o)
        rows.append({"s": s, "p": p, "o": o, **r[0]})
    return rows


def gi_table():
    from tl2.kg_health import build_health_kg
    kg = build_health_kg()
    rel = {"KHUYEN_NGHI_AN": "nên ăn", "AN_DINH_LUONG": "ăn có định lượng", "HAN_CHE_AN": "hạn chế"}
    lines, n = [], 0
    food = [(e, d) for e, d in kg.G.nodes(data=True) if kg.onto.is_a(d["type"], "Food") and d["type"] != "FoodGroup"]
    num = lambda g: g if isinstance(g, (int, float)) else (999 if g == "rất cao" else -1)
    for e, d in sorted(food, key=lambda x: -num(x[1].get("gi", -2))):
        f = next(((p, dd) for _, p, _, dd in kg.facts("DTD_Tip2", None, e) if p in rel), None)
        if f is None:
            continue
        n += 1
        g = d.get("gi", "--")
        level = "" if not isinstance(g, (int, float)) else (" (cao)" if g >= 70 else " (thấp)" if g <= 55 else " (trung bình)")
        lines.append(f"{tex(kg.label(e))} & {tex(g)}{level} & {tex(d.get('gl', '--'))} & {rel[f[0]]} & {tex(f[1].get('reason', ''))} \\\\")
    write("sup5_gi.tex", "\\begin{tabular}{L{4.2cm}L{2.6cm}cL{2.6cm}L{5.6cm}}\n\\toprule\nMón & GI & GL & Cạnh trong đồ thị & Lý do ghi trên cạnh \\\\\n\\midrule\n"
          + "\n".join(lines) + "\n\\bottomrule\n\\end{tabular}\n")
    return n


def main():
    for k, q in CYPHER.items():
        write(f"ex5_cy_{k}.cypher", q + ";\n")
    read, check, counters = patient_demo()
    table("ex5_out_read.tex", read, ["ho_so", "hba1c", "chan_doan", "phat_hien_nam", "tuoi_nay"], "lrlrr")
    table("ex5_out_check.tex", check, ["id", "hba1c", "nguong", "y_nghia"], "lrrl")
    thr = cypher(CYPHER["threshold"])
    table("ex5_out_threshold.tex", [{**r, "gia_tri": "{:g} -- {:g}".format(*r["gia_tri"]).replace(".", "{,}") if isinstance(r["gia_tri"], list) else r["gia_tri"]} for r in thr],
          ["xet_nghiem", "dau", "gia_tri", "y_nghia", "nguon"], "lllll")
    gene = cypher(CYPHER["gene"])
    table("ex5_out_gene.tex", gene, ["thuoc", "so_gen", "gen"], "lrl")
    tr = triples()
    label = {"hetionet": "Hetionet", "llm": "LLM trích từ văn bản", None: "bảng ngưỡng, ontology"}
    write("ex5_triples.tex", "\\begin{tabular}{llll}\n\\toprule\nChủ thể & Vị từ & Đối tượng & Nguồn của cạnh \\\\\n\\midrule\n"
          + "\n".join(f"{tex(r['s'])} & \\texttt{{{tex(r['p'])}}} & {tex(r['o'])} & {label.get(r['origin'], r['origin'])} \\\\" for r in tr) + "\n\\bottomrule\n\\end{tabular}\n")
    one = lambda q: cypher(q)[0]["n"]
    d = f"(d:Disease {{name:'{T2D}'}})"
    res = {"patient": counters, "nodes": one("MATCH (n) RETURN count(n) AS n"), "rels": one("MATCH ()-[r]->() RETURN count(r) AS n"),
           "chunks": one("MATCH (n:Chunk) RETURN count(n) AS n"), "llm_edges": one("MATCH ()-[r {origin:'llm'}]->() RETURN count(r) AS n"),
           "hetionet_edges": one("MATCH ()-[r {origin:'hetionet'}]->() RETURN count(r) AS n"),
           "t2d": {"mentions": one(f"MATCH {d}<-[:MENTIONS]-() RETURN count(*) AS n"), "treats": one(f"MATCH {d}<-[:TREATS]-(:Compound) RETURN count(*) AS n"),
                   "genes": one(f"MATCH {d}-[:ASSOCIATES]->(:Gene) RETURN count(*) AS n")},
           "gi_items": gi_table(), "triples": {str(i): r for i, r in enumerate(tr)},
           "labels": {r["l"]: r["n"] for r in cypher("MATCH (n) UNWIND labels(n) AS l RETURN l, count(*) AS n")}}
    (OUT / "ex5_kg.json").write_text(json.dumps(res, ensure_ascii=False, indent=1), encoding="utf-8")
    print(json.dumps(res, ensure_ascii=False)[:2500])


if __name__ == "__main__":
    main()
