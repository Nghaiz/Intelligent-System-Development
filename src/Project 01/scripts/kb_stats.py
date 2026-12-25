"""Đếm lại kho đoạn văn từ data/kb/chunks.jsonl và ghi outputs/metrics/kb_chunks.json."""
import json
import statistics
import sys
from collections import Counter, defaultdict
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import DATA, METRICS, save_json  # noqa: E402

old = json.loads((METRICS / "kb_chunks.json").read_text(encoding="utf-8"))
source, lang, docs, words = Counter(), Counter(), defaultdict(set), []
with (DATA / "kb" / "chunks.jsonl").open(encoding="utf-8") as f:
    for line in f:
        r = json.loads(line)
        source[r["source"]] += 1
        lang[r["lang"]] += 1
        docs[r["source"]].add(r["doc_id"])
        words.append(int(r["words"]))
save_json("kb_chunks", {**old, "chunks": len(words), "by_source": dict(source), "by_lang": dict(lang),
                        "docs": sum(map(len, docs.values())), "docs_by_source": {k: len(v) for k, v in docs.items()},
                        "words_mean": statistics.fmean(words), "words_median": statistics.median(words),
                        "words_max": max(words), "words_min": min(words)})
print(len(words), dict(source))
