from ui_campaign import check_campaign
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

SCIFI_STORY = """The eastern Rift Gate parts in a wash of blue ozone, opening onto the neon transit concourse of Helios-9 Arcology. "Scan your pass, outlander," a silver-eyed synth warden calls from the glass checkpoint above humming rail-cars. The cylinder vibrates against your palm. Its fox ward will fire if you raise your token here.

```json
{"location":"Helios-9 Arcology","weather":"clear","timeOfDay":"night","sceneType":"exploration","choices":[{"label":"Flash your Guild token at the warden","command":"flash your guild token at the synth warden to negotiate entry while you embrace the ward","check":"persuasion"},{"label":"Slip onto a freight mag-rail car","command":"slip onto a passing freight mag-rail car beneath the checkpoint","check":"stealth"},{"label":"Tap the checkpoint diagnostic terminal","command":"tap the checkpoint diagnostic terminal to read local bounties","check":"arcana"}]}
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
agent_calls = []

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
        if url.endswith("/api/text/agent"):
            assert "authorization" not in route.request.headers
            assert route.request.headers.get("x-arcane-text") == "1"
            data = json.loads(route.request.post_data)
            aid = data["agentId"]
            agent_calls.append(aid)
            overrides = {
                "intent": {"speechAct": "action", "resolvedIntent": "continue", "pureInfoQuestion": False, "shouldAdvanceTime": True, "emotionalTone": "curious", "brief": "Honor player choice."},
                "art_director": {"shouldIllustrate": True, "visualDeltaScore": 0.7, "imageMode": "default", "imageTags": "", "imageNegTags": "", "reason": "ok"},
                "body_identity_detector": {"storyBody": "unchanged", "exposureDetected": False, "portraitNeedsRepaint": False},
                "choice_architect": {"upgrade": False, "reason": "keep_baseline", "choices": []},
                "prose_critic": {"coherenceScore": 9, "repetitionFlag": False, "povSlip": False, "hostilityDrift": False},
                "fact_checker": {"passed": True, "severity": "none", "violations": []},
                "lore_oracle": {"answer": "Visible clues point forward.", "confidence": "medium", "unknowns": ""},
                "shopkeeper_agent": {"reply": "Fair coin gets fair trade.", "haggleBonusMod": 0},
                "gm_coach": {"suggestedCheck": "insight", "suggestedDc": 12, "brief": "Let the guard react plainly."},
            }
            route.fulfill(status=200, content_type="application/json", body=json.dumps({"agentId": aid, "provider": "commandcode", "model": data.get("model", ""), "content": json.dumps(overrides.get(aid, {})), "tokens": 25}))
            return
        assert url.endswith("/api/text/openuncensored/v1/chat/completions")
        assert "authorization" not in route.request.headers
        assert route.request.headers.get("x-arcane-text") == "1"
        assert json.loads(route.request.post_data)["model"] == "deepseek/deepseek-v4-flash"

        turn_counter["n"] += 1
        req_body = route.request.post_data or ""
        captured_prompts.append(req_body)
        if "you are the story writer ai" in req_body.lower():
            if "[task: opening]" in req_body.lower():
                reply = "Damp cobbles gleam across Aurelia Crossing as lanterns swing above the Bronze Guild Board. A clerk nails up a thirty-five gold contract for Berth 4."
            elif "[task: twist]" in req_body.lower():
                reply = "Behind the wax seal sits a stamped Helios-9 clearance glyph."
            else:
                reply = "The harbor guard hesitates, glances toward the foggy alley, and sets an iron key on the rail."
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({"choices": [{"message": {"content": reply}}]}),
            )
            return
        if "you are the ai player" in req_body.lower():
            reply = 'I keep my ears perked against the rain and study the iron key.\n\n"Who left this behind?"\n<<<PLAYER_META>>>\n{"intent":"Study the key","check":"perception"}'
            route.fulfill(
                status=200,
                content_type="application/json",
                body=json.dumps({"choices": [{"message": {"content": reply}}]}),
            )
            return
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
    page.route(re.compile(r"^https?://[^/]+/comfy/"), lambda route: route.fulfill(status=503, body="offline"))
    page.goto(BASE_URL, wait_until="networkidle")
    page.evaluate("sessionStorage.setItem('at_age_ack','1')")
    page.reload(wait_until="networkidle")

    # 1. Start screen keeps character options behind a single button
    home_buttons = [b.strip() for b in page.locator("button:visible").all_inner_texts()]
    assert home_buttons == ["Player mode", "Gamemaster mode", "Create character", "Load"], f"unexpected start screen buttons: {home_buttons}"
    assert page.locator("input:visible, select:visible, textarea:visible").count() == 0, "start screen must have no inputs/settings"
    page.get_by_role('button', name='Create character').click()
    page.get_by_role('button', name='Roll character').click()
    assert page.locator('.hero-roll h1').inner_text().strip()
    page.get_by_role('button', name='Change choices').click()
    page.get_by_label('Name', exact=True).fill('Ember')
    page.locator('.hero-roll select').first.select_option('Kitsune')
    page.get_by_role('button', name='Roll character').click()
    page.get_by_role('button', name='Reroll blanks').click()
    assert page.locator('.hero-roll h1').inner_text() == 'Ember'
    assert 'Kitsune' in page.locator('.hero-roll strong').inner_text()
    page.get_by_role('button', name='Change choices').click()
    page.get_by_role('button', name='Back to start').click()
    # A fixed world seed makes the gate attempt fail so the map retry is exercised.
    page.evaluate("window.originalNow = Date.now; Date.now = () => 1760000000292")
    page.get_by_role("button", name="Player mode", exact=True).click()
    page.evaluate("Date.now = window.originalNow")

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
    assert page.locator(".mmo-quick-item").count() == 0, "Quick Use should be absent"
    assert page.locator(".mmo-clock-pulse").count() == 0, "unsolicited world clock should not show on sidebar at start"
    assert "THE WILD HEX SPREADS" not in sidebar, "unsolicited world clock leaked onto sidebar at campaign start"
    assert page.locator(".attitude-pill").count() == 0, "AttitudePill should be removed from composer"
    assert page.locator(".composer-skills-strip .composer-skill-chip").count() == 18, "all 18 skills should be visible by default"

    # TopBar Edit Skills mode: hide Religion, verify 17 remain, then re-enable Religion back to 18
    edit_skills_btn = page.get_by_label("Edit visible skills")
    edit_skills_btn.click()
    page.locator(".skills-edit-banner").wait_for(state="visible", timeout=5000)
    page.locator(".composer-skill-chip[data-skill-key='religion']").click()
    edit_skills_btn.click()
    assert page.locator(".composer-skills-strip .composer-skill-chip").count() == 17, "hiding a skill in edit mode did not reduce visible count"
    assert page.locator(".composer-skill-chip[data-skill-key='religion']").count() == 0, "hidden skill still visible outside edit mode"
    edit_skills_btn.click()
    page.locator(".composer-skill-chip[data-skill-key='religion']").click()
    edit_skills_btn.click()
    assert page.locator(".composer-skills-strip .composer-skill-chip").count() == 18, "re-enabling skill in edit mode did not restore all 18"
    assert page.locator(".action-choice").count() == 3, "expected exactly three choices"
    assert page.locator(".action-choice-key").count() == 3, "expected 1-3 choice keycaps"
    assert page.locator(".action-choice-text small").count() == 3, "expected skill odds labels on all 3 choices"
    assert "AC 11" in sidebar or "AC 12" in sidebar or "AC 13" in sidebar, f"expected balanced >=11 AC, got {sidebar}"
    assert "AURELIA CROSSING" in page.locator(".mmo-story-bar").inner_text().upper()

    # 4. BLOCKER 2B: Clicking opening cylinder choice (`Arcana`) stages it so player can add thoughts or send, executing Arcana (NOT Investigation)
    cyl_btn = page.locator(".action-choice[data-action-skill='arcana']")
    assert cyl_btn.count() == 1, "opening cylinder Arcana choice missing data-action-skill='arcana'"
    assert "ARCANA" in cyl_btn.inner_text().upper(), f"cylinder button missing Arcana odds label: {cyl_btn.inner_text()}"
    cyl_btn.click()
    page.locator(".staged-action-bar").wait_for(state="visible", timeout=5000)
    cmd_input.fill("while shielding it with my cloak")
    cmd_input.press("Enter")
    wait_for_narration_count(page, 2)
    last_prompt = captured_prompts[-1]
    assert "[DICE CHECK - FINAL, DO NOT REROLL]" in last_prompt and "Arcana:" in last_prompt, (
        f"Opening cylinder choice did NOT send Arcana check to GM! Prompt excerpt: {last_prompt[-500:]}"
    )
    assert "while shielding it with my cloak" in last_prompt.lower(), "Staged choice custom player thought did not reach GM prompt!"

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
    page.wait_for_function("() => Boolean(localStorage.getItem('at_saves_Wanderer'))", timeout=5000)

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
    page.locator(".map-node-pin.scifi .map-node-circle").first.click()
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

    # Reload browser -> open Load -> Continue Latest Adventure first -> resumes in Aurelia Crossing!
    page.reload(wait_until="networkidle")
    page.locator(".btn-load-saves").click()
    continue_card = page.locator(".home-continue-primary")
    assert continue_card.count() == 1, "Continue Latest Adventure primary card missing on Home after save"
    assert "AURELIA CROSSING" in continue_card.inner_text().upper(), f"Autosave after cancelled travel leaked Helios-9! {continue_card.inner_text()}"
    continue_card.click()
    page.wait_for_selector(".narrative-entry.narration", timeout=15000)
    assert "AURELIA CROSSING" in page.locator(".mmo-story-bar").inner_text().upper(), "Reloaded save was not at Aurelia Crossing"

    # Portrait Modal + Light/Dark theme + Unified Drawer
    page.locator(".mmo-portrait-frame").click()
    page.locator(".portrait-modal").wait_for(state="visible", timeout=5000)
    assert page.locator(".portrait-modal").count() == 1, "portrait modal did not open"
    assert page.locator(".portrait-modal button", has_text="Repaint Portrait").count() == 1, "missing Repaint Portrait button"
    page.keyboard.press("Escape")
    assert page.locator(".portrait-modal").count() == 0, "portrait modal did not close on Escape"

    page.get_by_label("Toggle light or dark theme").click()
    assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "light"
    page.get_by_label("Toggle light or dark theme").click()
    assert page.evaluate("document.documentElement.getAttribute('data-theme')") == "dark"

    assert not page.locator(".mmo-action-btn").first.is_visible()
    page.locator(".hero-tools > summary").click()
    page.locator(".mmo-action-btn", has_text="Chronicle").click()
    page.locator(".unified-drawer").wait_for(state="visible", timeout=5000)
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
        # §5.1 Mobile follow-up: reachable Write button inside viewport focuses composer without submitting & retains draft
        write_btn = page.locator(".mobile-write-btn")
        write_box = write_btn.bounding_box()
        assert write_box and write_box["y"] >= 0 and write_box["y"] + write_box["height"] <= h, f"{w}x{h}: Write button outside viewport: {write_box}"
        turn_before_write = page.evaluate("() => window.__arcaneState.turn")
        page.locator(".command-input").fill("unsent mobile draft")
        page.locator(".command-input").blur()
        write_btn.click()
        assert page.evaluate("() => document.activeElement?.classList?.contains('command-input')"), f"{w}x{h}: Write button did not focus composer"
        assert page.evaluate("() => window.__arcaneState.turn") == turn_before_write, f"{w}x{h}: Write button submitted a turn"
        assert page.locator(".command-input").input_value() == "unsent mobile draft", f"{w}x{h}: Write button cleared draft"
        page.locator(".command-input").fill("")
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
    assert page.locator(".context-map-canvas svg").get_attribute("viewBox") == "0 0 420 366"
    assert page.evaluate("document.documentElement.scrollWidth <= document.documentElement.clientWidth")

    page.set_viewport_size({"width": 1440, "height": 1000})
    page.wait_for_timeout(250)

    check_campaign(captured_prompts, get_narration_count, legacy_requests, page, utility_calls, wait_for_narration_count)
    # Gamemaster mode E2E: Story Writer auto-drafts opening -> GM sends -> AI Player reacts -> Twist -> Roll -> Save & Load
    page.set_viewport_size({"width": 1440, "height": 1000})
    page.get_by_role("button", name="Save and return home").click()
    page.wait_for_selector(".btn-gm-mode", timeout=10000)
    page.locator(".btn-gm-mode").click()
    page.wait_for_selector(".story-writer-panel", timeout=10000)
    assert "GAMEMASTER" in page.locator(".mmo-story-bar").inner_text().upper()
    gm_box = page.locator(".gm-composer textarea")
    page.wait_for_function("() => (document.querySelector('.gm-composer textarea')?.value || '').length > 20", timeout=10000)
    gm_box.wait_for(state="visible")
    page.wait_for_function("() => !document.querySelector('.gm-send-btn')?.disabled", timeout=10000)
    page.locator(".gm-send-btn").click()
    page.wait_for_selector(".narrative-entry.gm-entry", timeout=10000)
    page.wait_for_selector(".narrative-entry.ai-player-entry", timeout=10000)
    assert "AI PLAYER" in page.locator(".narrative-entry.ai-player-entry").inner_text().upper()
    page.wait_for_function("() => (document.querySelector('.gm-composer textarea')?.value || '').includes('iron key')", timeout=10000)
    page.locator(".story-writer-btn", has_text="Twist").click()
    page.wait_for_selector(".story-writer-card", timeout=10000)
    assert "Helios-9" in page.locator(".story-writer-card").inner_text()
    assert page.locator(".story-writer-card button", has_text="Use in composer").count() == 1
    assert page.locator(".story-writer-card button", has_text="Append").count() == 1
    page.locator(".story-writer-roll").click()
    page.wait_for_function("() => (window.__arcaneState?.diceHistory || []).length >= 1", timeout=5000)
    page.locator(".gm-control-panel > summary").click()
    assert "QUICK DCS" in page.locator(".gm-control-panel").inner_text().upper()
    before_hook = page.locator(".gm-composer textarea").input_value()
    page.locator(".gm-control-panel .gm-cp-hook button", has_text="+ Add").first.click()
    assert len(page.locator(".gm-composer textarea").input_value()) > len(before_hook)
    page.get_by_role("button", name="Save and return home").click()
    page.wait_for_selector(".btn-load-saves", timeout=10000)
    page.locator(".btn-load-saves").click()
    gm_bookmark = page.locator(".home-continue-primary")
    assert "GAMEMASTER" in gm_bookmark.inner_text().upper(), f"Expected Gamemaster save card: {gm_bookmark.inner_text()}"
    gm_bookmark.click()
    page.wait_for_selector(".story-writer-panel", timeout=10000)

    page.get_by_role('button', name='Save and return home').click()
    page.set_viewport_size({'width': 320, 'height': 740})
    page.get_by_role('button', name='Create character').click()
    page.get_by_label('Name', exact=True).fill('Ember')
    page.get_by_label('Class', exact=True).select_option('Mage')
    page.get_by_label('Appearance', exact=True).fill('White fur')
    page.get_by_role('button', name='Roll character').click()
    assert page.locator('.hero-roll').evaluate('(el) => el.scrollWidth <= el.clientWidth + 1')
    page.get_by_role('button', name='Play as character').click()
    page.wait_for_function("() => window.__arcaneState?.character?.name === 'Ember'")
    created = page.evaluate('() => window.__arcaneState.character')
    assert created['class'] == 'Mage' and created['portraitIdentity'] == 'White fur'
    assert created['race'] and created['sex'] and created['background'] and created['description']

    assert len(page_errors) == 0, f"Uncaught runtime errors in browser: {page_errors}"

    print(f"UI smoke passed (all 4 release blockers + full suite) | Mobile layout metrics: {json.dumps(mobile_metrics)}")
    browser.close()
