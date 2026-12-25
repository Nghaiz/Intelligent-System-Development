MATCH (p:Patient {id: 'BN01'})-[:MAC_BENH]->(:Disease)
      <-[:DIEU_TRI]-(t:Drug)
WHERE NOT EXISTS {
  (t)-[:TUONG_TAC_NGUY_HIEM]->(:RiskSubstance)<-[:SU_DUNG]-(p) }
RETURN t.name AS thuoc ORDER BY thuoc
