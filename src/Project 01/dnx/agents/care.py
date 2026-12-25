"""Bốn tác tử sau phương án: Nutrition, Lifestyle, Pharmacy, FollowUp. Hàm thuần, dữ liệu đồ thị được truyền vào."""
import re

from . import menu

QD = "QĐ 5481/QĐ-BYT"
P27, P28, P29, P30, P31, P32 = (f"{QD}, trang {n}" for n in (27, 28, 29, 30, 31, 32))
KCAL_PER_KG = ((18.5, 30), (30, 25), (99, 20))     # trong khoảng 20-30 kcal/kg cân nặng lý tưởng của QĐ 5481
CARB_PCT, FAT_PCT, PROTEIN_PCT = 55, 27, 18
RENAL_PROTEIN_G_KG, CARB_MIN_G = 0.8, 130
FAT_RANGE = (20, 30)
MAX_FOODS = 4
HYPO_DRUGS = {"insulin", "sulfonylurea"}
ADULT = 18


def energy(height_cm, bmi, ckd):
    """(cân nặng lý tưởng, kcal/kg, kcal mỗi ngày, tỉ lệ ba chất); bệnh thận thì hạ đạm về 0,8 g/kg."""
    ideal = (height_cm / 100) ** 2 * 22
    per = next(k for hi, k in KCAL_PER_KG if (bmi or 22) < hi)
    kcal = int(round(ideal * per / 50) * 50)
    carb, fat, protein = CARB_PCT, FAT_PCT, PROTEIN_PCT
    if ckd:
        protein = min(PROTEIN_PCT, round(100 * RENAL_PROTEIN_G_KG * ideal * 4 / kcal))
        fat = min(FAT_RANGE[1], fat + PROTEIN_PCT - protein)
        carb = 100 - protein - fat
    return ideal, per, kcal, {"carb_pct": carb, "protein_pct": protein, "fat_pct": fat}


def _menus(p, kcal, pct, ckd, snack):
    """(ba kiểu thực đơn, lý do khi không lập được)."""
    if p.get("pregnant") or (p.get("age") or ADULT) < ADULT:
        return [], "Thai kỳ và người dưới 18 tuổi cần khẩu phần riêng do chuyên gia dinh dưỡng lập."
    if kcal is None:
        return [], "Cần chiều cao để tính năng lượng trước khi lập thực đơn."
    return menu.build(kcal, pct["protein_pct"], ckd, snack), None


def nutrition(p, dx, swaps, symptoms=()):
    ckd = "ckd" in p["comorbidities"]
    kcal, basis, pct = None, "Cần chiều cao để tính cân nặng lý tưởng.", None
    if p.get("height_cm"):
        ideal, per, kcal, pct = energy(p["height_cm"], p.get("bmi"), ckd)
        basis = f"Cân nặng lý tưởng {ideal:.1f} kg × {per} kcal/kg ({P29})".replace(".", ",", 1)
        if kcal * pct["carb_pct"] / 400 < CARB_MIN_G:
            basis += f"; vẫn giữ tối thiểu {CARB_MIN_G} g đường bột mỗi ngày"
    snack = bool(set(p.get("meds") or ()) & HYPO_DRUGS)
    menus, why = _menus(p, kcal, pct, ckd, snack)
    notes = [{"text": "Ưu tiên rau, đậu, ngũ cốc nguyên hạt; bớt bánh kẹo, mứt sấy, nước ngọt.", "source": P29},
             {"text": "Ăn đủ bữa, không thay đổi khẩu phần quá nhanh.", "source": P28}]
    if "sụt cân ngoài ý muốn" in symptoms:
        notes.append({"text": "Đang sụt cân ngoài ý muốn: chưa đặt mục tiêu giảm cân, cần tìm nguyên nhân trước.", "source": P28})
    elif (p.get("bmi") or 0) >= 23:
        notes.append({"text": "Đang thừa cân theo ngưỡng BMI 23: hướng dẫn đặt mục tiêu giảm 5 đến 10 % cân nặng trong 3 đến 6 tháng, "
                              "bớt 250 đến 500 kcal mỗi ngày theo từng giai đoạn.", "source": P28})
    if ckd:
        notes.append({"text": "Có biến chứng thận: đạm khoảng 0,8 g cho mỗi kg cân nặng, bác sĩ chỉnh theo giai đoạn.", "source": P30})
    if p.get("hypertension"):
        notes.append({"text": "Có tăng huyết áp: ăn nhạt, dưới 5 g muối mỗi ngày, hạn chế đồ muối và thực phẩm chế biến sẵn.", "source": P31})
    if p.get("alcohol") in ("sometimes", "regular"):
        notes.append({"text": "Rượu bia có thể gây hạ đường huyết; nếu uống thì không quá 1 đến 2 đơn vị mỗi ngày, mỗi đơn vị bằng 300 mL bia.",
                      "source": P31})
    if snack:
        notes.append({"text": "Đang dùng thuốc dễ gây hạ đường huyết: đặt bữa phụ vào lúc hay bị hạ đường huyết, khoảng 10 đến 15 % năng lượng cả ngày."
                              + (" Có bệnh thận thì hỏi bác sĩ về bữa phụ." if ckd else ""), "source": P32})
    src = menu.catalog()
    return {"kcal": kcal, "kcal_basis": basis, "macros": pct, "renal_adjusted": ckd, "notes": notes, "swaps": swaps, "menus": menus, "menu_why": why,
            "menu_source": src["source"], "menu_url": src["url"]}


