"""Nạp lớp lâm sàng vào Neo4j với origin='clinical': xóa lớp cũ rồi nạp lại nên chạy nhiều lần cho cùng kết quả.
Thứ tự dựng: clin_pharmacy, clin_prices, clin_build, clin_menu, clin_graph, clin_index, clin_graph stats, clin_graph_check.
Mỗi lần nạp cũng xuất cả lớp ra neo4j/clinical_layer.cypher để dựng lại ở máy khác.

Không đụng nút, cạnh của lớp khác; chỉ nối sang chúng bằng SAME_AS, MAPS_TO, RISK_OF khi khớp chắc.
"""
import json
import sys
import time
from collections import defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from dnx.common import ROOT, load_json, save_json  # noqa: E402
from dnx.kb import clinical as C, qd5481 as Q, search as K, store  # noqa: E402
from dnx.runlog import log_run  # noqa: E402

O = C.ORIGIN
LAYER = ROOT / "neo4j" / "clinical_layer.cypher"
BATCH = 50
MANUAL = "Nối tay theo tên khái niệm"
LABELS = ("DrugClass", "Drug", "Product", "Device", "Food", "Condition", "GuidelineRule", "Guideline")
# Hoạt chất tên Việt -> tên Compound trong Hetionet
COMPOUND = {"Metformin": "Metformin", "Gliclazid": "Gliclazide", "Glimepirid": "Glimepiride", "Glibenclamid": "Glyburide", "Glipizid": "Glipizide",
            "Dapagliflozin": "Dapagliflozin", "Empagliflozin": "Empagliflozin", "Sitagliptin": "Sitagliptin", "Vildagliptin": "Vildagliptin", "Linagliptin": "Linagliptin",
            "Saxagliptin": "Saxagliptin", "Liraglutid": "Liraglutide", "Pioglitazon": "Pioglitazone", "Acarbose": "Acarbose",
            "Insulin glargin": "Insulin Glargine", "Insulin detemir": "Insulin Detemir", "Insulin aspart": "Insulin Aspart", "Insulin người": "Insulin, Regular, Human",
            "Insulin NPH": "Insulin, Isophane", "Insulin degludec": "insulin degludec", "Semaglutid": "semaglutide"}
# Từ khóa hoạt chất trên trang nhà thuốc -> nút Drug
INGREDIENT = {"metformin": "Metformin", "gliclazide": "Gliclazid", "glimepiride": "Glimepirid", "dapagliflozin": "Dapagliflozin", "empagliflozin": "Empagliflozin",
              "sitagliptin": "Sitagliptin", "vildagliptin": "Vildagliptin", "linagliptin": "Linagliptin", "saxagliptin": "Saxagliptin", "semaglutide": "Semaglutid",
              "acarbose": "Acarbose", "glargine": "Insulin glargin", "degludec": "Insulin degludec", "aspart": "Insulin aspart", "isophane": "Insulin NPH", "insulin người": "Insulin người"}


def flat(d):
    """Neo4j chỉ nhận thuộc tính phẳng: bỏ None, giữ số, chuỗi, danh sách đồng kiểu; phần lồng nhau thành chuỗi JSON."""
    out = {}
    for k, v in d.items():
        if v is None:
            continue
        out[k] = json.dumps(v, ensure_ascii=False) if isinstance(v, dict) or (isinstance(v, list) and v and isinstance(v[0], dict)) else v
    return out


class Graph:
    def __init__(self):
        self.nodes, self.rels = defaultdict(list), defaultdict(list)

    def node(self, label, nid, **p):
        self.nodes[label].append({"id": nid, "p": flat({**p, "id": nid, "origin": O, "rank": len(self.nodes[label])})})

    def rel(self, kind, a, b, **p):
        self.rels[kind].append({"a": a, "b": b, "p": flat({**p, "origin": O})})


