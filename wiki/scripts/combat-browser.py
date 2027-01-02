import os
import re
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
    expect(t("ab-diff-summary")).to_contain_text("#5")
    expect(t("ab-diff-summary")).to_contain_text("未暴击变为暴击")
    assert "ledger[" not in t("ab-diff-view").inner_text()
    t("ab-jump-event-btn").click()
    expect(t("event-row-5")).to_have_attribute("aria-selected", "true")
    expect(t("event-detail-drawer")).to_contain_text("#5")
    expect(t("detail-source-attr-label")).to_have_text("攻方攻击力")
    print("A/B: 166 -> 249 exact seq #5 & human diff jump ok")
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
    t("analytics-open-ranking-btn").click()
    expect(t("view-ranking")).to_be_visible(timeout=10000)
    expect(t("event-detail-drawer")).to_have_count(0)
    assert "SPBuffSystem" not in page.locator("body").inner_text()
    assert "Float64Array" not in page.locator("body").inner_text()
    t("view-tab-timeline").click()
    expect(t("view-timeline")).to_be_visible(timeout=10000)
    print("Phase 2 full-width tabs & buff labels ok")

    # 2. Mixed Resonance Ledger: blended stats, sum-to-100% shares, localized elements, clickable snapshot
    t("preset-select").select_option("m3c-mixed-resonance-r05")
    expect(dmg).to_have_text("289,240")
    page.locator("button[role='tab']").filter(has_text="多人谐振账本").click()
    res_view = t("resonance-ledger-view")
    expect(res_view).not_to_contain_text("[Runtime-Pending]")
    res_view.locator("tbody tr").first.click()
    expect(t("resonance-proc-detail")).to_contain_text("加权伤害加成")
    expect(t("resonance-proc-detail")).to_contain_text("加权伤害加深")
    expect(t("resonance-proc-detail")).to_contain_text("加权最终伤害")
    print("P0 resonance ledger ok")

    # 3. Epiphany enchants (zero #undefined), independent sub refines, 4-slot sub-equipment, panel-more, Motive clamp
    t("drawer-tab-roster").click()
    t("char-tab-gear-1001").click()
    t("autowear-btn-1001").click()
    equip_box = t("equip-builder-1001")
    expect(t("equip-main-stats-1001")).to_be_visible()
    expect(t("equip-subslots-1001")).to_be_visible()
    equip_box.get_by_role("button", name="+ 添加附魔").click()
    enchant_select = equip_box.locator(".csim-equip-row select").first
    opt_texts = enchant_select.locator("option").all_inner_texts()
    assert any("全技能等级" in x for x in opt_texts), opt_texts
    assert not any("undefined" in x for x in opt_texts), opt_texts
    # Lower motive level to 60 -> auto-clamps breakLevel to 5 with zero INVALID_GROWTH
    motive_sel = t("motive-select-1001")
    motive_opts = motive_sel.locator("option").all_inner_texts()
    assert any("洞若观火之谜" in x for x in motive_opts) and len(motive_opts) > 1
    motive_sel.select_option("12041002")
    expect(t("motive-detail-1001")).to_contain_text("模拟效果完全一致")
    motive_lv_input = t("motive-level-1001")
    motive_lv_input.fill("60")
    motive_lv_input.dispatch_event("input")
    expect(t("invalid-scenario-banner")).to_have_count(0)
    t("char-tab-stats-1001").click()
    expect(t("panel-more-1001")).to_be_visible()
    t("char-tab-growth-1001").click()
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

    # Third Review P0 live browser regressions (A01, A02, A03)
    # A01: Attribute Talents 0/12 -> 12/12 (200 -> 239), cascade preview on parent uncheck & level downgrade + 1-step Undo
    page.evaluate("localStorage.clear()")
    page.goto(url, wait_until="networkidle")
    expect(dmg).to_have_text("200", timeout=10000)
    t("drawer-tab-roster").click()
    expect(t("talent-box-1001")).to_contain_text("属性天赋 0/12")
    expect(t("talent-excluded-badge-1001")).to_be_visible()
    t("talent-fill-1001").click()
    expect(t("talent-box-1001")).to_contain_text("属性天赋 12/12")
    expect(t("talent-summary-1001")).to_contain_text("+8%")
    expect(t("talent-summary-1001")).to_contain_text("+10%")
    expect(t("talent-summary-1001")).to_contain_text("+7.2%")
    expect(dmg).to_have_text("239")
    # Uncheck parent node #7 -> preview affected #12 & #16 (stays checked until confirmed) -> confirm -> 1-step Undo restores 12/12 (239)
    t("talent-details-1001").locator("summary").click()
    t("talent-node-1001-7").click()
    expect(t("talent-cascade-preview-1001")).to_contain_text("#12")
    expect(t("talent-cascade-preview-1001")).to_contain_text("#16")
    t("talent-cascade-confirm-1001").click()
    expect(t("talent-box-1001")).to_contain_text("属性天赋 9/12")
    t("undo-btn").click()
    expect(t("talent-box-1001")).to_contain_text("属性天赋 12/12")
    expect(dmg).to_have_text("239")
    # Lower level 80 -> 50 -> preview 6 affected nodes (#12..#17) -> confirm -> 1-step Undo restores Lv.80 & 12/12
    lv_inp = t("char-level-input-1001")
    lv_inp.fill("50")
    lv_inp.dispatch_event("input")
    expect(t("talent-cascade-preview-1001")).to_contain_text("#17")
    t("talent-cascade-confirm-1001").click()
    expect(t("talent-box-1001")).to_contain_text("属性天赋 6/12")
    expect(t("invalid-scenario-banner")).to_have_count(0)
    t("undo-btn").click()
    expect(t("talent-box-1001")).to_contain_text("属性天赋 12/12")
    expect(dmg).to_have_text("239")
    t("talent-clear-1001").click()
    expect(t("talent-box-1001")).to_contain_text("属性天赋 0/12")
    expect(dmg).to_have_text("200")
    print("Third-review A01 browser ok")

    # A02: Constellation permanent attributes (Cynthia C2/C4 & Rex C2/C6)
    t("preset-select").select_option("m4c-cynthia-1505")
    expect(dmg).to_have_text("29,888")
    t("drawer-tab-roster").click()
    expect(t("constellation-perm-1505")).to_contain_text("C2")
    expect(t("constellation-perm-1505")).to_contain_text("C4")
    t("char-tab-stats-1505").click()
    t("panel-more-1505").locator("summary").click()
    expect(t("panel-more-1505")).to_contain_text("130.0%")
    expect(t("panel-more-1505")).to_contain_text("30.0%")
    t("preset-select").select_option("m3b-rex-hounds")
    t("char-constellation-input-1503").fill("6")
    t("char-constellation-input-1503").dispatch_event("input")
    expect(t("constellation-perm-1503")).to_contain_text("C6")
    t("char-tab-stats-1503").click()
    t("panel-more-1503").locator("summary").click()
    expect(t("panel-more-1503")).to_contain_text("23.0%")
    print("Third-review A02 browser ok")

    # A03: Valid #s= entry protects stale, corrupt, and same-version differing localStorage drafts
    t("preset-select").select_option("munin-na1-na2-f22")
    expect(dmg).to_have_text("200")
    t("share-link-btn").click()
    page.wait_for_timeout(200)
    share_hash = page.evaluate("window.location.hash")
    assert share_hash.startswith("#s="), f"Expected #s= hash, got {share_hash}"
    # 1) Stale packHash draft + valid #s= reload -> banner visible, edit/undo do NOT overwrite
    page.evaluate(
        """() => {const k='sp-combat-sim-draft-v1';let d=JSON.parse(localStorage.getItem(k));d.packHash='a'.repeat(64);localStorage.setItem(k,JSON.stringify(d))}"""
    )
    page.reload(wait_until="networkidle")
    expect(t("stale-draft-banner")).to_be_visible()
    t("rng-mode-select").select_option("force_crit")
    page.wait_for_timeout(300)
    assert (
        page.evaluate("JSON.parse(localStorage.getItem('sp-combat-sim-draft-v1')).packHash")
        == "a" * 64
    ), "A03 failed: editing under valid #s= overwrote stale draft"
    t("undo-btn").click()
    page.wait_for_timeout(200)
    assert (
        page.evaluate("JSON.parse(localStorage.getItem('sp-combat-sim-draft-v1')).packHash")
        == "a" * 64
    )
    # 2) Corrupt draft + valid #s= reload -> banner visible, edit does NOT overwrite
    page.evaluate("localStorage.setItem('sp-combat-sim-draft-v1', '{broken_draft')")
    page.reload(wait_until="networkidle")
    expect(t("stale-draft-banner")).to_be_visible()
    t("rng-mode-select").select_option("force_crit")
    page.wait_for_timeout(300)
    assert page.evaluate("localStorage.getItem('sp-combat-sim-draft-v1')") == "{broken_draft"
    # 3) Same-version differing draft (Feys) + valid #s= (Munin) -> both fresh entry & reload protect Feys, restore recovers Feys & clears #s=
    page.evaluate("localStorage.clear()")
    page.goto(url, wait_until="networkidle")
    t("preset-select").select_option("m4b-feys-1014")
    expect(dmg).to_have_text("2,585")
    page.goto("about:blank")
    page.goto(url + share_hash, wait_until="networkidle")
    expect(t("stale-draft-banner")).to_be_visible()
    expect(t("stale-draft-restore-btn")).to_be_visible()
    t("rng-mode-select").select_option("force_crit")
    page.wait_for_timeout(300)
    assert (
        page.evaluate("JSON.parse(localStorage.getItem('sp-combat-sim-draft-v1')).roster[0].characterId")
        == "1014"
    ), "A03 failed: editing under valid #s= overwrote same-version differing draft"
    t("stale-draft-restore-btn").click()
    expect(dmg).to_have_text("2,585")
    expect(t("stale-draft-banner")).to_have_count(0)
    assert page.evaluate("window.location.hash") == ""
    print("Third-review A03 browser ok")

    # Third Review P1 live browser regressions (B01–B10)
    # B01: Passive #5 toggle + cascade preview & Skill overcap indicator + clamp
    page.evaluate("localStorage.clear()")
    page.goto(url, wait_until="networkidle")
    expect(dmg).to_have_text("200", timeout=10000)
    t("drawer-tab-roster").click()
    expect(t("passive-box-1001")).to_contain_text("剃刀法则")
    t("talent-fill-1001").click()
    expect(t("talent-box-1001")).to_contain_text("属性天赋 12/12")
    t("passive-toggle-1001").click()
    expect(t("talent-cascade-preview-1001")).to_contain_text("#10")
    t("talent-cascade-confirm-1001").click()
    expect(t("passive-box-1001")).to_contain_text("未学习")
    t("undo-btn").click()
    expect(t("passive-box-1001")).to_contain_text("已学习")
    t("talent-clear-1001").click()
    lv_inp = t("char-level-input-1001")
    lv_inp.fill("1")
    lv_inp.dispatch_event("input")
    skill_inputs = t("skill-levels-1001").locator("input")
    skill_inputs.first.fill("10")
    skill_inputs.first.dispatch_event("input")
    expect(t("skill-overcap-badge-1001")).to_be_visible()
    t("skill-clamp-cap-1001").click()
    expect(t("skill-overcap-badge-1001")).to_have_count(0)
    print("Third-review B01 browser ok")

    # B02: Deep motive 12042004 break 0..6 & refine 1..1 cap intersection
    t("preset-select").select_option("m3a-lorin-strafe-dodge")
    t("drawer-tab-roster").click()
    t("char-tab-stats-1006").click()
    if t("clear-panel-overrides-1006").count() > 0:
        t("clear-panel-overrides-1006").click()
    t("char-tab-gear-1006").click()
    t("motive-select-1006").select_option("12042004")
    break_opts = t("motive-break-1006").locator("option").all_inner_texts()
    refine_opts = t("motive-refine-1006").locator("option").all_inner_texts()
    assert break_opts == ["6"], f"Expected deep motive Lv.80 break options ['6'], got {break_opts}"
    assert refine_opts == ["R1"], f"Expected deep motive refine options ['R1'], got {refine_opts}"
    expect(t("motive-detail-1006")).to_contain_text("突破 0–6")
    expect(t("motive-detail-1006")).to_contain_text("精炼 1–1")
    t("char-tab-stats-1006").click()
    expect(page.locator(".csim-panel-readout").first).to_contain_text("710.5625")
    print("Third-review B02 browser ok")

    # B04: Preset active modifier header badges, split clear buttons & custom stat unit-switch reset
    t("preset-select").select_option("m3c-mixed-resonance-r05")
    t("drawer-tab-roster").click()
    expect(t("char-mods-summary-1001")).to_be_visible()
    expect(t("char-mods-summary-1001")).to_contain_text("默认词缀关闭")
    t("char-tab-stats-1001").click()
    expect(t("preset-mods-retained-1001")).to_be_visible()
    t("clear-panel-overrides-1001").click()
    expect(t("char-mods-summary-1001")).to_contain_text("额外增益")
    t("clear-preset-extras-1001").click()
    expect(t("char-mods-summary-1001")).to_have_count(0)
    t("preset-select").select_option("munin-na1-na2-f22")
    expect(dmg).to_have_text("200")
    t("drawer-tab-roster").click()
    t("char-tab-gear-1001").click()
    t("custom-stat-add-1001").click()
    t("custom-stat-type-1001-0").select_option("ATK_ADD")
    expect(t("custom-stat-val-1001-0")).to_have_value("0")
    expect(t("custom-stat-unit-hint-1001-0")).to_be_visible()
    expect(dmg).to_have_text("200")
    t("custom-stat-val-1001-0").fill("100")
    t("custom-stat-val-1001-0").dispatch_event("change")
    t("custom-stat-type-1001-0").select_option("ATK_Multi")
    expect(t("custom-stat-val-1001-0")).to_have_value("0")
    expect(dmg).to_have_text("200")
    print("Third-review B04 browser ok")

    # B05: Effective enemy resistance source chips & level_growth mode
    t("drawer-tab-enemy").click()
    expect(t("enemy-effective-res-strip")).to_contain_text("重力 0% (手填")
    res_inp = page.locator("label").filter(has_text="元素抗性 (小数)").first.locator("input")
    res_inp.fill("0.5")
    res_inp.dispatch_event("change")
    expect(dmg).to_have_text("100")
    expect(t("enemy-effective-res-strip")).to_contain_text("重力 50% (手填")
    t("preset-select").select_option("enemy-30001-counter")
    t("drawer-tab-enemy").click()
    t("enemy-stat-mode-select").select_option("level_growth")
    expect(t("enemy-effective-stats")).to_contain_text("804.82")
    expect(t("enemy-effective-stats")).to_contain_text("资料成长")
    assert "12 Boss" not in page.locator(".csim-masthead").inner_text()
    print("Third-review B05 browser ok")

    # B06 & B07: Preset/filename sync on Undo, modified badge & auditMarker query stripping
    page.evaluate("localStorage.clear()")
    page.goto(url + "?lang=zh&auditMarker=ONLY_TEST", wait_until="networkidle")
    expect(dmg).to_have_text("200")
    t("preset-select").select_option("munin-synth-1568")
    expect(dmg).to_have_text("166")
    expect(t("export-json-btn")).to_have_attribute("data-export-filename", "sp-combat-munin-synth-1568.json")
    t("undo-btn").click()
    expect(dmg).to_have_text("200")
    expect(t("preset-select")).to_have_value("munin-na1-na2-f22")
    expect(t("export-json-btn")).to_have_attribute("data-export-filename", "sp-combat-munin-na1-na2-f22.json")
    t("share-link-btn").click()
    page.wait_for_timeout(200)
    assert "auditMarker" not in page.evaluate("window.location.search"), "Share must strip auditMarker query param"
    assert "lang=zh" in page.evaluate("window.location.search")
    print("Third-review B06/B07 browser ok")

    # B08 & B09: F21->F22 actionable jump, multi-target #9 headline & zero engineering token leaks
    t("preset-select").select_option("munin-na1-na2-f21-reject")
    expect(dmg).to_have_text("54")
    page.locator("button[role='tab']").filter(has_text="逐击与事件流水").click()
    page.locator('[role="row"][data-event-kind="COMMAND_REJECTED"]').first.click()
    expect(t("detail-rejection-guidance")).to_contain_text("F21")
    expect(t("detail-rejection-guidance")).to_contain_text("F22")
    t("detail-jump-legal-frame-btn").click()
    expect(dmg).to_have_text("122")
    t("preset-select").select_option("m3b-multitarget-aoe")
    expect(dmg).to_have_text("3,547")
    expect(t("target-overview-strip")).to_contain_text("1,301")
    expect(t("target-overview-strip")).to_contain_text("1,393")
    expect(t("target-overview-strip")).to_contain_text("853")
    t("event-row-9").click()
    expect(t("detail-hit-headline")).to_contain_text("梭闪 · 召唤命中 · 副目标 2 · 技能 Lv.6")
    expect(t("detail-source-attr-label")).to_have_text("攻方攻击力")
    visible_ledger_text = t("virtual-event-grid").inner_text() + "\n" + t("detail-neighbors").inner_text()
    for bad_tok in ("ANConfig", "atom=", "Fcurve_", "Susan_ATK1", "idle_cast_allowed", "cancel_pair"):
        assert bad_tok not in visible_ledger_text, f"B08 leak detected in visible ledger/neighbors: {bad_tok}"
    print("Third-review B08/B09 browser ok")

    # B10: 390px single-scroll virtual grid header/body column edge alignment (<= 1px after X + Y scroll)
    page.set_viewport_size({"width": 390, "height": 844})
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    page.locator("button[role='tab']").filter(has_text="逐击与事件流水").click()
    align_res = page.evaluate("""async () => {
      const outer = document.querySelector('.csim-vgrid');
      const scroller = document.querySelector('.csim-vgrid__scroll');
      if (!outer || !scroller) return { err: 'missing vgrid' };
      const outerOverflowX = outer.scrollWidth - outer.clientWidth;
      scroller.scrollLeft = scroller.scrollWidth;
      scroller.scrollTop = 260;
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      const header = scroller.querySelector('.csim-vgrid__header');
      const rows = Array.from(scroller.querySelectorAll('.csim-vgrid__row'));
      if (!header || rows.length === 0) return { err: 'missing header or rows' };
      const hCols = Array.from(header.children).filter(el => getComputedStyle(el).display !== 'none');
      let maxDiff = 0;
      for (const row of rows) {
        const rCols = Array.from(row.children).filter(el => getComputedStyle(el).display !== 'none');
        if (rCols.length !== hCols.length) return { err: 'col count mismatch' };
        for (let i = 0; i < hCols.length; i++) {
          const hr = hCols[i].getBoundingClientRect();
          const rr = rCols[i].getBoundingClientRect();
          maxDiff = Math.max(maxDiff, Math.abs(hr.left - rr.left), Math.abs(hr.right - rr.right));
        }
      }
      return { outerOverflowX, maxDiff, visibleCols: hCols.length, scrollLeft: scroller.scrollLeft, scrollTop: scroller.scrollTop };
    }""")
    assert "err" not in align_res, align_res
    assert align_res["outerOverflowX"] <= 1, f"B10 outer .csim-vgrid must not create 2nd horizontal scroll: {align_res}"
    assert align_res["maxDiff"] <= 1.0, f"B10 header/row alignment drift > 1px after X+Y scroll: {align_res}"
    assert align_res["visibleCols"] == 4, f"Expected 4 streamlined columns at 390px, got {align_res}"
    print(f"Third-review B10 mobile single-scroll alignment ok: maxDiff={align_res['maxDiff']:.2f}px, cols={align_res['visibleCols']}")
    page.set_viewport_size({"width": 1440, "height": 900})

    # Third-review C01: 1440x900 zero drawer tab clipping in EN & multilingual; mobile first-screen & 1181->1180 stability
    page.evaluate("localStorage.clear()")
    for loc_chk in ("en", "zh", "de", "fr"):
        page.goto(url + "?lang=" + loc_chk, wait_until="networkidle")
        expect(dmg).to_have_text("200")
        clip_res = page.evaluate("""() => {
          const drawer = document.querySelector('.csim-drawer');
          const tabs = Array.from(document.querySelectorAll('.csim-tabs--drawer .csim-tab'));
          if (!drawer || tabs.length !== 4) return { err: 'missing drawer/tabs' };
          const dr = drawer.getBoundingClientRect();
          const last = tabs[3].getBoundingClientRect();
          const tabBar = document.querySelector('.csim-tabs--drawer');
          return {
            overflowPx: Math.max(0, last.right - dr.right),
            barOverflow: tabBar ? tabBar.scrollWidth - tabBar.clientWidth : 0,
            lastLabel: tabs[3].textContent.trim(),
          };
        }""")
        assert "err" not in clip_res, clip_res
        assert clip_res["overflowPx"] <= 1.0, f"C01 4th drawer tab clipped in {loc_chk}: {clip_res}"
    # 1181 -> 1180 transition must not push canvas down by 500px
    page.goto(url + "?lang=zh", wait_until="networkidle")
    expect(dmg).to_have_text("200")
    page.set_viewport_size({"width": 1181, "height": 900})
    page.wait_for_timeout(150)
    y_1181 = page.evaluate("document.querySelector('[data-testid=\"combat-timeline-canvas\"]').getBoundingClientRect().top + window.scrollY")
    page.set_viewport_size({"width": 1180, "height": 900})
    page.wait_for_timeout(150)
    y_1180 = page.evaluate("document.querySelector('[data-testid=\"combat-timeline-canvas\"]').getBoundingClientRect().top + window.scrollY")
    assert (y_1180 - y_1181) < 180, f"C01 1181->1180 canvas jumped too far: {y_1181} -> {y_1180}"
    # 390x844 mobile first-screen hierarchy: collapsed config drawer + quick strip + pilot badge visible + scroll restore
    page.set_viewport_size({"width": 390, "height": 844})
    page.goto(url + "?lang=zh", wait_until="networkidle")
    expect(dmg).to_have_text("200")
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    expect(t("pilot-badge")).to_be_visible()
    expect(t("static-notice-body")).to_have_count(0)
    expect(t("mobile-quick-strip")).to_be_visible()
    expect(t("mobile-quick-dmg")).to_contain_text("3,740")
    expect(t("drawer-tab-commands")).to_have_count(0)
    canvas_y_mob = page.evaluate("document.querySelector('[data-testid=\"combat-timeline-canvas\"]').getBoundingClientRect().top + window.scrollY")
    assert canvas_y_mob < 760, f"C01 mobile canvas starts too low ({canvas_y_mob}px)"
    page.evaluate("window.scrollTo(0, 240)")
    page.wait_for_timeout(80)
    t("mobile-toggle-config-btn").click()
    expect(t("drawer-tab-commands")).to_be_visible()
    t("mobile-toggle-config-btn").click()
    expect(t("drawer-tab-commands")).to_have_count(0)
    page.wait_for_timeout(100)
    restored_y = page.evaluate("window.scrollY")
    assert abs(restored_y - 240) <= 30, f"C01 expected scrollY ~240 after closing mobile drawer, got {restored_y}"
    print(f"Third-review C01 drawer tabs & mobile hierarchy ok (canvasY={canvas_y_mob:.0f}px, 1181->1180 delta={y_1180 - y_1181:.0f}px)")

    # Third-review C02: Resonance table no vertical crush, in-place expand right below row, keyboard Enter/Escape + focus return
    t("preset-select").select_option("m3c-mixed-resonance-r05")
    t("tab-resonance").click()
    expect(t("resonance-table")).to_be_visible()
    hdr_h = page.evaluate("Math.max(...Array.from(document.querySelectorAll('[data-testid=\"resonance-table\"] thead th')).map(th => th.getBoundingClientRect().height))")
    assert hdr_h < 44, f"C02 Resonance header wrapped vertically at 390px: height={hdr_h}px"
    res_btn1 = t("res-expand-btn-1")
    res_btn1.focus()
    page.keyboard.press("Enter")
    expect(t("res-detail-row-1")).to_be_visible()
    expect(res_btn1).to_have_attribute("aria-expanded", "true")
    expect(t("res-detail-row-1")).to_contain_text("加权攻击力")
    gap_px = page.evaluate("""() => {
      const r = document.querySelector('[data-testid="res-row-1"]').getBoundingClientRect();
      const d = document.querySelector('[data-testid="res-detail-row-1"]').getBoundingClientRect();
      return Math.abs(d.top - r.bottom);
    }""")
    assert gap_px <= 12, f"C02 Resonance detail must expand directly below row (gap={gap_px}px)"
    t("res-detail-close-1").focus()
    page.keyboard.press("Escape")
    expect(t("res-detail-row-1")).to_have_count(0)
    expect(res_btn1).to_have_attribute("aria-expanded", "false")
    focused_tid = page.evaluate("document.activeElement && document.activeElement.getAttribute('data-testid')")
    assert focused_tid == "res-expand-btn-1", f"C02 Escape should return focus to expand btn, got {focused_tid}"
    print(f"Third-review C02 resonance in-place expand & keyboard a11y ok (hdrH={hdr_h:.1f}px, gap={gap_px:.1f}px)")

    # Third-review C03: Short star selects (5★), hidden experimental toggle, character Wiki link & Ashley buff annotations
    page.set_viewport_size({"width": 1440, "height": 900})
    page.evaluate("localStorage.clear()")
    page.goto(url + "?lang=zh", wait_until="networkidle")
    expect(dmg).to_have_text("200")
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    t("drawer-tab-roster").click()
    expect(t("experimental-toggle")).to_have_count(0)
    expect(t("char-wiki-link-1001")).to_have_attribute("href", "/characters/1001/")
    expect(t("persona-effects-1001")).to_be_visible()
    t("char-tab-gear-1001").click()
    sub_rare_opts = t("equip-sub-rare-1001").locator("option").all_inner_texts()
    assert sub_rare_opts == ["5★", "4★", "3★", "2★", "1★"], f"C03 unexpected implement star options: {sub_rare_opts}"
    main_rare_opts = t("equip-main-rare-1001").locator("option").all_inner_texts()
    assert all("★★" not in o for o in main_rare_opts) and "5★" in main_rare_opts, f"C03 unexpected epiphany star options: {main_rare_opts}"
    t("preset-select").select_option("m4c-ashley-1501")
    page.locator("button[role='tab']").filter(has_text="Buff 三口径覆盖").click()
    buff_table_txt = page.locator(".csim-table").first.inner_text()
    assert "淬火变身" in buff_table_txt and "强化蓄力叠层" in buff_table_txt, f"C03 Ashley marker buffs missing: {buff_table_txt}"
    assert "\t—\t" not in buff_table_txt
    print("Third-review C03 short stars, Wiki link, hidden exp toggle & buff labels ok")

    # Third-review C04: MC quantile wording, 5,000 reload persistence, optimizer policy badge & top preview banner
    page.evaluate("localStorage.clear()")
    page.goto(url + "?lang=zh", wait_until="networkidle")
    expect(dmg).to_have_text("200")
    mc_opt_text = t("rng-mode-select").locator('option[value="mc_1000"]').inner_text()
    assert mc_opt_text == "蒙特卡洛", f"C04 MC option should not hardcode 1,000: {mc_opt_text}"
    t("rng-mode-select").select_option("mc_1000")
    expect(t("mc-summary-bar")).to_be_visible(timeout=20000)
    expect(t("kpi-popup-damage-label")).to_contain_text("当前种子单次")
    expect(t("kpi-mc-mean-sub")).to_contain_text("MC 均值")
    expect(t("mc-summary-bar")).to_contain_text("第 5 百分位 (P5)")
    expect(t("mc-summary-bar")).to_contain_text("第 95 百分位 (P95)")
    expect(t("mc-quantile-note")).to_contain_text("90%")
    t("mc-precision-select").select_option("5000")
    expect(t("mc-summary-bar")).to_contain_text("5,000 次", timeout=25000)
    page.reload(wait_until="networkidle")
    expect(t("mc-precision-select")).to_have_value("5000")
    t("rng-mode-select").select_option("non_crit")
    expect(dmg).to_have_text("200")
    expect(t("tab-optimizer")).to_have_count(0)
    t("analytics-open-ranking-btn").click()
    expect(t("view-ranking")).to_be_visible(timeout=10000)
    t("opt-run-beam-btn").click()
    expect(t("opt-candidate-0")).to_be_visible(timeout=30000)
    expect(t("opt-score-policy-badge-0")).to_have_text("按期望暴击评分")
    expect(t("opt-policy-mismatch-note")).to_be_visible()
    t("opt-cand-preview-0").click()
    expect(t("top-preview-banner")).to_be_visible()
    expect(t("top-preview-banner")).to_contain_text("当前预览 B")
    expect(t("top-preview-banner")).to_contain_text("分享与导出仍为主轴 A")
    t("top-preview-exit-btn").click()
    expect(t("top-preview-banner")).to_have_count(0)
    t("view-tab-timeline").click()
    expect(t("view-timeline")).to_be_visible(timeout=10000)
    print("Third-review C04 MC quantiles/persistence, optimizer policy & top preview banner ok")

    # Third-review C05: Zero-damage Lorin preset displays DMG 0 (never DMG 1) + Indep. Scale + selected-bar readout
    t("preset-select").select_option("m3a-lorin-strafe-dodge")
    expect(dmg).to_have_text("0")
    expect(t("canvas-peak-dmg")).to_have_text("DMG 0")
    expect(t("canvas-frame-readout")).to_contain_text("各曲线独立比例")
    expect(t("canvas-selected-bar-summary")).to_be_visible()
    assert "DMG 1" not in t("canvas-frame-readout").inner_text()
    print("Third-review C05 zero-damage DMG 0 & outside-canvas readout ok")

    # Fourth-review P0 A02 live UI: strict vs free_sandbox, initial ult liquid toggle & Hilbert shared reactor mode
    t("preset-select").select_option("m4c-ashley-1501")
    expect(dmg).to_have_text("73,754")
    t("drawer-tab-roster").click()
    t("char-tab-stats-1501").click()
    expect(t("init-ult-liquid-1501")).to_have_value("120")
    expect(t("init-reactor-energy-1501")).to_have_value("0")
    t("fill-ult-liquid-1501").click()
    expect(t("init-ult-liquid-1501")).to_have_value("0")
    expect(dmg).not_to_have_text("73,754")
    expect(t("resource-rules-panel")).to_be_visible()
    t("resource-policy-select").select_option("free_sandbox")
    expect(dmg).to_have_text("73,754")
    t("resource-policy-select").select_option("strict")
    expect(dmg).not_to_have_text("73,754")
    t("reactor-mode-select").select_option("shared_hilbert")
    expect(t("shared-reactor-init-input")).to_be_visible()
    t("reactor-mode-select").select_option("personal")
    expect(t("shared-reactor-init-input")).to_have_count(0)
    print("Fourth-review P0 A02 resource rules UI ok")

    # Phase A (A1-A4) live browser regressions:
    # A1: Reactor power budget bar, world-level cap & team-wide catalyst uniqueness
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    t("drawer-tab-roster").click()
    t("reactor-plugin-panel").locator("summary").click()
    t("reactor-enable-checkbox").check()
    expect(t("reactor-power-bar")).to_be_visible()
    expect(t("reactor-power-bar")).to_contain_text("0 / 14")
    t("reactor-add-1001").select_option("21501025")
    expect(t("reactor-power-bar")).to_contain_text("1 / 14")
    # Team uniqueness: catalyst 21501025 equipped on 1001 must not appear in teammate 1502's dropdown
    mate_opts = t("reactor-add-1502").locator("option").evaluate_all("els => els.map(e => e.value)")
    assert "21501025" not in mate_opts, f"Phase A1 failed: duplicate catalyst 21501025 offered to teammate: {mate_opts}"
    t("reactor-enable-checkbox").uncheck()
    print("Phase A1 reactor power & uniqueness UI ok")

    # A2: Practical stage preset selector (47 presets) & environment controls
    t("drawer-tab-enemy").click()
    expect(t("stage-preset-panel")).to_be_visible()
    t("stage-preset-select").select_option("hypothetical_exp_max_buff")
    expect(t("stage-env-atk-input")).to_have_value("20")
    expect(t("stage-env-full-ult-checkbox")).to_be_checked()
    t("stage-preset-select").select_option("abyss_200601")
    expect(t("stage-room-affix-select")).to_have_value("61011")
    print("Phase A2 stage preset & environment UI ok")

    # A3: Clickable panel stat provenance modal & Resource Ledger tab
    t("drawer-tab-roster").click()
    t("char-tab-stats-1001").click()
    t("panel-stat-1001-ATK").click()
    expect(t("panel-provenance-modal")).to_be_visible()
    expect(t("panel-provenance-modal")).to_contain_text("角色基础成长")
    t("panel-provenance-close").click()
    expect(t("panel-provenance-modal")).to_have_count(0)
    t("tab-resources").click()
    expect(t("resource-ledger-panel")).to_be_visible()
    expect(t("resource-ledger-table")).to_be_visible()
    print("Phase A3 panel provenance modal & resource ledger UI ok")

    # A4: Contribution summary tab, member drill-down & exclude-stun toggle
    t("tab-contribution").click()
    expect(t("contribution-panel")).to_be_visible()
    expect(t("contrib-actor-table")).to_be_visible()
    expect(t("contrib-action-drilldown")).to_be_visible()
    t("contrib-exclude-stun").check()
    t("contrib-exclude-stun").uncheck()
    print("Phase A4 contribution summary & ER% UI ok")

    # Phase B (B1-B5) live browser regressions:
    # B1: 4-view lazy workbench navigation, 1-4 slot reordering & local library view
    page.set_viewport_size({"width": 1440, "height": 900})
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    expect(t("workbench-view-tabs")).to_be_visible()
    t("view-tab-build").click()
    expect(t("view-build")).to_be_visible(timeout=10000)
    expect(t("build-quick-rank-foldout")).to_be_visible()
    t("slot-move-right-1001").click()
    expect(t("slot-move-left-1001")).to_be_enabled()
    t("slot-move-left-1001").click()
    t("view-tab-warehouse").click()
    expect(t("view-warehouse")).to_be_visible(timeout=10000)
    t("warehouse-title-input").fill("Phase B Test Snapshot")
    t("warehouse-save-btn").click()
    expect(t("warehouse-list")).to_contain_text("Phase B Test Snapshot")
    t("view-tab-timeline").click()
    expect(t("view-timeline")).to_be_visible()
    print("Phase B1 4-view lazy workbench, slot reorder & local library UI ok")

    # B2 & B3: Live Combat HUD + ruler cursor pin, switch marks toggle, on-lane QuickInsertPopover (0 rejects),
    # double-click ActionDetailModal & Shift+click multi-select
    expect(t("combat-hud-bar")).to_be_visible()
    expect(t("hud-cursor-readout")).to_be_visible()
    expect(t("hud-enemy-strip")).to_be_visible()
    expect(t("hud-actors-grid")).to_be_visible()
    canvas_el = t("combat-timeline-canvas")
    canvas_el.scroll_into_view_if_needed()
    box = canvas_el.bounding_box()
    assert box is not None
    # Click top ruler to pin HUD cursor
    canvas_el.click(position={"x": 260, "y": 18})
    expect(t("hud-cursor-reset-btn")).to_be_visible()
    t("hud-cursor-reset-btn").click()
    # Toggle B3 switch marks cleanly
    t("timeline-switch-marks-toggle").uncheck()
    t("timeline-switch-marks-toggle").check()
    # Click empty region on actor 1's lane (y=65 inside lane 0 [38..92], right side past Munin's casts) -> opens QuickInsertPopover
    canvas_el.click(position={"x": max(320, int(box["width"]) - 80), "y": 65})
    expect(t("quick-insert-popover")).to_be_visible(timeout=8000)
    expect(t("quick-insert-legal-list")).to_be_visible(timeout=8000)
    first_legal_btn = t("quick-insert-legal-list").locator("button").first
    first_legal_btn.click()
    expect(t("quick-insert-popover")).to_have_count(0)
    # Reset preset to verify Shift+click multi-select & double-click ActionDetailModal
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(t("preset-modified-badge")).to_have_count(0)
    expect(dmg).to_have_text("3,740")
    canvas_el.click(position={"x": 175, "y": 65})
    canvas_el.click(position={"x": 228, "y": 65}, modifiers=["Shift"])
    expect(t("timeline-multiselect-bar")).to_be_visible()
    canvas_el.dblclick(position={"x": 228, "y": 65})
    expect(t("action-detail-modal")).to_be_visible(timeout=8000)
    expect(t("action-modal-hits-table")).to_be_visible(timeout=8000)
    t("action-modal-close").click()
    expect(t("action-detail-modal")).to_have_count(0)
    print("Phase B2 & B3 HUD, ruler pin, QuickInsertPopover, ActionDetailModal & switch marks UI ok")

    # B4: Rotation evaluation modes (repeatable / opening_cycle / kill)
    t("rotation-mode-select").select_option("repeatable")
    expect(t("rotation-mode-report")).to_be_visible(timeout=10000)
    expect(t("rotmode-cycle-verdict")).to_be_visible()
    expect(t("rotmode-carry-reactor-checkbox")).to_be_visible()
    t("rotation-mode-select").select_option("opening_cycle")
    expect(t("rotmode-opening-box")).to_be_visible(timeout=10000)
    expect(t("rotmode-cycle-box")).to_be_visible()
    t("rotation-mode-select").select_option("kill")
    expect(t("rotmode-kill-verdict")).to_be_visible(timeout=10000)
    t("rotation-mode-select").select_option("single")
    expect(t("rotation-mode-report")).to_have_count(0)
    print("Phase B4 repeatable / opening_cycle / kill rotation mode UI ok")

    # B5 timing uses a fresh page with the same four-character rotation for both budgets.
    rank_page = browser.new_page(viewport={"width": 1440, "height": 900})
    rank_page.add_init_script("Object.defineProperty(navigator, 'hardwareConcurrency', {get: () => 4})")
    rank_page.on("pageerror", lambda e: errors.append(str(e)))
    rank_page.goto(url + "?lang=zh", wait_until="networkidle")
    rank = rank_page.get_by_test_id
    rank("preset-select").select_option("m3a-full-squad-4char")
    expect(rank("kpi-popup-damage")).to_have_text("3,740")
    rank("view-tab-ranking").click()
    rank("rank-expanded").uncheck()
    rank("rank-run-btn").click()
    coverage = rank("rank-coverage")
    expect(coverage).to_be_visible(timeout=25000)
    original = coverage.inner_text()
    print("B5 baseline", original)
    assert 80 <= int(re.search(r"单项 (\d+)", original)[1]) <= 110
    assert int(re.search(r"(\d+)ms", original)[1]) < 600
    rank("rank-expanded").check()
    rank("rank-run-btn").click()
    expect(coverage).not_to_have_text(original, timeout=25000)
    print("B5 expanded", coverage.inner_text())
    assert int(re.search(r"套装布局 (\d+)", coverage.inner_text())[1]) >= 512
    checked, unique = map(int, re.search(r"套装布局 (\d+)/\d+（去重后 (\d+)）", coverage.inner_text()).groups())
    assert 0 < unique < checked
    expect(rank("rank-combined-best")).to_be_visible()
    rank("view-tab-warehouse").click()
    expect(rank("box-profile-select")).to_be_visible()
    rank("view-tab-ranking").click()
    source = rank("rank-motive-source")
    expect(source.locator('option[value^="box:"]').first).to_be_attached()
    source.select_option(value=source.locator('option[value^="box:"]').first.get_attribute("value"))
    rank("rank-expanded").uncheck()
    rank("rank-run-btn").click()
    expect(coverage).to_contain_text("套装布局 19/", timeout=25000)
    rank("rank-tab-motive").click()
    expect(rank("rank-row-motive-0")).to_contain_text("R1")
    rank_page.close()

    # B5: Parallel Loadout Ranking & Team Reactor Catalyst Optimizer in View 3
    t("view-tab-ranking").click()
    expect(t("view-ranking")).to_be_visible(timeout=10000)
    t("rank-run-btn").click()
    expect(t("rank-results-table")).to_be_visible(timeout=25000)
    expect(t("rank-combined-best")).to_be_visible()
    t("rank-tab-suit").click()
    expect(t("rank-row-suit-0")).to_be_visible()
    t("rank-tab-enchant").click()
    expect(t("rank-row-enchant-0")).to_be_visible()
    t("catalyst-opt-run-btn").click()
    expect(t("catalyst-opt-result")).to_be_visible(timeout=25000)
    print("Phase B5 parallel loadout ranking & catalyst optimizer UI ok")

    # Phase C1 + C2: Offensive Assist, Combo Macro Inspector & Macro Whole-Rotation Search
    expect(t("macro-optimizer-root")).to_be_visible(timeout=10000)
    expect(t("macro-inspector-table")).to_be_visible(timeout=15000)
    t("oa-compare-btn").click()
    expect(t("oa-compare-summary")).to_be_visible(timeout=15000)
    t("macro-duration-input").fill("30")
    t("macro-run-btn").click()
    expect(t("macro-results")).to_be_visible(timeout=25000)
    c2_diag = page.evaluate("() => window.__csimPoolDiag?.latest?.macro_search ?? null")
    assert c2_diag is not None, "Expected window.__csimPoolDiag.latest.macro_search after C2 run"
    assert 1 <= c2_diag["maxActiveWorkersObserved"] <= 4, f"C2 exceeded 4-worker cap: {c2_diag}"
    c2_active_slots = [s for s in c2_diag["slots"] if s["totalCompleted"] > 0]
    hw_cores = page.evaluate("() => navigator.hardwareConcurrency || 1")
    if hw_cores >= 4:
        assert c2_diag["workerCountUsed"] >= 2, f"Expected multi-worker C2 on {hw_cores}-core browser: {c2_diag}"
        assert len(c2_active_slots) >= 2, f"Expected >=2 worker slots completing C2 candidates: {c2_diag['slots']}"
    c2_slot_summary = ", ".join(
        f"W{s['slotId'] - 1}(c:{s['coarseClaimed']}/{s['coarseCompleted']},r:{s['refineClaimed']}/{s['refineCompleted']})"
        for s in c2_diag["slots"]
    )
    print(f"Phase C1/C2 offensive assist, combo macros & macro search ok | workers={c2_diag['workerCountUsed']} | {c2_slot_summary}")

    # Batch 3 Browser Cancel + Immediate Restart on C2 (deep 50s -> Stop mid-flight -> instant restart fast 30s)
    t("macro-quality-deep").click()
    t("macro-duration-input").fill("50")
    t("macro-run-btn").click()
    expect(t("macro-stop-btn")).to_be_visible(timeout=5000)
    expect(t("macro-progress")).to_be_visible(timeout=5000)
    t("macro-stop-btn").click()
    expect(t("macro-run-btn")).to_be_visible(timeout=1000)
    t("macro-quality-fast").click()
    t("macro-duration-input").fill("30")
    t("macro-run-btn").click()
    page.wait_for_function(
        "() => (window.__csimPoolDiag?.history || []).filter(d => d.kind === 'macro_search').length >= 3",
        timeout=25000,
    )
    expect(t("macro-results")).to_be_visible(timeout=25000)
    expect(t("macro-run-btn")).to_be_visible(timeout=5000)
    c2_hist = page.evaluate("() => (window.__csimPoolDiag?.history || []).filter(d => d.kind === 'macro_search')")
    c2_cancelled = [d for d in c2_hist if d.get("cancelled")]
    assert len(c2_cancelled) >= 1, f"Expected cancelled C2 diagnostics in history: {c2_hist}"
    c2_c = c2_cancelled[-1]["cancel"]
    assert c2_c["clickedAtMs"] is not None and c2_c["ackAtMs"] is not None and c2_c["computeStoppedAtMs"] is not None and c2_c["nextTaskStartedAtMs"] is not None, f"Missing cancel timestamps: {c2_c}"
    assert c2_c["ackLatencyMs"] < 50, f"Browser C2 ackLatencyMs >= 50ms: {c2_c}"
    assert c2_c["stopLatencyMs"] < 50, f"Browser C2 stopLatencyMs >= 50ms: {c2_c}"
    assert c2_hist[-1]["cancelled"] is False, "Restarted C2 task must finish cleanly without overwrite"
    print(f"Batch 3 Browser C2 cancel+restart ok | phase={c2_c['cancelPhase']} | ack={c2_c['ackLatencyMs']}ms | stop={c2_c['stopLatencyMs']}ms | revoked={c2_c['revokedQueuedTasks']}")

    # Phase C3: IndexedDB Player Box (Quick + Exact) & Single/Dual-Team Roster Solver
    t("view-tab-warehouse").click()
    expect(t("player-box-panel")).to_be_visible(timeout=10000)
    t("box-init-c0s1-btn").click()
    expect(t("box-owned-summary")).to_contain_text("21")
    t("box-mode-exact").click()
    expect(t("box-exact-section")).to_be_visible()
    t("box-seed-exact-btn").click()
    t("box-mode-quick").click()
    t("wh-tab-solver").click()
    expect(t("roster-solver-panel")).to_be_visible()
    t("solver-run-btn").click()
    expect(t("solver-results")).to_be_visible(timeout=35000)
    expect(t("solver-single-list")).to_be_visible()
    c3_diag = page.evaluate("() => window.__csimPoolDiag?.latest?.roster_solver ?? null")
    assert c3_diag is not None, "Expected window.__csimPoolDiag.latest.roster_solver after C3 run"
    assert 1 <= c3_diag["maxActiveWorkersObserved"] <= 4, f"C3 exceeded 4-worker cap: {c3_diag}"
    c3_active_slots = [s for s in c3_diag["slots"] if s["totalCompleted"] > 0]
    if hw_cores >= 4:
        assert c3_diag["workerCountUsed"] >= 2, f"Expected multi-worker C3 on {hw_cores}-core browser: {c3_diag}"
        assert len(c3_active_slots) >= 2, f"Expected >=2 worker slots completing C3 candidates: {c3_diag['slots']}"
    c3_slot_summary = ", ".join(
        f"W{s['slotId'] - 1}(c:{s['coarseClaimed']}/{s['coarseCompleted']},r:{s['refineClaimed']}/{s['refineCompleted']},p:{s['pairClaimed']}/{s['pairCompleted']})"
        for s in c3_diag["slots"]
    )
    print(f"Phase C3 IndexedDB player box & roster solver ok | workers={c3_diag['workerCountUsed']} | {c3_slot_summary}")

    # Batch 3 Browser Cancel + Immediate Restart on C3 Roster Solver
    t("solver-run-btn").click()
    expect(t("solver-stop-btn")).to_be_visible(timeout=5000)
    page.wait_for_timeout(120)
    t("solver-stop-btn").click()
    expect(t("solver-run-btn")).to_be_visible(timeout=1000)
    t("solver-run-btn").click()
    page.wait_for_function(
        "() => (window.__csimPoolDiag?.history || []).filter(d => d.kind === 'roster_solver').length >= 3",
        timeout=35000,
    )
    expect(t("solver-results")).to_be_visible(timeout=35000)
    expect(t("solver-run-btn")).to_be_visible(timeout=5000)
    c3_hist = page.evaluate("() => (window.__csimPoolDiag?.history || []).filter(d => d.kind === 'roster_solver')")
    c3_cancelled = [d for d in c3_hist if d.get("cancelled")]
    assert len(c3_cancelled) >= 1, f"Expected cancelled C3 diagnostics in history: {c3_hist}"
    c3_c = c3_cancelled[-1]["cancel"]
    assert c3_c["clickedAtMs"] is not None and c3_c["ackAtMs"] is not None and c3_c["computeStoppedAtMs"] is not None and c3_c["nextTaskStartedAtMs"] is not None, f"Missing C3 cancel timestamps: {c3_c}"
    assert c3_c["ackLatencyMs"] < 50, f"Browser C3 ackLatencyMs >= 50ms: {c3_c}"
    assert c3_c["stopLatencyMs"] < 50, f"Browser C3 stopLatencyMs >= 50ms: {c3_c}"
    assert c3_hist[-1]["cancelled"] is False, "Restarted C3 task must finish cleanly without overwrite"
    print(f"Batch 3 Browser C3 cancel+restart ok | phase={c3_c['cancelPhase']} | ack={c3_c['ackLatencyMs']}ms | stop={c3_c['stopLatencyMs']}ms | revoked={c3_c['revokedQueuedTasks']}")

    # C3 inventory policy invalidates old recommendations and in-flight requests.
    expect(t("solver-policy-badge")).to_have_text("允许空槽")
    t("solver-full-equipment").check()
    expect(t("solver-results")).to_have_count(0)
    t("solver-run-btn").click()
    expect(t("solver-stop-btn")).to_be_visible()
    t("solver-full-equipment").uncheck()
    expect(t("solver-run-btn")).to_be_visible(timeout=2000)
    expect(t("solver-results")).to_have_count(0)
    t("solver-full-equipment").check()
    t("solver-run-btn").click()
    expect(t("solver-policy-badge")).to_have_text("严格满配", timeout=35000)
    expect(t("solver-single-list")).to_be_visible()
    summary = t("solver-summary").inner_text()
    print("C3 strict", summary)
    assert "粗排 18 队" in summary and "精排 6 队" in summary
    assert int(re.search(r"耗时 (\d+) ms", summary)[1]) < 8000
    expected_damage = t("solver-damage-1").inner_text().strip()
    t("solver-load-single-1").click()
    expect(t("kpi-popup-damage")).to_have_text(expected_damage, timeout=10000)
    print("C3 applied team replay", expected_damage)
    t("undo-btn").click()
    t("view-tab-warehouse").click()

    # Phase D1: 1200px @2x PNG Build & Rotation Card Exporter Modal
    t("export-card-btn").click()
    expect(t("build-export-modal")).to_be_visible(timeout=10000)
    expect(t("export-gold-badge")).to_be_visible()
    expect(t("export-card-shorthand-text")).not_to_have_value("")
    canvas_w = t("export-card-canvas").evaluate("el => el.width")
    assert canvas_w == 2400, f"Expected 1200px @2x DPR physical width 2400, got {canvas_w}"
    t("export-theme-light").click()
    t("export-theme-dark").click()
    t("export-modal-close-btn").click()
    expect(t("build-export-modal")).to_have_count(0)
    print("Phase D1 1200px @2x PNG export card & shorthand UI ok")

    # Phase D2: Mechanics Notes & R01-R05 Calibration Dialog + Static Curated Plaza Live Recompute + SP1 Import
    t("mechanics-notes-btn").click()
    expect(t("mechanics-notes-dialog")).to_be_visible(timeout=10000)
    expect(t("notes-audit-summary")).to_be_visible()
    for rid in ("R01", "R02", "R03", "R04", "R05"):
        expect(t(f"notes-item-{rid}")).to_be_visible()
    t("notes-dialog-close-btn").click()
    expect(t("mechanics-notes-dialog")).to_have_count(0)

    t("wh-tab-plaza").click()
    expect(t("plaza-view")).to_be_visible(timeout=10000)
    expect(t("plaza-list")).to_be_visible(timeout=15000)
    expect(t("plaza-card-curated_f2p_zero_gold_hypo")).to_be_visible()
    expect(t("plaza-live-dps-curated_f2p_zero_gold_hypo")).to_contain_text("DPS", timeout=20000)
    # Filter total gold slider to 0 -> only 0-gold entry remains visible
    t("plaza-filter-total-gold").fill("0")
    t("plaza-filter-total-gold").dispatch_event("input")
    expect(t("plaza-card-curated_f2p_zero_gold_hypo")).to_be_visible()
    expect(t("plaza-card-curated_assist_dual_target")).to_have_count(0)
    t("plaza-filter-total-gold").fill("12")
    t("plaza-filter-total-gold").dispatch_event("input")
    t("view-tab-timeline").click()
    print("Phase D2 curated plaza live recompute, gold filters & mechanics notes dialog ok")

    # Phase D4: Inbound Wiki Deep-Link URL Hydration (?char=1006&tab=build & ?enemy=71001&tab=build)
    page.evaluate("localStorage.clear()")
    page.goto(url + "?char=1006&enemy=71001&tab=build", wait_until="networkidle")
    expect(t("view-build")).to_be_visible(timeout=15000)
    expect(t("char-card-1006")).to_be_visible(timeout=10000)
    expect(t("enemy-target-select")).to_have_value("71001")
    expect(t("enemy-wiki-link")).to_be_visible()
    print("Phase D4 inbound deep-link URL hydration & reverse Wiki links ok")

    # Phase V2: All-21-char exclusive HUD resources, HUD icons, Raw Scale debug toggle, Buff drawer & dual-theme parity
    page.evaluate("localStorage.clear()")
    page.goto(url + "?lang=zh", wait_until="networkidle")
    expect(t("preset-select")).to_be_visible(timeout=15000)
    t("preset-select").select_option("m4c-cynthia-1505")
    expect(t("hud-actor-1505")).to_be_visible(timeout=15000)
    expect(t("hud-resources-1505")).to_contain_text("糖分", timeout=10000)
    expect(t("hud-resources-1505")).to_contain_text("蓬松度")
    hud_res_txt = t("hud-resources-1505").inner_text()
    for forbidden_raw in ("rhythm:", "candy:", "combo:", "转盘计数"):
        assert forbidden_raw not in hud_res_txt, f"Unexpected raw/internal label in default HUD: {hud_res_txt}"
    # Verify every <img> inside HUD loaded cleanly (no broken icons)
    hud_img_check = page.evaluate("""() => {
      const imgs = Array.from(document.querySelectorAll('[data-testid="combat-hud-bar"] img'));
      return imgs.map(im => ({ src: im.getAttribute('src'), ok: im.complete && im.naturalWidth > 0 }));
    }""")
    assert len(hud_img_check) >= 2, f"Expected HUD icons (enemy + actor bust + element), got {hud_img_check}"
    broken_hud_imgs = [im for im in hud_img_check if not im["ok"]]
    assert not broken_hud_imgs, f"Broken HUD icons: {broken_hud_imgs}"
    # Toggle Raw Scale debug mode ON -> reveals internal QTE dial + raw depot:101 telemetry
    t("hud-raw-debug-toggle").click()
    expect(t("hud-resources-1505")).to_contain_text("转盘计数")
    expect(t("hud-resources-1505")).to_contain_text("depot:101")
    t("hud-raw-debug-toggle").click()
    assert "转盘计数" not in t("hud-resources-1505").inner_text()
    # Expand Buff drawer if buff button is present
    if t("hud-buff-btn-1505").count() > 0:
        t("hud-buff-btn-1505").click()
        expect(t("hud-buff-drawer-1505")).to_be_visible()
        t("hud-buff-btn-1505").click()
        expect(t("hud-buff-drawer-1505")).to_have_count(0)
    # Dual-theme zero-overflow check on 1440px & 360px
    for theme in ("dark", "light"):
        page.evaluate(f"document.documentElement.setAttribute('data-theme', '{theme}')")
        for vw in (1440, 360):
            page.set_viewport_size({"width": vw, "height": 900})
            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            sw = page.evaluate("document.documentElement.scrollWidth")
            assert sw <= vw + 2, f"HUD overflow in {theme}@{vw}: scrollWidth={sw}"
    page.set_viewport_size({"width": 1440, "height": 900})
    print("Phase V2 HUD exclusive resources, icons, debug toggle, buff drawer & dual-theme parity ok")

    # Phase V3: 4-Asset Victorian Player Box, Slim Global Topbar + Contextual Toolbars, 3-Tab BuildCard & Visual Pickers
    # V3.2: Timeline contextual toolbar present on timeline, absent on build/warehouse; ranking scope bar on ranking
    expect(t("timeline-context-toolbar")).to_be_visible()
    t("view-tab-ranking").click()
    expect(t("ranking-context-toolbar")).to_be_visible(timeout=10000)
    expect(t("timeline-context-toolbar")).to_have_count(0)
    # V3.3: 3-Tab CharacterBuildCard & visual EntityPickerModals in View 1
    t("view-tab-build").click()
    expect(t("view-build")).to_be_visible(timeout=10000)
    expect(t("timeline-context-toolbar")).to_have_count(0)
    expect(t("char-summary-bar-1505")).to_be_visible()
    t("char-tab-gear-1505").click()
    t("motive-picker-btn-1505").click()
    expect(t("motive-picker-1505")).to_be_visible()
    page.keyboard.press("Escape")
    expect(t("motive-picker-1505")).to_have_count(0)
    t("suit-picker-btn-1505").click()
    expect(t("suit-picker-1505")).to_be_visible()
    page.keyboard.press("Escape")
    expect(t("suit-picker-1505")).to_have_count(0)
    t("enemy-picker-btn").click()
    expect(t("enemy-picker")).to_be_visible()
    page.keyboard.press("Escape")
    expect(t("enemy-picker")).to_have_count(0)
    # V3.1: 4-Asset Player Box + inline rename + cardified exact instances (0 raw #ID, 0 broken images)
    t("view-tab-warehouse").click()
    expect(t("player-box-panel")).to_be_visible(timeout=10000)
    t("box-rename-btn").click()
    t("box-rename-input").fill("我的主力仓")
    t("box-rename-save-btn").click()
    expect(t("box-profile-select")).to_contain_text("我的主力仓")
    for btab in ("chars", "motives", "equipment", "catalysts"):
        t(f"box-asset-tab-{btab}").click()
        first_box_img = t("player-box-panel").locator("img").first
        expect(first_box_img).to_be_visible(timeout=5000)
        first_box_img.scroll_into_view_if_needed()
        page.wait_for_timeout(180)
        box_img_stats = page.evaluate("""async () => {
          const panel = document.querySelector('[data-testid="player-box-panel"]');
          if (!panel) return { checked: 0, broken: [] };
          const imgs = Array.from(panel.querySelectorAll('img')).filter((im) => {
            const r = im.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && r.top < window.innerHeight && r.bottom > 0;
          });
          await Promise.all(imgs.map((im) => im.complete ? Promise.resolve() : new Promise((res) => { im.onload = res; im.onerror = res; setTimeout(res, 1500); })));
          return {
            checked: imgs.length,
            broken: imgs.filter((im) => !(im.complete && im.naturalWidth > 0)).map((im) => im.getAttribute('src')),
          };
        }""")
        assert box_img_stats["checked"] > 0, f"Expected visible icons on Player Box tab {btab}"
        assert not box_img_stats["broken"], f"Broken Player Box images on tab {btab}: {box_img_stats['broken']}"
    t("box-mode-exact").click()
    t("box-seed-exact-btn").click()
    t("box-asset-tab-motives").click()
    expect(t("box-exact-motives")).to_be_visible()
    exact_mot_txt = t("box-exact-motives").inner_text()
    assert "#1204" not in exact_mot_txt, f"Raw motive #ID leaked in exact box: {exact_mot_txt[:200]}"
    t("box-asset-tab-equipment").click()
    expect(t("box-exact-equipment")).to_be_visible()
    exact_eq_txt = t("box-exact-equipment").inner_text()
    assert "Suit#" not in exact_eq_txt, f"Raw Suit#ID leaked in exact box: {exact_eq_txt[:200]}"
    t("box-mode-quick").click()
    print("Phase V3 4-asset player box, slim topbar, 3-tab build card & visual entity pickers ok")

    # Phase V4: Canvas2D Timeline Icons, 1200px PNG Card Icons & i18n, Secondary Views Iconography & Dual-Theme Parity
    # V4.3 Plaza & Solver avatar chips + localized command count
    t("wh-tab-plaza").click()
    expect(t("plaza-list")).to_be_visible(timeout=15000)
    plaza_txt = t("plaza-list").inner_text()
    assert "条指令" in plaza_txt and " cmds" not in plaza_txt, f"V4 Plaza should localize cmds: {plaza_txt[:200]}"
    plaza_imgs = t("plaza-list").locator("img")
    assert plaza_imgs.count() > 0, "Expected character avatar/element icons in Plaza cards"

    # V4.3 Ranking view: localized macro roles & item icons in loadout rank table
    t("view-tab-ranking").click()
    expect(t("view-ranking")).to_be_visible(timeout=10000)
    expect(t("macro-inspector-table")).to_be_visible(timeout=15000)
    macro_tbl_txt = t("macro-inspector-table").inner_text()
    for raw_role in ("\topener\t", "\tburst\t", "\tloop\t", "\tstun\t", "\texecute\t", "\tassist_chain\t"):
        assert raw_role not in macro_tbl_txt, f"Raw macro role leaked in zh table: {raw_role}"
    t("rank-run-btn").click()
    expect(t("rank-results-table")).to_be_visible(timeout=25000)
    assert t("rank-results-table").locator("img").count() > 0, "Expected motive icons in LoadoutRankPanel table"

    # V4.1 & V4.3 Timeline view: Canvas2D icons + QuickInsertPopover skill icons + Analytics avatars
    t("view-tab-timeline").click()
    expect(t("view-timeline")).to_be_visible(timeout=10000)
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    expect(t("tab-optimizer")).to_have_count(0)
    expect(t("analytics-open-ranking-btn")).to_be_visible()
    t("tab-contribution").click()
    expect(t("contrib-actor-table")).to_be_visible()
    assert t("contrib-actor-table").locator("img").count() >= 4, "Expected avatars/elements in ContributionTab"
    t("tab-resources").click()
    expect(t("resource-ledger-panel")).to_be_visible()

    # V4.2 1200px @2x PNG Export Card: renders non-blank dark & light canvases with Wiki icons and closes on Escape
    t("export-card-btn").click()
    expect(t("build-export-modal")).to_be_visible(timeout=10000)
    page.wait_for_timeout(300)
    export_canvas_check = t("export-card-canvas").evaluate("""(el) => {
      const ctx = el.getContext('2d');
      const px = ctx ? ctx.getImageData(40, 40, 200, 120).data : [];
      let nonZero = 0;
      for (let i = 0; i < px.length; i += 4) if (px[i] > 0 || px[i+1] > 0 || px[i+2] > 0) nonZero++;
      return { w: el.width, h: el.height, nonZero };
    }""")
    assert export_canvas_check["w"] == 2400 and export_canvas_check["nonZero"] > 1000, f"Export card blank: {export_canvas_check}"
    t("export-theme-light").click()
    page.wait_for_timeout(200)
    t("export-theme-dark").click()
    page.wait_for_timeout(150)
    page.keyboard.press("Escape")
    expect(t("build-export-modal")).to_have_count(0)

    # V4 Global Gate: 0 broken visible images & 0 horizontal overflow across ALL 4 views × Dark/Light × 360/768/1440
    for theme in ("dark", "light"):
        page.evaluate(f"document.documentElement.setAttribute('data-theme', '{theme}')")
        for vtab, vpanel in (
            ("view-tab-build", "view-build"),
            ("view-tab-timeline", "view-timeline"),
            ("view-tab-ranking", "view-ranking"),
            ("view-tab-warehouse", "view-warehouse"),
        ):
            t(vtab).click()
            expect(t(vpanel)).to_be_visible(timeout=10000)
            for vw in (1440, 768, 360):
                page.set_viewport_size({"width": vw, "height": 900})
                page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
                sw = page.evaluate("document.documentElement.scrollWidth")
                assert sw <= vw + 2, f"V4 overflow in {theme}/{vtab}@{vw}: scrollWidth={sw}"
            # Verify 0 broken visible images on 1440px viewport
            page.set_viewport_size({"width": 1440, "height": 900})
            page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            img_audit = page.evaluate("""async () => {
              const imgs = Array.from(document.querySelectorAll('.csim-root img')).filter((im) => {
                const r = im.getBoundingClientRect();
                return r.width > 0 && r.height > 0 && r.top < window.innerHeight && r.bottom > 0;
              });
              await Promise.all(imgs.map((im) => im.complete ? Promise.resolve() : new Promise((res) => { im.onload = res; im.onerror = res; setTimeout(res, 1500); })));
              return {
                checked: imgs.length,
                broken: imgs.filter((im) => !(im.complete && im.naturalWidth > 0)).map((im) => im.getAttribute('src')),
              };
            }""")
            assert not img_audit["broken"], f"V4 broken images in {theme}/{vtab}: {img_audit['broken']}"
    page.evaluate("document.documentElement.setAttribute('data-theme', 'dark')")
    t("view-tab-timeline").click()
    print("Phase V4 canvas icons, export card, secondary views & 4-view dual-theme 0-broken-img gate ok")

    # Batch 5: Presets grouping, B2 per-hit detail & pagination, 3A A/B comparison, layout gates,
    # Canvas2D asset load/draw diagnostics, 4-category box & 21 selectable chars, and V3 card height.
    page.set_viewport_size({"width": 1440, "height": 900})
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    expect(t("preset-optgroup-practical")).to_have_count(1)
    expect(t("preset-optgroup-mechanics")).to_have_count(1)
    preset_opt_counts = page.evaluate("""() => {
      const p = document.querySelector('[data-testid="preset-optgroup-practical"]')?.querySelectorAll('option').length ?? 0;
      const m = document.querySelector('[data-testid="preset-optgroup-mechanics"]')?.querySelectorAll('option').length ?? 0;
      return { practical: p, mechanics: m, total: p + m };
    }""")
    assert preset_opt_counts["practical"] >= 10 and preset_opt_counts["mechanics"] >= 10 and preset_opt_counts["total"] == 33, f"Bad preset grouping: {preset_opt_counts}"

    # B2: Open ActionDetailModal on >16-hit cast (`m3b-bentham-enforcers` bentham_ult = 84 hits)
    # AND >16-resource cast (`m4a-morgane-1507` morg_laser = 45 resource entries): verify zero 'raw ' text,
    # expandable per-hit moment detail (panel, buffs, HP/poise delta), and pagination Next + All.
    t("preset-select").select_option("m3b-bentham-enforcers")
    expect(dmg).to_have_text("5,285")
    t("combat-timeline-canvas").dblclick(position={"x": 210, "y": 65})
    expect(t("action-detail-modal")).to_be_visible(timeout=8000)
    modal_txt = t("action-detail-modal").inner_text()
    assert "raw " not in modal_txt.lower(), f"Batch 5 B2: 'raw ' leaked in ActionDetailModal: {modal_txt[:240]}"
    expect(t("action-modal-cast-badge")).to_be_visible()
    exp_btns = t("action-detail-modal").locator('[data-testid^="action-modal-hit-expand-"]')
    assert exp_btns.count() == 16, f"Expected page 1 to show 16 hits, got {exp_btns.count()}"
    exp_btns.first.click()
    expect(t("action-detail-modal").locator('[data-testid^="action-modal-hit-detail-"]').first).to_be_visible()
    expect(t("action-modal-hits-pagination")).to_be_visible()
    t("action-modal-hits-next").click()
    page.wait_for_timeout(200)
    t("action-modal-hits-pagesize").select_option("0")
    page.wait_for_timeout(250)
    assert t("action-detail-modal").locator('[data-testid^="action-modal-hit-row-"]').count() == 84, (
        "Expected All page size on bentham_ult to display all 84 hits"
    )
    t("action-modal-close").click()
    expect(t("action-detail-modal")).to_have_count(0)

    t("preset-select").select_option("m4a-morgane-1507")
    expect(dmg).to_have_text("3,632")
    t("combat-timeline-canvas").dblclick(position={"x": 185, "y": 65})
    expect(t("action-detail-modal")).to_be_visible(timeout=8000)
    expect(t("action-modal-resources-pagination")).to_be_visible()
    assert t("action-modal-resources-list").locator("li").count() == 16, "Expected page 1 to show 16 resource entries"
    t("action-modal-resources-next").click()
    page.wait_for_timeout(200)
    t("action-modal-resources-pagesize").select_option("0")
    page.wait_for_timeout(250)
    assert t("action-modal-resources-list").locator("li").count() == 45, (
        "Expected All page size on morg_laser to display all 45 resource entries"
    )
    t("action-modal-close").click()
    expect(t("action-detail-modal")).to_have_count(0)

    # 3A: Structured A/B comparison UI (window banner, actors, targets, resources, buffs, CSV export) + ContributionTab A/B deltas
    t("preset-select").select_option("m3c-mixed-resonance-r05")
    page.wait_for_timeout(250)
    t("ab-compare-select").select_option("ideal60")
    page.wait_for_timeout(350)
    t("tab-contribution").click()
    expect(t("contrib-actor-table")).to_be_visible()
    expect(t("contrib-export-ab-csv")).to_be_visible()
    t("tab-ab-diff").click()
    expect(t("ab-diff-view")).to_be_visible()
    expect(t("ab-window-banner")).to_be_visible()
    expect(t("ab-actors-table")).to_be_visible()
    t("ab-targets-table").locator("xpath=ancestor::details/summary").click()
    expect(t("ab-targets-table")).to_be_visible()
    t("ab-resources-table").locator("xpath=ancestor::details/summary").click()
    expect(t("ab-resources-table")).to_be_visible()
    expect(t("ab-resonance-table")).to_be_visible()
    expect(t("ab-resonance-procs-table")).to_be_visible()
    expect(t("ab-export-csv-btn")).to_be_visible()
    assert "ledger[" not in t("ab-diff-view").inner_text()
    t("ab-compare-select").select_option("off")

    # Resonance table header nowrap check (desktop 1440px & mobile 360px)
    t("tab-resonance").click()
    expect(t("resonance-table")).to_be_visible()
    for vw in (1440, 360):
        page.set_viewport_size({"width": vw, "height": 900})
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        res_hdr_heights = page.evaluate("""() => Array.from(document.querySelectorAll('[data-testid="resonance-table"] th')).map(th => Math.round(th.getBoundingClientRect().height))""")
        assert res_hdr_heights and max(res_hdr_heights) < 44, f"Resonance header wrapped at {vw}px: {res_hdr_heights}"

    # Mobile timeline ruler right safe area + Canvas2D asset load & actual draw diagnostics
    t("preset-select").select_option("m3a-full-squad-4char")
    expect(dmg).to_have_text("3,740")
    for vw in (1440, 390, 360):
        page.set_viewport_size({"width": vw, "height": 900})
        page.wait_for_timeout(350)
        tl_diag = page.evaluate("() => window.__csimCanvasDiag?.timeline ?? null")
        assert tl_diag is not None, f"Missing timeline canvas diagnostics at {vw}px"
        assert tl_diag["failedUrls"] == [], f"Timeline canvas failed icon URLs at {vw}px: {tl_diag['failedUrls']}"
        assert len(tl_diag["loadedUrls"]) > 0 and tl_diag["drawnIcons"] > 0, f"Timeline canvas drew 0 icons at {vw}px: {tl_diag}"
        assert tl_diag["rulerLabelCount"] >= 2, f"Expected >=2 ruler labels at {vw}px: {tl_diag}"
        assert tl_diag["maxTickRightX"] <= tl_diag["rightSafeEdgeX"] + 0.5, (
            f"Timeline ruler overflowed right safe edge at {vw}px: maxTickRightX={tl_diag['maxTickRightX']} > rightSafeEdgeX={tl_diag['rightSafeEdgeX']}"
        )

    # Back-to-top button avoidance (mobile compact sizing + hidden behind modal)
    page.set_viewport_size({"width": 360, "height": 844})
    page.evaluate("window.scrollTo(0, 600)")
    page.wait_for_timeout(150)
    btt_mobile = page.evaluate("""() => {
      const el = document.querySelector('.back-to-top');
      if (!el) return null;
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return { w: Math.round(r.width), h: Math.round(r.height), opacity: parseFloat(cs.opacity), pe: cs.pointerEvents };
    }""")
    if btt_mobile is not None:
        assert btt_mobile["w"] <= 38 and btt_mobile["h"] <= 38, f"Expected compact <=36px back-to-top on mobile: {btt_mobile}"
    page.set_viewport_size({"width": 1440, "height": 900})
    t("export-card-btn").click()
    expect(t("build-export-modal")).to_be_visible(timeout=10000)
    page.wait_for_timeout(260)
    btt_modal = page.evaluate("""() => {
      const el = document.querySelector('.back-to-top');
      if (!el) return null;
      const cs = getComputedStyle(el);
      return { opacity: parseFloat(cs.opacity), pe: cs.pointerEvents };
    }""")
    if btt_modal is not None:
        assert btt_modal["pe"] == "none" and btt_modal["opacity"] == 0, f"back-to-top must yield behind open modal: {btt_modal}"
    page.keyboard.press("Escape")
    expect(t("build-export-modal")).to_have_count(0)

    # 4-category Player Box & 21 selectable characters check
    t("view-tab-warehouse").click()
    expect(t("view-warehouse")).to_be_visible(timeout=10000)
    if t("wh-tab-box").count() > 0:
        t("wh-tab-box").click()
    for btab in ("box-asset-tab-chars", "box-asset-tab-motives", "box-asset-tab-equipment", "box-asset-tab-catalysts"):
        expect(t(btab)).to_be_visible()
    t("box-asset-tab-chars").click()
    expect(t("box-char-grid")).to_be_visible()
    char_card_count = t("box-char-grid").locator('[data-testid^="box-char-"]').count()
    assert char_card_count == 21, f"Expected 21 selectable characters in BoxCharacterGrid, got {char_card_count}"

    # V3 single-card height measurement (m3a-full-squad-4char, char 1001, dark theme, 1440x900)
    t("view-tab-build").click()
    expect(t("view-build")).to_be_visible(timeout=10000)
    page.set_viewport_size({"width": 1440, "height": 900})
    card_heights = {}
    for tab_key in ("growth", "gear", "stats"):
        t(f"char-tab-{tab_key}-1001").click()
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        card_heights[tab_key] = page.evaluate("""() => {
          const card = document.querySelector('[data-testid="char-card-1001"]');
          const pane = card?.querySelector('[data-testid^="char-pane-"]');
          return {
            cardH: card ? Math.round(card.getBoundingClientRect().height) : 0,
            paneH: pane ? Math.round(pane.getBoundingClientRect().height) : 0,
          };
        }""")
    t("char-tab-growth-1001").click()
    t("view-tab-timeline").click()
    print(f"Batch 5 B2/3A/layout/canvas/21-char box ok | V3 char-card-1001 @1440 dark heights={card_heights}")

    page.evaluate("localStorage.clear()")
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
            page.evaluate(
                "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"
            )
            actual_collapsed = page.evaluate("document.documentElement.scrollWidth")
            assert actual_collapsed <= width, (lang, "collapsed", width, actual_collapsed)
            if t("drawer-tab-commands").count() == 0:
                t("mobile-toggle-config-btn").click()
            for tab in ("drawer-tab-commands", "drawer-tab-dsl", "tab-contribution", "tab-resources", "tab-ab-diff"):
                if tab == "tab-ab-diff":
                    t("ab-compare-select").select_option("pinned")
                t(tab).click()
                page.evaluate(
                    "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"
                )
                actual = page.evaluate("document.documentElement.scrollWidth")
                assert actual <= width, (lang, tab, width, actual)
            for vtab, vpanel in (
                ("view-tab-build", "view-build"),
                ("view-tab-ranking", "view-ranking"),
                ("view-tab-warehouse", "view-warehouse"),
                ("view-tab-timeline", "view-timeline"),
            ):
                t(vtab).click()
                expect(t(vpanel)).to_be_visible(timeout=8000)
                page.evaluate(
                    "() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))"
                )
                actual_v = page.evaluate("document.documentElement.scrollWidth")
                assert actual_v <= width, (lang, vtab, width, actual_v)
        # Batch 5: Per-locale bare-key check, Canvas2D timeline diag, and 2400px PNG export card audit
        page.set_viewport_size({"width": 1440, "height": 900})
        page.wait_for_timeout(250)
        bare_key_hits = page.evaluate("""() => {
          const txt = document.querySelector('.csim-shell')?.innerText ?? '';
          const patterns = [
            /\\b(?:actionModal|abCol|abSection|presetGroup|notesR0[1-5]|contribDelta|macroEdit|hudCompactHp)[A-Za-z0-9]*\\b/g,
            /\\{[a-zA-Z0-9_]+\\}/g,
          ];
          const hits = [];
          for (const re of patterns) {
            const m = txt.match(re);
            if (m) hits.push(...m.slice(0, 5));
          }
          return hits;
        }""")
        assert not bare_key_hits, f"Bare i18n keys or unresolved placeholders in {lang}: {bare_key_hits}"

        tl_loc_diag = page.evaluate("() => window.__csimCanvasDiag?.timeline ?? null")
        assert tl_loc_diag is not None and tl_loc_diag["failedUrls"] == [] and tl_loc_diag["drawnIcons"] > 0, (
            f"Timeline canvas icon draw check failed in {lang}: {tl_loc_diag}"
        )
        assert tl_loc_diag["maxTickRightX"] <= tl_loc_diag["rightSafeEdgeX"] + 0.5, (
            f"Timeline ruler right safe area failed in {lang}: {tl_loc_diag}"
        )

        # 2400px PNG export card audit in every single one of the 12 locales
        t("export-card-btn").click()
        expect(t("build-export-modal")).to_be_visible(timeout=10000)
        page.wait_for_timeout(350)
        exp_diag = page.evaluate("""() => {
          const d = window.__csimCanvasDiag?.exportCard ?? null;
          const el = document.querySelector('[data-testid="export-card-canvas"]');
          const ctx = el ? el.getContext('2d') : null;
          const px = ctx ? ctx.getImageData(40, 40, 200, 120).data : [];
          let nonZero = 0;
          for (let i = 0; i < px.length; i += 4) if (px[i] > 0 || px[i+1] > 0 || px[i+2] > 0) nonZero++;
          return { diag: d, w: el ? el.width : 0, h: el ? el.height : 0, nonZero };
        }""")
        assert exp_diag["w"] == 2400 and exp_diag["nonZero"] > 1000, f"PNG export blank in {lang}: {exp_diag}"
        assert exp_diag["diag"] is not None, f"Missing exportCard canvas diag in {lang}"
        assert exp_diag["diag"]["locale"] == lang, f"PNG locale mismatch: {exp_diag['diag']['locale']} vs {lang}"
        assert exp_diag["diag"]["failedUrls"] == [], f"PNG icon load failed in {lang}: {exp_diag['diag']['failedUrls']}"
        assert exp_diag["diag"]["drawnIcons"] > 0, f"PNG drew 0 icons in {lang}: {exp_diag['diag']}"
        assert "Noto Sans Thai" in exp_diag["diag"]["fontSans"] and "Noto Sans SC" in exp_diag["diag"]["fontSans"]
        critical_slots = {"header.brand", "header.gold", "kpi.0.label", "kpi.1.label", "kpi.2.label", "kpi.3.label", "kpi.0.val", "kpi.1.val", "kpi.2.val", "kpi.3.val", "footer.watermark"}
        truncated_critical = [
            tc for tc in exp_diag["diag"]["textChecks"]
            if tc["slot"] in critical_slots and tc["truncated"]
        ]
        assert not truncated_critical, f"PNG critical text truncated in {lang}: {truncated_critical}"
        if lang in ("zh", "en", "ja", "th"):
            t("export-theme-light").click()
            page.wait_for_timeout(250)
            light_check = page.evaluate("""() => {
              const d = window.__csimCanvasDiag?.exportCard ?? null;
              const el = document.querySelector('[data-testid="export-card-canvas"]');
              const ctx = el ? el.getContext('2d') : null;
              const px = ctx ? ctx.getImageData(10, 10, 4, 4).data : [0,0,0,0];
              return { theme: d?.theme, w: el?.width ?? 0, failed: d?.failedUrls ?? [], drawn: d?.drawnIcons ?? 0, bgR: px[0] };
            }""")
            assert light_check["theme"] == "light" and light_check["w"] == 2400 and light_check["failed"] == [] and light_check["drawn"] > 0 and light_check["bgR"] > 200, (
                f"Light PNG export failed in {lang}: {light_check}"
            )
        page.keyboard.press("Escape")
        expect(t("build-export-modal")).to_have_count(0)
        print(lang, f"360/390/768 + 2400px PNG (drawn={exp_diag['diag']['drawnIcons']}) pass")
        page.evaluate("localStorage.clear()")
    assert not errors, errors
    # C3b: public controls, distinct copies and an IndexedDB reload in a fresh profile.
    box_page = browser.new_page()
    box_page.set_default_timeout(10000)
    box_page.on("pageerror", lambda e: errors.append(str(e)))
    box_page.goto(url, wait_until="networkidle")
    box_test = box_page.get_by_test_id
    box_test("view-tab-warehouse").click()
    box_test("box-init-c0s1-btn").click()
    box_test("box-mode-exact").click()
    box_test("box-seed-exact-btn").click()
    box_test("box-asset-tab-equipment").click()
    grids = box_test("box-exact-equipment").locator(".csim-box-exact-grid")
    main = grids.first.locator(".csim-box-inst-card").first
    main.locator("summary").click()
    main.locator("details label select").first.select_option("5")
    subs = grids.last.locator(".csim-box-inst-card")
    first = subs.first
    first.locator("summary").click()
    first.locator("details select").last.select_option("ATK_FinalDamage_Add_Rate")
    first.locator("details input").fill("12.34")
    first.locator("details input").blur()
    before = subs.count()
    first.get_by_role("button", name="+1").click()
    expect(subs).to_have_count(before + 1)
    copy = subs.last
    copy.locator("summary").click()
    expect(copy.locator("details input")).to_have_value("12.34")
    copy.locator("details input").fill("9")
    copy.locator("details input").blur()
    expect(first.locator("details input")).to_have_value("12.34")
    box_page.reload(wait_until="networkidle")
    box_test("view-tab-warehouse").click()
    expect(box_test("box-exact-section")).to_be_visible()
    box_test("box-asset-tab-equipment").click()
    expect(subs).to_have_count(before + 1)
    expect(first.locator("details input")).to_have_value("12.34")
    expect(copy.locator("details input")).to_have_value("9")
    expect(main.locator("details label select").first).to_have_value("5")
    assert not errors, errors
    box_page.close()
    print("C3b independent exact gear edit, copy and reload ok")
    browser.close()
server.shutdown()
