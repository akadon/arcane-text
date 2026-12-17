import json
import os
import re
import tempfile
import time

from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("ARCANE_UI_URL", "http://localhost:5173")

OPENING_STORY = """Lanterns sway over Aurelia Crossing's cobblestone plaza as adventurers crowd the Bronze Guild Board. "Careful near the East Rift," a fox-eared courier warns, tapping a humming chrome cylinder stamped Helios-9.

```json
{"location":"Aurelia Crossing","weather":"rain","timeOfDay":"evening","sceneType":"exploration","choices":[{"label":"Inspect the Bronze Guild Board","command":"inspect the bronze guild board for high-paying contracts","check":"investigation"},{"label":"Question the fox-eared courier","command":"question the fox-eared courier about the Helios-9 cylinder","check":"persuasion"},{"label":"Examine the humming chrome cylinder","command":"examine the humming chrome cylinder for rift energy","check":"arcana"}]}
```"""

SCIFI_STORY = """The eastern Rift Gate parts in a wash of blue ozone, opening onto the neon transit concourse of Helios-9 Arcology. "Scan your pass, outlander," a silver-eyed synth warden calls from the glass checkpoint above humming rail-cars.

```json
{"location":"Helios-9 Arcology","weather":"clear","timeOfDay":"night","sceneType":"exploration","choices":[{"label":"Flash your Guild token at the warden","command":"flash your guild token at the synth warden to negotiate entry","check":"persuasion"},{"label":"Slip onto a freight mag-rail car","command":"slip onto a passing freight mag-rail car beneath the checkpoint","check":"stealth"},{"label":"Tap the checkpoint diagnostic terminal","command":"tap the checkpoint diagnostic terminal to read local bounties","check":"arcana"}]}
```"""

NEXT_STORY = """The warden tilts their chrome visor and slides a glowing data-chip across the counter. "Someone from the lower clinics is hunting Rift-touched travelers—better keep your wits sharp." A stray spark from the cylinder brushes your sleeve, leaving warm russet fox ears and a swishing tail tip!

```json
{"location":"Helios-9 Arcology","weather":"clear","timeOfDay":"night","sceneType":"dialogue","gold":20,"characterForm":"fox-eared adventurer","characterAppearance":"Russet fox ears and fluffy fox tail.","choices":[{"label":"Follow the clinic coordinates immediately","command":"follow the data-chip coordinates into Synth-Clinic Row","check":"survival"},{"label":"Press the warden for the hunter's name","command":"press the warden for who is paying for Rift-touched travelers","check":"insight"},{"label":"Test the data-chip for a hidden tracker","command":"check the glowing data-chip for hidden tracking wards","check":"investigation"}]}
```"""

def make_later_story(turn_n):
    return f"""Neon signage flickers across Sector {turn_n} as mag-rail drones hum overhead and distant alarms pulse behind armored shutters.

```json
{{"weather":"clear","timeOfDay":"night","sceneType":"exploration","choices":[{{"label":"Scan Sector {turn_n} relay","command":"scan sector {turn_n} mag-rail relay logs","check":"arcana"}},{{"label":"Slip past drone patrol {turn_n}","command":"slip past sector {turn_n} patrol drones quietly","check":"stealth"}},{{"label":"Question dockhand {turn_n}","command":"question dockhand {turn_n} near the freight lift","check":"persuasion"}}]}}
```"""