def build():
    dr, gl, fo, ph = (C._file(n) for n in ("drugs", "guideline", "foods", "pharmacy"))
    g = Graph()
    for k, s in dr["sources"].items():
        g.node("Guideline", f"GD:{k}", name=s["name"], url=s["url"], issuer=s["issuer"])
    g.node("Guideline", "GD:niddk", name=gl["thresholds"][-1]["source"], url="https://www.niddk.nih.gov/health-information/diabetes/overview/tests-diagnosis", issuer="NIDDK")
    for k, s in fo["sources"].items():
        g.node("Guideline", f"GD:{k}", name=s["name"], url=s["url"], issuer=s["name"].split(",")[0])
    for k, c in dr["conditions"].items():
        g.node("Condition", f"CON:{k}", **{x: c[x] for x in ("name", "fact", "gte", "lt", "value")})
        if c["maps_to"]:
            g.rel("MAPS_TO", f"CON:{k}", c["maps_to"], source=MANUAL)
    for d in dr["drugs"]:
        did = f"D:{d['drug_id']}"
        g.node("DrugClass", did, **{**{k: v for k, v in d.items() if k != "drug_id"}, "renal": json.dumps(d["renal"], ensure_ascii=False)})
        if d["page"]:
            g.rel("CITED_FROM", did, "GD:qd5481", page=d["page"], source=d["source"])
        for name in d["ingredients"]:
            g.node("Drug", f"DR:{name}", name=name)
            g.rel("IN_CLASS", f"DR:{name}", did, source=d["source"])
            if name in COMPOUND:
                g.rel("SAME_AS", f"DR:{name}", ("name", COMPOUND[name]), source="Hetionet và MeSH, khớp tên hoạt chất")
    for i, s in enumerate(dr["safety"]):
        g.rel(s["rel"], f"D:{s['drug_id']}", f"CON:{s['condition']}", **{k: v for k, v in s.items() if k not in ("drug_id", "rel", "condition")}, rank=i)
    for r in dr["recommended"]:
        g.rel("RECOMMENDED_FOR", f"D:{r['drug_id']}", f"CON:{r['condition']}", **{k: v for k, v in r.items() if k not in ("drug_id", "condition")})
    for r in dr["risks"]:
        g.rel("RISK_OF", f"D:{r['drug_id']}", r["target"], **{k: v for k, v in r.items() if k not in ("drug_id", "target")})
    for r in gl["rules"]:
        g.node("GuidelineRule", r["id"], kind="rule", name=r["text"][:60], **{k: v for k, v in r.items() if k != "id"})
        g.rel("CITED_FROM", r["id"], "GD:qd5481", page=r["page"], source=r["source"])
    for t in gl["thresholds"]:
        g.node("GuidelineRule", t["id"], kind="threshold", name=f"{t['test']} {t['op']} {t['value']}", **{k: v for k, v in t.items() if k != "id"})
        g.rel("MAPS_TO", t["id"], t["test_id"], source=t["source"])
        g.rel("CITED_FROM", t["id"], "GD:qd5481" if t["page"] else "GD:niddk", page=t["page"], source=t["source"])
    for k, t in gl["targets"].items():
        g.node("GuidelineRule", f"TG:{k}", kind="target", key=k, name=t["group"], **t)
        g.rel("HAS_TARGET", f"TG:{k}", "T:hba1c", text=t["hba1c"], max=t["hba1c_max"], unit="%", source=t["source"])
        g.rel("HAS_TARGET", f"TG:{k}", "T:fpg", text=t["fpg"], max=float(t["fpg_max"]), unit="mg/dL", source=t["source"])
        g.rel("CITED_FROM", f"TG:{k}", "GD:qd5481", page=t["page"], source=t["source"])
    src = {v["name"]: f"GD:{k}" for k, v in fo["sources"].items()}
    for f in fo["foods"]:
        fid = f"FOOD:{f['id']}"
        g.node("Food", fid, **{k: v for k, v in f.items() if k not in ("id", "swaps")})
        for i, s in enumerate(f["swaps"]):
            g.rel("CAN_BE_REPLACED_BY", fid, f"FOOD:{s}", rank=i, source=f["gi_source"])
        for key in {f["gi_source"], f["gl_source"]} - {None}:
            g.rel("CITED_FROM", fid, src[key], source=key)
    for p in ph["products"]:
        g.node("Product", p["id"], **{k: v for k, v in p.items() if k != "id"})
        low = (p["ingredient"] or "").lower()
        for key, name in INGREDIENT.items():
            if key in low:
                g.rel("DISPENSED_AS", f"DR:{name}", p["id"], source=p["url"])
    for p in ph["devices"]:
        g.node("Device", p["id"], **{k: v for k, v in p.items() if k != "id"})
        g.rel("MAPS_TO", p["id"], "T:rpg", source=p["url"])
    return g


