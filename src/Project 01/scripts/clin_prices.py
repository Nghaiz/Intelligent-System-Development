"""Giá bán buôn dự kiến do doanh nghiệp công bố tại Cục Quản lý Dược, ghép vào 33 sản phẩm của data/clinical/pharmacy.json.

Ghép theo tên biệt dược và hàm lượng, lấy bản công bố mới nhất. Bản có cùng số đăng ký với trang nhà thuốc được ghi match = "so_dang_ky";
không còn bản nào đúng tên và hàm lượng thì để null. Nghỉ 1,2 giây giữa hai lần gọi. Chạy sau clin_pharmacy.py: clin_prices.py [--refresh]
"""
import argparse
import http.cookiejar
import json
import re
import sys
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import DATA, save_json  # noqa: E402

BASE = "https://dichvucong.dav.gov.vn"
PAGE_URL = f"{BASE}/congbogiathuoc/index"
UA, DELAY = "DiaNexus-KB/1.0 (academic research project)", 1.2
CLIN = DATA / "clinical"
RAW = CLIN / "raw" / "dav_prices.json"
KEEP = ("id", "tenThuoc", "hoatChat", "hamLuong", "soDangKy", "quyCachDongGoi", "donViTinh", "doanhNghiepSanXuat", "giaBanBuon", "giaBanBuonDuKien", "ngayKK_KKL")
UNITS = {"viên": "viên", "bút tiêm": "bút tiêm", "lọ": "lọ"}
# slug trên trang nhà thuốc -> (từ khóa tra cứu, mẫu tên biệt dược, mẫu hàm lượng, mẫu nhà sản xuất nếu tên là tên hoạt chất)
MATCH = {
    "glucophage-500mg-3584": ("Glucophage", r"^glucophage( 500 ?mg)?$", r"\b500 ?mg", None),
    "glucophage-850mg-3583": ("Glucophage", r"^glucophage( 850 ?mg)?$", r"\b850 ?mg", None),
    "glucophage-xr-500mg-3581": ("Glucophage", r"^glucophage xr( 500 ?mg)?$", r"\b500 ?mg", None),
    "glucophage-xr-1g-3582": ("Glucophage", r"^glucophage xr( 1000 ?mg)?$", r"\b1000 ?mg", None),
    "metformin-850mg-stada-3037": ("Metformin Stella", r"^metformin stella 850 ?mg$", r"\b850 ?mg", None),
    "metformin-500-mg-stella-6-x10": ("Metformin Stella", r"^metformin stella 500 ?mg$", r"\b500 ?mg", None),
    "diamicron-mr-30mg-4016": ("Diamicron", r"^diamicron mr( 30 ?mg)?$", r"\b30 ?mg", None),
    "diamicron-mr-60mg-4015": ("Diamicron", r"^diamicron mr( 60 ?mg)?$", r"\b60 ?mg", None),
    "amaryl-2mg-4777": ("Amaryl", r"^amaryl( 2 ?mg)?$", r"\b2 ?mg", None),
    "amaryl-4mg-4776": ("Amaryl", r"^amaryl( 4 ?mg)?$", r"\b4 ?mg", None),
    "glimepiride-2mg-3609": ("Glimepiride", r"^glimepiride stella 2 ?mg$", r"\b2 ?mg", None),
    "forxiga-10mg-3713": ("Forxiga", r"^forxiga\b", r"\b10 ?mg", None),
    "forxiga-5mg-3712": ("Forxiga", r"^forxiga\b", r"\b5 ?mg", None),
    "jardiance-10mg-3x10-18819": ("Jardiance", r"^jardiance$", r"\b10 ?mg", None),
    "jardiance-25mg-30v-18702": ("Jardiance", r"^jardiance$", r"\b25 ?mg", None),
    "dapagliflozin-tablet-10-mg-macleods-3-x10": ("Dapagliflozin", r"^dapagliflozin tablet 10 ?mg$", r"\b10 ?mg", "macleods"),
    "januvia-100mg-3386": ("Januvia", r"^januvia( 100 ?mg)?$", r"\b100 ?mg", None),
    "januvia-50mg-3385": ("Januvia", r"^januvia( 50 ?mg)?$", r"\b50 ?mg", None),
    "galvus-50mg-3677": ("Galvus", r"^galvus$", r"\b50 ?mg", None),
    "trajenta-5mg-1945": ("Trajenta", r"^trajenta$", r"\b5 ?mg", None),
    "onglyza-5mg-2778": ("Onglyza", r"^onglyza\b", r"\b5 ?mg", None),
    "linagliptin-tablets-5-mg-macleods-1-x10": ("Linagliptin", r"^linagliptin tablets 5 ?mg$", r"\b5 ?mg", "macleods"),
    "ozempic-0-25-mg-0-5-mg-novo-nordisk-1-5-ml": ("Ozempic", r"^ozempic$", r"0,25 ?mg hoặc liều 0,5 ?mg", None),
    "ozempic-1-mg-novo-nordisk-3-ml": ("Ozempic", r"^ozempic$", r"phân phối liều 1 ?mg", None),
    "glucobay-50mg-3591": ("Glucobay", r"^glucobay 50 ?mg$", r"\b50 ?mg", None),
    "glucobay-100mg-3592": ("Glucobay", r"^glucobay 100 ?mg$", r"\b100 ?mg", None),
    "acarbose-50mg-1412": ("Acarbose", r"^savi acarbose 50$", r"\b50 ?mg", "savi"),
    "lantus-solostar-3ml-3289": ("Lantus", r"^lantus solostar$", r"300 ?iu/3 ?ml", None),
    "toujeo-solostar-300-uml-sanofi-5-cay-x-3ml-30058": ("Toujeo", r"^toujeo", r"300", None),
    "tresiba-100uiml-novonordisk-5x3ml-34435": ("Tresiba", r"^tresiba flextouch 100 ?u/ml$", r"10,98 ?mg", None),
    "novorapid-100iuml-5-cay-17016": ("Novorapid", r"^novorapid flexpen$", r"300 ?u/3 ?ml", None),
    "mixtard-30-flexpen-but-17074": ("Mixtard", r"^mixtard 30 flexpen$", r"300 ?iu/3 ?ml", None),
    "actrapid-hm-100iuml-x-10ml-4864": ("Actrapid", r"^actrapid$", r"1000 ?iu/10 ?ml|100 ?iu/ml", None),
}


