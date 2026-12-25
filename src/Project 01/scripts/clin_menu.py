"""Danh mục món cho thực đơn mẫu, lấy từ bảng giá trị dinh dưỡng theo khẩu phần của Viện Dinh dưỡng Quốc gia.

Món được chọn tay (không chè, nước ngọt, chiên rán); mỗi món phải qua ba phép kiểm số: có đủ năng lượng và đạm, 4 x đạm + 9 x béo
không vượt năng lượng công bố, đường bột công bố (nếu có) không lệch quá 12 % năng lượng so với phần còn lại.
Chạy: clin_menu.py [--refresh]; bản tải nằm ở data/clinical/raw/nin_dishes.json.
"""
import argparse
import json
import sys
import time
import urllib.request
from concurrent.futures import ProcessPoolExecutor
from itertools import product
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import numpy as np  # noqa: E402
from dnx.agents import care, menu  # noqa: E402
from dnx.common import DATA, save_json  # noqa: E402

API = "https://viendinhduong.vn/api/fe/tool/getPageFoodData?page={}&pageSize=100&energy=0"
PAGE_URL = "https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an"
SOURCE = "Viện Dinh dưỡng Quốc gia, Giá trị dinh dưỡng thực phẩm"
RAW = DATA / "clinical" / "raw" / "nin_dishes.json"
OUT = DATA / "clinical" / "menu_dishes.json"
KEYS = {"chat-dam": "protein_g", "chat-beo": "fat_g", "lipid": "fat_g", "chat-bot-duong": "carb_g", "carbohydrate": "carb_g", "natri": "na_mg"}
MAX_CARB_GAP, MAX_SODIUM = 0.12, 900
HEIGHTS, USUAL, BMIS, WORKERS = range(120, 211), range(145, 181), (17, 22, 32), 4      # ba mức BMI ứng với ba bậc kcal/kg của care.energy
C, N, V = "com_nha", "mon_nuoc", "it_thit"

