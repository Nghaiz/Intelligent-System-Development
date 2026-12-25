"""Tư vấn sau phương án: thực đơn, lịch tự đo, hạ đường huyết, chi phí. Hàm thuần, dữ liệu đọc từ tệp."""
import pytest

from dnx.agents import care, menu

DM, PRE, UNKNOWN = ({"code": c} for c in ("diabetes", "prediabetes", "unknown"))
BASE = {"height_cm": 162, "weight_kg": 68, "bmi": 25.9, "sex": "male", "age": 58, "comorbidities": [], "hypertension": 0}
ROLE = {d["code"]: d["role"] for d in reversed(menu.catalog()["dishes"])}      # trứng có hai vai, tính là món sáng
PILL = {"drug_id": "sglt2", "name": "A 10mg", "ingredient": "Dapagliflozin 10mg", "declared_price_vnd": 20000, "declared_unit": "viên"}
STRIP = {"kind": "strip", "name": "Que", "price_vnd": 250000, "strips_per_box": 25}


def plan(*drugs, status="draft"):
    return {"status": status, "items": [{"drug_id": d, "name": d} for d in drugs]}


@pytest.mark.parametrize("ckd", [False, True])
def test_thuc_don(ckd):
    n = care.nutrition({**BASE, "comorbidities": ["ckd"] if ckd else []}, None, [])
    assert [m["id"] for m in n["menus"]] == ["com_nha", "mon_nuoc", "it_thit"] and n["menu_why"] is None
    for m in n["menus"]:
        mains = [i["code"] for o in m["options"] for s in o["meals"] for i in s["items"] if ROLE[i["code"]] in ("man", "to")]
        assert 1 <= len(m["options"]) <= 3 and len(mains) == len(set(mains))
        for o in m["options"]:
            assert abs(o["fit"]["kcal_gap_pct"]) <= 10 and o["fit"]["protein_ok"]
            assert abs(sum(s["kcal"] for s in o["meals"]) - o["total"]["kcal"]) <= 3
            assert all(any(ROLE[i["code"]] in ("rau", "rau_song") for i in s["items"]) for s in o["meals"])
            if ckd:
                assert o["total"]["protein_g"] <= 1.1 * n["kcal"] * n["macros"]["protein_pct"] / 400


def test_bang_tinh_san_khop_loi_giai_tai_cho():
    plans = menu._plans()
    k, pct, snack = sorted(plans)[0].split("|")
    assert plans[f"{k}|{pct}|{snack}"] == menu.solve(int(k), int(pct), int(pct) < care.PROTEIN_PCT, snack == "1")


def test_thuc_don_can_chieu_cao_va_nguoi_lon():
    for p in ({**BASE, "height_cm": None}, {**BASE, "pregnant": True}, {**BASE, "age": 15}):
        n = care.nutrition(p, None, [])
        assert n["menus"] == [] and n["menu_why"]


def test_bua_phu_khi_dung_thuoc_de_ha_duong_huyet():
    n = care.nutrition({**BASE, "meds": ["insulin"]}, DM, [])
    assert all("phu" in [s["slot"] for s in o["meals"]] for m in n["menus"] for o in m["options"])


def test_lich_tu_do():
    target = {"fpg": "80 đến 130 mg/dL", "source": "s"}
    assert [care.monitoring(DM, d, target)["times_per_week"] for d in ({"metformin"}, {"insulin", "metformin"}, {"sulfonylurea"})] == [3, 14, 14]
    assert care.monitoring(DM, {"metformin"}, target)["strips_per_month"] == 13
    for dx in (PRE, UNKNOWN):
        m = care.monitoring(dx, set(), None)
        assert not m["needed"] and m["why"] and m["schedule"] == []
    assert care.hypo({"insulin"}, [], [])["at_risk"] and not care.hypo({"metformin"}, [], [])["at_risk"]


def test_chi_phi():
    cheap = {**PILL, "name": "B 5mg", "ingredient": "Dapagliflozin 5mg", "declared_price_vnd": 4000}
    other = {**PILL, "name": "C 10mg", "ingredient": "Empagliflozin 10mg", "declared_price_vnd": 1}
    c = care.pharmacy(plan("sglt2", "insulin"), [PILL, cheap, other], [STRIP], 13)["cost"]
    assert c["items"][0]["monthly_vnd"] == 600000 and c["strips"]["monthly_vnd"] == 130000
    assert c["items"][1]["monthly_vnd"] is None and c["missing"] == ["insulin"]
    assert c["range_vnd"] == [240000 + 130000, 600000 + 130000]      # chỉ đổi trong cùng hoạt chất


def test_khoa_thuoc_chi_con_que_thu():
    r = care.pharmacy(plan("sglt2", status="locked"), [PILL], [STRIP], 13)
    assert r["products"] == [] and r["cost"]["items"] == [] and r["cost"]["range_vnd"] == [130000, 130000]
    assert care.pharmacy(plan(status="lifestyle"), [], [STRIP], 0)["cost"]["range_vnd"] is None


def test_lieu_metformin_theo_tran_than():
    met = {"drug_id": "metformin", "name": "M", "ingredient": "Metformin 500mg", "declared_price_vnd": 1000, "declared_unit": "viên"}
    p = {"status": "draft", "items": [{"drug_id": "metformin", "name": "Metformin", "cap_mg_day": 1000}]}
    assert care.pharmacy(p, [met], [], 0, {"metformin_mg_day": 2000})["cost"]["items"][0]["units_per_day"] == 2
    p["items"][0]["cap_mg_day"] = None
    assert care.pharmacy(p, [met], [], 0, {"metformin_mg_day": 2000})["cost"]["items"][0]["units_per_day"] == 4