INSULIN_WHEN = ("Trước bữa sáng", "Trước bữa tối")
ORAL_WHEN = ("Lúc đói buổi sáng", "Sau bữa ăn chính 1 đến 2 giờ", "Trước khi đi ngủ")
DAYS = 30


def monitoring(dx, drugs, targets):
    """Lịch tự đo đường huyết cho người bệnh ngoại trú theo phần 10 của QĐ 5481."""
    if dx["code"] != "diabetes" and not drugs:
        why = {"prediabetes": "Tiền đái tháo đường chưa cần tự đo hằng tuần; theo dõi bằng xét nghiệm định kỳ.",
               "unknown": "Chưa có kết luận chẩn đoán; làm HbA1c và đường huyết lúc đói trước."}.get(dx["code"], "Xét nghiệm chưa ở ngưỡng bệnh nên chưa cần tự đo.")
        return {"needed": False, "why": why, "schedule": [], "times_per_week": 0, "strips_per_month": 0, "targets": [], "source": f"{QD}, trang 56"}
    if "insulin" in drugs:
        when, per_week, page = INSULIN_WHEN, 14, "56, 57"
        why = "Mức cho insulin nền, có hoặc không kèm thuốc uống: 2 lần mỗi ngày. Tiêm 2 đến 3 mũi thì đo 3 lần, nhiều mũi hơn thì đo 4 lần mỗi ngày."
    elif "sulfonylurea" in drugs:
        when, per_week, page = INSULIN_WHEN, 14, "56, 57"
        why = ("Sulfonylurea được xếp cùng nhóm dễ gây hạ đường huyết với insulin nhưng văn bản không ghi số lần đo riêng; "
               "ở đây lấy mức thấp nhất của nhóm, bác sĩ có thể giảm khi đường huyết ổn định.")
    else:
        when, per_week, page = ORAL_WHEN, 3, "17, 56"
        why = "Không dùng insulin hay sulfonylurea: 2 đến 3 lần mỗi tuần, luân phiên các thời điểm."
    rows = [{"when": "Lúc đói", "range": targets["fpg"], "source": targets["source"]}] if targets else []
    rows.append({"when": "Sau ăn 1 đến 2 giờ", "range": "dưới 180 mg/dL", "source": f"{QD}, trang 19"})
    return {"needed": True, "why": why, "schedule": list(when), "times_per_week": per_week, "strips_per_month": round(per_week * DAYS / 7), "targets": rows,
            "extra": "Đo thêm khi có dấu hiệu hạ đường huyết hoặc khi đổi chế độ ăn, luyện tập.", "source": f"{QD}, trang {page}"}


def _pages(rows):
    return f"{QD}, trang {', '.join(str(n) for n in sorted({r['page'] for r in rows}))}" if rows else QD


