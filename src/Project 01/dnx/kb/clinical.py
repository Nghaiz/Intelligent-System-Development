"""Tri thức lâm sàng Việt Nam: thuốc, an toàn, thực phẩm, sản phẩm nhà thuốc, ngưỡng và khuyến cáo QĐ 5481/QĐ-BYT.

Đọc từ Neo4j (nút và cạnh origin='clinical'); không tới được Neo4j thì đọc data/clinical/*.json là chính dữ liệu đã nạp
đồ thị, ghi cảnh báo một lần. Dữ liệu nạp một lần rồi giữ trong bộ nhớ nên các hàm chạy nhanh trên hàng nghìn hồ sơ.
"""
import json
import logging
import re
import threading

from ..common import DATA
from . import store
from .text import nfc

log = logging.getLogger("dnx.kb.clinical")
DIR = DATA / "clinical"
ORIGIN = "clinical"
PRODUCT_KEYS = ("id", "drug_id", "name", "ingredient", "manufacturer", "country", "price_vnd", "unit", "rx", "url", "fetched_at")
DECLARED_KEYS = ("declared_price_vnd", "declared_unit", "declared_date", "reg_no")
SEVERITY_RANK = {"urgent": 0, "warning": 1, "info": 2}
_lock = threading.Lock()
_data = {}


def _file(name):
    return json.loads((DIR / f"{name}.json").read_text(encoding="utf-8"))


def _from_json():
    d, g, f, p = _file("drugs"), _file("guideline"), _file("foods"), _file("pharmacy")
    return {"drugs": d["drugs"], "safety": d["safety"], "conditions": d["conditions"], "rules": g["rules"], "thresholds": g["thresholds"],
            "targets": g["targets"], "foods": f["foods"], "products": p["products"], "devices": p["devices"], "backend": "json"}


def _rows(q):
    """Các bản ghi cùng loại; thuộc tính null không được Neo4j lưu nên trả lại None cho đủ khóa."""
    rows = [r["p"] for r in store.cypher(q, o=ORIGIN)]
    keys = {k for r in rows for k in r}
    return [{**dict.fromkeys(keys), **r} for r in rows]


def _from_neo4j():
    """Dựng lại đúng cấu trúc JSON từ đồ thị; trường lồng nhau được cất dạng chuỗi JSON vì Neo4j chỉ nhận thuộc tính phẳng."""
    drugs = _rows("MATCH (n:DrugClass {origin:$o}) RETURN properties(n) AS p ORDER BY n.rank")
    if not drugs:
        raise LookupError("đồ thị chưa có lớp lâm sàng, chạy scripts/clin_graph.py")
    for d in drugs:
        d["renal"] = json.loads(d["renal"])
        d["drug_id"] = d["id"].split(":", 1)[1]
    safety = _rows("""MATCH (d:DrugClass {origin:$o})-[r:CONTRAINDICATED_IN|CAUTION_IN]->(c:Condition)
        RETURN r {.*, drug_id: substring(d.id, 2), rel: type(r), condition: substring(c.id, 4)} AS p ORDER BY p.rank""")
    cond = {c["id"][4:]: c for c in _rows("MATCH (n:Condition {origin:$o}) RETURN properties(n) AS p")}
    rules = _rows("MATCH (n:GuidelineRule {origin:$o, kind:'rule'}) RETURN properties(n) AS p ORDER BY n.rank")
    thr = _rows("MATCH (n:GuidelineRule {origin:$o, kind:'threshold'}) RETURN properties(n) AS p ORDER BY n.rank")
    tg = {t["key"]: t for t in _rows("MATCH (n:GuidelineRule {origin:$o, kind:'target'}) RETURN properties(n) AS p ORDER BY n.rank")}
    foods = _rows("""MATCH (n:Food {origin:$o}) OPTIONAL MATCH (n)-[r:CAN_BE_REPLACED_BY]->(m:Food)
        WITH n, r, m ORDER BY r.rank WITH n, collect(substring(m.id, 5)) AS sw
        RETURN n {.*, id: substring(n.id, 5), swaps: sw} AS p ORDER BY p.rank""")
    prod = _rows("MATCH (n:Product {origin:$o}) RETURN properties(n) AS p ORDER BY n.rank")
    dev = _rows("MATCH (n:Device {origin:$o}) RETURN properties(n) AS p ORDER BY n.rank")
    return {"drugs": drugs, "safety": safety, "conditions": cond, "rules": rules, "thresholds": thr, "targets": tg, "foods": foods,
            "products": prod, "devices": dev, "backend": "neo4j"}


