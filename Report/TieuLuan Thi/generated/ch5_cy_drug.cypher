MATCH (c:Compound)-[:TREATS]->(d:Disease {id: $disease})
MATCH (c)-[:BINDS]->(g:Gene)<-[:ASSOCIATES]-(d)
RETURN c.name AS compound, g.name AS gene
ORDER BY compound, gene
