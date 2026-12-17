import json
import os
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

NEXT_STORY = """The warden tilts their chrome visor and slides a glowing data-chip across the counter. "Someone from the lower clinics is hunting Rift-touched travelers—better keep your wits sharp."

```json
{"location":"Helios-9 Arcology","weather":"clear","timeOfDay":"night","sceneType":"dialogue","choices":[{"label":"Follow the clinic coordinates immediately","command":"follow the data-chip coordinates into Synth-Clinic Row","check":"survival"},{"label":"Press the warden for the hunter's name","command":"press the warden for who is paying for Rift-touched travelers","check":"insight"},{"label":"Test the data-chip for a hidden tracker","command":"check the glowing data-chip for hidden tracking wards","check":"investigation"}]}
```"""

load_calls = []
model_state = {"loaded": False}
turn_counter = {"n": 0}

with sync_playwright() as p:
    browser = p.chromium.launch(channel="msedge", headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1000})

    def handle_llm(route):
        url = route.request.url
        if url.endswith("/health"):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"loaded": model_state["loaded"], "model": "Mock GM"}))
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
        else:
            reply = NEXT_STORY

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

    # Randomize Wanderer + manual selection + collapsible stats
    page.locator(".forge-rand-btn").click()
    page.locator(".race-btn").filter(has_text="Human").click()
    page.locator(".class-card").filter(has_text="Mage").click()
    page.locator(".bg-card").first.click()
    page.locator(".forge-identity-row input.setup-input").first.fill("Mira")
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

    # Helios-9 Tech Exchange shop check
    page.locator(".mmo-utility-btn", has_text="Shop").click()
    assert page.locator(".shop-panel").count() == 1, "Shop panel did not open"
    assert "HELIOS TECH EXCHANGE" in page.locator(".shop-panel").inner_text().upper(), "missing Helios Tech Exchange in scifi city"
    page.locator(".shop-panel button", has_text="Back").click()
    assert page.locator(".shop-type-card", has_text="Helios Tech Exchange").count() == 1, "missing cyber clinic card in shop list"
    page.keyboard.press("Escape")
    assert page.locator(".shop-panel").count() == 0, "Shop panel did not close on Escape"

    # 8. Non-looping 1-3 choice hotkey turn
    before_choices = page.locator(".action-choice-text > span").all_inner_texts()
    page.keyboard.press("1")
    page.wait_for_function("() => document.querySelectorAll('.narrative-entry.narration').length >= 3", timeout=15000)
    after_choices = page.locator(".action-choice-text > span").all_inner_texts()
    assert len(after_choices) == 3 and set(after_choices).isdisjoint(set(before_choices)), f"choices looped: {before_choices} -> {after_choices}"

    print("UI smoke passed: single-screen Character Forge, Aurelia Crossing hub, 4+2 HUD, UnifiedDrawer clocks/factions, 1-click Helios-9 sci-fi travel, static marker, responsive overflow, Oracle guards, non-looping 1-3 choices")
    browser.close()
