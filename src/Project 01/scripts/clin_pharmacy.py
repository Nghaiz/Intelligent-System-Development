"""Thu thập sản phẩm đái tháo đường công khai trên nhathuoclongchau.com.vn: thuốc kê đơn theo nhóm, máy đo, que thử.

Tôn trọng robots.txt (đọc trước mỗi lượt chạy), giãn cách 2,5 giây, không vượt chặn. Trang không hiện giá thì price_vnd = null.
Chạy: clin_pharmacy.py [--refresh]; trang đã tải nằm trong data/clinical/raw/longchau và được dùng lại.
"""
import argparse
import json
import re
import sys
import time
import urllib.request
import urllib.robotparser
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from dnx.common import DATA, save_json  # noqa: E402

BASE = "https://nhathuoclongchau.com.vn"
UA = "DiaNexus-KB/1.0 (academic research project)"
DELAY = 2.5
OUT = DATA / "clinical"
RAW = OUT / "raw" / "longchau"
KEEP = ("sku", "webName", "headingText", "prices", "ingredient", "ingredientFor", "manufactor", "producer", "brand", "specification",
        "dosageForm", "prescription", "registNum", "slug", "categories")

# Địa chỉ lấy từ sitemap_thuoc.xml và sitemap_trang-thiet-bi-y-te.xml; khóa là mã nhóm thuốc trong hợp đồng
DRUGS = {
    "metformin": ["glucophage-500mg-3584", "glucophage-850mg-3583", "glucophage-xr-500mg-3581", "glucophage-xr-1g-3582",
                  "metformin-850mg-stada-3037", "metformin-500-mg-stella-6-x10"],
    "sulfonylurea": ["diamicron-mr-30mg-4016", "diamicron-mr-60mg-4015", "amaryl-2mg-4777", "amaryl-4mg-4776", "glimepiride-2mg-3609"],
    "sglt2": ["forxiga-10mg-3713", "forxiga-5mg-3712", "jardiance-10mg-3x10-18819", "jardiance-25mg-30v-18702",
              "dapagliflozin-tablet-10-mg-macleods-3-x10"],
    "dpp4": ["januvia-100mg-3386", "januvia-50mg-3385", "galvus-50mg-3677", "trajenta-5mg-1945", "onglyza-5mg-2778",
             "linagliptin-tablets-5-mg-macleods-1-x10"],
    "glp1": ["ozempic-0-25-mg-0-5-mg-novo-nordisk-1-5-ml", "ozempic-1-mg-novo-nordisk-3-ml"],
    "acarbose": ["glucobay-50mg-3591", "glucobay-100mg-3592", "acarbose-50mg-1412"],
    "insulin": ["lantus-solostar-3ml-3289", "toujeo-solostar-300-uml-sanofi-5-cay-x-3ml-30058", "tresiba-100uiml-novonordisk-5x3ml-34435",
                "novorapid-100iuml-5-cay-17016", "mixtard-30-flexpen-but-17074", "actrapid-hm-100iuml-x-10ml-4864"],
}
DEVICES = {
    "meter": ["may-do-duong-huyet-accu-chek-guide-mgdl-30441", "may-do-duong-huyet-nipro-premier-alpha",
              "may-do-duong-huyet-tu-dong-mediusa-gm3300-28936", "may-do-duong-huyet-yuwell-582"],
    "strip": ["que-thu-duong-huyet-accu-chek-guide-25-que-30454", "accu-chek-active-25s-que-thu-duong-huyet-16922",
              "onetouch-select-plus-25-que-que-thu-duong-huyet-32971", "que-do-duong-huyet-nipro-premier-hop-25-que",
              "que-thu-duong-huyet-yuwell-y330-50-que-28840"],
}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "vi"})
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.geturl(), r.read().decode("utf-8", "replace")


