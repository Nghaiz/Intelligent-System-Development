MATCH (a:Chunk)-[:MENTIONS]->(e:Entity)<-[:ABOUT]-(b:Chunk)
WHERE a.dataset = 'hotpot' AND a <> b
RETURN a.title AS from_doc, e.name AS bridge, b.title AS to_doc
LIMIT $k
