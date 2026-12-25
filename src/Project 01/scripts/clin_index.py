"""Đưa QĐ 5481/QĐ-BYT vào kho RAG: chia đoạn, nhúng e5 riêng phần mới, ghép embeddings, BM25, mentions, Neo4j.

Phần cũ giữ nguyên véc-tơ. Bản gốc của năm tệp chỉ mục được sao một lần vào models/kb/backup_p01 và luôn là gốc để ghép,
nên chạy lại cho cùng kết quả. Chạy: clin_index.py
"""
import json
import re
import shutil
import sys
import time
from pathlib import Path

import numpy as np
from scipy import sparse

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from dnx.common import hf_path, limit_threads, save_json  # noqa: E402
from dnx.kb import qd5481 as Q, store  # noqa: E402
from dnx.kb.text import chunk_doc, nfc  # noqa: E402
from dnx.mem import slot  # noqa: E402
from dnx.runlog import log_run  # noqa: E402
import kb_graph as G  # noqa: E402
import kb_index as I  # noqa: E402

BACKUP = store.IDX / "backup_p01"
FILES = (store.CHUNKS, store.EMB, store.BM25_M, store.BM25_V, store.MENTION, store.ENT_IDS)
SKIP_PAGES = set(range(2, 9)) | {76, 77}      # bìa trong, danh sách biên soạn, lời nói đầu, mục lục, tài liệu tham khảo
PART = re.compile(r"^(PHẦN \d+|PHỤ LỤC \d+)\s*([:.]|$)")
FIRST = {1: "QUYẾT ĐỊNH BAN HÀNH", 9: "DANH MỤC CÁC TỪ VIẾT TẮT"}
EXTRA = {"origin": "clinical"}


def backup():
    BACKUP.mkdir(parents=True, exist_ok=True)
    for f in FILES:
        if not (BACKUP / f.name).exists():
            shutil.copy2(f, BACKUP / f.name)


def marked_text():
    """Văn bản nối các trang, dòng PHẦN và PHỤ LỤC thành tiêu đề mục; kèm dãy từ có số trang in để định vị đoạn."""
    lines, words = [], []
    for pdf, printed, text in Q.pages():
        if pdf in SKIP_PAGES:
            continue
        head = None
        if pdf in FIRST:
            lines.append(f"== {FIRST[pdf]} ==")
        if pdf == 1:
            text = text.split("Nơi nhận")[0]
        if pdf == 9:
            text = text.replace(FIRST[9], "")
        for ln in (re.sub(r"\s+", " ", x).strip() for x in text.split("\n")):
            if not ln or re.fullmatch(r"(trang\s*)?\d{1,3}", ln, re.I):
                continue
            if PART.match(ln):
                head = ln
                continue
            if head:
                if ln.isupper() and len(ln) > 3 and not ln[0].isdigit():     # tiêu đề ngắt dòng
                    head += " " + ln
                    continue
                lines.append(f"== {head} ==")
                head = None
            lines.append(ln)
            words += [(w, printed if printed > 0 else None) for w in ln.split()]
    return "\n".join(lines), words


def make_chunks():
    text, words = marked_text()
    seq = [w for w, _ in words]
    rows, at = [], 0
    for i, (sec, t) in enumerate(chunk_doc(text, "bo_y_te")):
        w = t.split()
        lo = max(0, at - 60)
        pos = next((j for j in range(lo, len(seq)) if seq[j:j + 8] == w[:8]), None)
        if pos is None:
            raise ValueError(f"không định vị được đoạn {i}: {t[:80]}")
        at = pos
        rows.append({"chunk_id": f"{Q.DOC_ID}#{i}", "doc_id": Q.DOC_ID, "text": t, "title": Q.TITLE, "section": sec, "source": "bo_y_te", "url": Q.URL, "lang": "vi",
                     "words": len(w), "page": words[pos][1], "page_end": words[min(pos + len(w), len(words)) - 1][1]})
    return rows


