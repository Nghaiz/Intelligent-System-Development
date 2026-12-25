"""Treatment: chọn bậc điều trị theo QĐ 5481/QĐ-BYT rồi sửa phương án theo vi phạm RuleGuard trả về.

Treatment chỉ xét hiệu quả và lợi ích cơ quan đích; giới hạn thận, rượu, thai kỳ và trùng cơ chế thuộc quyền RuleGuard,
nên phương án vòng đầu có thể bị trả lại. Tác tử không tính liều, chỉ nêu trần liều lấy từ nguồn.
"""
from .diagnosis import SOURCE as DX_SOURCE

GLUCOSE_DRUGS = ("metformin", "sglt2", "glp1", "dpp4", "tzd", "sulfonylurea", "acarbose", "insulin")
P22, P23 = "QĐ 5481/QĐ-BYT, trang 22 (mục 4.2a)", "QĐ 5481/QĐ-BYT, trang 23 (mục 4.2)"
FIG2 = "QĐ 5481/QĐ-BYT, trang 21 (Hình 2)"
EARLY_GAP = 1.5           # ADA 2025, mục 9: HbA1c cao hơn mục tiêu từ 1,5 điểm thì cân nhắc phối hợp sớm
EARLY_SOURCE = "ADA Standards of Care in Diabetes 2025, Section 9; QĐ 5481/QĐ-BYT, trang 23 (mục 4.2c)"
INSULIN_A1C, INSULIN_GLUCOSE = 9.0, 300
SAME_MECHANISM = {"dpp4": {"glp1"}, "glp1": {"dpp4"}}
NOTE = "Tham khảo để trao đổi với bác sĩ, không phải đơn thuốc."
TESTS = {"hba1c": {"test": "HbA1c", "why": "phản ánh đường huyết khoảng 3 tháng, là tiêu chí chẩn đoán và mục tiêu điều trị"},
         "glucose": {"test": "Đường huyết lúc đói", "why": "tiêu chí chẩn đoán, cần nhịn ăn ít nhất 8 giờ"},
         "egfr": {"test": "Creatinin và eGFR", "why": "quyết định được dùng metformin, SGLT2i hay không và trần liều"},
         "uacr": {"test": "Tỉ số albumin/creatinin niệu", "why": "tầm soát biến chứng thận ngay khi chẩn đoán (QĐ 5481, trang 49)"},
         "alt": {"test": "AST, ALT", "why": "có bệnh gan nên cần đánh giá trước khi chọn thuốc"}}
# Hình 2 của QĐ 5481: thứ tự ưu tiên khi cần thêm thuốc, theo vấn đề chiếm ưu thế
PATHS = {"hf": ("suy tim chiếm ưu thế", ("sglt2", "glp1", "dpp4", "insulin")),
         "ckd": ("bệnh thận mạn chiếm ưu thế", ("sglt2", "glp1", "dpp4", "insulin")),
         "ascvd": ("bệnh tim mạch do xơ vữa chiếm ưu thế", ("glp1", "sglt2", "dpp4", "insulin")),
         "weight": ("cần giảm cân", ("sglt2", "glp1", "dpp4", "insulin")),
         "hypo": ("cần tránh hạ đường huyết", ("dpp4", "sglt2", "glp1", "tzd", "insulin"))}
ORGAN = ("hf", "ckd", "ascvd")
OVERWEIGHT = 25


def empty(status, tier, target=None, missing=()):
    return {"status": status, "tier": tier, "target": target, "items": [], "avoided": [], "missing_tests": list(missing), "revisions": []}


def missing_tests(p):
    keys = [k for k in ("hba1c", "glucose") if p.get(k) is None or (k == "glucose" and p.get("glucose_kind") == "random")]
    if p.get("egfr") is None:
        keys.append("egfr")
    if "ckd" in p.get("comorbidities", []):
        keys.append("uacr")
    if "liver" in p.get("comorbidities", []):
        keys.append("alt")
    return [TESTS[k] for k in keys]


def pathway(p):
    co = p.get("comorbidities", [])
    for k in ORGAN:
        if k in co:
            return k
    return "weight" if (p.get("bmi") or 0) >= OVERWEIGHT and (p.get("age") or 0) < 65 else "hypo"


def _item(catalog, drug, role, reason, source):
    d = catalog.get(drug, {})
    return {"drug_id": drug, "name": d.get("name", drug), "drug_class": d.get("drug_class", ""), "role": role,
            "dose_note": d.get("dose_note") or "Trần liều chưa có trong nguồn, xem tờ hướng dẫn sử dụng.", "reason": reason,
            "source": source or d.get("source", "")}


def _next(order, have, banned):
    """Thuốc kế tiếp trong lộ trình; không tự né trùng cơ chế, việc đó RuleGuard kiểm bằng luật PLN-01."""
    return next((d for d in order if d not in have and d not in banned), None)


def locked(p, dx, urgent):
    """Lý do khóa thuốc kê đơn, hoặc None. Khóa là mặc định khi chưa có căn cứ xét nghiệm."""
    if urgent:
        return "Đang có dấu hiệu khẩn cấp, xử trí trước khi bàn thuốc"
    if dx["code"] == "unknown":
        return "Chưa đủ xét nghiệm"
    if p.get("pregnant"):
        return "Đang mang thai, cần bác sĩ sản khoa và nội tiết"
    if (p.get("age") or 99) < 18:
        return "Dưới 18 tuổi, ngoài phạm vi của phác đồ người lớn"
    return None


