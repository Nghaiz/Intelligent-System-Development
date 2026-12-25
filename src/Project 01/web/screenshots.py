"""Kiểm mọi trang bằng Playwright ở bốn cỡ màn hình, hai chế độ màu, rồi chụp ảnh báo cáo. Máy chủ phải đang chạy.

Từ src/Project 01:  python web/screenshots.py            kiểm rồi chụp vào Report/Project Thi/figures/web_*.png
                    python web/screenshots.py --check    chỉ kiểm, ghi outputs/metrics/web_check.json
                    python web/screenshots.py --only home,case2    chỉ chụp một số ảnh
Ảnh nào chưa có dữ liệu thật thì báo THIẾU và không ghi tệp. Vị trí chụp là các khối mang thuộc tính data-shot.
"""
import argparse
import glob
import json
import os
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from web.shots import build  # noqa: E402
from playwright.sync_api import Error as PwError, sync_playwright  # noqa: E402

BASE = os.environ.get("DNX_WEB", "http://127.0.0.1:8097")
CHROMIUM = os.environ.get("DNX_CHROMIUM") or next(iter(sorted(glob.glob(str(Path.home() / "AppData/Local/ms-playwright/chromium-*/chrome-win*/chrome.exe")), reverse=True)), None)
FIGS = ROOT.parents[1] / "Report" / "Project Thi" / "figures"
OUT = ROOT / "outputs" / "metrics" / "web_check.json"
PAGES = ["", "analyze", "analyze?case=ca1", "analyze?case=ca2", "analyze?case=ca3", "chat", "screen", "risk", "retina", "nutrition", "diary",
         "pharmacy", "agents", "audit", "graph", "search", "data", "lab"]
