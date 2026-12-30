import os
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

os.chdir(Path(__file__).resolve().parents[1] / "dist")


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
threading.Thread(target=server.serve_forever, daemon=True).start()

url = f"http://127.0.0.1:{server.server_port}/tools/combat-simulator/"
with sync_playwright() as pw:
    browser = pw.chromium.launch(headless=True)
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url, wait_until="networkidle")
    t = page.get_by_test_id
    dmg = t("kpi-popup-damage")
    expect(dmg).to_have_text("200", timeout=10000)
    t("preset-select").select_option("munin-synth-1568")
    expect(dmg).to_have_text("166")
    t("drawer-tab-commands").click()
    crit = page.get_by_placeholder("10-").first
    crit.fill("1")
    crit.blur()
    expect(dmg).to_have_text("249")
    crit.fill("")
    crit.blur()
    expect(dmg).to_have_text("166")
    t("r02-speed").check()
    t("r02-speed").uncheck()
    t("rng-mode-select").select_option("expected")
    t("rng-mode-select").select_option("non_crit")
    t("ab-compare-select").select_option("pinned")
    t("tab-ab-diff").click()
    t("rng-mode-select").select_option("force_crit")
    expect(dmg).to_have_text("249")
    expect(t("ab-diff-view")).to_contain_text("ledger[")
    print("A/B: 166 -> 249 ledger divergence")
    t("ab-compare-select").select_option("off")
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    t("drawer-tab-commands").click()
    t("add-command-btn").click()
    expect(t("invalid-scenario-banner")).to_have_count(0)
    t("undo-btn").click()
    expect(dmg).to_have_text("3,740")
    print("B06 ok")

    # Phase 2 HTML de-bloat gate (< 40 KB inline HTML; catalog fetched lazily)
    html_bytes = (Path(__file__).resolve().parents[1] / "dist" / "tools" / "combat-simulator" / "index.html").stat().st_size
    assert html_bytes < 40_000, f"combat-simulator/index.html too large: {html_bytes} bytes"
    print(f"Phase 2 HTML payload ok: {html_bytes} bytes")

    # P0 Phase 1 live browser checks:
    # 1. Ashley C6 +55% Ignore DEF + Tier 4 Final DMG breakdown closure & no "易伤 / 加深乘区"
    page.set_viewport_size({"width": 1440, "height": 900})
    t("preset-select").select_option("m4c-ashley-1501")
    expect(dmg).to_have_text("73,754")
    page.locator("button[role='tab']").filter(has_text="逐击与事件流水").click()
    page.get_by_role("button", name="伤害命中").click()
    # Verify 1440px ledger has zero horizontal clipping
    vgrid_overflow = page.evaluate("""() => {
      const el = document.querySelector('.csim-vgrid');
      return el ? el.scrollWidth - el.clientWidth : 0;
    }""")
    assert vgrid_overflow <= 2, f"1440px ledger overflow: {vgrid_overflow}px"
    page.locator('[role="row"][data-event-kind="DAMAGE_SETTLED"]').first.click()
    drawer = t("event-detail-drawer")
    expect(drawer).to_contain_text("最终伤害区（第四层）")
    expect(drawer).to_contain_text("伤害加深区（第三层）")
    expect(drawer).to_contain_text("无视防御 +55.0%")
    expect(drawer).to_contain_text("×0.6896")
    assert "易伤 / 加深乘区" not in drawer.inner_text()
    print("P0 breakdown + 1440px ledger ok")

    # Phase 2: Buff tab full-width + human-readable effect column; Optimizer tab full-width
    page.locator("button[role='tab']").filter(has_text="Buff 三口径覆盖").click()
    expect(t("event-detail-drawer")).to_have_count(0)
    expect(page.locator(".csim-table")).to_contain_text("效果摘要")
    expect(page.locator(".csim-table")).to_contain_text("忽略防御力影响 +55%")
    t("tab-optimizer").click()
    expect(t("event-detail-drawer")).to_have_count(0)
    assert "SPBuffSystem" not in page.locator("body").inner_text()
    assert "Float64Array" not in page.locator("body").inner_text()
    print("Phase 2 full-width tabs & buff labels ok")

    # 2. Mixed Resonance Ledger: blended stats, sum-to-100% shares, localized elements, clickable snapshot
    t("preset-select").select_option("m3c-mixed-resonance-r05")
    expect(dmg).to_have_text("289,240")
    page.locator("button[role='tab']").filter(has_text="多人谐振账本").click()
    res_view = t("resonance-ledger-view")
    expect(res_view).to_contain_text("增伤")
    expect(res_view).to_contain_text("加深")
    expect(res_view).to_contain_text("终伤")
    expect(res_view).not_to_contain_text("[Runtime-Pending]")
    res_view.locator("tbody tr").first.click()
    expect(t("resonance-proc-detail")).to_contain_text("加权最终伤害")
    print("P0 resonance ledger ok")

    # 3. Epiphany enchants (zero #undefined), independent sub refines, 4-slot sub-equipment, panel-more, Motive clamp
    t("drawer-tab-roster").click()
    t("autowear-btn-1001").click()
    equip_box = t("equip-builder-1001")
    expect(t("equip-main-stats-1001")).to_be_visible()
    expect(t("equip-subslots-1001")).to_be_visible()
    expect(t("panel-more-1001")).to_be_visible()
    equip_box.get_by_role("button", name="+ 添加附魔").click()
    enchant_select = equip_box.locator(".csim-equip-row select").first
    opt_texts = enchant_select.locator("option").all_inner_texts()
    assert any("全技能等级" in x for x in opt_texts), opt_texts
    assert not any("undefined" in x for x in opt_texts), opt_texts
    # Lower motive level to 60 -> auto-clamps breakLevel to 5 with zero INVALID_GROWTH
    motive_sel = page.locator("label").filter(has_text="动机").first.locator("select")
    motive_opts = motive_sel.locator("option").all_inner_texts()
    assert any("(#12041002)" in x for x in motive_opts) or len(motive_opts) > 1
    motive_sel.select_option("12041002")
    motive_lv_input = page.locator("label").filter(has_text="动机等级").first.locator("input")
    motive_lv_input.fill("60")
    motive_lv_input.dispatch_event("input")
    expect(t("invalid-scenario-banner")).to_have_count(0)
    # Seed input visible when single_seed selected
    t("rng-mode-select").select_option("single_seed")
    expect(t("rng-seed-input")).to_be_visible()
    t("rng-mode-select").select_option("non_crit")
    print("P0/P2 epiphany, sub-slots, panel-more, seed & motive clamp ok")

    # 4. Extra target resistance unit label fixed (no BP) & MaxHP field present
    t("drawer-tab-enemy").click()
    t("add-target-slot-btn").click()
    expect(t("multitarget-slots-card")).to_contain_text("元素抗性 (小数)")
    expect(t("multitarget-slots-card")).to_contain_text("最大生命")
    assert "抗性 (BP)" not in t("multitarget-slots-card").inner_text()
    assert "BlackIron" not in page.locator(".csim-drawer").inner_text()
    print("P0/P2 enemy & extra target ok")

    # 5. Command card critHits label no 1-char vertical crush & Duplicate works
    t("drawer-tab-commands").click()
    crit_label_h = page.evaluate("""() => {
      const inp = document.querySelector('input[placeholder="10-"]');
      const sp = inp?.closest('label')?.querySelector('span');
      return sp ? sp.getBoundingClientRect().height : 999;
    }""")
    assert crit_label_h < 42, f"critHits label vertically crushed: {crit_label_h}px"
    print(f"Phase 2 command card layout ok (label height {crit_label_h:.1f}px)")
    page.evaluate(
        """() => {const k='sp-combat-sim-draft-v1';let d=JSON.parse(localStorage.getItem(k));d.packHash='a'.repeat(64);localStorage.setItem(k,JSON.stringify(d))}"""
    )
    page.reload(wait_until="networkidle")
    expect(t("stale-draft-banner")).to_be_visible()
    t("stale-draft-keep-btn").click()
    t("rng-mode-select").select_option("force_crit")
    page.wait_for_timeout(450)
    assert (
        page.evaluate(
            "JSON.parse(localStorage.getItem('sp-combat-sim-draft-v1')).packHash"
        )
        == "a" * 64
    )
    print("B07 ok")
    assert not errors, errors
    for mode in ["wrong-id", "stale", "404"]:
        page = browser.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))

        def alter(route, *, mode=mode):
            if mode == "404":
                return route.fulfill(status=404, body="missing")
            resp = route.fetch()
            obj = resp.json()
            if mode == "wrong-id":
                obj["characterId"] = "9999"
            else:
                obj["baseStats"]["ATK"] = 10000
            route.fulfill(response=resp, json=obj)

        page.route("**/combat-char-1001.*.json", alter)
        page.goto(url, wait_until="networkidle")
        expect(page.get_by_test_id("kpi-popup-damage")).to_have_count(0)
        expect(page.locator("body")).to_contain_text(
            "404" if mode == "404" else "SHA-256"
        )
        page.unroute_all()
        page.reload(wait_until="networkidle")
        expect(page.get_by_test_id("kpi-popup-damage")).to_have_text("200")
        print(mode, "blocked, reload ok")
    assert not errors, errors
    page = browser.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    for lang in [
        "zh",
        "en",
        "ko",
        "zhtw",
        "ja",
        "de",
        "es",
        "fr",
        "id",
        "pt",
        "ru",
        "th",
    ]:
        page.goto(url + "?lang=" + lang, wait_until="networkidle")
        t = page.get_by_test_id
        expect(t("kpi-popup-damage")).to_have_text("200")
        for width in (360, 390, 768):
            page.set_viewport_size({"width": width, "height": 844})
            for tab in ("drawer-tab-commands", "drawer-tab-dsl", "tab-ab-diff"):
                if tab == "tab-ab-diff":
                    t("ab-compare-select").select_option("pinned")
                t(tab).click()
                page.evaluate(
                    "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"
                )
                actual = page.evaluate("document.documentElement.scrollWidth")
                assert actual <= width, (lang, tab, width, actual)
        print(lang, "360/390/768 pass")
        page.evaluate("localStorage.clear()")
    assert not errors, errors
    browser.close()
server.shutdown()