def propose(p, dx, target, catalog, urgent=False, catabolic=False):
    """Phương án vòng đầu."""
    why = locked(p, dx, urgent)
    tests = missing_tests(p)
    if why:
        return empty("locked", why, target if dx["code"] == "diabetes" else None, tests)
    if dx["code"] == "normal" and not set(p["meds"]) & set(GLUCOSE_DRUGS):
        return empty("none", "Chưa cần can thiệp thuốc", None, tests)
    if dx["code"] == "prediabetes" and not set(p["meds"]) & set(GLUCOSE_DRUGS):
        return empty("lifestyle", "Thay đổi lối sống, kiểm tra lại hằng năm", None, tests)
    return _draft(p, target, catalog, tests, catabolic)


def _draft(p, target, catalog, tests, catabolic):
    current = [m for m in p["meds"] if m in GLUCOSE_DRUGS]
    path = pathway(p)
    label, order = PATHS[path]
    goal = target.get("hba1c_max") or 7.0
    a1c, glucose = p.get("hba1c"), p.get("glucose") or 0
    over = a1c >= goal if a1c is not None else glucose > (target.get("fpg_max") or 130)
    items = [_item(catalog, m, "đang dùng", "Đang dùng, giữ nếu còn dung nạp và không có chống chỉ định.", P23) for m in current]
    if "metformin" not in current and (over or not current):
        items.insert(0, _item(catalog, "metformin", "đầu tay", "Lựa chọn đầu tiên cùng với thay đổi lối sống.", P22))
    have = {i["drug_id"] for i in items}
    tier = "Bậc 1: metformin và lối sống" if len(items) == 1 else f"Đang dùng {len(current)} nhóm thuốc"
    if path in ORGAN and not have & {"sglt2", "glp1"}:
        add = _next(order, have, ())
        items.append(_item(catalog, add, "bảo vệ tim thận", f"Có {label}: ưu tiên nhóm này, không phụ thuộc mức HbA1c.", P23))
        have.add(add)
        tier = f"Bậc 2: thêm thuốc vì {label}"
    elif over and (current or (a1c is not None and a1c >= goal + EARLY_GAP)):
        add = _next(order, have, ())
        if add:
            src = FIG2 if current else EARLY_SOURCE
            why = "HbA1c chưa đạt mục tiêu với thuốc đang dùng" if current else "HbA1c cao hơn mục tiêu từ 1,5 điểm nên cân nhắc phối hợp sớm"
            items.append(_item(catalog, add, "thêm vào", f"{why}; {label}.", src))
            have.add(add)
        tier = f"Bậc {min(3, len(items))}: phối hợp thuốc, {label}"
    if "insulin" not in have and (catabolic or (a1c or 0) >= INSULIN_A1C or glucose >= INSULIN_GLUCOSE):
        items.append(_item(catalog, "insulin", "cân nhắc sớm", "HbA1c từ 9 %, đường huyết từ 300 mg/dL hoặc sụt cân: hướng dẫn gợi ý "
                           "cân nhắc insulin sớm, bác sĩ quyết định.", P23 + " f"))
        tier = "Bậc 3: cân nhắc insulin sớm"
    if not over and current and len(items) == len(current):
        tier = "Đang đạt mục tiêu, duy trì"
    return {**empty("draft", tier, target, tests), "items": items, "pathway": path, "note": NOTE, "source": f"{DX_SOURCE}; {FIG2}"}


def revise(plan, violations, p, catalog, round_no):
    """Sửa theo từng vi phạm: chống chỉ định thì bỏ và tìm thuốc kế tiếp, vượt trần thì ghi lại trần, trùng cơ chế thì bỏ bớt."""
    items, avoided, changes = list(plan["items"]), list(plan["avoided"]), []
    banned = {a["drug_id"] for a in avoided}
    for v in violations:
        idx = next((i for i, x in enumerate(items) if x["drug_id"] == v["drug_id"]), None)
        if idx is None:
            continue
        old = items[idx]
        if v["action"] == "reduce":
            cap = v.get("max_mg_day")
            note = f"Trần {cap:,} mg/ngày ở mức eGFR này.".replace(",", ".") if cap else "Cần giảm liều, bác sĩ định mức."
            items[idx] = {**old, "dose_note": note, "cap_mg_day": cap, "reason": old["reason"] + " " + v["message"], "source": v["source"]}
            changes.append(f"{old['name']}: hạ trần liều" + (f" còn {cap:,} mg/ngày".replace(",", ".") if cap else ""))
            continue
        items.pop(idx)
        banned.add(old["drug_id"])
        avoided.append({"drug_id": old["drug_id"], "name": old["name"], "reason": v["message"], "source": v["source"],
                        "was_current": old["role"] == "đang dùng"})
        changes.append(f"bỏ {old['name']}")
        have = {i["drug_id"] for i in items}
        if old["role"] in ("bảo vệ tim thận", "thêm vào", "đầu tay") and v["action"] == "avoid" and not have & {"sglt2", "glp1", "dpp4"}:
            new = _next(PATHS[plan["pathway"]][1], have, banned)
            if new:
                items.append(_item(catalog, new, "thay thế", f"Thay cho {old['name']} vì thuốc đó không phù hợp với hồ sơ.", FIG2))
                changes.append(f"thay bằng {items[-1]['name']}")
    rev = {"round": round_no, "violations": [{k: v[k] for k in ("id", "message", "path", "source")} for v in violations],
           "changes": changes}
    return {**plan, "items": items, "avoided": avoided, "revisions": plan["revisions"] + [rev]}