BAD_TEXT = ("undefined", "NaN", "[object Object]", "null", "Invalid Date")
SLOW_MS = 180_000  # lượt đầu nạp mô hình và LLM
QUESTION = "Vì sao cần xem lại metformin của tôi?"
ARGS = ["--use-angle=d3d11", "--ignore-gpu-blocklist", "--enable-gpu"]
PAIR = (1024, 700)      # ảnh in cạnh nhau trên nửa trang: khung hẹp hơn nữa
IN_PAIRS = {"form", "run", "nutrition", "diary", "pharmacy", "pharmacy_than", "screen", "risk", "graph", "search", "dulieu", "lab", "ca2_thucdon", "ca2_theodoi"}
SHOT = (1280, 800)      # khung chụp cho báo cáo: nhỏ hơn màn hình kiểm để chữ còn đọc được khi in
SIZES = {"desktop": (1440, 900), "laptop": (1280, 800), "tablet": (1024, 768), "mobile": (390, 844)}
# Tương phản AA của mọi chữ đang hiện. Nền là lớp đục gần nhất phía sau chữ: tổ tiên, hoặc mảng màu trượt đặt trước chữ
# trong cùng một khối (ô đang chọn). Chữ nằm trên ảnh hay canvas thì không có một màu nền để tính nên bỏ qua.
CONTRAST_JS = """() => {
  const cv = document.createElement('canvas').getContext('2d', {willReadFrequently: true});
  const rgba = c => { cv.clearRect(0,0,1,1); cv.fillStyle = c; cv.fillRect(0,0,1,1); return [...cv.getImageData(0,0,1,1).data]; };
  const lum = ([r,g,b]) => [r,g,b].map(v => (v/=255) <= .03928 ? v/12.92 : ((v+.055)/1.055)**2.4).reduce((s,v,i) => s + v*[.2126,.7152,.0722][i], 0);
  const has = (r, x, y) => r.left <= x && r.right >= x && r.top <= y && r.bottom >= y;
  const pics = [...document.querySelectorAll('main canvas, main img')].map(e => [e, e.getBoundingClientRect()]).filter(p => p[1].width > 40);
  const over = (top, back) => { const a = top[3] / 255; return [0,1,2].map(i => top[i]*a + back[i]*(1-a)).concat(255); };
  const out = new Map();
  for (const el of document.querySelectorAll('main *, footer *')) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !el.checkVisibility({opacityProperty: true, visibilityProperty: true}) || el.closest('svg, canvas, :disabled, [aria-disabled=true], .sr-only')) continue;
    const box = el.getBoundingClientRect(); if (box.bottom < 80 || box.top > innerHeight || !box.width) continue;
    const x = box.left + box.width / 2, y = box.top + box.height / 2, layers = []; let base = null, home = null, fade = 1;
    for (let p = el; p && !base; p = p.parentElement) {
      fade *= +getComputedStyle(p).opacity;
      const c = rgba(getComputedStyle(p).backgroundColor);
      if (c[3] > 250) base = c; else if (c[3] > 0) layers.push(c);
      if (base) { home = p; break; }
      for (let s = p.previousElementSibling; s && !base; s = s.previousElementSibling) {
        if (getComputedStyle(s).position !== 'absolute' || !has(s.getBoundingClientRect(), x, y)) continue;
        const d = rgba(getComputedStyle(s).backgroundColor); if (d[3] > 250) { base = d; home = p.parentElement; }
      }
    }
    if (pics.some(([e, r]) => !e.contains(el) && has(r, x, y) && (home || document.body).contains(e))) continue;
    const st = getComputedStyle(el), bg = layers.reverse().reduce((b, l) => over(l, b), base || [255,255,255,255]);
    const fg = rgba(st.color); fg[3] *= fade; const a = lum(over(fg, bg)), b = lum(bg), r = (Math.max(a,b)+.05)/(Math.min(a,b)+.05);
    const big = parseFloat(st.fontSize) >= 24 || (parseFloat(st.fontSize) >= 18.6 && st.fontWeight >= 700);
    if (r < (big ? 3 : 4.5)) out.set(el.textContent.trim().slice(0, 40), r.toFixed(2));
  }
  return [...out].slice(0, 6).map(x => x.join(': '));
}"""
# Trang cắt phần tràn ngang nên scrollWidth không lộ ra: tìm thẳng những chữ bị mép phải cắt, trừ vùng cuộn ngang có chủ ý
CLIPPED_JS = """() => {
  const out = new Set(), w = document.documentElement.clientWidth;
  for (const el of document.querySelectorAll('main *')) {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) || !el.checkVisibility({opacityProperty: true, visibilityProperty: true}) || el.closest('.sr-only')) continue;
    const r = el.getBoundingClientRect(); if (!r.width || (r.right <= w + 1 && r.left >= -1)) continue;
    let p = el.parentElement; while (p && !/auto|scroll/.test(getComputedStyle(p).overflowX)) p = p.parentElement;
    if (!p || p === document.body || p === document.documentElement) out.add(el.textContent.trim().slice(0, 40));
  }
  return [...out].slice(0, 6);
}"""


def launch(p):
    return p.chromium.launch(executable_path=CHROMIUM, args=ARGS)


def new_context(browser, size=(1440, 900), theme="light", **kw):
    return browser.new_context(viewport={"width": size[0], "height": size[1]}, color_scheme=theme, locale="vi-VN", **kw)


def check(ctx, path):
    """Mở trang, cuộn từng màn hình như người dùng rồi ghi lỗi; chữ và tương phản được đọc ở mọi màn hình."""
    page, errors = ctx.new_page(), []
    page.on("console", lambda m: errors.append(m.text[:200]) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(f"pageerror: {e}"[:300]))
    page.goto(f"{BASE}/{path}", wait_until="domcontentloaded")
    page.wait_for_selector("main h1, main h2", state="attached", timeout=30_000)
    page.wait_for_timeout(2500)
    low, cut, step = {}, {}, page.viewport_size["height"] - 90
    for _ in range(14):
        if page.evaluate(CONTRAST_JS):  # có thể là chữ đang hiện dần: đợi chuyển động xong rồi đo lại, lấy lần đo sau
            page.wait_for_timeout(1500)
            low.update(dict.fromkeys(page.evaluate(CONTRAST_JS), 1))
        for x in page.evaluate(CLIPPED_JS):
            cut[x] = 1
        y = page.evaluate("scrollY")
        page.mouse.wheel(0, step)
        page.wait_for_timeout(350)
        if page.evaluate("scrollY") == y:
            break
    text = page.locator("main").inner_text()
    row = {"page": path or "home", "console_errors": errors[:5],
           "overflow_px": page.evaluate("document.documentElement.scrollWidth - document.documentElement.clientWidth"),
           "clipped": list(cut)[:6],
           "bad_text": [w for w in BAD_TEXT if w in text], "low_contrast": list(low)[:6]}
    page.close()
    return row