# vai trò -> [(mã, tên hiển thị hoặc None để giữ tên gốc, khẩu phần, kiểu thực đơn)]
PICKS = {
    "com": [("VPF-000001", "Cơm tẻ", "1 lưng bát", (C, N, V)), ("VPF-000006", "Cơm tẻ", "1 miệng bát", (C, N, V))],
    "to": [(c, n, "1 bát", s) for c, n, s in [
        ("Bún bò Nam Bộ|0220", None, (C, N)), ("Bánh canh thịt gà|0215", None, (C, N)), ("Bún cá|1047", None, (C, N, V)), ("Bún cá|1029", None, (N, V)),
        ("Bún riêu|1048", "Bún riêu cua", (C, N, V)), ("Bún thang|1038", None, (C, N)), ("Hủ tiếu nước|0255", None, (C, N)),
        ("Hủ tiếu Nam Vang|2020", None, (N,)), ("Mỳ Quảng|0261", None, (C, N)), ("Phở gà|3106", None, (C, N)), ("Phở gà chặt|3029", None, (C, N)),
        ("Phở trâu|3074", None, (N,)), ("Bún ngan măng tươi|3005", None, (N,)), ("Bún bò giò heo (Huế)|0219", "Bún bò Huế", (N,)),
        ("Bún sườn mọc|1074", None, (N,)), ("Bún tôm|3080", None, (N, V)), ("Bún gà|1046", None, (N,)), ("Bún riêu cua, ốc đậu|0234", None, (N, V)),
        ("Bánh đa cua|1045", None, (N, V)), ("Cháo lươn|0245", None, (V,)), ("Phở lõi bò|3049", None, (N,))]],
    "cu": [("Khoai lang luộc|0449", None, "1 củ", (C, V)), ("Ngô nếp luộc|0454", None, "1 bắp", (C, V)), ("Củ từ luộc|0448", None, "1 phần", (V,))],
    "trung": [("Trứng gà ta luộc|0377", None, "1 quả", (C, V)), ("Trứng gà công nghiệp luộc|0375", "Trứng gà luộc", "1 quả", (C, V)),
              ("Trứng gà ngải cứu|0376", None, "1 phần", (C, V))],
    "sua": [("Sữa tươi tiệt trùng không đường TH True Milk|0394", "Sữa tươi không đường", "1 hộp", (C, N, V)),
            ("Sữa chua không đường TH True Yogurt|0387", "Sữa chua không đường", "1 hộp", (C, N, V))],
    "man": [(c, n, "1 phần", s) for c, n, s in [
        ("Cá bống kho|0039", None, (C, N, V)), ("Cá Ngừ kho dứa|0042", "Cá ngừ kho dứa", (C, N, V)), ("Cá quả (Cá lóc) kho|0044", "Cá quả kho", (C, N, V)),
        ("Cá thu kho|0045", None, (C, N, V)), ("Cá Diếc kho|0041", "Cá diếc kho", (C, V)), ("Tôm sốt cà chua|0144", None, (C, N, V)),
        ("Tôm nướng|0110", None, (C, N, V)), ("Tôm biển hấp|0100", None, (C, V)), ("Mực hấp|0080", None, (C, N, V)), ("Mực xào dứa|0167", None, (C, V)),
        ("Thịt lợn nạc vai luộc|0096", None, (C, N)), ("Thịt lợn thăn luộc|0097", None, (C, N)), ("Thịt lợn thăn rim|0059", None, (C, N)),
        ("Thịt lợn sốt cà chua|0058", None, (C, N)), ("Thịt bò bắp luộc|0092", None, (C, N)), ("Thịt bò xào nấm|0189", None, (C, N)),
        ("Thịt bò xào đậu cove|0184", None, (C, N)), ("Thịt bò xào cần tỏi|0182", None, (C, N)), ("Thịt bò xào su su|0190", None, (C, N)),
        ("Thịt gà xào sả|0193", None, (C, N)), ("Thịt trâu xào rau muống|0192", None, (C,)), ("Đậu phụ luộc|0072", None, (C, V)),
        ("Đậu phụ kho nấm|0048", None, (V,)), ("Đậu phụ nhồi thịt sốt cà chua|0123", None, (C,)), ("Mướp đắng xào trứng|0169", None, (V,)),
        ("Trứng gà ngải cứu|0376", None, (V,)), ("Trứng gà ta luộc|0377", None, (V,))]],
    "rau": [(c, n, "1 đĩa", s) for c, n, s in [
        ("Rau muống luộc|0086", None, (C, N, V)), ("Rau bắp cải luộc|0084", "Bắp cải luộc", (C, N, V)), ("Rau giền luộc|0085", "Rau dền luộc", (C, N, V)),
        ("Rau mùng tơi luộc|0087", None, (C, N, V)), ("Rau ngót luộc|0088", None, (C, N, V)), ("Ngọn su su luộc|0081", None, (C, N, V)),
        ("Bí xanh luộc|0064", None, (C, N, V)), ("Đậu cove luộc|0071", None, (C, N, V)), ("Su hào, cà rốt luộc|0089", None, (C, N, V)),
        ("Củ cải luộc|0066", None, (C, V)), ("Rau cải bắp xào|0173", "Bắp cải xào", (C, N, V)), ("Rau cải ngọt xào|0175", None, (C, N, V)),
        ("Ngọn su su xào|0170", None, (C, N, V)), ("Rau khoai lang xào tỏi|0178", None, (C, N, V)), ("Đậu cove xào|0159", None, (C, V)),
        ("Củ cải xào|0157", None, (C, V))]],
    "rau_song": [("Dưa chuột|0202", None, "1 phần", (C, N, V)), ("Cà chua|0198", None, "1 quả", (C, N, V)), ("Giá đỗ luộc|0077", None, "1 đĩa", (C, N, V))],
    "canh": [(c, n, "1 bát", s) for c, n, s in [
        ("Canh bầu nấu tôm|0018", None, (C, N, V)), ("Canh cải xanh thịt nạc|0025", None, (C, N)), ("Canh rau ngót nấu thịt|0033", None, (C, N)),
        ("Canh cá rô đồng nấu rau cải|0023", None, (C, N, V)), ("Canh mực nấu rau rút|0038", None, (C, V)), ("Canh rau cua|0035", None, (C, N, V)),
        ("Canh trai nấu chua|0037", None, (C, V)), ("Canh rau nhút nấu bò|0034", None, (C, N))]],
    "qua": [(c, n, "1 phần", (C, N, V)) for c, n in [("Ổi|0417", None), ("Táo tây|0423", None), ("Cam|0398", None), ("Bưởi|0397", None), ("Lê|0410", None),
                                                    ("Đu đủ|0407", None), ("Thanh long|0424", None), ("Quýt|0420", None)]],
}
STYLES = [{"id": C, "label": "Cơm nhà", "note": "Hợp với người tự nấu, trưa và tối ăn cơm với món mặn, rau và canh."},
          {"id": N, "label": "Món nước", "note": "Hợp với người quen ăn phở, bún; nước dùng nhiều muối nên ăn phần cái, chừa lại nước."},
          {"id": V, "label": "Ít thịt", "note": "Hợp với người muốn bớt thịt, đạm lấy từ cá, tôm, trứng và đậu phụ."}]