load_calls = []
model_state = {"loaded": False}
turn_counter = {"n": 0}

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page_errors = []
    page.on("pageerror", lambda err: page_errors.append(str(err)))

    def handle_llm(route):
        url = route.request.url
        if url.endswith("/health"):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"loaded": model_state["loaded"], "model": "Mock GM"}))
            return
        if url.endswith("/slots"):
            route.fulfill(status=200, content_type="application/json", body=json.dumps([{"id": 0, "n_ctx": 8192}]))
            return
        if url.endswith("/load"):
            load_calls.append(time.monotonic())
            model_state["loaded"] = True
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"status": "ok"}))
            return
        if url.endswith("/unload"):
            model_state["loaded"] = False
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"status": "ok"}))
            return

        turn_counter["n"] += 1
        req_body = route.request.post_data or ""
        if "helios-9" in req_body.lower() and turn_counter["n"] == 2:
            reply = SCIFI_STORY
        elif turn_counter["n"] == 1:
            reply = OPENING_STORY
        elif turn_counter["n"] == 2:
            reply = SCIFI_STORY
        elif turn_counter["n"] == 3:
            reply = NEXT_STORY
        else:
            reply = make_later_story(turn_counter["n"])

        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps({"choices": [{"message": {"content": reply}}]}),
        )

    page.route("**/llm/**", handle_llm)
    page.route("**/comfy/**", lambda route: route.fulfill(status=503, body="offline"))
    page.goto(BASE_URL, wait_until="networkidle")
    page.evaluate("sessionStorage.setItem('at_age_ack','1')")
    page.reload(wait_until="networkidle")

    # 1. Login -> Single-screen Character Forge (Option 2A, no story picker)
    page.get_by_placeholder("What should we call you?").fill("UI Test")
    page.get_by_role("button", name="Create New Adventure").click()
    page.wait_for_selector(".forge-panel")
    page.wait_for_timeout(150)
    assert len(load_calls) == 1, f"character forge did not preload the model: {len(load_calls)}"
    assert page.get_by_label("Chronicle focus").count() == 0, "legacy story picker still present"
    assert "AURELIA CROSSING" in page.locator(".forge-screen").inner_text().upper()

    # Randomize Wanderer + furry races + coat look + manual selection + collapsible stats
    assert page.locator(".race-btn").filter(has_text="Kitsune").count() == 1, "missing Kitsune furry race"
    assert page.locator(".race-btn").filter(has_text="Wolfkin").count() == 1, "missing Wolfkin furry race"
    page.locator("button", has_text="Look").click()
    page.locator(".forge-rand-btn").click()
    page.locator(".race-btn").filter(has_text="Human").click()
    page.locator(".class-card").filter(has_text="Mage").click()
    page.locator(".bg-card").first.click()
    page.locator(".forge-identity-row input.setup-input").first.fill("Mira")
    page.locator(".difficulty-btn", has_text="Hard").click()
    page.locator(".forge-details-summary").click()
    page.get_by_role("button", name="Recommend").click()
    page.get_by_role("button", name="Begin Adventure").click()

    page.get_by_role("button", name="Skip Tutorial").click()
    page.wait_for_selector(".narrative-entry.narration", timeout=15000)
    assert len(load_calls) == 1, f"expected one deduplicated model load, saw {len(load_calls)}"

    # 2. Simplified HUD, 4+2 actions, World Clocks, Story Bar, Portrait Modal
    assert page.locator(".status-footer").count() == 0, "duplicate status footer still present"
    assert page.locator(".mmo-equipment-grid").count() == 0, "equipment grid still in the sidebar"
    sidebar = page.locator(".mmo-sidebar").inner_text().upper()
    assert "EQUIPMENT" not in sidebar and "QUICK INVENTORY" not in sidebar
    assert page.locator(".mmo-action-btn").count() == 4, "expected 4 primary drawer actions"
    assert page.locator(".mmo-utility-btn").count() == 2, "expected 2 utility actions"
    assert page.locator(".mmo-quick-item").count() >= 1, "starter consumable should populate Quick Use"
    assert page.locator(".mmo-clock-pulse").count() == 1, "missing living world clock pulse"
    assert page.locator(".action-choice").count() == 3, "expected exactly three choices"
    assert page.locator(".action-choice-key").count() == 3, "expected 1-3 choice keycaps"
    assert page.locator(".action-choice-text small").count() == 3, "expected skill odds labels on all 3 choices"
    assert "AC 11" in sidebar or "AC 12" in sidebar or "AC 13" in sidebar, f"expected balanced >=11 AC, got {sidebar}"
    assert "AURELIA CROSSING" in page.locator(".mmo-story-bar").inner_text().upper()

    page.locator(".mmo-portrait-frame").click()
    assert page.locator(".portrait-modal").count() == 1, "portrait modal did not open"
    assert page.locator(".portrait-modal button", has_text="Repaint Portrait").count() == 1, "missing Repaint Portrait button"
    page.keyboard.press("Escape")
    assert page.locator(".portrait-modal").count() == 0, "portrait modal did not close on Escape"

    # Light/Dark theme switch smoke check
    page.get_by_label("Toggle light or dark theme").click()
    assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
    page.get_by_label("Toggle light or dark theme").click()
    assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"

    # 3. Unified Drawer (Chronicle clocks + Camp factions)
    page.locator(".mmo-action-btn", has_text="Chronicle").click()
    assert page.locator(".unified-drawer").count() == 1, "unified drawer did not open"
    drawer_text = page.locator(".unified-drawer").inner_text()
    assert "The Wild Hex Spreads" in drawer_text and "Helios-9 Rift Surge" in drawer_text, "missing living world clocks"
    page.locator(".drawer-tab", has_text="Camp").click()
    camp_text = page.locator(".unified-drawer").inner_text()
    assert "Helios Directorate" in camp_text and "Adventurer's Vanguard" in camp_text, "missing regional factions"
    page.keyboard.press("Escape")
    assert page.locator(".unified-drawer").count() == 0, "unified drawer did not close on Escape"

    # 4. Dialogue highlight, scene strip, Living World Atlas & static marker
    assert page.locator(".narrative-dialogue").count() >= 1, "expected dialogue highlight"
    kicker = page.locator(".context-map-kicker").inner_text().upper()
    assert "CHARTED" in kicker and "RUMORED" in kicker, f"unexpected atlas kicker: {kicker}"
    page.locator(".context-map-player").click()
    assert page.locator(".map-pin-card").count() == 1, "map pin card did not open"
    page.locator(".map-pin-close").click()
    assert page.locator(".map-pin-card").count() == 0, "map pin card did not close"
    page.locator(".map-zoom-btn", has_text="+").click()
    assert page.locator(".map-zoom-btn", has_text="1:1").count() == 1, "map zoom reset did not appear"
    page.locator(".map-zoom-btn", has_text="1:1").click()

    strip = page.locator(".mmo-scene-strip").inner_text().lower()
    for value in ("aurelia crossing", "rain", "evening"):
        assert value in strip, f"scene strip missing {value!r}"

    choices = page.locator(".action-choice").all_inner_texts()
    assert any("Bronze Guild Board" in text for text in choices)
    assert any("fox-eared courier" in text for text in choices)
    assert any("chrome cylinder" in text for text in choices)

    canvas_box = page.locator(".context-map-canvas").bounding_box()
    sidebar_box = page.locator(".mmo-sidebar").bounding_box()
    assert canvas_box["height"] > 700, f"tall map did not fill pane: {canvas_box}"
    assert sidebar_box["height"] > 850
    assert page.locator(".context-map-canvas svg").get_attribute("viewBox") == "0 0 420 640"

    marker = page.locator(".map-player-ring").first
    assert marker.evaluate("el => getComputedStyle(el).animationName") == "none", "map marker still animates"
    before = marker.bounding_box()
    page.wait_for_timeout(350)
    after = marker.bounding_box()
    assert all(abs(before[key] - after[key]) < 0.5 for key in ("x", "y", "width", "height")), "map marker moved"

    overflow = page.evaluate("document.documentElement.scrollWidth > document.documentElement.clientWidth")
    assert not overflow, "desktop HUD overflows horizontally"
    screenshot = os.environ.get("ARCANE_UI_SCREENSHOT")
    if screenshot:
        page.screenshot(path=screenshot, full_page=False)

    # 5. Responsive layout checks
    page.set_viewport_size({"width": 1000, "height": 900})
    page.wait_for_timeout(400)
    assert page.locator(".context-map-canvas svg").get_attribute("viewBox") == "0 0 420 260"
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")

    page.set_viewport_size({"width": 760, "height": 900})
    page.wait_for_timeout(400)
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")

    page.set_viewport_size({"width": 1440, "height": 1000})
    page.wait_for_timeout(300)

    # 6. Oracle repeat guards
    command = page.locator(".command-input")
    for _ in range(6):
        command.fill("oracle Is the guild gate watched?")
        command.press("Enter")
        page.wait_for_timeout(40)
    page.wait_for_timeout(300)
    oracle_entries = page.locator(".narrative-entry.system", has_text="Oracle:").count()
    assert oracle_entries == 1, f"Oracle command guard failed: {oracle_entries} entries"

    page.keyboard.press("Escape")
    page.keyboard.press("Control+O")
    oracle_input = page.locator(".oracle-panel input.setup-input")
    oracle_input.fill("Is the rift warded?")
    for _ in range(6):
        oracle_input.press("Enter")
        page.wait_for_timeout(40)
    page.wait_for_timeout(200)
    history_count = page.locator(".oracle-history-item").count()
    assert history_count == 2, f"Oracle panel guard failed: {history_count} history entries"
    page.keyboard.press("Escape")

    # 7. 1-Click Atlas travel from Aurelia Crossing to Sci-Fi city Helios-9 Arcology
    scifi_pin = page.locator(".map-node-pin.scifi").first
    assert scifi_pin.count() == 1, "Helios-9 sci-fi pin missing on Atlas"
    scifi_pin.click()
    assert page.locator(".map-pin-card").count() == 1, "Helios-9 pin card did not open"
    assert page.locator(".map-route-chip").count() >= 1, "connected routes missing in map pin card"
    page.locator(".map-pin-travel").click()
    page.wait_for_function("() => document.querySelectorAll('.narrative-entry.narration').length >= 2", timeout=15000)
    assert "HELIOS-9 ARCOLOGY" in page.locator(".mmo-story-bar").inner_text().upper()
    assert "ARCOLOGY ATLAS" in page.locator(".context-map-kicker").inner_text().upper()
    assert page.locator(".map-scifi-bg").count() == 1, "Sci-Fi Arcology map backdrop did not render"

    # Helios-9 Tech Exchange shop check + CHA discount readout
    page.locator(".mmo-utility-btn", has_text="Shop").click()
    assert page.locator(".shop-panel").count() == 1, "Shop panel did not open"
    assert "HELIOS TECH EXCHANGE" in page.locator(".shop-panel").inner_text().upper(), "missing Helios Tech Exchange in scifi city"
    assert "CHA: +0 (0% PRICE)" in page.locator(".shop-cha-note").inner_text().upper(), f"Unexpected CHA note: {page.locator('.shop-cha-note').inner_text()}"
    page.locator(".shop-panel button", has_text="Back").click()
    assert page.locator(".shop-type-card", has_text="Helios Tech Exchange").count() == 1, "missing cyber clinic card in shop list"
    page.keyboard.press("Escape")
    assert page.locator(".shop-panel").count() == 0, "Shop panel did not close on Escape"

    # StrictMode TTS single-invocation check
    if page.locator(".narrative-tts-btn").count() >= 1:
        page.evaluate("""() => {
          window.__ttsSpy = { speak: 0, cancel: 0 };
          if (window.speechSynthesis) {
            window.speechSynthesis.speak = () => { window.__ttsSpy.speak += 1; };
            window.speechSynthesis.cancel = () => { window.__ttsSpy.cancel += 1; };
          }
        }""")
        page.locator(".narrative-tts-btn").first.click()
        page.wait_for_timeout(80)
        tts_counts = page.evaluate("window.__ttsSpy")
        assert tts_counts["speak"] == 1, f"StrictMode TTS double-fired: {tts_counts}"
        page.locator(".narrative-tts-btn").first.click()
        page.wait_for_timeout(50)
        tts_counts_after = page.evaluate("window.__ttsSpy")
        assert tts_counts_after["speak"] == 1 and tts_counts_after["cancel"] >= 1, f"TTS stop failed: {tts_counts_after}"

    # 8. Non-looping 1-3 choice hotkey turn
    before_choices = page.locator(".action-choice-text > span").all_inner_texts()
    page.keyboard.press("1")
    page.wait_for_function("() => document.querySelectorAll('.narrative-entry.narration').length >= 3", timeout=15000)
    after_choices = page.locator(".action-choice-text > span").all_inner_texts()
    assert len(after_choices) == 3 and set(after_choices).isdisjoint(set(before_choices)), f"choices looped: {before_choices} -> {after_choices}"

    # 9. Evolution UI checks: Engine Health Pill, Fate Tension (Spark/Dread/Bargain), Helios Terminal Exchange, Inventory Salvage/Forge & Light Theme
    health_pill = page.locator(".topbar-health-pill")
    assert health_pill.count() == 1, "Engine health pill missing"
    health_pill.click()
    popover = page.locator(".topbar-health-popover")
    assert popover.count() == 1, "Health diagnostic popover did not open"
    popover_txt = popover.inner_text().upper()
    assert "KV CACHE:" in popover_txt and "8192 CTX" in popover_txt, f"Unexpected health popover telemetry: {popover_txt}"
    page.locator(".topbar-health-popover button", has_text="Close").click()

    spark_text = page.locator(".fate-spark-pill").inner_text().upper()
    dread_text = page.locator(".fate-dread-pill").inner_text().upper()
    assert "SPARK " in spark_text and "/3" in spark_text, f"Unexpected Spark pill: {spark_text}"
    assert "DREAD " in dread_text and "/5" in dread_text, f"Unexpected Dread pill: {dread_text}"
    bargain_btn = page.locator(".fate-bargain-toggle")
    bargain_btn.click()
    assert "ARMED" in bargain_btn.inner_text().upper(), "Devil's Bargain did not arm"
    bargain_btn.click()

    # Helios-9 Directorate Terminal, gp <-> cr exchange (with 5% spread) & SimAdventurer recruit
    assert page.locator(".mmo-story-bar-actions .mmo-story-btn", has_text="Paint").count() == 1, "1-click Paint Scene button missing"
    page.locator(".mmo-story-bar-actions .mmo-story-btn", has_text="Terminal").click()
    page.locator(".hub-board-modal").wait_for(state="visible", timeout=5000)
    assert page.locator(".hub-board-modal").count() == 1, "Helios Terminal modal did not open"
    assert page.locator(".hub-exchange-box").count() == 1, "Helios credit exchange box missing"

    box_before = page.locator(".hub-exchange-box").inner_text().upper()
    m_pocket = re.search(r"POCKET:\s*(\d+)\s*GP\s*/\s*(\d+)\s*CR", box_before)
    assert m_pocket, f"Missing pocket readout in exchange box: {box_before}"
    gold_before, cr_before = int(m_pocket.group(1)), int(m_pocket.group(2))

    convert_btn = page.locator(".hub-exchange-box button", has_text="Convert 10 gp")
    assert not convert_btn.is_disabled(), f"Convert 10 gp button unexpectedly disabled (pocket {gold_before} gp)"
    m_fwd = re.search(r"(\d+)\s*CR", convert_btn.inner_text().upper())
    assert m_fwd, f"Unexpected forward button label: {convert_btn.inner_text()}"
    credits_out = int(m_fwd.group(1))
    assert credits_out >= 1, f"Expected >= 1 credit output, got {credits_out}"
    convert_btn.click()

    box_after_fwd = page.locator(".hub-exchange-box").inner_text().upper()
    assert f"POCKET: {gold_before - 10} GP / {cr_before + credits_out} CR" in box_after_fwd, (
        f"gp -> credits conversion did not apply: expected {gold_before - 10} gp / {cr_before + credits_out} cr, got {box_after_fwd}"
    )

    reverse_btn = page.locator(".hub-exchange-box button", has_text=f"Convert {credits_out} cr")
    assert reverse_btn.count() == 1 and not reverse_btn.is_disabled(), "Reverse cr -> gp button stayed disabled after gp -> cr conversion"
    m_rev = re.search(r"(\d+)\s*GP", reverse_btn.inner_text().upper())
    assert m_rev, f"Unexpected reverse button label: {reverse_btn.inner_text()}"
    gold_back = int(m_rev.group(1))
    assert 1 <= gold_back < 10, f"5% spread anti-arbitrage violated: 10 gp -> {credits_out} cr -> {gold_back} gp"
    reverse_btn.click()

    box_after_rev = page.locator(".hub-exchange-box").inner_text().upper()
    assert f"POCKET: {gold_before - 10 + gold_back} GP / {cr_before} CR" in box_after_rev, (
        f"cr -> gp reverse conversion did not apply: {box_after_rev}"
    )

    recruit_btns = page.locator(".hub-board-modal button", has_text="Recruit")
    if recruit_btns.count() >= 1:
        recruit_btns.first.click()
    page.keyboard.press("Escape")
    assert page.locator(".hub-board-modal").count() == 0, "Hub board did not close on Escape"

    # Pack drawer Salvage / Forge shard strip & live Forge affix application
    page.keyboard.press("i")
    assert page.locator(".inv-shards-bar").count() == 1, "Forge shard bar missing in Inventory"
    page.locator(".inv-item", has_text="Spellbook").locator("button", has_text="Salvage").click()
    page.locator(".inv-item", has_text="Fine Clothes").locator("button", has_text="Salvage").click()
    page.locator(".inv-item", has_text="Signet Ring").locator("button", has_text="Salvage").click()
    shards_txt = page.locator(".inv-shards-bar").inner_text()
    assert "⚒ 2" in shards_txt and "✨ 1" in shards_txt, f"Salvage did not yield expected shards: {shards_txt}"

    staff_card = page.locator(".inv-item", has_text="Apprentice Staff").first
    staff_card.click()
    assert page.locator("text=Deterministic Forge Affixes").count() == 1, "Expected single Deterministic Forge Affixes section in Inventory"
    staff_card.locator("button", has_text="Tempered").click()
    assert page.locator(".inv-item", has_text="Tempered Apprentice Staff").count() >= 1, "Forge affix did not rename weapon"
    assert "⚒ 0" in page.locator(".inv-shards-bar").inner_text(), "Forging did not consume iron shards"
    page.keyboard.press("Escape")

    # Portrait Modal: Transformation Build Card, Stabilize Form & Catalyze Stage
    page.locator(".mmo-portrait-frame").click()
    assert page.locator(".portrait-modal-body").count() == 1, "Portrait modal did not open"
    morph_card = page.locator(".morph-build-card")
    assert morph_card.count() == 1, "Morph build card missing for transformed character"
    morph_head_before = morph_card.locator(".morph-build-head").inner_text().upper()
    m_stage = re.search(r"STAGE\s+(\d+)/(\d+)", morph_head_before)
    assert m_stage, f"Unexpected morph stage header: {morph_head_before}"
    stage_before, stage_max = int(m_stage.group(1)), int(m_stage.group(2))
    assert stage_before < stage_max, f"Expected pre-max stage before catalyze: {morph_head_before}"

    stabilize_btn = morph_card.locator("button", has_text="Stabilize Form")
    stabilize_btn.click()
    assert "STABILIZED" in morph_card.locator(".morph-build-head").inner_text().upper(), "Stabilize Form did not mark form stabilized"
    assert morph_card.locator("button", has_text="Form Stabilized").is_disabled(), "Stabilize button should disable once stabilized"

    catalyze_btn = morph_card.locator("button", has_text="Catalyze")
    assert catalyze_btn.count() == 1, "Missing Catalyze button for active transformation"
    m_cat = re.search(r"Catalyze\s*→\s*(.+)", catalyze_btn.inner_text())
    assert m_cat, f"Unexpected Catalyze label: {catalyze_btn.inner_text()}"
    next_form = m_cat.group(1).strip()
    catalyze_btn.click()
    assert f"STAGE {stage_before + 1}/{stage_max}" in morph_card.inner_text().upper(), f"Catalyze did not advance stage: {morph_card.inner_text()}"
    assert next_form.upper() in page.locator(".portrait-modal-meta").inner_text().upper(), f"Catalyzed form {next_form!r} missing in portrait modal"
    page.keyboard.press("Escape")
    assert page.locator(".portrait-modal").count() == 0, "Portrait modal did not close on Escape"

    # Failed White Check -> ContextMap Retry button
    cmd_input = page.locator(".command-input")
    cmd_input.fill("force open the checkpoint gate recklessly")
    cmd_input.press("Enter")
    page.wait_for_function("() => document.querySelectorAll('.narrative-entry.narration').length >= 4", timeout=15000)
    assert page.locator(".narrative-entry.system", has_text="Failure").count() >= 1, "Guaranteed Hard reckless Athletics check should fail"

    page.locator(".context-map-player").click()
    assert page.locator(".map-pin-card").count() == 1, "Player map pin card did not open"
    pin_card_text = page.locator(".map-pin-card").inner_text()
    white_box = page.locator(".map-pin-whitecheck", has_text="Athletics")
    assert white_box.count() >= 1, f"Failed Athletics White Check missing on ContextMap: {pin_card_text}"
    white_box.first.locator("button", has_text="Retry").click()
    page.wait_for_function("() => document.querySelectorAll('.narrative-entry.narration').length >= 5", timeout=15000)
    assert page.locator(".narrative-entry.action", has_text="attempt Athletics again").count() >= 1, "ContextMap White Check Retry did not dispatch action"

    # Safe Haven Long Rest + Campfire Vignette via Camp drawer
    page.keyboard.press("r")
    page.locator("button", has_text="Open Rest & Recovery").click()
    long_rest_btn = page.locator(".rest-actions button", has_text="Long Rest")
    assert not long_rest_btn.is_disabled(), "Long Rest should be allowed inside Helios-9 Safe Haven"
    long_rest_btn.click()
    page.wait_for_timeout(150)
    assert "DAY 2" in page.locator(".mmo-scene-strip").inner_text().upper(), "Long Rest did not advance to Day 2"
    page.keyboard.press("Escape")

    # 9b. Next Choice Turn + What-If Timeline Fork/Switch + .arcane.zip Round-Trip + Deep patchTimeline Undo
    page.keyboard.press("2")
    page.wait_for_function("() => document.querySelectorAll('.narrative-entry.narration').length >= 6", timeout=15000)

    page.locator(".narrative-fork-btn").first.click()
    page.keyboard.press("q")
    assert page.locator(".timeline-branch-row button").count() >= 2, "What-If timeline branch missing after Fork"
    switch_btn = page.locator(".timeline-branch-row button", has_text="Switch: Main Chronicle").first
    switch_btn.click()
    page.keyboard.press("Escape")
    assert page.locator(".narrative-entry.narration").count() >= 6, "Switching back to Main Chronicle did not restore narration history"

    # Settings .arcane.zip export & import round-trip
    page.locator("button[aria-label='Open settings']").click()
    page.wait_for_selector(".settings-drawer")
    tmp_zip = None
    try:
        with page.expect_download() as dl_info:
            page.locator("button", has_text="Export .arcane.zip").click()
        dl = dl_info.value
        fd, tmp_zip = tempfile.mkstemp(suffix=".arcane.zip")
        os.close(fd)
        dl.save_as(tmp_zip)
        with open(tmp_zip, "rb") as f:
            magic = f.read(2)
        assert magic == b"PK", f"Exported .arcane.zip invalid ZIP signature: {magic!r}"
        page.locator("button[aria-label='Open settings']").click()
        page.wait_for_selector(".settings-drawer")
        with page.expect_file_chooser() as fc_info:
            page.locator("button", has_text="Import .arcane.zip").click()
        fc_info.value.set_files(tmp_zip)
        page.wait_for_timeout(250)
        assert "HELIOS-9 ARCOLOGY" in page.locator(".mmo-story-bar").inner_text().upper(), "ZIP import lost active location"
    finally:
        if tmp_zip and os.path.exists(tmp_zip):
            os.remove(tmp_zip)
    if page.locator(".settings-close").count() > 0:
        page.locator(".settings-close").click()

    # `place` command changes location and Undo reverts back to previous location
    cmd_input = page.locator(".command-input")
    cmd_input.fill("place")
    cmd_input.press("Enter")
    page.wait_for_function("() => document.querySelectorAll('.narrative-entry.narration').length >= 7", timeout=15000)
    assert "HELIOS-9 ARCOLOGY" not in page.locator(".mmo-story-bar").inner_text().upper(), "place command did not move off Helios-9"
    page.locator(".undo-mini-btn").click()
    page.wait_for_timeout(80)
    assert "HELIOS-9 ARCOLOGY" in page.locator(".mmo-story-bar").inner_text().upper(), "Undoing place command did not revert previous location"

    # Deep patchTimeline inverse undo back across turns
    before_undo = page.locator(".narrative-entry.narration").count()
    for _ in range(3):
        undo_btn = page.locator(".undo-mini-btn")
        if undo_btn.count() == 1 and not undo_btn.is_disabled():
            undo_btn.click()
            page.wait_for_timeout(60)
    after_undo = page.locator(".narrative-entry.narration").count()
    assert after_undo < before_undo, f"patchTimeline deep undo did not revert turns: {before_undo} -> {after_undo}"

    # Light theme toggle + desktop overflow parity
    page.locator("button[aria-label='Toggle light or dark theme']").click()
    assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "light", "Light theme failed to toggle"
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), "Light theme horizontal overflow"
    page.locator("button[aria-label='Toggle light or dark theme']").click()
    assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"

    # 10. Mobile WCAG 2.2 viewport & >=44px touch target audit (390x844)
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(350)
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), "Mobile 390px horizontal overflow"
    first_choice_box = page.locator(".action-choice").first.bounding_box()
    assert first_choice_box["height"] >= 44, f"Mobile touch target < 44px: {first_choice_box}"

    # IndexedDB WebP media round-trip (durable image persistence path)
    media_check = page.evaluate("""async () => {
      const db = await import('/src/services/db.js');
      const canvas = new OffscreenCanvas(32, 32);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#cc6622';
      ctx.fillRect(0, 0, 32, 32);
      const png = await canvas.convertToBlob({ type: 'image/png' });
      const hash = await db.storeMediaBlob(png, { kind: 'test', maxEdge: 32 });
      const record = await db.getMediaBlobRecord(hash);
      const objectUrl = await db.getMediaObjectUrl(hash);
      const ok = Boolean(hash && record?.size > 0 && record?.mime === 'image/webp' && objectUrl?.startsWith('blob:'));
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      return { ok, hash, size: record?.size || 0, mime: record?.mime || '' };
    }""")
    assert media_check["ok"], f"IndexedDB media round-trip failed: {media_check}"
    assert len(page_errors) == 0, f"Uncaught runtime errors in browser: {page_errors}"

    print("UI smoke passed: single-screen Character Forge, Aurelia Crossing hub, Engine Health Pill, Spark/Dread/Bargain, Helios Terminal gp<->cr exchange (5% spread), Shop CHA readout, StrictMode TTS, Salvage & Forge, Portrait Transformation/Stabilize/Catalyze, White Check -> ContextMap Retry, Long Rest, Timeline Fork/Switch, .arcane.zip round-trip, place + patchTimeline Undo, Light theme & Mobile 390px WCAG targets, IndexedDB WebP media")
    browser.close()