def hypo(drugs, signs, steps):
    risky = [n for k, n in (("insulin", "insulin"), ("sulfonylurea", "sulfonylurea")) if k in drugs]
    why = f"Đang dùng hoặc được đề xuất {' và '.join(risky)}, nhóm thuốc dễ gây hạ đường huyết." if risky else \
        "Hồ sơ không có insulin hay sulfonylurea nên ít khi hạ đường huyết."
    return {"at_risk": bool(risky), "why": why, "signs": [r["text"] for r in signs], "steps": [r["text"] for r in steps], "source": _pages([*signs, *steps])}


def lifestyle(p, dx, symptoms, plan, guide=None, targets=None):
    """guide: {chủ đề: các khuyến cáo của QĐ 5481}, gồm hypo_sign, hypo_step, foot_care."""
    guide = guide or {}
    drugs = {i["drug_id"] for i in (plan or {}).get("items", [])} | set(p["meds"])
    elderly = (p.get("age") or 0) >= 65
    items = [{"title": "Đi bộ", "text": "150 phút mỗi tuần, chẳng hạn 30 phút mỗi ngày, không nghỉ hai ngày liền. Có thể chia thành 10 đến 15 phút "
                                       "sau mỗi bữa ăn.", "source": P28},
             {"title": "Tập kháng lực", "text": "2 đến 3 buổi mỗi tuần với dây thun hoặc tạ nhẹ.", "source": P28},
             {"title": "Bớt ngồi", "text": "Đứng dậy đi lại sau mỗi 20 đến 30 phút ngồi.", "source": P28}]
    if dx["code"] == "diabetes" or drugs & {"insulin", "sulfonylurea"}:
        items.append({"title": "Khi nào không tập", "text": "Hoãn tập nếu đường huyết trên 14,0 hoặc dưới 5,5 mmol/L, hoặc thấy đói, mệt.", "source": P27})
        items.append({"title": "Bàn chân", "text": "Đi giày vừa chân khi tập và tự xem bàn chân mỗi ngày.", "source": P27})
    if drugs & {"insulin", "sulfonylurea"}:
        items.append({"title": "Phòng hạ đường huyết", "text": "Đo đường huyết trước và sau khi tập, mang theo đồ ăn có đường.", "source": P27})
    if p.get("smoking") == "current" or p.get("smoker") == 1 and p.get("smoking") is None:
        items.append({"title": "Thuốc lá", "text": "Ngừng hút thuốc; hỏi bác sĩ về hỗ trợ cai.", "source": f"{QD}, trang 18"})
    if p.get("alcohol") == "regular":
        items.append({"title": "Rượu bia", "text": "Đang uống thường xuyên: giảm dần và báo bác sĩ, nhất là khi dùng metformin.", "source": P31})
    if "nhìn mờ" in symptoms:
        items.append({"title": "Khám mắt", "text": "Có nhìn mờ: đi khám đáy mắt trước khi tập nặng.", "source": P27})
    intensity = "nhẹ đến vừa, có người đi cùng nếu dễ ngã" if elderly or "hf" in p["comorbidities"] else "vừa, vẫn nói chuyện được khi tập"
    return {"fitt": {"frequency": "ít nhất 5 ngày mỗi tuần", "intensity": intensity, "time": "30 phút mỗi ngày, tổng 150 phút mỗi tuần",
                     "type": "đi bộ, bơi; thêm kháng lực 2 đến 3 buổi"}, "items": items, "monitoring": monitoring(dx, drugs, targets),
            "hypo": hypo(drugs, guide.get("hypo_sign", []), guide.get("hypo_step", [])),
            "foot_care": [{"text": r["text"], "source": r["source"]} for r in guide.get("foot_care", [])] if dx["code"] == "diabetes" or drugs else []}


PHARM_LOCKED = "Chưa đủ căn cứ để tra thuốc kê đơn, chỉ hiện thiết bị theo dõi."
PHARM_LIFESTYLE = "Ở mức này chưa cần thuốc kê đơn, chỉ hiện thiết bị theo dõi."
PHARM_OPEN = "Danh mục để tham khảo tên và giá niêm yết. Thuốc kê đơn chỉ được mua khi có đơn của bác sĩ."