def check_view(view):
    size, theme = view.split("_")
    with sync_playwright() as p:
        browser = launch(p)
        rows = [check(new_context(browser, SIZES[size], theme), path) for path in PAGES]
        browser.close()
    return view, rows


def run_checks():
    views = [f"{s}_{t}" for s in SIZES for t in ("light", "dark")]
    with ThreadPoolExecutor(2) as ex:
        report = {"ts": time.strftime("%Y-%m-%dT%H:%M:%S"), "views": dict(ex.map(check_view, views))}
    rows = [r for v in report["views"].values() for r in v]
    report["summary"] = {"views": len(rows), "pages": len(PAGES), "with_errors": sum(bool(r["console_errors"]) for r in rows),
                         "with_overflow": sum(r["overflow_px"] > 0 for r in rows), "with_clipped": sum(bool(r["clipped"]) for r in rows), "with_bad_text": sum(bool(r["bad_text"]) for r in rows),
                         "with_low_contrast": sum(bool(r["low_contrast"]) for r in rows)}
    return report


def open_page(ctx, path, shot, timeout=60_000, settle=2500):
    page = ctx.new_page()
    page.goto(f"{BASE}/{path}", wait_until="domcontentloaded")
    page.wait_for_selector(f'[data-shot="{shot}"]', timeout=timeout)
    page.wait_for_timeout(settle)
    return page


def screen(page, name, shot=None, offset=0, height=None):
    """Chụp đúng một màn hình sau khi cuộn khối `shot` lên sát thanh điều hướng, để màu nền và cảnh 3D đúng như người dùng thấy."""
    if height:
        page.set_viewport_size({"width": page.viewport_size["width"], "height": height})
    if shot:
        y = page.evaluate("s => document.querySelector(`[data-shot=\"${s}\"]`).getBoundingClientRect().top + scrollY", shot)
        page.evaluate("y => scrollTo({top: y, behavior: 'instant'})", max(0, y + offset))
    page.mouse.move(4, 4)
    page.wait_for_timeout(1600)
    page.screenshot(path=str(FIGS / f"web_{name}.png"), timeout=90_000)


def take(only):
    failed = []
    with sync_playwright() as p:
        browser = launch(p)
        wide, narrow = new_context(browser, SHOT, device_scale_factor=2), new_context(browser, PAIR, device_scale_factor=2)
        for ctx in (wide, narrow):
            ctx.set_default_timeout(60_000)
        for name, fn in build(open_page, screen, FIGS).items():
            if only and name not in only:
                continue
            ctx = narrow if name in IN_PAIRS else wide
            try:
                fn(ctx, name)
                print("CHỤP ", name, flush=True)
            except PwError as e:
                failed.append(name)
                print("THIẾU", name, str(e).splitlines()[0], flush=True)
            for g in ctx.pages:
                g.close()
        browser.close()
    return failed


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default="")
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()
    bad = 0
    if not args.only:
        report = run_checks()
        OUT.write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")
        print(json.dumps(report["summary"], ensure_ascii=False))
        for view, rows in report["views"].items():
            for r in rows:
                if r["console_errors"] or r["overflow_px"] > 0 or r["clipped"] or r["bad_text"] or r["low_contrast"]:
                    bad += 1
                    print(view, json.dumps(r, ensure_ascii=False))
    failed = [] if args.check else take(set(filter(None, args.only.split(","))))
    sys.exit(bool(bad or failed))


if __name__ == "__main__":
    main()