def page(url, name, refresh):
    """Trả (bản ghi thô đã rút gọn, có tải mạng không); trang bị chuyển hướng khỏi sản phẩm thì trả None."""
    f = RAW / f"{name}.json"
    if f.exists() and not refresh:
        return json.loads(f.read_text(encoding="utf-8")), False
    try:
        final, html = get(url)
    except OSError as e:
        print("  lỗi", name, e, flush=True)
        return None, True
    m = re.search(r'__NEXT_DATA__"[^>]*>(.*?)</script>', html, re.S)
    p = (json.loads(m.group(1))["props"].get("pageProps", {}).get("product") if m else None) or {}
    if not p.get("sku"):
        print("  không phải trang sản phẩm", name, final, flush=True)
        return None, True
    rec = {"url": url, "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S"), **{k: p.get(k) for k in KEEP}}
    f.write_text(json.dumps(rec, ensure_ascii=False, indent=1), encoding="utf-8")
    return rec, True


def row(rec, key, group):
    units = rec.get("prices") or []
    sell = next((u for u in units if u.get("price")), None) or next((u for u in units if u.get("isSellDefault")), None) or {}
    ing = "; ".join(" ".join(x for x in (i["name"], i.get("shortDescription")) if x) for i in rec.get("ingredient") or [])
    name = " ".join((rec.get("headingText") or rec["webName"]).split())
    strength = (rec.get("ingredient") or [{}])[0].get("shortDescription")
    if group == "drug" and strength and not re.search(r"\d", name):   # tiêu đề trang thiếu hàm lượng
        name += f" {strength}"
    out = {"id": f"LC:{rec['sku']}", "name": name,
           "ingredient": ing if group == "drug" else None, "manufacturer": rec.get("producer") or rec.get("brand"),
           "country": rec.get("manufactor"), "price_vnd": sell.get("price") or None, "unit": sell.get("measureUnitName"),
           "pack": rec.get("specification"), "rx": bool(rec.get("prescription")), "url": rec["url"], "fetched_at": rec["fetched_at"]}
    if group == "drug":
        return {"drug_id": key, **out}
    m = re.search(r"Hộp (\d+) Cái", rec.get("specification") or "") or re.search(r"(\d+)-que(?:-\d+)?\.html$", rec["url"])
    return {"drug_id": None, "kind": key, "strips_per_box": int(m.group(1)) if key == "strip" and m else None, **out}


def main(refresh):
    RAW.mkdir(parents=True, exist_ok=True)
    rp = urllib.robotparser.RobotFileParser()
    rp.parse(get(f"{BASE}/robots.txt")[1].splitlines())
    res, missing = {"drug": [], "device": []}, []
    for group, table, folder in (("drug", DRUGS, "thuoc"), ("device", DEVICES, "trang-thiet-bi-y-te")):
        for key, slugs in table.items():
            for s in slugs:
                url = f"{BASE}/{folder}/{s}.html"
                if not rp.can_fetch(UA, url):
                    missing.append({"url": url, "why": "robots.txt"})
                    continue
                rec, net = page(url, s, refresh)
                if rec:
                    res[group].append(row(rec, key, group))
                else:
                    missing.append({"url": url, "why": "không còn trang sản phẩm"})
                if net:
                    time.sleep(DELAY)
    doc = {"source": BASE, "note": "Giá niêm yết công khai tại thời điểm lấy; null khi trang không hiện giá.",
           "products": res["drug"], "devices": res["device"], "missing": missing}
    (OUT / "pharmacy.json").write_text(json.dumps(doc, ensure_ascii=False, indent=1), encoding="utf-8")
    items = res["drug"] + res["device"]
    save_json("clin_pharmacy", {"products": len(res["drug"]), "devices": len(res["device"]), "with_price": sum(x["price_vnd"] is not None for x in items),
                                "rx": sum(x["rx"] for x in items), "missing": len(missing),
                                "by_drug": {k: sum(x["drug_id"] == k for x in res["drug"]) for k in DRUGS},
                                "delay_s": DELAY, "user_agent": UA, "fetched": sorted({x["fetched_at"][:10] for x in items})})
    print("sản phẩm", len(res["drug"]), "thiết bị", len(res["device"]), "có giá", sum(x["price_vnd"] is not None for x in items), "thiếu", missing)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true")
    main(ap.parse_args().refresh)