def num(v):
    try:
        return float(str(v).replace(",", "."))
    except ValueError:
        return None


def fetch():
    def page(p):
        req = urllib.request.Request(API.format(p), headers={"User-Agent": "DiaNexus-KB/1.0 (academic research project)"})
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.load(r)
    first = page(1)
    rows = first["data"]
    for p in range(2, first["last_page"] + 1):
        time.sleep(1)
        rows += page(p)["data"]
    return rows


def compact(rows):
    out = []
    for x in rows:
        r = {"code": x["code"], "name": " ".join(x["name_vi"].split()), "group": x.get("category_name"), "kcal": num(x["total_energy"])}
        for n in x["nutritional_components"]:
            k, v = KEYS.get(n["key"]), num(n["amount"])
            if k and v is not None:
                r.setdefault(k, v)
        out.append(r)
    return sorted(out, key=lambda r: r["code"])


def problem(r):
    k, p, f = r.get("kcal"), r.get("protein_g"), r.get("fat_g") or 0
    if not k or p is None:
        return "thiếu năng lượng hoặc đạm"
    if 4 * p + 9 * f > k * 1.03:
        return "đạm và béo vượt năng lượng"
    if r.get("carb_g") is not None and abs(4 * (p + r["carb_g"]) + 9 * f - k) > MAX_CARB_GAP * k + 4:
        return "đường bột lệch năng lượng"
    return None


def resolve(key, by_code, rows):
    if "|" not in key:
        return by_code[key]
    name, tail = key.split("|")
    hit = [r for r in rows if r["code"].endswith(tail) and r["name"] == name]
    if len(hit) != 1:
        raise SystemExit(f"không tìm được đúng một món cho {key}: {hit}")
    return hit[0]


def solve(k):
    kcal, pct, snack = k
    return menu.solve(kcal, pct, pct < care.PROTEIN_PCT, bool(snack))


def render(kcal, pct, snack, plans):
    menu._plans = lambda: plans
    return menu.build(kcal, pct, pct < care.PROTEIN_PCT, bool(snack))


def reachable(heights=HEIGHTS):
    """Mọi cặp (kcal, phần trăm đạm) mà care.energy có thể trả về cho dải chiều cao."""
    es = [care.energy(h, b, ckd) for h in heights for b in BMIS for ckd in (False, True)]
    return sorted({(e[2], e[3]["protein_pct"]) for e in es})


