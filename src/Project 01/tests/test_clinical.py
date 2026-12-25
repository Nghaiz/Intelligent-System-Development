"""Tri thức lâm sàng: suy luận an toàn, đổi món, ngưỡng; chạy trên JSON nên không cần Neo4j."""
import sys
from pathlib import Path

import pytest

from dnx.kb import clinical as C, store


@pytest.fixture(autouse=True)
def _json_backend():
    C.reload("json")
    yield
    C.reload()


def top(**kw):
    r = C.drug_safety([kw.pop("drug")], **kw)
    return (r[0]["id"], r[0]["action"]) if r else None


def test_metformin_theo_egfr_va_lieu():
    assert top(drug="metformin", egfr=25) == ("SAF-MET-01", "avoid")
    assert top(drug="metformin", egfr=38, doses={"metformin": 2000}) == ("SAF-MET-02", "reduce")
    # ca âm: liều đã trong trần, chức năng thận bình thường, thiếu eGFR
    assert top(drug="metformin", egfr=38, doses={"metformin": 1000}) is None
    assert top(drug="metformin", egfr=90) is None
    assert top(drug="metformin") is None


def test_chong_chi_dinh_theo_benh_kem():
    assert top(drug="tzd", comorbidities=["hf"])[1] == "avoid"
    assert top(drug="sglt2", egfr=70, comorbidities=["hf"]) is None
    assert top(drug="insulin", pregnant=True) is None
    assert C.drug_safety(["khong_co"], egfr=10) == []


def test_doi_mon_va_mon_khong_co_so_do():
    rice, pho, trasua = C.food_swaps(["cơm trắng", "phở", "trà sữa"])
    assert rice["swap_gi"] < rice["gi"]
    assert pho["swap"] is None and pho["gi"] <= 55
    assert trasua["gi"] is None and trasua["swap"] is None
    assert C.find_food("trưa ăn phở bò với thịt nạc") == ["Phở bò, phở gà (cả tô)"]
    assert C.find_food("không ăn gì") == []


def test_mat_neo4j_thi_doc_json(monkeypatch):
    monkeypatch.setattr(store, "cypher", lambda *a, **k: (_ for _ in ()).throw(ConnectionError("tắt")))
    C.reload()
    assert C.backend() == "json" and len(C.drugs()) == 10


def test_cau_trich_sai_thi_dung():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
    from clin_build import Checker
    ck = Checker.__new__(Checker)
    ck.pages, ck.src, ck.n, ck.bad = {59: "liều thường dùng 500-2000 mg/ngày."}, {}, 0, []
    ck.quote("Liều thường dùng 500-2000 mg/ngày.", "qd5481", 59, "đúng")
    ck.quote("Liều thường dùng 500-3000 mg/ngày.", "qd5481", 59, "sai số")
    ck.quote("Liều thường dùng 500-2000 mg/ngày.", "qd5481", 60, "sai trang")
    assert ck.n == 3 and len(ck.bad) == 2


def _scripts():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))


def test_ghep_gia_dung_ham_luong_va_ban_moi_nhat():
    _scripts()
    from clin_prices import pick
    row = {"tenThuoc": "Jardiance", "hoatChat": "Empagliflozin", "quyCachDongGoi": "Hộp 3 vỉ x 10 viên", "donViTinh": "Viên", "doanhNghiepSanXuat": "BI", "giaBanBuon": None}
    rows = [{**row, "hamLuong": "10mg", "soDangKy": "A-1", "giaBanBuonDuKien": 100, "ngayKK_KKL": "2020-01-01"},
            {**row, "hamLuong": "10mg", "soDangKy": "A-2", "giaBanBuonDuKien": 120, "ngayKK_KKL": "2024-01-01"},
            {**row, "hamLuong": "25mg", "soDangKy": "B-1", "giaBanBuonDuKien": 200, "ngayKK_KKL": "2026-01-01"}]
    x, how = pick("jardiance-10mg-3x10-18819", "A-1", rows)
    assert (x["giaBanBuonDuKien"], how) == (120, "so_dang_ky")
    assert pick("jardiance-10mg-3x10-18819", "Z-9", rows)[1] == "ten_ham_luong"
    assert pick("jardiance-10mg-3x10-18819", "A-1", rows[2:])[0] is None


def test_mon_mau_thuan_so_bi_loai():
    _scripts()
    from clin_menu import problem
    good = {"kcal": 343, "protein_g": 15.2, "fat_g": 9.5, "carb_g": 49.1}
    assert problem(good) is None and problem({**good, "carb_g": None}) is None
    assert problem({**good, "kcal": None}) and problem({**good, "fat_g": 40}) and problem({**good, "carb_g": 90})


def test_thuoc_tu_xu_tri_ha_duong_huyet_co_trang():
    assert [r["page"] for r in C.guideline("hypo_step")] == [40] * 5
    assert "15 phút" in " ".join(r["quote"] for r in C.guideline("hypo_step"))
    p = C.products(["sglt2"])[0]
    assert p["declared_price_vnd"] and p["reg_no"] and p["declared_date"]
