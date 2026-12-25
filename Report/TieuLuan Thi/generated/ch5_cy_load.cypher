UNWIND $rows AS r
MATCH (a:Entity {id: r.source}), (b:Entity {id: r.target})
CALL apoc.merge.relationship(a, r.type, {}, r.props, b, {}) YIELD rel
RETURN count(rel) AS n