COST_NOTE = ("Giá thuốc là giá bán buôn dự kiến doanh nghiệp công bố tại Cục Quản lý Dược, không phải giá bán lẻ; que thử theo giá niêm yết của nhà thuốc. "
             "Số viên tính theo liều thấp thường dùng hoặc liều đang dùng, liều thật do bác sĩ quyết định.")
# hoạt chất: (mg mỗi ngày, số lần uống, trang QĐ 5481). Insulin và đồng vận GLP-1 không có số viên mỗi ngày nên không ước tính.
DAILY = {"metformin": (1000, 1, 66), "gliclazide": (30, 1, 66), "glimepiride": (2, 1, 66), "dapagliflozin": (10, 1, 67), "empagliflozin": (10, 1, 67),
         "sitagliptin": (100, 1, 67), "linagliptin": (5, 1, 67), "saxagliptin": (5, 1, 67), "vildagliptin": (50, 1, 67), "acarbose": (150, 3, 66)}
RENAL_DAILY = {"sitagliptin": ((30, 25), (50, 50)), "saxagliptin": ((50, 2.5),)}      # mức lọc dưới ngưỡng -> mg mỗi ngày, trang 67
MAX_UNITS = 4


def _strength(product):
    """(hoạt chất viết thường, hàm lượng mg) đọc từ dòng hoạt chất của sản phẩm một thành phần."""
    m = re.fullmatch(r"\s*([^\d;]+?)\s*(\d+(?:[.,]\d+)?)\s*mg\s*", product.get("ingredient") or "")
    return (m.group(1).lower(), float(m.group(2).replace(",", "."))) if m else (None, None)


def _daily(ingredient, item, p):
    mg, times, page = DAILY[ingredient]
    if ingredient == "metformin" and p.get("metformin_mg_day"):
        mg = p["metformin_mg_day"]
    for below, less in RENAL_DAILY.get(ingredient, ()):
        if p.get("egfr") is not None and p["egfr"] < below:
            mg = less
            break
    dose = min(mg, item.get("cap_mg_day") or mg)
    what = "liều đang dùng" if ingredient == "metformin" and dose == p.get("metformin_mg_day") else "trần theo chức năng thận" if dose < mg else "mức thấp thường dùng"
    return dose, times, f"{dose:,g} mg mỗi ngày, {what} ({QD}, trang {page})".replace(",", ".", 1) if dose >= 1000 else \
        f"{dose:g} mg mỗi ngày, {what} ({QD}, trang {page})".replace(".", ",", 1)


def _cost_item(item, products, p):
    """(dòng chi phí, thấp nhất, cao nhất) của một thuốc; số viên phải nguyên và chia đều cho số lần uống."""
    name, options = None, []
    for x in products:
        ing, mg = _strength(x)
        if x["drug_id"] != item["drug_id"] or ing not in DAILY or not x.get("declared_price_vnd") or x.get("declared_unit") != "viên" or name not in (None, ing):
            continue
        dose, times, basis = _daily(ing, item, p)
        n = dose / mg
        if n != int(n) or not times <= n <= MAX_UNITS * times or n % times:
            continue
        name = ing
        options.append({"drug_id": item["drug_id"], "product": x["name"], "unit_price_vnd": x["declared_price_vnd"], "units_per_day": int(n),
                        "monthly_vnd": int(x["declared_price_vnd"] * n * DAYS), "basis": basis})
    if not options:
        first = next((x["name"] for x in products if x["drug_id"] == item["drug_id"]), item["name"])
        return {"drug_id": item["drug_id"], "product": first, "unit_price_vnd": None, "units_per_day": None, "monthly_vnd": None,
                "basis": "Chưa đủ căn cứ để quy ra số đơn vị mỗi ngày."}, 0, 0
    month = [o["monthly_vnd"] for o in options]
    return options[0], min(month), max(month)


