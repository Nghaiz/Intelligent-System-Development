"""Dựng data/clinical/*.json: đối chiếu từng câu trích với PDF QĐ 5481, nhãn FDA, đồng thuận ADA/KDIGO, hai bảng GI rồi mới ghi.

Một câu trích không có trong đúng trang nguồn thì dừng. Chạy: clin_build.py
"""
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
import clin_data as D  # noqa: E402
import clin_foods as FD  # noqa: E402
import clin_rules as R  # noqa: E402
from dnx.common import DATA, save_json  # noqa: E402
from dnx.kb import qd5481 as Q, store  # noqa: E402

OUT = DATA / "clinical"
RAW = OUT / "raw"
QD = D.SOURCES["qd5481"]["name"]


def table_text(pdf, tol):
    """Chữ của bảng PDF gom theo dòng: từ có tung độ gần nhau nằm cùng dòng, xếp trái sang phải."""
    import pymupdf
    lines = []
    with pymupdf.open(pdf) as d:
        for p in d:
            rows = {}
            for w in p.get_text("words"):
                rows.setdefault(round(w[1] / tol), []).append(w)
            lines += [" ".join(w[4] for w in sorted(rows[y])) for y in sorted(rows)]
    return Q.squash(" ".join(lines))


def fda_text(key):
    f = RAW / f"{key}.json"
    if not f.exists():
        setid = D.SOURCES[key]["url"].split("setid=")[1]
        u = "https://api.fda.gov/drug/label.json?search=" + urllib.parse.quote(f'set_id:"{setid}"') + "&limit=1"
        with urllib.request.urlopen(u, timeout=60) as r:
            f.write_bytes(r.read())
    rec = json.loads(f.read_text(encoding="utf-8"))["results"][0]
    return Q.squash(" ".join(" ".join(v) for v in rec.values() if isinstance(v, list) and v and isinstance(v[0], str)))


class Checker:
    def __init__(self):
        self.pages = {pr: Q.squash(t) for _, pr, t in Q.pages()}
        kd = re.sub(r"<[^>]+>", " ", (RAW / "ada_kdigo_2022_PMC9870667.xml").read_text(encoding="utf-8"))
        nid = " ".join(r["text"] for r in store.chunks()[0] if r["url"] == R.NIDDK)
        self.src = {"kdigo22": Q.squash(kd).replace("m 2", "m2"), "niddk": Q.squash(nid)}
        self.src |= {k: fda_text(k) for k in D.SOURCES if k.startswith("fda_")}
        self.n, self.bad = 0, []

    def quote(self, text, source, page, where):
        self.n += 1
        body = self.pages.get(page, "") if source == "qd5481" else self.src[source]
        if Q.squash(text) not in body:
            self.bad.append(f"{where} [{source} tr.{page}]: {text[:90]}")

    def cite(self, source, page):
        return f"QĐ 5481/QĐ-BYT, trang {page}" if source == "qd5481" else R.ADA_NOTE if source == "niddk" else D.SOURCES[source]["name"]

    def url(self, source):
        return R.NIDDK if source == "niddk" else D.SOURCES[source]["url"]


def build_safety(ck):
    rows = []
    for rid, drug, rel, cond, action, mx, sev, msg, src, page, quote in D.SAFETY:
        ck.quote(quote, src, page, rid)
        rows.append({"id": rid, "drug_id": drug, "rel": rel, "condition": cond, "action": action, "max_mg_day": mx, "severity": sev, "message": msg,
                     "source": ck.cite(src, page), "source_id": src, "page": page, "quote": quote, "url": ck.url(src),
                     "path": f"({D.DRUGS[drug][0]})-[:{rel}]->({D.CONDITIONS[cond][0]})"})
    return rows


def build_drugs(ck, safety):
    out = []
    for did, (name, cls, dose, page, quote, ben, risks, ingr) in D.DRUGS.items():
        if quote:
            ck.quote(quote, "qd5481", page, did)
        renal = []
        for s in safety:
            _, fact, lo, hi, _, _ = D.CONDITIONS[s["condition"]]
            if s["drug_id"] == did and fact == "egfr":
                rng = {"egfr_lt": hi} if lo is None else {"egfr_from": lo, "egfr_to": hi}
                renal.append({**rng, **{k: s[k] for k in ("action", "max_mg_day", "message", "source")}})
        out.append({"drug_id": did, "name": name, "drug_class": cls, "dose_note": dose, "renal": renal, "benefits": ben, "risks": risks,
                    "ingredients": ingr, "source": ck.cite("qd5481", page) if page else ck.cite("fda_ibuprofen", None), "page": page, "quote": quote})
    return out


