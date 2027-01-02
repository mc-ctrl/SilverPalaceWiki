"""Run against a fresh Astro build. Playwright uses an isolated Chromium profile."""
import json
import os
import re
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

wiki = Path(__file__).resolve().parents[1]
manifest = json.loads((wiki.parent / "WikiOutput/combat/manifest.json").read_text(encoding="utf8"))
os.chdir(wiki / "dist")


class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def scenario(ids, seconds, hp):
    return dict(schemaVersion=manifest["schemaVersion"], packHash=manifest["packHash"],
                clockMode="engine_tick", fps=60, rngMode="deterministic", critPolicy="expected_value",
                seed=20261229, durationMs=seconds * 1000, resourcePolicy="strict",
                rotationMode="kill" if hp else "repeatable", environment=dict(initialFullUlt=True),
                roster=[dict(characterId=cid, level=80, breakLevel=6, constellation=0,
                             skillLevels=dict(basic=6, skill=6, ult=6, chain=6)) for cid in ids.split()],
                enemy=dict(enemyId="custom_dummy", scenarioKey="default", level=80, defenseOverride=1000,
                           maxHp=hp or 5000000, maxStunOverride=4500, lockOneHp=not hp), commands=[])


cases = [
    ("direct", "1006 1007 1005 1502", "standard_cycle", 30, None),
    ("resonance", "1001 1002 1004 1014", "standard_cycle", 40, None),
    ("break", "1509 1009 1011 1003", "burst_on_stun", 50, None),
    ("assist", "1001 1006 1014 1502", "offensive_assist", 60, None),
    ("kill", "1001 1002 1004 1014", "standard_cycle", 35, 10000),
    ("unreachable", "1001 1002 1004 1014", "standard_cycle", 30, 999999999),
]
key = "sp-combat-sim-draft-v1"
with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, sync_playwright() as pw:
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(headless=True)
    url = f"http://127.0.0.1:{server.server_port}/tools/combat-simulator/?lang=zh"
    errors = []
    for name, ids, strategy, seconds, hp in cases:
        page = browser.new_page(viewport={"width": 1440, "height": 900})
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script("Object.defineProperty(navigator,'hardwareConcurrency',{get:()=>4})")
        initial = scenario(ids, seconds, hp)
        page.add_init_script(f"localStorage.setItem('{key}', JSON.stringify({json.dumps(initial)}))")
        page.goto(url, wait_until="networkidle")
        t = page.get_by_test_id
        expect(t("kpi-popup-damage")).to_have_text("0", timeout=15000)
        for quality in (["fast"] if hp else ["fast", "deep"]):
            t("view-tab-ranking").click()
            t(f"macro-strategy-{strategy}").click()
            t("macro-duration-input").fill(str(seconds))
            t(f"macro-quality-{quality}").click()
            t("macro-run-btn").click()
            expect(t("macro-run-btn")).to_be_visible(timeout=30000)
            diag = page.evaluate("window.__csimPoolDiag.latest.macro_search")
            assert 2 <= diag["workerCountUsed"] <= 4 and not diag["cancelled"], diag
            if name == "unreachable":
                expect(t("macro-no-eligible")).to_contain_text("TARGET_NOT_KILLED")
                expect(page.locator('[data-testid^="macro-apply-"]')).to_have_count(0)
                t("macro-drafts").locator("summary").click()
                page.locator('[data-testid^="draft-preview-"]').first.click()
                expect(t("top-preview-banner")).to_be_visible()
                expect(t("top-preview-apply-btn")).to_be_disabled()
                expect(t("ab-preview-apply-btn")).to_be_disabled()
                t("top-preview-exit-btn").click()
                print(name, "preview only")
                continue
            if t("macro-no-eligible").count():
                raise AssertionError((name, quality, t("macro-no-eligible").inner_text()))
            summary = t("macro-summary").inner_text()
            print(name, quality, summary, [(s["coarseCompleted"], s["refineCompleted"]) for s in diag["slots"]])
            elapsed = int(re.search(r"耗时 (\d+) ms", summary)[1])
            assert elapsed < (4000 if quality == "fast" else 12000)
            coarse = sum(s["coarseCompleted"] for s in diag["slots"])
            assert coarse == (4 if quality == "fast" else 8 if strategy == "standard_cycle" else 7)
            assert sum(s["refineCompleted"] for s in diag["slots"]) == (3 if quality == "fast" else 5)
            before = page.evaluate(f"JSON.parse(localStorage.getItem('{key}'))")
            damage = int(page.locator('[data-testid^="macro-apply-"]').first.get_attribute("data-damage"))
            page.locator('[data-testid^="macro-preview-"]').first.click()
            expect(t("top-preview-banner")).to_be_visible()
            expect(t("ab-diff-summary")).to_be_visible(timeout=10000)
            assert page.evaluate(f"JSON.parse(localStorage.getItem('{key}'))") == before
            t("top-preview-apply-btn").click()
            expect(t("kpi-popup-damage")).to_have_text(f"{damage:,}", timeout=15000)
            applied = page.evaluate(f"JSON.parse(localStorage.getItem('{key}'))")
            assert applied["fps"] == 60 and applied["commands"]
            assert [m["characterId"] for m in applied["roster"]] == ids.split()
            assert applied["rotationMode"] == initial["rotationMode"]
            t("undo-btn").click()
            expect(t("kpi-popup-damage")).to_have_text("0", timeout=15000)
            assert page.evaluate(f"JSON.parse(localStorage.getItem('{key}'))") == before
        page.close()
    browser.close()
    server.shutdown()
    assert not errors, errors