def main():
    t0 = time.time()
    backup()
    new = make_chunks()
    old_lines = (BACKUP / store.CHUNKS.name).read_text(encoding="utf-8").rstrip("\n").split("\n")   # không dùng splitlines: văn bản có U+2028
    n0 = len(old_lines)
    store.CHUNKS.write_text("\n".join(old_lines + [json.dumps(r, ensure_ascii=False) for r in new]) + "\n", encoding="utf-8")
    from sentence_transformers import SentenceTransformer
    t1 = time.time()
    with slot(3, "e5 qd5481"):
        m = SentenceTransformer(hf_path("e5-base"), device="cpu")
        m.max_seq_length = 320
        v = m.encode([f"passage: {r['title']}. {r['text']}" for r in new], batch_size=16, normalize_embeddings=True, convert_to_numpy=True).astype(np.float16)
    sec_emb = time.time() - t1
    emb = np.concatenate([np.load(BACKUP / store.EMB.name), v])
    assert emb.shape == (n0 + len(new), 768)
    np.save(store.EMB, emb)
    I.do_bm25()
    gaz = store.gazetteer()
    ents = json.loads((BACKUP / store.ENT_IDS.name).read_text(encoding="utf-8"))
    idx = {e: i for i, e in enumerate(ents)}
    found = link(new, gaz)
    cols, ptr = [], [0]
    for f in found:
        cols += [idx.setdefault(e, len(idx)) for e in f]
        ptr.append(len(cols))
    old = sparse.load_npz(BACKUP / store.MENTION.name).tocsr()
    old.resize((n0, len(idx)))
    add = sparse.csr_matrix((np.ones(len(cols), np.float32), np.array(cols, np.int32), np.array(ptr, np.int64)), shape=(len(new), len(idx)))
    sparse.save_npz(store.MENTION, sparse.vstack([old, add]).tocsc())
    store.ENT_IDS.write_text(json.dumps(list(idx), ensure_ascii=False), encoding="utf-8")
    to_neo4j(new, found)
    w = [r["words"] for r in new]
    s = {"pages_pdf": 77, "chunks_before": n0, "chunks_new": len(new), "chunks_total": n0 + len(new), "words_median": float(np.median(w)), "words_max": max(w), "words_min": min(w),
         "sections": len({r["section"] for r in new}), "mentions_new": sum(map(len, found)), "embed_seconds": sec_emb, "seconds": time.time() - t0, "embed_reused": n0}
    save_json("clin_index", s)
    log_run("kb", "qd5481", "e5-base+bm25+mentions", "sentence-transformers", {"chunks_new": len(new)}, s["seconds"])
    print(s)


def link(new, gaz):
    return [list(G.scan(G.TOK.findall(nfc(f"{r['title']}. {r['text']}").lower()), gaz)) for r in new]


def reload_neo4j():
    """Nạp lại đoạn văn vào Neo4j từ chunks.jsonl, dùng khi lớp lâm sàng vừa được dựng lại."""
    new = [r for r in store.chunks()[0] if r["doc_id"] == Q.DOC_ID]
    to_neo4j(new, link(new, store.gazetteer()))


def to_neo4j(new, found):
    store.cypher("MATCH (n {origin:'clinical'}) WHERE n:Chunk OR n:Document DETACH DELETE n")
    store.cypher("""MERGE (d:Document {id:$id}) SET d.title=$t, d.lang='vi', d.origin='clinical' WITH d
        MATCH (s:Source {id:'S:bo_y_te'}) MERGE (d)-[r:FROM_SOURCE]->(s) SET r.origin='clinical'
        WITH d MATCH (g:Guideline {id:'GD:qd5481'}) MERGE (d)-[e:SAME_AS]->(g) SET e.origin='clinical'""", id=Q.DOC_ID, t=Q.TITLE)
    store.cypher("""UNWIND $rows AS r CREATE (c:Chunk) SET c = r.p WITH c, r MATCH (d:Document {id:$id}) CREATE (c)-[:PART_OF {origin:'clinical'}]->(d)""", id=Q.DOC_ID,
                 rows=[{"p": {"id": r["chunk_id"], "title": r["title"], "section": r["section"], "source": r["source"], "lang": "vi", "words": r["words"], "page": r["page"],
                              "preview": r["text"][:220], **EXTRA}} for r in new])
    store.cypher("UNWIND $rows AS r MATCH (c:Chunk {id:r.c}) MATCH (e:Entity {id:r.e}) CREATE (c)-[:MENTIONS {origin:'clinical'}]->(e)",
                 rows=[{"c": r["chunk_id"], "e": e} for r, f in zip(new, found) for e in f])
    # Khuyến cáo -> đoạn văn chứa câu trích của nó
    flat = [(r["chunk_id"], Q.squash(r["text"])) for r in new]
    rules = store.cypher("MATCH (n:GuidelineRule {origin:'clinical'}) WHERE n.page IS NOT NULL RETURN n.id AS id, n.quote AS q")
    ev = [{"a": x["id"], "b": next((c for c, t in flat if Q.squash(x["q"]) in t), None)} for x in rules]
    store.cypher("UNWIND $rows AS r MATCH (a:GuidelineRule {id:r.a}) MATCH (b:Chunk {id:r.b}) CREATE (a)-[:EVIDENCED_BY {origin:'clinical'}]->(b)", rows=[x for x in ev if x["b"]])
    print("khuyến cáo có đoạn bằng chứng", sum(x["b"] is not None for x in ev), "/", len(ev))


if __name__ == "__main__":
    limit_threads(8)
    main()
