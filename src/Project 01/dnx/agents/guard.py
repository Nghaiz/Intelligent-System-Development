"""RuleGuard của luồng phân tích: soát phương án bằng bộ luật và cạnh an toàn thuốc trên Neo4j, rồi gộp cảnh báo cho người đọc."""
SEVERITY = {"warn": "warning", "warning": "warning", "urgent": "urgent", "info": "info"}
RANK = {"urgent": 0, "warning": 1, "info": 2}
FIXABLE = ("avoid", "reduce", "duplicate")
LOCK_RULES = {"URG-01", "URG-02", "URG-04", "URG-05", "URG-06", "URG-07", "URG-08"}
# luật tĩnh trùng ý với cạnh đồ thị: khi đồ thị đã báo cùng thuốc thì bỏ dòng luật cho đỡ lặp
SAME_AS_GRAPH = {"MED-01": "metformin", "MED-02": "metformin", "MED-08": "acei_arb", "MED-10": "nsaid"}


def action_of(row):
    """Hành động của một dòng drug_safety; suy từ loại cạnh nếu nguồn không ghi."""
    if row.get("action"):
        return row["action"]
    return "avoid" if "CONTRAINDICATED_IN" in str(row.get("path")) else "caution"


def violations(rows, fired, plan):
    """Chỉ giữ vi phạm mà Treatment sửa được, trên thuốc còn trong phương án; cùng thuốc thì giữ vi phạm nặng nhất."""
    caps = {i["drug_id"]: i.get("cap_mg_day") for i in plan["items"]}
    found = [{"id": r["id"], "drug_id": r["drug_id"], "action": action_of(r), "max_mg_day": r.get("max_mg_day"),
              "message": r["message"], "path": r.get("path", ""), "source": r["source"]} for r in rows]
    found += [{"id": r["rule_id"], "drug_id": r["drug_id"], "action": r["action"], "max_mg_day": None, "message": r["message"],
               "path": r["rule_id"], "source": r["source"]} for r in fired if r.get("action")]
    best = {}
    for v in found:
        d = v["drug_id"]
        if v["action"] not in FIXABLE or d not in caps:
            continue
        if v["action"] == "reduce" and caps[d] is not None and caps[d] <= (v["max_mg_day"] or caps[d]):
            continue    # đã hạ trần ở vòng trước
        if d not in best or FIXABLE.index(v["action"]) < FIXABLE.index(best[d]["action"]):
            best[d] = v
    return list(best.values())


def alerts(rows, fired, extra=()):
    """Danh sách cảnh báo cuối cùng, khẩn trước."""
    from_graph = {r["drug_id"] for r in rows}
    out = [{"id": r["id"], "severity": SEVERITY[r["severity"]], "message": r["message"], "source": r["source"],
            "path": r.get("path", "")} for r in rows]
    out += [{"id": r["rule_id"], "severity": SEVERITY[r["severity"]], "message": r["message"], "source": r["source"],
             "path": "; ".join(f"{k} = {v}" for k, v in r["fired_on"].items() if not k.endswith("_threshold"))}
            for r in fired if SAME_AS_GRAPH.get(r["rule_id"]) not in from_graph and r["group"] != "plan"]
    out += list(extra)
    seen, uniq = set(), []
    for a in sorted(out, key=lambda a: RANK[a["severity"]]):
        if a["message"] not in seen:
            seen.add(a["message"])
            uniq.append(a)
    return uniq


CONFLICT = {"model_low_lab_high": ("CONFLICT-01", "Mô hình cho xác suất dưới ngưỡng nhưng xét nghiệm đã đạt ngưỡng chẩn đoán. Kết luận theo xét nghiệm, "
                                   "cần bác sĩ xem lại."),
            "model_high_lab_low": ("CONFLICT-02", "Mô hình cho xác suất trên ngưỡng nhưng xét nghiệm chưa đạt ngưỡng chẩn đoán. Kết luận theo xét nghiệm, "
                                   "nên làm lại xét nghiệm và để bác sĩ xem.")}


def conflict_alert(kind, rows):
    """rows: các ngưỡng Knowledge lấy từ kho tri thức, đưa vào path làm căn cứ."""
    code, message = CONFLICT[kind]
    cites = "; ".join(f"{r['test']} {r['op']} {str(r['value']).replace('.', ',')} {r['unit']}" for r in rows[:4])
    source = next((r.get("url") for r in rows if r.get("url")), None) or "Ngưỡng chẩn đoán trong kho tri thức"
    return {"id": code, "severity": "warning", "message": message, "source": source, "path": cites}
