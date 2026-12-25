"""Nạp thử neo4j/clinical_layer.cypher rồi đối chiếu số nút, số cạnh với phần đầu tệp.

Xóa lớp lâm sàng, nạp lại từ tệp hai lần và đếm, tất cả trong một giao dịch rồi hủy giao dịch nên đồ thị đang chạy không đổi.
"""
import json
import re
import sys
import time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import clin_graph as G  # noqa: E402
from dnx.common import save_json  # noqa: E402
from dnx.kb import store  # noqa: E402

LAYER_REL = f"MATCH (a {{origin:'{G.O}'}})-[r {{origin:'{G.O}'}}]->(b) WHERE NOT a:Chunk AND NOT a:Document AND NOT b:Chunk"
QUERIES = {
    **G.CYPHER,
    "gia_ke_khai": "MATCH (d:Drug)-[:DISPENSED_AS]->(p:Product) WHERE p.declared_price_vnd IS NOT NULL AND p.declared_unit = 'viên' "
                   "RETURN d.name AS hoat_chat, min(p.declared_price_vnd) AS thap_nhat, max(p.declared_price_vnd) AS cao_nhat ORDER BY hoat_chat LIMIT 6",
    "xu_tri_ha_duong_huyet": "MATCH (r:GuidelineRule {topic:'hypo_step'})-[c:CITED_FROM]->(g:Guideline) RETURN r.text AS buoc, c.page AS trang ORDER BY r.rank",
}


def parse(text):
    head = {k: json.loads(v) for k, v in re.findall(r"^// (nodes|rels) (\{.*\})$", text, re.M)}
    body = "\n".join(x for x in text.splitlines() if not x.startswith("//"))
    return head, [s.strip() for s in re.split(r";\n", body) if s.strip()]


def count(tx):
    nodes = {r["l"]: r["c"] for r in tx.run("MATCH (n {origin:$o}) WHERE NOT n:Chunk AND NOT n:Document RETURN labels(n)[0] AS l, count(*) AS c", o=G.O)}
    rels = {r["t"]: r["c"] for r in tx.run(f"{LAYER_REL} RETURN type(r) AS t, count(*) AS c")}
    return nodes, rels


def main():
    head, stmts = parse(G.LAYER.read_text(encoding="utf-8"))
    schema, data = [s for s in stmts if s.startswith("CREATE CONSTRAINT")], [s for s in stmts if not s.startswith("CREATE CONSTRAINT")]
    for s in schema:
        store.cypher(s)
    with store.driver().session() as ses:
        live = ses.execute_read(count)
        tx = ses.begin_transaction()
        try:
            tx.run("MATCH (n {origin:$o}) WHERE NOT n:Chunk AND NOT n:Document DETACH DELETE n", o=G.O).consume()
            empty, t0 = count(tx), time.time()
            for s in data:
                tx.run(s).consume()
            seconds, once = time.time() - t0, count(tx)
            for s in data:
                tx.run(s).consume()
            twice = count(tx)
            no_source = tx.run(f"{LAYER_REL} AND r.source IS NULL RETURN count(*) AS c").single()["c"]
            samples = {k: [r.data() for r in tx.run(q)] for k, q in QUERIES.items()}
        finally:
            tx.rollback()
        after = ses.execute_read(count)
    want = (head["nodes"], head["rels"])
    checks = {"xoa_sach_truoc_khi_nap": empty == ({}, {}), "khop_so_dau_tep": once == want, "nap_lai_khong_trung": twice == want, "do_thi_dang_chay_khong_doi": live == after,
              "do_thi_dang_chay_khop_tep": live == want, "moi_canh_co_nguon": no_source == 0, "truy_van_mau_co_ket_qua": all(samples.values())}
    save_json("clin_graph_check", {"file": G.LAYER.name, "bytes": G.LAYER.stat().st_size, "statements": len(stmts), "nodes": sum(once[0].values()), "rels": sum(once[1].values()),
                                   "nodes_by_label": once[0], "rels_by_type": once[1], "rels_without_source": no_source, "load_seconds": round(seconds, 2),
                                   "checks": checks, "samples": {k: {"cypher": QUERIES[k], "rows": v} for k, v in samples.items()}})
    print(json.dumps({"nodes": once[0], "rels": once[1], "checks": checks, "seconds": round(seconds, 2)}, ensure_ascii=False))
    if not all(checks.values()):
        raise SystemExit("Có phép kiểm không đạt")


if __name__ == "__main__":
    main()