def _load():
    with _lock:
        if not _data:
            try:
                _data.update(_from_neo4j())
            except Exception as e:   # Neo4j tắt hoặc chưa nạp: cùng nội dung trong JSON
                log.warning("tri thức lâm sàng đọc từ JSON vì Neo4j không dùng được: %s", e)
                _data.update(_from_json())
        return _data


def reload(backend=None):
    """Bỏ bộ nhớ đệm; backend='json' ép đọc tệp (dùng trong kiểm thử)."""
    with _lock:
        _data.clear()
        if backend == "json":
            _data.update(_from_json())


def backend():
    return _load()["backend"]


def drugs():
    keys = ("drug_id", "name", "drug_class", "dose_note", "renal", "benefits", "risks", "ingredients", "source")
    return [{k: d.get(k) for k in keys} for d in _load()["drugs"]]


def _holds(c, facts):
    v = facts.get(c["fact"])
    if v is None:
        return False
    if c["fact"] == "egfr":
        return (c.get("gte") is None or v >= c["gte"]) and (c.get("lt") is None or v < c["lt"])
    if c["fact"] == "comorbidity":
        return c["value"] in v
    return v == c["value"]


def drug_safety(drug_ids, egfr=None, comorbidities=(), alcohol=None, pregnant=False, doses=None):
    """Cạnh CONTRAINDICATED_IN, CAUTION_IN khớp hồ sơ. Hành động "reduce" bỏ qua khi liều đang dùng đã nằm trong trần."""
    d = _load()
    want, doses = set(drug_ids or ()), doses or {}
    facts = {"egfr": egfr, "comorbidity": tuple(comorbidities or ()), "alcohol": alcohol, "pregnant": bool(pregnant)}
    out = []
    for s in d["safety"]:
        if s["drug_id"] not in want or not _holds(d["conditions"][s["condition"]], facts):
            continue
        cap, dose = s.get("max_mg_day"), doses.get(s["drug_id"])
        if s["action"] == "reduce" and cap is not None and dose is not None and dose <= cap:
            continue
        out.append({"id": s["id"], "drug_id": s["drug_id"], "severity": s["severity"], "action": s["action"], "max_mg_day": cap,
                    "message": s["message"], "path": s["path"], "source": s["source"]})
    return sorted(out, key=lambda x: SEVERITY_RANK[x["severity"]])


def products(drug_ids=None):
    want = None if drug_ids is None else set(drug_ids)
    return [{k: p.get(k) for k in PRODUCT_KEYS + DECLARED_KEYS} for p in _load()["products"] if want is None or p["drug_id"] in want]


def devices():
    return [{k: p.get(k) for k in PRODUCT_KEYS} | {"kind": p.get("kind"), "strips_per_box": p.get("strips_per_box")} for p in _load()["devices"]]


def _key(s):
    return re.sub(r"\s+", " ", re.sub(r"[^\w\s]", " ", nfc(s).lower())).strip()


def _match(text):
    """Quét bí danh món ăn trong câu, bí danh dài ăn trước nên "phở bò" không bị tính thêm là "bánh phở"."""
    t = f" {_key(text)} "
    names = sorted(((_key(a), f) for f in _load()["foods"] for a in [f["name"], *(f.get("aliases") or [])]), key=lambda x: -len(x[0]))
    hit = {}
    for a, f in names:
        at = t.find(f" {a} ")
        if at >= 0:
            hit.setdefault(f["id"], (at, f))
            t = t.replace(f" {a} ", f" {'#' * len(a)} ")
    return [f for _, f in sorted(hit.values(), key=lambda x: x[0])]


def find_food(text):
    return [f["name"] for f in _match(text)]