def build_foods():
    text = {FD.VDD: table_text(RAW / "viendinhduongtphcm_gi_gl.pdf", 4), FD.ATK: table_text(RAW / "atkinson2008_table_a1.pdf", 3)}
    rows, bad = [], []
    for fid, (name, grp, alias, gi, src, probe, serve, swaps) in FD.F.items():
        if Q.squash(probe) not in text[src]:
            bad.append((fid, probe))
        if serve and Q.squash(serve[3]) not in text[FD.ATK]:
            bad.append((fid, serve[3]))
        rows.append({"id": fid, "name": name, "group": grp, "aliases": list(alias), "gi": gi, "gi_source": FD.FOOD_SOURCES[src]["name"], "gi_url": FD.FOOD_SOURCES[src]["url"],
                     "serve_g": serve[0] if serve else None, "carb_g": serve[1] if serve else None, "gl": serve[2] if serve else None,
                     "gl_source": FD.FOOD_SOURCES[FD.ATK]["name"] if serve else None, "gl_url": FD.FOOD_SOURCES[FD.ATK]["url"] if serve else None, "swaps": swaps, "base": None})
    for fid, (name, grp, alias, base) in FD.NO_GI.items():
        rows.append({"id": fid, "name": name, "group": grp, "aliases": list(alias), "gi": None, "gi_source": None, "gi_url": None, "serve_g": None, "carb_g": None,
                     "gl": None, "gl_source": None, "gl_url": None, "swaps": [], "base": base})
    by = {r["id"]: r for r in rows}
    for r in rows:
        for s in r["swaps"]:
            t = by[s]
            if t["gi"] >= r["gi"] or (t["gl"] is not None and r["gl"] is not None and t["gl"] > r["gl"]):
                bad.append((r["id"], f"món thay {s} không thấp hơn"))
    return rows, bad


def write(name, obj):
    (OUT / f"{name}.json").write_text(json.dumps(obj, ensure_ascii=False, indent=1), encoding="utf-8")


def main():
    ck = Checker()
    safety = build_safety(ck)
    drugs = build_drugs(ck, safety)
    rec = []
    for did, cond, text, page, quote in D.RECOMMENDED:
        ck.quote(quote, "qd5481", page, f"REC {did}/{cond}")
        rec.append({"drug_id": did, "condition": cond, "text": text, "source": ck.cite("qd5481", page), "page": page, "quote": quote})
    risks = []
    for did, target, page, quote in D.RISKS:
        ck.quote(quote, "qd5481", page, f"RISK {did}")
        risks.append({"drug_id": did, "target": target, "source": ck.cite("qd5481", page), "page": page, "quote": quote})
    guide = []
    for i, (topic, text, page, quote) in enumerate(R.GUIDELINE, 1):
        ck.quote(quote, "qd5481", page, f"GL {topic}")
        guide.append({"id": f"GL-{i:02d}", "topic": topic, "text": text, "quote": quote, "page": page, "source": ck.cite("qd5481", page)})
    thr = []
    for i, (test, field, kind, op, val, unit, mean, src, page, quote, node) in enumerate(R.THRESHOLDS, 1):
        ck.quote(quote, src, page, f"TH {test}")
        thr.append({"id": f"DX-{i:02d}", "test": test, "field": field, "glucose_kind": kind, "op": op, "value": val, "unit": unit, "meaning": mean,
                    "source": ck.cite(src, page), "url": ck.url(src), "page": page, "quote": quote, "test_id": node})
    targets = {}
    for k, (who, h, hm, f, fm, page, quote) in R.TARGETS.items():
        ck.quote(quote, "qd5481", page, f"TARGET {k}")
        targets[k] = {"group": who, "hba1c": h, "hba1c_max": hm, "fpg": f, "fpg_max": fm, "source": ck.cite("qd5481", page), "page": page, "quote": quote}
    foods, bad = build_foods()
    if ck.bad or bad:
        raise SystemExit("Câu trích không khớp nguồn:\n" + "\n".join(map(str, ck.bad + bad)))
    conds = {k: {"name": v[0], "fact": v[1], "gte": v[2], "lt": v[3], "value": v[4], "maps_to": v[5]} for k, v in D.CONDITIONS.items()}
    write("drugs", {"drugs": drugs, "conditions": conds, "safety": safety, "recommended": rec, "risks": risks, "sources": D.SOURCES})
    write("guideline", {"source": QD, "pdf_pages": 77, "page_note": "Số trang in trên văn bản; trang PDF = trang in + 2.", "rules": guide, "thresholds": thr, "targets": targets})
    write("foods", {"sources": FD.FOOD_SOURCES, "note": "gi null: chưa thấy số đo công bố cho cả món.", "foods": foods})
    gi = [f for f in foods if f["gi"] is not None]
    s = {"quotes_checked": ck.n, "quotes_failed": 0, "guideline_rules": len(guide), "thresholds": len(thr), "targets": len(targets), "drugs": len(drugs), "safety_edges": len(safety),
         "safety_from_qd5481": sum(x["source_id"] == "qd5481" for x in safety), "recommended": len(rec), "foods": len(foods), "foods_with_gi": len(gi),
         "foods_with_gl": sum(f["gl"] is not None for f in foods), "foods_gi_null": len(foods) - len(gi), "swap_pairs": sum(len(f["swaps"]) for f in foods)}
    save_json("clin_build", s)
    print(s)


if __name__ == "__main__":
    main()