def fetch():
    jar = http.cookiejar.CookieJar()
    op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar))
    op.addheaders = [("User-Agent", UA)]
    op.open(PAGE_URL, timeout=40).read()
    token = next(c.value for c in jar if "XSRF" in c.name)   # mã chống giả mạo của trang công khai, không phải đăng nhập

    def ask(name, skip):
        body = json.dumps({"CongBoGiaThuoc": {"tenThuoc": name}, "KichHoat": True, "skipCount": skip, "maxResultCount": 100, "sorting": None}).encode()
        req = urllib.request.Request(f"{BASE}/api/services/app/quanLyGiaThuoc/GetListCongBoPublicPaging", body,
                                     {"Content-Type": "application/json", "X-XSRF-TOKEN": token})
        time.sleep(DELAY)
        with op.open(req, timeout=60) as r:
            return json.load(r)["result"]
    out = {}
    for name in dict.fromkeys(m[0] for m in MATCH.values()):
        res = ask(name, 0)
        rows = res["items"]
        while len(rows) < res["totalCount"]:
            rows += ask(name, len(rows))["items"]
        out[name] = [{k: x.get(k) for k in KEEP} for x in rows]
        print(" ", name, len(rows), flush=True)
    return {"url": PAGE_URL, "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "rows": out}


def tidy(s):
    return " ".join(str(s or "").replace("\xa0", " ").lower().split())


def pick(slug, reg, rows):
    """Bản công bố mới nhất đúng tên và hàm lượng: (bản ghi, cách khớp) hoặc (None, lý do)."""
    _, name, strength, maker = MATCH[slug]
    hit = [x for x in rows if re.search(name, tidy(x["tenThuoc"])) and re.search(strength, tidy(f"{x['hamLuong']} | {x['hoatChat']} | {x['quyCachDongGoi']}"))
           and (maker is None or maker in tidy(x["doanhNghiepSanXuat"])) and tidy(x["donViTinh"]) in UNITS
           and (x["giaBanBuonDuKien"] or x["giaBanBuon"]) and x["ngayKK_KKL"]]
    if not hit:
        return None, "không có bản công bố đúng tên và hàm lượng"
    best = max(hit, key=lambda x: x["ngayKK_KKL"])
    regs = {r for x in hit for r in re.findall(r"[A-Z0-9]+(?:-[A-Z0-9]+)*", x["soDangKy"] or "")}
    return best, "so_dang_ky" if reg and reg.strip() in regs else "ten_ham_luong"


def main(refresh):
    if refresh or not RAW.exists():
        RAW.write_text(json.dumps(fetch(), ensure_ascii=False, indent=0), encoding="utf-8")
    raw = json.loads(RAW.read_text(encoding="utf-8"))
    f = CLIN / "pharmacy.json"
    doc = json.loads(f.read_text(encoding="utf-8"))
    missing, how = [], {}
    for p in doc["products"]:
        slug = p["url"].rsplit("/", 1)[1].removesuffix(".html")
        reg = json.loads((CLIN / "raw" / "longchau" / f"{slug}.json").read_text(encoding="utf-8")).get("registNum")
        x, why = pick(slug, reg, raw["rows"][MATCH[slug][0]])
        if x is None:
            missing.append({"id": p["id"], "name": p["name"], "why": why})
        else:
            how[why] = how.get(why, 0) + 1
        p.update({"declared_price_vnd": int(x["giaBanBuonDuKien"] or x["giaBanBuon"]) if x else None, "declared_unit": UNITS[tidy(x["donViTinh"])] if x else None,
                  "declared_date": x["ngayKK_KKL"][:10] if x else None, "reg_no": x["soDangKy"].strip() if x else None, "declared_match": why if x else None})
        print(f"{p['name']:<45}", p["declared_price_vnd"], p["declared_unit"], p["declared_date"], p["reg_no"], "|", reg, "|", why)
    doc["declared"] = {"source": "Cục Quản lý Dược, công bố giá bán buôn dự kiến", "url": raw["url"], "fetched_at": raw["fetched_at"], "missing": missing}
    f.write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    dates = sorted(p["declared_date"] for p in doc["products"] if p["declared_date"])
    s = {"products": len(doc["products"]), "with_declared_price": len(dates), "by_match": how, "missing": missing, "oldest": dates[0], "newest": dates[-1],
         "before_2020": sum(d < "2020" for d in dates), "rows_fetched": sum(map(len, raw["rows"].values())), "delay_s": DELAY}
    save_json("clin_prices", s)
    print(s)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true")
    main(ap.parse_args().refresh)
