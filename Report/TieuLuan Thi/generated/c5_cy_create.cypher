MERGE (p:Patient {id: 'BN01'})
  SET p.name = 'Nguyễn Văn A', p.age = 52, p.bmi = 26.5
MERGE (d:Disease {id: 'DTD_Tip2'})
  SET d.name = 'Đái tháo đường típ 2', d.icd10 = 'E11'
MERGE (p)-[r:MAC_BENH]->(d)
  SET r.date = date('2026-10-20'), r.guideline = 'QĐ 5481/QĐ-BYT'