def cost(plan, products, devices, strips_per_month, p):
    """Chi phí một tháng: thuốc trong phương án và que thử. Thuốc không ước tính được nằm trong missing, không cộng vào khoảng giá."""
    rows = [_cost_item(i, products, p) for i in plan["items"]] if plan["status"] == "draft" else []
    lo, hi = sum(r[1] for r in rows), sum(r[2] for r in rows)
    strip = None
    boxes = [d for d in devices if d.get("kind") == "strip" and d.get("strips_per_box") and d.get("price_vnd")]
    if strips_per_month and boxes:
        month = [round(d["price_vnd"] / d["strips_per_box"] * strips_per_month) for d in boxes]
        strip = {"product": boxes[0]["name"], "box_price_vnd": boxes[0]["price_vnd"], "strips_per_box": boxes[0]["strips_per_box"],
                 "strips_per_month": strips_per_month, "monthly_vnd": month[0]}
        lo, hi = lo + min(month), hi + max(month)
    return {"items": [r[0] for r in rows], "strips": strip, "range_vnd": [lo, hi] if hi else None,
            "missing": [r[0]["drug_id"] for r in rows if r[0]["monthly_vnd"] is None], "note": COST_NOTE}


def pharmacy(plan, products, devices, strips_per_month=0, p=None):
    locked = plan["status"] != "draft"
    products = [] if locked else products
    return {"locked": locked, "products": products, "devices": devices, "note": {"locked": PHARM_LOCKED, "lifestyle": PHARM_LIFESTYLE}.get(plan["status"], PHARM_OPEN),
            "cost": cost(plan, products, devices, strips_per_month, p or {})}


def followup_state(p, dx, risk, plan, alerts, symptoms=()):
    """Ánh xạ hồ sơ vào bốn trạng thái của MDP mô phỏng."""
    a1c, glucose = p.get("hba1c") or 0, p.get("glucose") or 0
    if any(a["severity"] == "urgent" for a in alerts) or a1c >= 9 or glucose >= 300:
        return 3
    if dx["code"] == "diabetes":
        return 1 if plan and plan["tier"].startswith("Đang đạt") else 2
    if dx["code"] == "prediabetes":
        return 1
    high = bool(risk) and (risk.get("label") == 1 or (risk.get("score") or {}).get("band") in ("moderate", "high")) or len(symptoms) >= 2
    return 2 if dx["code"] == "unknown" and high else 1 if high or p["comorbidities"] else 0


ORDER = {"A0": 0, "A1": 1, "A2": 2, "A3": 3}


def followup(p, dx, risk, plan, alerts, symptoms, conflict, recommend):
    """Lấy đề xuất của bảng Q rồi để luật an toàn rút ngắn lịch; luật không bao giờ được kéo dài lịch."""
    from ..rl.followup import ACTION_VI, WINDOW
    rec = recommend(followup_state(p, dx, risk, plan, alerts, symptoms))
    floor, why = "A0", None
    if any(a["severity"] == "urgent" for a in alerts):
        floor, why = "A3", "có cảnh báo khẩn"
    elif dx["code"] == "unknown" and len(symptoms) >= 2:
        floor, why = "A3", "có triệu chứng nhưng chưa xét nghiệm"
    elif plan and (plan["revisions"] or any(i["role"] != "đang dùng" for i in plan["items"])):
        floor, why = "A2", "phương án thuốc có thay đổi, QĐ 5481 (trang 16) hẹn nửa tháng đến một tháng"
    elif conflict:
        floor, why = "A2", "mô hình và xét nghiệm chưa thống nhất"
    action = max(rec["action"], floor, key=ORDER.get)
    urgent = any(a["severity"] == "urgent" for a in alerts)
    edu = ["Ghi lại đường huyết và triệu chứng để đưa cho bác sĩ."]
    if dx["code"] == "unknown":
        edu.insert(0, "Làm HbA1c và đường huyết lúc đói trước lần khám tới.")
    if dx["code"] == "diabetes":
        edu += ["Xét nghiệm HbA1c mỗi 3 tháng khi đang điều chỉnh điều trị (QĐ 5481, trang 20).", "Khám đáy mắt và làm albumin niệu theo hẹn."]
    if dx["code"] == "prediabetes":
        edu.append("Kiểm tra lại đường huyết hằng năm (QĐ 5481, trang 11).")
    return {"state": rec["state"], "action": ACTION_VI[action], "action_id": action, "window": "Trong ngày hôm nay" if urgent else WINDOW[action],
            "q_action": rec["action"], "overridden": action != rec["action"] or urgent, "override_reason": why if action != rec["action"] or urgent else None,
            "education": edu, "q": rec["q"], "simulation_only": True}
