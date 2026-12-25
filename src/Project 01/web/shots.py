"""Các ảnh giao diện dùng trong báo cáo: mỗi hàm mở trang, thao tác như người dùng rồi chụp đúng một màn hình. Gọi qua web/screenshots.py."""
QUESTION = "Vì sao cần xem lại metformin của tôi?"
SLOW_MS = 120_000


def build(open_page, screen, figs):
    """Trả {tên ảnh: hàm chụp}; open_page và screen do screenshots.py đưa vào."""
    def result(ctx, n):
        page = open_page(ctx, f"analyze?case=ca{n}", "run", settle=300)
        skip = page.get_by_role("button", name="Xem kết quả")
        try:
            skip.first.click(timeout=8000)
        except Exception:      # tác tử chạy xong trước khi kịp bấm
            pass
        page.wait_for_selector('[data-shot="case-verdict"]', timeout=SLOW_MS)
        page.wait_for_timeout(2500)
        return page

    def plain(path, shot, settle=4000, **kw):
        return lambda ctx, name: screen(open_page(ctx, path, shot, settle=settle), name, **kw)

    def part(n, shot, offset=0, **kw):
        def go(ctx, name):
            page = result(ctx, n)
            screen(page, name, shot, offset - 118, **kw)      # 118 px là thanh điều hướng cộng mục lục dính
        return go

    def form(ctx, name):
        page = open_page(ctx, "analyze", "form")
        page.get_by_role("radio", name="Nam", exact=True).or_(page.get_by_role("button", name="Nam", exact=True)).first.click()
        for label, value in (("Tuổi", 62), ("Chiều cao", 165), ("Cân nặng", 71), ("Vòng eo", 94)):
            page.get_by_role("textbox", name=label).first.fill(str(value))
        page.keyboard.press("Tab")
        page.evaluate("() => scrollTo({top: document.querySelector('[data-shot=form]').getBoundingClientRect().top + scrollY - 80, behavior: 'instant'})")
        screen(page, name, height=800)

    def run(ctx, name):
        page = open_page(ctx, "analyze?case=ca2", "run", settle=0)
        page.set_viewport_size({**page.viewport_size, "height": 800})
        page.get_by_text("Trả về làm lại").first.wait_for(timeout=30_000)      # lúc RuleGuard trả phương án
        page.wait_for_timeout(500)
        page.screenshot(path=str(figs / f"web_{name}.png"))

    def chat(ctx, name):
        page = result(ctx, 2)
        page.get_by_role("link", name="Hỏi về ca này").or_(page.get_by_role("button", name="Hỏi về ca này")).first.click()
        box = page.get_by_label("Câu hỏi của bạn")
        box.wait_for()
        box.fill(QUESTION)
        page.keyboard.press("Enter")
        page.wait_for_function("() => { const t = document.querySelector('[data-shot=\"chat\"]').innerText; return /tham khảo/.test(t) && !/Soạn trả lời/.test(t); }", timeout=SLOW_MS)
        page.wait_for_timeout(2500)
        print(page.locator('[data-shot="chat"]').inner_text()[:900], flush=True)      # để đối chiếu với câu trả lời trích trong báo cáo
        page.mouse.move(4, 4)
        page.screenshot(path=str(figs / f"web_{name}.png"))

    def retina(ctx, name):
        page = open_page(ctx, "retina", "retina", settle=3000)
        page.locator('[data-shot="retina"] button:has(img)').nth(9).click()
        page.get_by_text("Vùng chú ý").first.wait_for()
        page.wait_for_timeout(6000)
        page.evaluate("() => scrollTo({top: document.querySelector('main h2').getBoundingClientRect().top + scrollY - 128, behavior: 'instant'})")
        screen(page, name)

    def screening(ctx, name):
        page = open_page(ctx, "screen", "screen", settle=2500)
        for key in ("c", "k", "c"):
            page.keyboard.press(key)
            page.wait_for_timeout(1600)
        screen(page, name)

    def agents(ctx, name):
        page = open_page(ctx, "agents", "agents", settle=9000)
        page.screenshot(path=str(figs / f"web_{name}.png"))

    def pharmacy(anchor, gap=68):
        def go(ctx, name):
            page = open_page(ctx, "pharmacy?drug=metformin", "pharmacy", settle=4000)
            page.evaluate("([a, g]) => scrollTo({top: document.querySelector(a).getBoundingClientRect().top + scrollY - g, behavior: 'instant'})", [anchor, gap])
            screen(page, name)
        return go

    def mobile(ctx, name):
        """Ba màn hình 390 px cạnh nhau: trang chủ, kết quả ca, sổ đường huyết."""
        from PIL import Image
        phone = ctx.browser.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="vi-VN", color_scheme="light")
        parts = []
        for i, (path, shot) in enumerate((("", "home"), ("analyze?case=ca2", "run"), ("diary", "diary"))):
            page = result(phone, 2) if i == 1 else open_page(phone, path, shot, settle=4000)
            parts.append(figs / f"_m{i}.png")
            page.screenshot(path=str(parts[-1]))
            page.close()
        images = [Image.open(p).convert("RGB") for p in parts]
        sheet = Image.new("RGB", (sum(i.width for i in images) + 80, images[0].height), "white")
        for i, im in enumerate(images):
            sheet.paste(im, (i * (im.width + 40), 0))
            parts[i].unlink()
        sheet.save(figs / f"web_{name}.png")
        phone.close()

    return {
        "home": plain("", "home"), "form": form, "run": run, "chat": chat, "retina": retina, "screen": screening, "agents_flow": agents, "mobile": mobile,
        "ca1": part(1, "case-verdict"), "ca2_ketluan": part(2, "case-verdict"), "ca2_phuongan": part(2, "case-plan"), "ca2_nhathuoc": part(2, "case-pharmacy"),
        "ca2_thucdon": part(2, "case-menu", 90, height=780), "ca2_theodoi": part(2, "case-care", 60, height=780), "ca2_chiphi": part(2, "case-cost"), "ca2_visao": part(2, "case-why"),
        "ca3": part(3, "case-menu"), "nutrition": plain("nutrition", "nutrition", height=860),
        "diary": plain("diary", "diary", height=860), "pharmacy": pharmacy("[data-shot=pharmacy] ~ * h2", 110), "pharmacy_than": pharmacy("#than"), "risk": plain("risk", "risk", settle=6000),
        "graph": plain("graph", "graph", settle=9000), "search": plain("search", "search", settle=9000), "dulieu": plain("data", "data", settle=7000),
        "lab": plain("lab", "lab", settle=5000), "audit": plain("audit", "audit", settle=5000),
    }
