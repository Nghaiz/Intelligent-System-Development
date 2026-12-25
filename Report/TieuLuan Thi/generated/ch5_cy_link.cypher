CALL db.index.fulltext.queryNodes('entity_names', $lucene)
YIELD node AS e, score
WHERE e.dataset = $ds
RETURN e.id AS id, e.name AS name, score
ORDER BY score DESC LIMIT $n
