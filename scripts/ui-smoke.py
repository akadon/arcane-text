import json
import os
import re
import tempfile
import time

from playwright.sync_api import sync_playwright

BASE_URL = os.environ.get("ARCANE_UI_URL", "http://localhost:5173")

OPENING_STORY = """Lanterns sway over Aurelia Crossing's cobblestone plaza as adventurers crowd the Bronze Guild Board. A red fox darts past the tavern door while a fox-eared courier warns, "Careful near the East Rift," tapping a humming chrome cylinder stamped Helios-9.

```json
{"location":"Aurelia Crossing","weather":"rain","timeOfDay":"evening","sceneType":"exploration","xp":120,"choices":[{"label":"Inspect the Bronze Guild Board","command":"inspect the bronze guild board for high-paying contracts","check":"investigation"},{"label":"Question the fox-eared courier","command":"question the fox-eared courier about the Helios-9 cylinder","check":"persuasion"},{"label":"Examine the humming chrome cylinder","command":"examine the humming chrome cylinder for rift energy","check":"arcana"}]}
```"""

CYLINDER_REPLY = """Arcane filaments answer your touch inside the chrome cylinder, humming with a berth stamp from Helios-9 freight manifests while rain slicks Aurelia's cobbles.

```json
{"location":"Aurelia Crossing","weather":"rain","timeOfDay":"evening","sceneType":"exploration","choices":[{"label":"Follow the berth code to the wharf","command":"head toward the wharf manifest office with the cylinder code","check":"investigation"},{"label":"Press the courier for who forged it","command":"press the fox-eared courier for who forged the Helios-9 seal","check":"persuasion"},{"label":"Travel to Helios-9 Arcology","command":"travel to Helios-9 Arcology","check":"survival"}]}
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


def wait_for_narration_count(page, target_count, timeout=15000):
    page.wait_for_function(
        f"() => (window.__arcaneState?.history || []).filter(e => e.type === 'narration').length >= {target_count}",
        timeout=timeout,
    )


def get_narration_count(page):
    return page.evaluate("() => (window.__arcaneState?.history || []).filter(e => e.type === 'narration').length")


legacy_requests = []
turn_counter = {"n": 0}
captured_prompts = []
utility_calls = []

with sync_playwright() as p:
    browser = p.chromium.launch(channel=os.environ.get("ARCANE_BROWSER", "msedge") or None, headless=True)
    page = browser.new_page(viewport={"width": 1440, "height": 1000})
    page_errors = []
    page.on("pageerror", lambda err: page_errors.append(str(err)))

    def handle_llm(route):
        url = route.request.url
        if url.endswith("/status"):
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"openuncensored": True, "light": True, "utility": "commandcode"}))
            return
        if url.endswith("/api/text/inventory") or url.endswith("/api/text/tip"):
            assert "authorization" not in route.request.headers
            data = json.loads(route.request.post_data)
            assert not re.search("Mira|Aurelia|Spellbook|Helios|history|messages|description|name", route.request.post_data, re.I)
            if url.endswith("/inventory"):
                assert len(data["items"]) and "hp" in data
                content = json.dumps({"item": 1, "advice": "Compare this with your armor."})
                utility_calls.append("inventory")
            else:
                assert data == {"topic": "inventory"}
                content = "Use a potion when hurt."
                utility_calls.append("potion")
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"content": content, "provider": "commandcode"}))
            return
        assert url.endswith("/api/text/openuncensored/v1/chat/completions")
        assert "authorization" not in route.request.headers
        assert route.request.headers.get("x-arcane-text") == "1"
        assert json.loads(route.request.post_data)["model"] == "deepseek-v4.1-flash-1214-uncensored"

        turn_counter["n"] += 1
        req_body = route.request.post_data or ""
        captured_prompts.append(req_body)
        lower_body = req_body.lower()
        last_action = lower_body.rsplit("player action:", 1)[-1]
        if turn_counter["n"] == 1:
            reply = OPENING_STORY
        elif "humming chrome cylinder" in last_action and turn_counter["n"] == 2:
            reply = CYLINDER_REPLY
        elif "travel to helios-9" in last_action:
            reply = SCIFI_STORY
        elif "flash your guild token" in last_action or "synth warden" in last_action:
            reply = NEXT_STORY
        else:
            reply = make_later_story(turn_counter["n"])

        route.fulfill(
            status=200,
            content_type="application/json",
            body=json.dumps({"choices": [{"message": {"content": reply}}]}),
        )

    def reject_legacy(route):
        legacy_requests.append(route.request.url)
        route.abort()
    page.route("**/llm/**", reject_legacy)
    page.route("**/api/text/**", handle_llm)
    page.route("**/comfy/**", lambda route: route.fulfill(status=503, body="offline"))
    page.goto(BASE_URL, wait_until="networkidle")
    page.evaluate("sessionStorage.setItem('at_age_ack','1')")
    page.reload(wait_until="networkidle")

    # 1. Home Screen quick-entry buttons & Single-screen Character Forge (no story picker)
    assert page.get_by_role("button", name=re.compile("Play Now", re.I)).count() == 1, "missing 1-click Play Now button"
    assert page.get_by_role("button", name=re.compile("Guided Opening", re.I)).count() == 1, "missing Guided Opening button"
    page.get_by_placeholder("What should we call you?").fill("UI Test")
    page.get_by_role("button", name="Create New Adventure").click()
    page.wait_for_selector(".forge-panel")
    page.wait_for_timeout(150)
    assert not legacy_requests, legacy_requests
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

    if page.get_by_role("button", name="Skip Tutorial").count() > 0:
        page.get_by_role("button", name="Skip Tutorial").click()
    page.wait_for_selector(".narrative-entry.narration", timeout=15000)
    assert not legacy_requests, legacy_requests

    # Verify default Paged View + Identity Guard (passing red fox leaves Human hero unchanged) + Noncombat XP = 0
    assert "PAGE 1 / 1" in page.locator(".narrative-pager-bar").inner_text().upper(), "Paged View should be the default reader mode"
    opening_state = page.evaluate("() => ({ xp: window.__arcaneState.xp, form: window.__arcaneState.character.form, gold: window.__arcaneState.resources.gold, invLen: window.__arcaneState.inventory.length })")
    assert opening_state["xp"] == 0, f"Noncombat opening awarded XP: {opening_state}"
    assert opening_state["form"] == "", f"Passing red fox mutated Human hero identity: {opening_state}"

    # 2. BLOCKER 2C: `loot` on Turn 1 must NEVER mint gold or items
    cmd_input = page.locator(".command-input")
    for _ in range(3):
        cmd_input.fill("loot")
        cmd_input.press("Enter")
        page.wait_for_timeout(60)
    after_loot = page.evaluate("() => ({ gold: window.__arcaneState.resources.gold, invLen: window.__arcaneState.inventory.length, turn: window.__arcaneState.turn })")
    assert after_loot["gold"] == opening_state["gold"], f"loot loophole minted gold: {opening_state} -> {after_loot}"
    assert after_loot["invLen"] == opening_state["invLen"], f"loot loophole minted items: {opening_state} -> {after_loot}"
    assert after_loot["turn"] == 0, f"loot advanced turn unexpectedly: {after_loot}"
    assert page.locator(".turn-notice-banner").count() == 1, "loot refusal notice missing"

    # 3. Simplified HUD, 4+2 actions, World Clocks, Story Bar, Portrait Modal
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

    # 4. BLOCKER 2B: Clicking opening cylinder choice (`Arcana`) MUST execute Arcana (NOT Investigation)
    cyl_btn = page.locator(".action-choice[data-action-skill='arcana']")
    assert cyl_btn.count() == 1, "opening cylinder Arcana choice missing data-action-skill='arcana'"
    assert "ARCANA" in cyl_btn.inner_text().upper(), f"cylinder button missing Arcana odds label: {cyl_btn.inner_text()}"
    cyl_btn.click()
    wait_for_narration_count(page, 2)
    last_prompt = captured_prompts[-1]
    assert "[DICE CHECK - FINAL, DO NOT REROLL]" in last_prompt and "Arcana:" in last_prompt, (
        f"Opening cylinder choice did NOT send Arcana check to GM! Prompt excerpt: {last_prompt[-500:]}"
    )

    # Paged View navigation + historical page hides stale choices cleanly
    assert "PAGE 2 / 2" in page.locator(".narrative-pager-bar").inner_text().upper()
    page.locator(".narrative-pager-bar button", has_text="Back").click()
    assert "PAGE 1 / 2" in page.locator(".narrative-pager-bar").inner_text().upper()
    assert page.locator(".page-scene-meta").count() == 1, "historical page scene metadata strip missing"
    assert page.locator(".historical-page-banner").count() == 1, "historical page should hide stale choices with banner"
    assert page.locator(".action-choice").count() == 0, "stale action choices remained clickable on historical page"
    page.locator(".historical-page-banner button", has_text="Jump to Latest").click()
    assert "PAGE 2 / 2" in page.locator(".narrative-pager-bar").inner_text().upper()
    assert page.locator(".action-choice").count() == 3, "Jump to Latest did not restore live action choices"

    # Wait for debounced autosave to flush Turn 1 in Aurelia Crossing before Blocker 2A cancel test
    page.wait_for_function("() => Boolean(localStorage.getItem('at_saves_UI Test'))", timeout=5000)

    # 5. BLOCKER 2A: Cancelled Travel to Helios-9 must discard draft, keep Aurelia Crossing across reload, and restore command
    before_cancel = page.evaluate("""() => ({
      location: window.__arcaneState.currentLocation,
      gold: window.__arcaneState.resources.gold,
      turn: window.__arcaneState.turn,
      histLen: window.__arcaneState.history.length,
      rngSeed: window.__arcaneState.rngSeed,
      undoLen: window.__arcaneState.undoStack.length
    })""")
    page.evaluate("""() => {
      window.__origFetch = window.fetch;
      window.__stopAbortCount = 0;
      window.__slowFetchStarted = false;
      window.fetch = function(url, opts) {
        const target = String(url);
        if (target.includes('/v1/chat/completions')) {
          window.__slowFetchStarted = true;
          return new Promise((resolve, reject) => {
            const signal = opts && opts.signal;
            const onAbort = () => {
              window.__stopAbortCount += 1;
              const err = new Error('Aborted');
              err.name = 'AbortError';
              reject(err);
            };
            if (signal && signal.aborted) onAbort();
            else if (signal) signal.addEventListener('abort', onAbort, { once: true });
          });
        }
        return window.__origFetch.call(window, url, opts);
      };
    }""")
    page.locator(".map-node-pin.scifi").first.click()
    page.locator(".map-pin-travel").click()
    page.wait_for_function("() => window.__slowFetchStarted === true", timeout=15000)
    page.locator(".btn-stop").wait_for(state="visible", timeout=5000)
    page.locator(".btn-stop").click()
    page.wait_for_function("() => !document.querySelector('.btn-stop')", timeout=5000)
    page.wait_for_timeout(1100)  # Let any debounced autosave attempt fire

    after_cancel = page.evaluate("""() => ({
      aborted: window.__stopAbortCount,
      location: window.__arcaneState.currentLocation,
      gold: window.__arcaneState.resources.gold,
      turn: window.__arcaneState.turn,
      histLen: window.__arcaneState.history.length,
      rngSeed: window.__arcaneState.rngSeed,
      undoLen: window.__arcaneState.undoStack.length,
      hasStoppedInHistory: window.__arcaneState.history.some(e => (e.text || '').includes('Generation stopped')),
      composerValue: document.querySelector('.command-input')?.value || '',
      noticeText: document.querySelector('.turn-notice-banner')?.innerText || ''
    })""")
    assert after_cancel["aborted"] >= 1, f"Stop did not abort pending travel request: {after_cancel}"
    assert after_cancel["location"] == before_cancel["location"] == "Aurelia Crossing", f"Cancelled travel leaked location: {after_cancel}"
    assert after_cancel["gold"] == before_cancel["gold"], f"Cancelled travel spent gold toll: {before_cancel} -> {after_cancel}"
    assert after_cancel["turn"] == before_cancel["turn"], f"Cancelled travel incremented turn: {before_cancel} -> {after_cancel}"
    assert after_cancel["histLen"] == before_cancel["histLen"], f"Cancelled travel mutated history: {before_cancel} -> {after_cancel}"
    assert after_cancel["rngSeed"] == before_cancel["rngSeed"], f"Cancelled travel mutated rngSeed: {before_cancel} -> {after_cancel}"
    assert after_cancel["undoLen"] == before_cancel["undoLen"], f"Cancelled travel pushed undo entry: {before_cancel} -> {after_cancel}"
    assert not after_cancel["hasStoppedInHistory"], "Cancellation notice leaked into state.history!"
    assert "stopped" in after_cancel["noticeText"].lower(), f"Transient cancel notice missing: {after_cancel}"
    assert "helios-9" in after_cancel["composerValue"].lower(), f"Cancelled travel command not restored to composer: {after_cancel}"

    # Reload browser -> Home shows Continue Latest Adventure first -> resumes in Aurelia Crossing!
    page.reload(wait_until="networkidle")
    continue_card = page.locator(".home-continue-primary")
    assert continue_card.count() == 1, "Continue Latest Adventure primary card missing on Home after save"
    assert "AURELIA CROSSING" in continue_card.inner_text().upper(), f"Autosave after cancelled travel leaked Helios-9! {continue_card.inner_text()}"
    continue_card.click()
    page.wait_for_selector(".narrative-entry.narration", timeout=15000)
    assert "AURELIA CROSSING" in page.locator(".mmo-story-bar").inner_text().upper(), "Reloaded save was not at Aurelia Crossing"

    # Portrait Modal + Light/Dark theme + Unified Drawer
    page.locator(".mmo-portrait-frame").click()
    assert page.locator(".portrait-modal").count() == 1, "portrait modal did not open"
    assert page.locator(".portrait-modal button", has_text="Repaint Portrait").count() == 1, "missing Repaint Portrait button"
    page.keyboard.press("Escape")
    assert page.locator(".portrait-modal").count() == 0, "portrait modal did not close on Escape"

    page.get_by_label("Toggle light or dark theme").click()
    assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
    page.get_by_label("Toggle light or dark theme").click()
    assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"

    page.locator(".mmo-action-btn", has_text="Chronicle").click()
    assert page.locator(".unified-drawer").count() == 1, "unified drawer did not open"
    drawer_text = page.locator(".unified-drawer").inner_text()
    assert "The Wild Hex Spreads" in drawer_text and "Helios-9 Rift Surge" in drawer_text, "missing living world clocks"
    page.locator(".drawer-tab", has_text="Camp").click()
    camp_text = page.locator(".unified-drawer").inner_text()
    assert "Helios Directorate" in camp_text and "Adventurer's Vanguard" in camp_text, "missing regional factions"
    page.keyboard.press("Escape")
    assert page.locator(".unified-drawer").count() == 0, "unified drawer did not close on Escape"

    # Atlas controls + static player marker + desktop overflow
    kicker = page.locator(".context-map-kicker").inner_text().upper()
    assert "CHARTED" in kicker and "RUMORED" in kicker, f"unexpected atlas kicker: {kicker}"
    page.locator(".context-map-player").click()
    assert page.locator(".map-pin-card").count() == 1, "map pin card did not open"
    page.locator(".map-pin-close").click()
    page.locator(".map-zoom-btn", has_text="+").click()
    assert page.locator(".map-zoom-btn", has_text="1:1").count() == 1, "map zoom reset did not appear"
    page.locator(".map-zoom-btn", has_text="1:1").click()
    assert page.locator(".map-zoom-btn", has_text="Center").count() == 1, "explicit Center button missing"

    strip = page.locator(".mmo-scene-strip").inner_text().lower()
    for value in ("aurelia crossing", "rain", "evening"):
        assert value in strip, f"scene strip missing {value!r}"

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
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), "desktop HUD overflows horizontally"

    # 6. BLOCKER 3: Mobile Layout Position & Touch Target Audits at 390x844 and 320x740
    mobile_metrics = {}
    for w, h in ((390, 844), (320, 740)):
        page.set_viewport_size({"width": w, "height": h})
        page.wait_for_timeout(350)
        assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth"), f"Mobile {w}x{h} horizontal overflow"
        narr_box = page.locator(".narrative-entry.narration").first.bounding_box()
        choice_box = page.locator(".action-choice").first.bounding_box()
        input_box = page.locator(".command-input").bounding_box()
        side_box = page.locator(".mmo-sidebar").bounding_box()
        assert narr_box["y"] < side_box["y"], f"{w}x{h}: narration ({narr_box['y']}) appeared BELOW sidebar ({side_box['y']})!"
        assert choice_box["y"] < side_box["y"], f"{w}x{h}: first choice ({choice_box['y']}) appeared BELOW sidebar ({side_box['y']})!"
        assert input_box["y"] < side_box["y"], f"{w}x{h}: composer ({input_box['y']}) appeared BELOW sidebar ({side_box['y']})!"
        assert narr_box["y"] < 260, f"{w}x{h}: narration pushed too far down (y={narr_box['y']})"
        assert choice_box["height"] >= 44, f"{w}x{h}: mobile touch target < 44px: {choice_box}"
        mobile_metrics[f"{w}x{h}"] = {
            "narration_y": round(narr_box["y"], 1),
            "first_choice_y": round(choice_box["y"], 1),
            "composer_y": round(input_box["y"], 1),
            "sidebar_y": round(side_box["y"], 1),
            "choice_h": round(choice_box["height"], 1),
        }

    # Tablet responsive check (1000x900)
    page.set_viewport_size({"width": 1000, "height": 900})
    page.wait_for_timeout(350)
    assert page.locator(".context-map-canvas svg").get_attribute("viewBox") == "0 0 420 260"
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")

    page.set_viewport_size({"width": 1440, "height": 1000})
    page.wait_for_timeout(250)

    # 7. Oracle repeat guards
    command = page.locator(".command-input")
    for _ in range(6):
        command.fill("oracle Is the guild gate watched?")
        command.press("Enter")
        page.wait_for_timeout(40)
    page.wait_for_timeout(250)
    oracle_count = page.evaluate("() => window.__arcaneState.oracleHistory.length")
    assert oracle_count == 1, f"Oracle command guard failed: {oracle_count} entries"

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

    # 8. Real 1-Click Atlas travel from Aurelia Crossing to Sci-Fi city Helios-9 Arcology
    page.locator(".map-node-pin.scifi").first.click()
    assert page.locator(".map-pin-card").count() == 1, "Helios-9 pin card did not open"
    assert page.locator(".map-route-chip").count() >= 1, "connected routes missing in map pin card"
    page.locator(".map-pin-travel").click()
    wait_for_narration_count(page, 3)
    assert "HELIOS-9 ARCOLOGY" in page.locator(".mmo-story-bar").inner_text().upper()
    assert "ARCOLOGY ATLAS" in page.locator(".context-map-kicker").inner_text().upper()
    assert page.locator(".map-scifi-bg").count() == 1, "Sci-Fi Arcology map backdrop did not render"

    # Helios-9 Tech Exchange shop check + CHA discount readout
    page.locator(".mmo-utility-btn", has_text="Shop").click()
    assert page.locator(".shop-panel").count() == 1, "Shop panel did not open"
    assert "HELIOS TECH EXCHANGE" in page.locator(".shop-panel").inner_text().upper()
    assert "CHA: +0 (0% PRICE)" in page.locator(".shop-cha-note").inner_text().upper()
    page.locator(".shop-panel button", has_text="Back").click()
    assert page.locator(".shop-type-card", has_text="Helios Tech Exchange").count() == 1
    page.keyboard.press("Escape")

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

    # 9. Non-looping 1-3 choice hotkey turn (triggers fox-eared transformation & verifies Persuasion actionSpec!)
    before_choices = page.locator(".action-choice-text > span").all_inner_texts()
    page.keyboard.press("1")
    wait_for_narration_count(page, 4)
    assert "Persuasion:" in captured_prompts[-1], f"Hotkey 1 did not send exact Persuasion ActionSpec: {captured_prompts[-1][-400:]}"
    after_choices = page.locator(".action-choice-text > span").all_inner_texts()
    assert len(after_choices) == 3 and set(after_choices).isdisjoint(set(before_choices)), f"choices looped: {before_choices} -> {after_choices}"

    # 10. Evolution UI checks: Engine Health Pill, Spark/Dread/Bargain, Helios Terminal Exchange, Salvage/Forge
    health_pill = page.locator(".topbar-health-pill")
    health_pill.click()
    popover = page.locator(".topbar-health-popover")
    assert "OPENUNCENSORED" in popover.inner_text().upper() and "KEY SAVED" in popover.inner_text().upper()
    assert not legacy_requests, legacy_requests
    popover.locator("button", has_text="Close").click()

    assert "SPARK " in page.locator(".fate-spark-pill").inner_text().upper()
    assert "DREAD " in page.locator(".fate-dread-pill").inner_text().upper()
    bargain_btn = page.locator(".fate-bargain-toggle")
    bargain_btn.click()
    assert "ARMED" in bargain_btn.inner_text().upper()
    bargain_btn.click()

    page.locator(".mmo-story-bar-actions .mmo-story-btn", has_text="Terminal").click()
    page.locator(".hub-board-modal").wait_for(state="visible", timeout=5000)
    box_before = page.locator(".hub-exchange-box").inner_text().upper()
    m_pocket = re.search(r"POCKET:\s*(\d+)\s*GP\s*/\s*(\d+)\s*CR", box_before)
    assert m_pocket, f"Missing pocket readout: {box_before}"
    gold_before, cr_before = int(m_pocket.group(1)), int(m_pocket.group(2))
    convert_btn = page.locator(".hub-exchange-box button", has_text="Convert 10 gp")
    credits_out = int(re.search(r"(\d+)\s*CR", convert_btn.inner_text().upper()).group(1))
    convert_btn.click()
    assert f"POCKET: {gold_before - 10} GP / {cr_before + credits_out} CR" in page.locator(".hub-exchange-box").inner_text().upper()
    reverse_btn = page.locator(".hub-exchange-box button", has_text=f"Convert {credits_out} cr")
    gold_back = int(re.search(r"(\d+)\s*GP", reverse_btn.inner_text().upper()).group(1))
    assert 1 <= gold_back < 10, f"5% spread violated: {gold_back}"
    reverse_btn.click()
    page.keyboard.press("Escape")

    # Gear advice and rule tips use separate, limited requests. They cost no game turn.
    turn_before = page.evaluate("() => [window.__arcaneState.turn, window.__arcaneState.inventory, window.__arcaneState.equipment]")
    chat_count = len(captured_prompts)
    cmd_input = page.locator(".command-input")
    cmd_input.fill("show my inventory")
    cmd_input.press("Enter")
    page.get_by_role("button", name="Review gear").click(timeout=5000)
    page.get_by_text("Compare this with your armor.").wait_for(timeout=5000)
    page.get_by_role("button", name="Show item").click()
    page.locator(".inv-item.expanded").first.wait_for()
    page.keyboard.press("Escape")
    page.keyboard.press("Control+h")
    page.get_by_role("button", name="Potion tip").click(timeout=5000)
    page.get_by_text("Use a potion when hurt.").wait_for(timeout=5000)
    page.keyboard.press("Escape")
    assert utility_calls == ["inventory", "potion"]
    assert len(captured_prompts) == chat_count
    assert turn_before == page.evaluate("() => [window.__arcaneState.turn, window.__arcaneState.inventory, window.__arcaneState.equipment]")

    # Pack drawer Salvage / Forge
    page.keyboard.press("i")
    page.locator(".inv-item", has_text="Spellbook").locator("button", has_text="Salvage").click()
    page.locator(".inv-item", has_text="Fine Clothes").locator("button", has_text="Salvage").click()
    page.locator(".inv-item", has_text="Signet Ring").locator("button", has_text="Salvage").click()
    staff_card = page.locator(".inv-item", has_text="Apprentice Staff").first
    staff_card.click()
    staff_card.locator("button", has_text="Tempered").click()
    assert page.locator(".inv-item", has_text="Tempered Apprentice Staff").count() >= 1
    page.keyboard.press("Escape")

    # Portrait Modal: Transformation Build Card, Stabilize Form & Catalyze Stage
    page.locator(".mmo-portrait-frame").click()
    morph_card = page.locator(".morph-build-card")
    morph_card.wait_for(state="visible", timeout=5000)
    assert morph_card.count() == 1, "Morph build card missing for transformed character"
    morph_card.locator("button", has_text="Stabilize Form").click()
    assert "STABILIZED" in morph_card.locator(".morph-build-head").inner_text().upper()
    morph_card.locator("button", has_text="Catalyze").click()
    assert "STAGE 2/" in morph_card.inner_text().upper()
    page.keyboard.press("Escape")

    # Failed White Check -> ContextMap Retry button
    cmd_input = page.locator(".command-input")
    cmd_input.fill("force open the checkpoint gate recklessly")
    cmd_input.press("Enter")
    wait_for_narration_count(page, 5)
    page.locator(".context-map-player").click()
    white_box = page.locator(".map-pin-whitecheck", has_text="Athletics")
    assert white_box.count() >= 1, "Failed Athletics White Check missing on ContextMap"
    white_box.first.locator("button", has_text="Retry").click()
    wait_for_narration_count(page, 6)

    # Safe Haven Long Rest (uses unified dawn)
    page.keyboard.press("r")
    page.locator("button", has_text="Open Rest & Recovery").click()
    long_rest_btn = page.locator(".rest-actions button", has_text="Long Rest")
    assert not long_rest_btn.is_disabled()
    long_rest_btn.click()
    page.wait_for_timeout(150)
    assert "DAY 2" in page.locator(".mmo-scene-strip").inner_text().upper()
    page.keyboard.press("Escape")

    # Scroll View preference switch + What-If Timeline Fork/Switch + .arcane.zip Round-Trip
    page.locator(".narrative-pager-bar button", has_text="Scroll View").click()
    page.keyboard.press("2")
    wait_for_narration_count(page, 7)

    page.locator(".narrative-fork-btn").last.click()
    page.keyboard.press("q")
    assert page.locator(".timeline-branch-row button").count() >= 2
    page.locator(".timeline-branch-row button", has_text="Switch: Main Chronicle").first.click()
    page.keyboard.press("Escape")
    assert get_narration_count(page) >= 7

    # Settings .arcane.zip export & import round-trip
    page.locator("button[aria-label='Open settings']").click()
    page.wait_for_selector(".settings-drawer")
    assert page.locator(".narrator-settings").get_by_text("OpenUncensored", exact=True).count() == 1
    assert page.locator(".settings-drawer input[type=password]").count() == 0
    tmp_zip = None
    try:
        with page.expect_download() as dl_info:
            page.locator("button", has_text="Export .arcane.zip").click()
        dl = dl_info.value
        fd, tmp_zip = tempfile.mkstemp(suffix=".arcane.zip")
        os.close(fd)
        dl.save_as(tmp_zip)
        with open(tmp_zip, "rb") as f:
            assert f.read(2) == b"PK"
        page.locator("button[aria-label='Open settings']").click()
        page.wait_for_selector(".settings-drawer")
        assert page.locator(".narrator-settings").get_by_text("OpenUncensored", exact=True).count() == 1
        assert page.locator(".settings-drawer input[type=password]").count() == 0
        with page.expect_file_chooser() as fc_info:
            page.locator("button", has_text="Import .arcane.zip").click()
        fc_info.value.set_files(tmp_zip)
        page.wait_for_timeout(250)
        assert "HELIOS-9 ARCOLOGY" in page.locator(".mmo-story-bar").inner_text().upper()
    finally:
        if tmp_zip and os.path.exists(tmp_zip):
            os.remove(tmp_zip)
    if page.locator(".settings-close").count() > 0:
        page.locator(".settings-close").click()

    # `place` command & deep patchTimeline Undo
    cmd_input = page.locator(".command-input")
    cmd_input.fill("place")
    cmd_input.press("Enter")
    wait_for_narration_count(page, 8)
    assert "HELIOS-9 ARCOLOGY" not in page.locator(".mmo-story-bar").inner_text().upper()
    page.locator(".undo-mini-btn").click()
    page.wait_for_timeout(80)
    assert "HELIOS-9 ARCOLOGY" in page.locator(".mmo-story-bar").inner_text().upper()

    before_undo = get_narration_count(page)
    for _ in range(3):
        undo_btn = page.locator(".undo-mini-btn")
        if undo_btn.count() == 1 and not undo_btn.is_disabled():
            undo_btn.click()
            page.wait_for_timeout(60)
    assert get_narration_count(page) < before_undo

    # IndexedDB WebP media round-trip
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
      return { ok };
    }""")
    assert media_check["ok"], f"IndexedDB media round-trip failed: {media_check}"

    # Unified Atlas + Local Board, Inline Spells/Skills Pickers (with practice label), Social Duel
    assert page.locator(".map-camera-layer").count() == 1
    page.locator(".map-zoom-btn[title='Local & Tactical Zone Board']").click()
    assert page.locator(".local-zone-card").count() == 3
    page.locator(".map-zoom-btn", has_text="Atlas").click()
    assert page.locator(".map-camera-layer").count() == 1

    page.locator(".composer-picker-btn", has_text="Spells").click()
    assert page.locator(".composer-picker-popover").count() == 1
    page.locator(".composer-picker-btn", has_text="Skills").click()
    assert "PRACTICE DICE ROLL" in page.locator(".composer-picker-popover").inner_text().upper()
    page.locator(".composer-picker-chip", has_text="Perception").click()
    page.wait_for_timeout(100)

    cmd_input.fill("/duel Guard Halden")
    cmd_input.press("Enter")
    page.locator(".social-duel-banner").wait_for(state="visible", timeout=5000)
    page.locator(".social-duel-banner button", has_text="Instill / Tempt").click()
    page.wait_for_timeout(80)
    page.locator(".social-duel-banner button", has_text="Yield / Close").click()
    assert page.locator(".social-duel-banner").count() == 0

    assert len(page_errors) == 0, f"Uncaught runtime errors in browser: {page_errors}"

    print(f"UI smoke passed (all 4 release blockers + full suite) | Mobile layout metrics: {json.dumps(mobile_metrics)}")
    browser.close()
