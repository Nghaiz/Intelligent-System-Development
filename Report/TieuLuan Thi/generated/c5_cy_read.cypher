MATCH (p:Patient {id: 'BN01'})-[r:MAC_BENH]->(d:Disease)
RETURN p.name AS ho_ten, p.age AS tuoi, d.name AS benh,
       d.icd10 AS ma_icd, toString(r.date) AS ngay