def existing_ids(names):
    """Tên hoạt chất -> id nút sẵn có, ưu tiên Compound của Hetionet rồi tới MeshTerm; không có thì bỏ trống."""
    rows = store.cypher("""UNWIND $n AS x MATCH (e:Entity) WHERE toLower(e.name) = toLower(x) AND (e:Compound OR e:MeshTerm)
        RETURN x AS name, e.id AS id, e:Compound AS c ORDER BY c""", n=names)
    return {r["name"]: r["id"] for r in rows}


def literal(v):
    """Giá trị Cypher: chuỗi và danh sách viết như JSON, khóa của map không có dấu nháy."""
    if isinstance(v, dict):
        return "{" + ", ".join(f"{k}: {literal(x)}" for k, x in v.items()) + "}"
    if isinstance(v, (list, tuple)):
        return "[" + ", ".join(map(literal, v)) + "]"
    return json.dumps(v, ensure_ascii=False)


def export(g, ids, missing):
    """Ghi lớp lâm sàng thành tệp cypher-shell: ràng buộc, nút, cạnh, tất cả bằng MERGE nên nạp lại không sinh trùng. Cạnh không có đích thì bỏ."""
    label_of = {r["id"]: lab for lab, rows in g.nodes.items() for r in rows}
    groups = defaultdict(list)
    for kind, rows in g.rels.items():
        for r in rows:
            b = ids.get(r["b"][1], r["b"][1]) if isinstance(r["b"], tuple) else r["b"]
            if (kind, r["a"], b) not in missing:
                groups[kind, label_of[r["a"]], label_of.get(b, "Entity")].append({"a": r["a"], "b": b, "p": r["p"]})
    n_rel = defaultdict(int)
    for (kind, *_), rows in groups.items():
        n_rel[kind] += len(rows)
    out = ["// DiaNexus, lớp lâm sàng Việt Nam (origin='clinical'). Cạnh sang nhãn Entity cần lớp nền trong full_graph.cypher.",
           "//   docker exec -i dnx-neo4j cypher-shell -u <người dùng> -p <mật khẩu> < neo4j/clinical_layer.cypher",
           "// nodes " + json.dumps({k: len(v) for k, v in g.nodes.items()}), "// rels " + json.dumps(n_rel), ""]
    out += [f"CREATE CONSTRAINT {lab.lower()}_id IF NOT EXISTS FOR (n:{lab}) REQUIRE n.id IS UNIQUE;" for lab in LABELS]
    for lab, rows in g.nodes.items():
        for i in range(0, len(rows), BATCH):
            out.append(f"UNWIND {literal([r['p'] for r in rows[i:i + BATCH]])} AS r\nMERGE (n:{lab} {{id: r.id}}) SET n = r;")
    for (kind, la, lb), rows in groups.items():
        for i in range(0, len(rows), BATCH):
            out.append(f"UNWIND {literal(rows[i:i + BATCH])} AS r\nMATCH (a:{la} {{id: r.a}}) MATCH (b:{lb} {{id: r.b}})\nMERGE (a)-[e:{kind}]->(b) SET e = r.p;")
    LAYER.write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")


def load(g):
    store.cypher("MATCH (n {origin:$o}) WHERE NOT n:Chunk AND NOT n:Document DETACH DELETE n", o=O)
    for lab in LABELS:
        store.cypher(f"CREATE CONSTRAINT {lab.lower()}_id IF NOT EXISTS FOR (n:{lab}) REQUIRE n.id IS UNIQUE")
    label_of = {r["id"]: lab for lab, rows in g.nodes.items() for r in rows}
    for lab, rows in g.nodes.items():
        store.cypher(f"UNWIND $rows AS r CREATE (n:{lab}) SET n = r.p", rows=rows)
    missing, ids = [], existing_ids(sorted({r["b"][1] for r in g.rels["SAME_AS"]}))
    for kind, rows in g.rels.items():
        groups = defaultdict(list)
        for r in rows:
            if isinstance(r["b"], tuple):
                groups[label_of[r["a"]], "Entity {id: r.b}"].append({**r, "b": ids.get(r["b"][1], r["b"][1])})
            else:
                groups[label_of[r["a"]], f"{label_of.get(r['b'], 'Entity')} {{id: r.b}}"].append(r)
        for (la, mb), rs in groups.items():
            done = {x["i"] for x in store.cypher(f"UNWIND range(0, size($rows)-1) AS i WITH i, $rows[i] AS r MATCH (a:{la} {{id: r.a}}) MATCH (b:{mb}) CREATE (a)-[e:{kind}]->(b) SET e = r.p RETURN i", rows=rs)}
            missing += [(kind, r["a"], r["b"]) for i, r in enumerate(rs) if i not in done]
    export(g, ids, set(missing))
    return missing


