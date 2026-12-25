MATCH (p:Patient {id: 'BN01'})-[:DANG_DUNG]->(t:Drug)
      -[c:CHONG_CHI_DINH_KHI|TANG_NGUY_CO]->(n:Condition)
OPTIONAL MATCH (p)-[:SU_DUNG]->(x:RiskSubstance)-[:TANG_NGUY_CO]->(n)
RETURN t.name AS thuoc, type(c) AS canh_bao, n.name AS khi,
       c.rule AS quy_tac, x.name AS trung_voi
ORDER BY canh_bao, khi
