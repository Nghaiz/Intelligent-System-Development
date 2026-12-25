UNWIND $seeds AS sid
MATCH (s:Entity {id: sid})
CALL (s) {
  MATCH (s)-[r]-(m:Entity)
  RETURN m ORDER BY type(r), m.id LIMIT $fanout
}
WITH collect(DISTINCT s) + collect(DISTINCT m) AS nodes
UNWIND nodes AS n
MATCH (c:Chunk)-[:ABOUT|MENTIONS]->(n)
WITH c, count(DISTINCT CASE WHEN n.id IN $linked THEN n END) AS hits
WITH c, hits, vector.similarity.cosine(c.embedding, $vec) AS sim
RETURN c.id AS id, sim + $boost * hits AS score, hits, sim
ORDER BY score DESC LIMIT $k
