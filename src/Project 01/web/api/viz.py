"""Dữ liệu cho các cảnh 3D: mẫu hồ sơ thật, mặt nguy cơ của mô hình chính, gợi ý khái niệm và đường đi trên đồ thị."""
import random
from functools import lru_cache

import numpy as np
from fastapi import APIRouter, Query
from pydantic import BaseModel, Field

from dnx.kb.lex import PAIRS
from dnx.rules import norm_text, strip_accents

from . import data, graph
from .lazy import heavy_turn, jsonable, need, serving

router = APIRouter(prefix="/viz")
SEED = 20261225
N_SAMPLE = 4000
A1C_AXIS = [round(4 + 0.25 * i, 2) for i in range(25)]  # 4 đến 10 %
GLUCOSE_AXIS = list(range(70, 301, 10))  # mg/dL
SKIP = ["Chunk", "Article", "Document"]  # đường đi qua đoạn văn chỉ nói "cùng được nhắc", không phải quan hệ y khoa
SUGGESTIONS = 8
CLINICAL = "MATCH (n {origin: 'clinical'}) WHERE NOT any(l IN labels(n) WHERE l IN $skip) RETURN n"
SUGGEST = """MATCH (n) WHERE NOT any(l IN labels(n) WHERE l IN $skip)
  AND toLower(coalesce(n.name, n.title, '')) CONTAINS toLower($q)
RETURN n ORDER BY CASE WHEN n.origin = 'clinical' THEN 0 ELSE 1 END, size(coalesce(n.name, n.title)) LIMIT 8"""
PATH = """MATCH (a) WHERE coalesce(a.id, elementId(a)) = $a WITH a LIMIT 1
MATCH (b) WHERE coalesce(b.id, elementId(b)) = $b WITH a, b LIMIT 1
MATCH p = shortestPath((a)-[*..6]-(b)) WHERE none(n IN nodes(p) WHERE any(l IN labels(n) WHERE l IN $skip))
RETURN p"""


class Person(BaseModel):
    age: float = Field(52, ge=18, le=100)
    sex: str = "female"
    bmi: float = Field(26, ge=10, le=80)
    hypertension: int = Field(0, ge=0, le=1)
    heart_disease: int = Field(0, ge=0, le=1)
    smoking: str = "unknown"


def _probs(rows):
    """Xác suất đã hiệu chỉnh của mô hình chính cho nhiều hồ sơ một lượt, cùng công thức với dnx.ml.serve."""
    import pandas as pd
    import xgboost as xgb
    serve = need("dnx.ml.serve")
    spec, bundle = serve.SPEC["full"], serve._bundle("full")
    frame = pd.DataFrame([serve._row_full(r) for r in rows])[spec["num"] + spec["cat"]]
    frame[spec["num"]] = frame[spec["num"]].astype(float)
    for c in spec["cat"]:
        frame[c] = frame[c].astype(object)
    raw = bundle["booster"].predict(xgb.DMatrix(bundle["pre"].transform(frame)))
    lo, hi = serve.PROB_RANGE
    return np.clip(bundle["iso"].predict(raw), lo, hi), bundle["meta"]["threshold"]


@lru_cache(maxsize=1)
def _sample():
    """Lấy ngẫu nhiên đều nên giữ đúng tỉ lệ có bệnh của bộ dữ liệu."""
    with data.ro() as con:
        total = con.execute("SELECT COUNT(*) FROM patients_lab").fetchone()[0]
        last = con.execute("SELECT MAX(rowid) FROM patients_lab").fetchone()[0]
        ids = random.Random(SEED).sample(range(1, last + 1), min(N_SAMPLE, last))
        rows = [dict(r) for r in con.execute(
            "SELECT age, sex, bmi, hba1c, glucose, hypertension, heart_disease, smoking, diabetes FROM patients_lab "
            f"WHERE rowid IN ({','.join('?' * len(ids))})", ids)]
    probs, threshold = _probs(rows)
    return {"total": total, "threshold": threshold, "fields": ["hba1c", "glucose", "bmi", "age", "prob", "diabetes"],
            "points": [[r["hba1c"], r["glucose"], round(r["bmi"], 1), r["age"], round(float(p), 4), r["diabetes"]]
                       for r, p in zip(rows, probs)]}


@router.get("/patients")
@serving
def patients():
    with heavy_turn("xgboost", 1, "mô hình nguy cơ"):
        return _sample()


@router.post("/surface")
@serving
def surface(body: Person):
    """Mặt nguy cơ theo HbA1c và đường huyết khi giữ nguyên các mục còn lại của một người."""
    person = body.model_dump()
    rows = [{**person, "hba1c": a, "glucose": g} for a in A1C_AXIS for g in GLUCOSE_AXIS]
    with heavy_turn("xgboost", 1, "mô hình nguy cơ"):
        probs, threshold = _probs(rows)
    return {"hba1c": A1C_AXIS, "glucose": GLUCOSE_AXIS, "threshold": threshold,
            "prob": [round(float(p), 4) for p in probs]}


@lru_cache(maxsize=1)
def _clinical():
    """Nút của lớp lâm sàng kèm tên đã bỏ dấu, để gõ "benh vong mac" vẫn ra; lớp gen có tên tiếng Anh nên để Neo4j tìm."""
    rows = [graph._node(r["n"]) for r in graph._read(CLINICAL, skip=SKIP)]
    return [(strip_accents(norm_text(n["name"])), n) for n in rows if n.get("name")]


@router.get("/suggest")
def suggest(q: str = Query(min_length=2, max_length=80)):
    want = strip_accents(norm_text(q))
    near = sorted((k.find(want), len(k), i) for i, (k, _) in enumerate(_clinical()) if want in k)[:SUGGESTIONS]
    found = [_clinical()[i][1] for *_, i in near]
    if len(found) < SUGGESTIONS:
        seen = {n["id"] for n in found}
        terms = [t for vi, en in PAIRS if want in strip_accents(vi) for t in (en, " ".join(en.split()[:2]))][:2] + [q.strip()]      # tên bệnh ở lớp y văn là tiếng Anh
        for term in terms:
            found += [n for n in (graph._node(r["n"]) for r in graph._read(SUGGEST, q=term, skip=SKIP)) if n["id"] not in seen and not seen.add(n["id"])]
    return found[:SUGGESTIONS]


@router.get("/path")
def path(a: str = Query(max_length=200), b: str = Query(max_length=200)):
    """Đường ngắn nhất giữa hai khái niệm, tối đa sáu bước."""
    if a == b:
        raise ValueError("Hãy chọn hai khái niệm khác nhau.")
    found = graph._read(PATH, a=a, b=b, skip=SKIP)
    if not found:
        return {"nodes": [], "links": [], "order": [], "cypher": [PATH]}
    p = found[0]["p"]
    links = [{"source": graph._node_id(r.start_node), "target": graph._node_id(r.end_node), "type": r.type}
             for r in p.relationships]
    return jsonable({"nodes": [graph._node(n) for n in p.nodes], "order": [graph._node_id(n) for n in p.nodes],
                     "links": links, "cypher": [PATH]})
