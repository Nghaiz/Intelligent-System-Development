MATCH (c:Company)-[:IN_SECTOR]->(s:Sector)
MATCH (c)-[:HAS_YEAR]->(y:YearStat {year: $year})
WITH s, c, y ORDER BY y.ret_pct DESC
WITH s, collect({ticker: c.ticker, ret: y.ret_pct})[0] AS top
RETURN s.name AS sector, top.ticker AS ticker, top.ret AS ret_pct
ORDER BY ret_pct DESC
