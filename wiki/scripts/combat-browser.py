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
    expect(res_view).not_to_contain_text("[Runtime-Pending]")
    res_view.locator("tbody tr").first.click()
    expect(t("resonance-proc-detail")).to_contain_text("加权伤害加成")
    expect(t("resonance-proc-detail")).to_contain_text("加权伤害加深")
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
    motive_sel = t("motive-select-1001")
    motive_opts = motive_sel.locator("option").all_inner_texts()
    assert any("洞若观火之谜" in x for x in motive_opts) and len(motive_opts) > 1
    motive_sel.select_option("12041002")
    expect(t("motive-detail-1001")).to_contain_text("模拟效果完全一致")
    motive_lv_input = t("motive-level-1001")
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
    t("panel-more-1505").locator("summary").click()
    expect(t("panel-more-1505")).to_contain_text("130.0%")
    expect(t("panel-more-1505")).to_contain_text("30.0%")
    t("preset-select").select_option("m3b-rex-hounds")
    t("char-constellation-input-1503").fill("6")
    t("char-constellation-input-1503").dispatch_event("input")
    expect(t("constellation-perm-1503")).to_contain_text("C6")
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
    if t("clear-panel-overrides-1006").count() > 0:
        t("clear-panel-overrides-1006").click()
    t("motive-select-1006").select_option("12042004")
    break_opts = t("motive-break-1006").locator("option").all_inner_texts()
    refine_opts = t("motive-refine-1006").locator("option").all_inner_texts()
    assert break_opts == ["6"], f"Expected deep motive Lv.80 break options ['6'], got {break_opts}"
    assert refine_opts == ["R1"], f"Expected deep motive refine options ['R1'], got {refine_opts}"
    expect(t("motive-detail-1006")).to_contain_text("突破 0–6")
    expect(t("motive-detail-1006")).to_contain_text("精炼 1–1")
    expect(page.locator(".csim-panel-readout").first).to_contain_text("710.5625")
    print("Third-review B02 browser ok")

    # B04: Preset active modifier header badges, split clear buttons & custom stat unit-switch reset
    t("preset-select").select_option("m3c-mixed-resonance-r05")
    t("drawer-tab-roster").click()
    expect(t("char-mods-summary-1001")).to_be_visible()
    expect(t("char-mods-summary-1001")).to_contain_text("默认词缀关闭")
    expect(t("preset-mods-retained-1001")).to_be_visible()
    t("clear-panel-overrides-1001").click()
    expect(t("char-mods-summary-1001")).to_contain_text("额外增益")
    t("clear-preset-extras-1001").click()
    expect(t("char-mods-summary-1001")).to_have_count(0)
    t("preset-select").select_option("munin-na1-na2-f22")
    expect(dmg).to_have_text("200")
    t("drawer-tab-roster").click()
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
    t("tab-optimizer").click()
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