CYPHER = {
    "chong_chi_dinh_metformin": "MATCH (d:DrugClass {name:'Metformin'})-[r:CONTRAINDICATED_IN|CAUTION_IN]->(c:Condition) RETURN type(r) AS quan_he, c.name AS dieu_kien, r.max_mg_day AS tran_mg, r.source AS nguon ORDER BY quan_he DESC, dieu_kien",
    "thuoc_loi_than": "MATCH (d:DrugClass)-[r:RECOMMENDED_FOR]->(c:Condition {name:'Bệnh thận mạn'}) RETURN d.name AS nhom_thuoc, r.text AS ly_do, r.page AS trang",
    "duong_san_pham_toi_gen": "MATCH (p:Product)<-[:DISPENSED_AS]-(d:Drug)-[:SAME_AS]->(:Compound)-[:BINDS]->(g:Gene) RETURN p.name AS san_pham, d.name AS hoat_chat, collect(DISTINCT g.name)[..4] AS gen_dich LIMIT 5",
    "doi_mon": "MATCH (a:Food)-[:CAN_BE_REPLACED_BY]->(b:Food) WHERE a.gi >= 70 RETURN a.name AS mon, a.gi AS gi, b.name AS doi_sang, b.gi AS gi_moi ORDER BY gi DESC LIMIT 6",
    "muc_tieu": "MATCH (t:GuidelineRule {kind:'target'})-[r:HAS_TARGET]->(x:Test {id:'T:hba1c'}) RETURN t.name AS nhom, r.text AS hba1c, t.page AS trang ORDER BY r.max",
}


def write_stats(missing, seconds):
    s = C.stats()
    bridge = {r["t"]: r["c"] for r in store.cypher("MATCH (a {origin:$o})-[r {origin:$o}]->(b) WHERE coalesce(b.origin,'') <> $o RETURN type(r) AS t, count(*) AS c ORDER BY c DESC", o=O)}
    samples = {k: {"cypher": q, "rows": store.cypher(q)} for k, q in CYPHER.items()}
    save_json("clin_graph", {**s, "bridges_to_existing": bridge, "unmatched": missing, "samples": samples, "seconds": seconds})
    st = {**load_json("kg_stats"), **K.stats(), "clinical": s}
    for k in ("by_label", "by_type"):
        st[k] = {x: v for x, v in st[k].items() if v}
    st["n_labels"], st["n_rel_types"] = len(st["by_label"]), len(st["by_type"])
    save_json("kg_stats", st)
    log_run("kg", "clinical", "neo4j_clinical", "neo4j", {"nodes": s["nodes"], "rels": s["rels"]}, seconds)
    print(json.dumps({**s, "bridges": bridge, "unmatched": missing, "total": [st["nodes"], st["relationships"]]}, ensure_ascii=False))


def main():
    """Nạp lớp lâm sàng rồi đoạn văn QĐ 5481; tham số stats chỉ đếm lại."""
    if "stats" in sys.argv:
        old = load_json("clin_graph")
        return write_stats(old["unmatched"], old["seconds"])
    t0 = time.time()
    count = "MATCH (n) WHERE coalesce(n.origin,'') <> $o RETURN count(n) AS c"
    before = store.cypher(count, o=O)[0]["c"]
    missing = load(build())
    assert before == store.cypher(count, o=O)[0]["c"], "bước nạp đã làm đổi nút của lớp khác"
    if any(r["doc_id"] == Q.DOC_ID for r in store.chunks()[0][-1:]):
        import clin_index
        clin_index.reload_neo4j()
    write_stats(missing, time.time() - t0)


if __name__ == "__main__":
    main()
