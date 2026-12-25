MATCH (a:Entity)-[r:TUONG_TAC_NGUY_HIEM|TANG_NGUY_CO]->(b:Entity)
WHERE a.id IN $ids
RETURN a.name AS chu_the, type(r) AS quan_he, b.name AS doi_tuong,
       r.effect AS hau_qua, r.source AS nguon
ORDER BY quan_he DESC, chu_the, doi_tuong