def main(refresh):
    if refresh or not RAW.exists():
        rows = compact(fetch())
        RAW.write_text(json.dumps({"url": API, "fetched_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "rows": rows}, ensure_ascii=False, indent=0), encoding="utf-8")
    raw = json.loads(RAW.read_text(encoding="utf-8"))
    rows, by_code = raw["rows"], {r["code"]: r for r in raw["rows"]}
    out, bad = [], []
    for role, items in PICKS.items():
        for key, shown, portion, styles in items:
            r = resolve(key, by_code, rows)
            why = problem(r)
            if why or (r.get("na_mg") or 0) > MAX_SODIUM or role in ("man", "to", "canh") and r.get("fat_g") is None:
                bad.append((r["code"], r["name"], why or "natri cao hoặc thiếu chất béo", {k: r.get(k) for k in ("kcal", "protein_g", "fat_g", "carb_g", "na_mg")}))
                continue
            p, f = r["protein_g"], r.get("fat_g") or 0.0
            carb = r["carb_g"] if r.get("carb_g") is not None else max(0.0, (r["kcal"] - 4 * p - 9 * f) / 4)
            out.append({"id": f"{role}:{r['code']}", "code": r["code"], "role": role, "name": shown or r["name"], "source_name": r["name"], "portion": portion,
                        "styles": list(styles), "kcal": r["kcal"], "protein_g": p, "fat_g": f, "carb_g": round(carb, 1),
                        "carb_derived": r.get("carb_g") is None, "na_mg": r.get("na_mg")})
    if bad:
        raise SystemExit("Món không qua kiểm số:\n" + "\n".join(map(str, bad)))
    OUT.write_text(json.dumps({"source": SOURCE, "url": PAGE_URL, "api": API, "fetched_at": raw["fetched_at"], "styles": STYLES, "dishes": out},
                              ensure_ascii=False, indent=1), encoding="utf-8")
    menu.catalog.cache_clear()
    keys = [(*k, sn) for k, sn in product(reachable(), (0, 1))]
    with ProcessPoolExecutor(WORKERS) as ex:
        plans = dict(zip([menu.key(*k) for k in keys], ex.map(solve, keys, chunksize=8)))
    menu.PLANS.write_text(json.dumps({"key": "kcal|phần trăm đạm|có bữa phụ", "plans": plans}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    usual = [(*k, sn) for k, sn in product(reachable(USUAL), (0, 1))]      # số liệu báo cáo tính trên dải chiều cao thường gặp
    fits = [o["fit"] | o["total"] for k, p, sn in usual for m in render(k, p, sn, plans) for o in m["options"]]
    n_opt = [len(o) for k in usual for o in plans[menu.key(*k)].values()]
    s = {"plan_keys": len(plans), "usual_height_cm": [USUAL[0], USUAL[-1]], "usual_keys": len(usual), "options": len(fits), "options_per_style": {str(k): n_opt.count(k) for k in sorted(set(n_opt))},
         "abs_kcal_gap_pct_median": float(np.median([abs(f["kcal_gap_pct"]) for f in fits])),
         "abs_kcal_gap_pct_max": max(abs(f["kcal_gap_pct"]) for f in fits), "kcal_gap_within_5": sum(abs(f["kcal_gap_pct"]) <= 5 for f in fits),
         "protein_ok": sum(f["protein_ok"] for f in fits), "carb_50_60": sum(50 <= f["carb_pct"] <= 60 for f in fits), "fat_20_30": sum(20 <= f["fat_pct"] <= 30 for f in fits),
         "sodium_under_2000": sum(f["sodium_mg"] <= 2000 for f in fits),
         "source_rows": len(rows), "source_rejected": sum(problem(r) is not None for r in rows), "dishes": len(out), "codes": len({d["code"] for d in out}),
         "by_role": {k: sum(d["role"] == k for d in out) for k in PICKS}, "by_style": {k: sum(k in d["styles"] for d in out) for k in (C, N, V)},
         "carb_derived": sum(d["carb_derived"] for d in out), "max_sodium_mg": MAX_SODIUM}
    save_json("clin_menu", s)
    print(s)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--refresh", action="store_true")
    main(ap.parse_args().refresh)
