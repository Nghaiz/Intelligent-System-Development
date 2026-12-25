"""Chụp phân hệ tiểu đường của Web App Tiểu luận 01 với đúng mẫu ở câu 42: python scripts/ex2_ui_shot.py

Tự bật app.py ở cổng 8090, chụp bằng Chromium headless, rồi tắt đúng tiến trình vừa bật.
"""
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[3]
URL = "http://127.0.0.1:8090/"
OUT = ROOT / "Report/TieuLuan Thi/assets/ui/ex2_diabetes.png"

srv = subprocess.Popen([sys.executable, "app/app.py"], cwd=ROOT / "src/TieuLuan 01", stdout=subprocess.DEVNULL,
                       stderr=subprocess.DEVNULL)
try:
    for _ in range(240):
        try:
            urllib.request.urlopen(URL, timeout=2).read()
            break
        except OSError:
            if srv.poll() is not None:
                raise
            time.sleep(0.5)
    with sync_playwright() as p:
        exe = sorted((Path.home() / "AppData/Local/ms-playwright").glob("chromium_headless_shell-*/*/chrome-headless-shell.exe"))
        page = p.chromium.launch(executable_path=str(exe[-1])).new_page(viewport={"width": 940, "height": 820}, device_scale_factor=2)
        page.goto(URL)
        page.select_option("#d-gender", "Female")
        page.select_option("#d-hyp", "0")
        page.select_option("#d-heart", "1")
        page.select_option("#d-smoke", "never")
        for sel, v in (("#d-age", "67"), ("#d-bmi", "33.5"), ("#d-hba", "6.2"), ("#d-glu", "145")):
            page.fill(sel, v)
        page.click("#d-run")
        page.wait_for_selector("#d-out .big")
        page.wait_for_timeout(800)
        page.locator("#diabetes").screenshot(path=OUT)
        print("->", OUT.name, page.inner_text("#d-out .big"))
finally:
    srv.terminate()
    srv.wait(20)