def search_food(q, limit=12):
    """Ô tìm món: gõ không dấu hoặc một phần tên vẫn ra; tên khớp ngay từ đầu đứng trước."""
    from ..rules import strip_accents
    want = _key(strip_accents(nfc(q)))
    rows = []
    for f in _load()["foods"]:
        at = [_key(strip_accents(nfc(n))).find(want) for n in (f["name"], *(f.get("aliases") or []))]
        if max(at) >= 0:
            rows.append((min(a for a in at if a >= 0), f["name"]))
    return [n for _, n in sorted(rows)[:limit]]


def foods(q=None):
    return [dict(f) for f in (_match(q) if q else _load()["foods"])]


def _level(gi):
    return "thấp" if gi <= 55 else "trung bình" if gi < 70 else "cao"


def food_swaps(names=None, limit=4):
    """Gợi ý đổi món. Có names: trả cả món đã có GI thấp hoặc chưa có số đo, khi đó swap = None và note nói lý do."""
    by = {f["id"]: f for f in _load()["foods"]}
    if names:
        picked = list({f["id"]: f for n in names for f in _match(n)}.values())
    else:
        picked = sorted((f for f in by.values() if f["swaps"] and f["group"] == "tinh bột"), key=lambda f: -f["gi"])
    out = []
    for f in picked[:limit]:
        base = by.get(f.get("base")) if f["gi"] is None else None
        ref = base or f
        alt = by[ref["swaps"][0]] if ref["swaps"] else None
        if f["gi"] is None:
            note = "Chưa có GI công bố cho cả món" + (f"; phần tinh bột là {base['name'].lower()}, GI {str(base['gi']).replace('.', ',')}." if base else ".")
        elif alt:
            note = f"GI {_level(f['gi'])}, đổi sang món GI thấp hơn."
        else:
            note = f"GI {_level(f['gi'])}, giữ món và kiểm soát khẩu phần."
        out.append({"food": f["name"], "gi": f["gi"], "gl": f["gl"], "swap": alt and alt["name"], "swap_gi": alt and alt["gi"], "swap_gl": alt and alt["gl"],
                    "note": note, "source": ref["gi_source"], "url": ref["gi_url"]})
    return out


def targets(profile):
    """Mục tiêu HbA1c và đường huyết đói theo Bảng 4, 5, 9 của QĐ 5481, chọn theo thai kỳ, tuổi và số bệnh kèm."""
    t = _load()["targets"]
    age, com = profile.get("age") or 0, set(profile.get("comorbidities") or ())
    if profile.get("pregnant"):
        k = "pregnant"
    elif age > 65:
        k = "elder_healthy" if not com else "elder_multi" if len(com) < 3 else "elder_frail"
    elif 0 < age < 50 and not com and not profile.get("heart_disease") and not profile.get("meds"):   # "trẻ" với típ 2 là dưới 50 tuổi (trang 20)
        k = "young"
    else:
        k = "adult"
    r = t[k]
    return {"group": r["group"], **{x: r[x] for x in ("hba1c", "hba1c_max", "fpg", "fpg_max", "source")}}


def diagnosis_thresholds():
    return [{k: t.get(k) for k in ("id", "test", "field", "glucose_kind", "op", "value", "unit", "meaning", "source", "page", "quote")} for t in _load()["thresholds"]]


def foods_in_group(group):
    """Thực phẩm của một nhóm trong bảng GI, chẳng hạn "trái cây"."""
    return [{"name": f["name"], "gi": f.get("gi"), "gl": f.get("gl"), "url": f.get("gi_url") or ""} for f in _load()["foods"] if f.get("group") == group]


def guideline(topic):
    return [{k: r[k] for k in ("id", "text", "quote", "page", "source")} for r in _load()["rules"] if r["topic"] == topic]


def stats():
    """Đếm nút, cạnh origin='clinical' trên Neo4j; cần đồ thị đang chạy."""
    lab = {r["l"]: r["c"] for r in store.cypher("MATCH (n {origin:$o}) UNWIND labels(n) AS l RETURN l, count(*) AS c ORDER BY c DESC", o=ORIGIN)}
    rel = {r["t"]: r["c"] for r in store.cypher("MATCH ()-[r {origin:$o}]->() RETURN type(r) AS t, count(*) AS c ORDER BY c DESC", o=ORIGIN)}
    return {"nodes": sum(lab.values()), "rels": sum(rel.values()), "labels": lab, "relations": rel}
