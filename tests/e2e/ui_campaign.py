import os
import re
import tempfile

def check_campaign(captured_prompts, get_narration_count, legacy_requests, page, utility_calls, wait_for_narration_count):
    # 7. Oracle repeat guards
    command = page.locator(".command-input")
    for _ in range(6):
        command.fill("oracle Is the guild gate watched?")
        command.press("Enter")
        page.wait_for_timeout(40)
    page.wait_for_timeout(250)
    oracle_count = page.evaluate("() => window.__arcaneState.oracleHistory.length")
    assert oracle_count == 1, f"Oracle command guard failed: {oracle_count} entries"

    # Verify chat input never wipes on ArrowDown/ArrowUp and hotkeys are off by default
    command.fill("my draft message")
    command.press("ArrowDown")
    command.press("ArrowUp")
    assert command.input_value() == "my draft message", f"chat input was cleared by arrow keys: {command.input_value()!r}"
    command.fill("")

    page.locator(".mmo-story-btn", has_text="Oracle").click()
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
    page.locator(".map-node-pin.scifi .map-node-circle").first.click()
    assert page.locator(".map-pin-card").count() == 1, "Helios-9 pin card did not open"
    assert page.locator(".map-route-chip").count() >= 1, "connected routes missing in map pin card"
    page.locator(".map-pin-travel").click()
    wait_for_narration_count(page, 3)
    assert "HELIOS-9 ARCOLOGY" in page.locator(".mmo-story-bar").inner_text().upper()
    assert "ARCOLOGY ATLAS" in page.locator(".context-map-kicker").inner_text().upper()
    assert page.locator(".map-scifi-bg").count() == 1, "Sci-Fi Arcology map backdrop did not render"

    # Helios-9 Tech Exchange shop check + CHA discount readout
    page.locator(".mmo-utility-btn", has_text="Shop").click()
    page.locator(".shop-panel").wait_for(state="visible", timeout=5000)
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

    # 9. Non-looping choice click turn (stages on 1st click, sends on Enter, verifies Persuasion actionSpec!)
    before_choices = page.locator(".action-choice-text > span").all_inner_texts()
    page.locator(".action-choice").first.click()
    page.locator(".staged-action-bar").wait_for(state="visible", timeout=5000)
    page.locator(".command-input").press("Enter")
    wait_for_narration_count(page, 4)
    assert "Persuasion:" in captured_prompts[-1], f"Choice 1 did not send exact Persuasion ActionSpec: {captured_prompts[-1][-400:]}"
    after_choices = page.locator(".action-choice-text > span").all_inner_texts()
    assert len(after_choices) == 3 and set(after_choices).isdisjoint(set(before_choices)), f"choices looped: {before_choices} -> {after_choices}"

    # 10. Evolution UI checks: Engine Health Pill, Spark/Dread/Bargain, Helios Terminal Exchange, Salvage/Forge
    health_pill = page.locator(".topbar-health-pill")
    health_pill.click()
    popover = page.locator(".topbar-health-popover")
    assert "OPENUNCENSORED" in popover.inner_text().upper() and "KEY SAVED" in popover.inner_text().upper()
    assert not legacy_requests, legacy_requests
    popover.locator("button", has_text="Close").click()

    page.locator(".fate-tools summary").click()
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
    cmd_input.fill("hint")
    cmd_input.press("Enter")
    page.get_by_role("button", name="Potion tip").click(timeout=5000)
    page.get_by_text("Use a potion when hurt.").wait_for(timeout=5000)
    page.keyboard.press("Escape")
    assert utility_calls == ["inventory", "potion"]
    assert len(captured_prompts) == chat_count
    assert turn_before == page.evaluate("() => [window.__arcaneState.turn, window.__arcaneState.inventory, window.__arcaneState.equipment]")

    # Pack drawer Salvage / Forge
    page.locator(".mmo-action-btn", has_text="Pack").click()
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
    page.locator(".mmo-action-btn", has_text="Camp").click()
    page.locator("button", has_text="Open Rest & Recovery").click()
    long_rest_btn = page.locator(".rest-actions button", has_text="Long Rest")
    assert not long_rest_btn.is_disabled()
    long_rest_btn.click()
    page.wait_for_timeout(150)
    assert "DAY 2" in page.locator(".mmo-scene-strip").inner_text().upper()
    page.keyboard.press("Escape")

    # Scroll View preference switch + Simultaneous Choice + Skill staging + What-If Timeline Fork/Switch + .arcane.zip Round-Trip
    page.locator(".narrative-pager-bar button", has_text="Scroll View").click()
    page.locator(".action-choice").nth(1).click()
    page.locator(".composer-skill-chip[data-skill-key='stealth']").click()
    assert page.locator(".staged-pill-choice").count() == 1 and page.locator(".staged-pill-skill").count() == 1, "choice and skill should stage together"
    page.locator(".command-input").press("Enter")
    wait_for_narration_count(page, 7)
    assert "Stealth:" in captured_prompts[-1], f"Combined choice + Stealth skill did not send Stealth check: {captured_prompts[-1][-400:]}"

    page.locator(".narrative-fork-btn").last.click()
    page.locator(".mmo-action-btn", has_text="Chronicle").click()
    assert page.locator(".timeline-branch-row button").count() >= 2
    page.locator(".timeline-branch-row button", has_text="Switch: Main Chronicle").first.click()
    page.keyboard.press("Escape")
    assert get_narration_count(page) >= 7

    # Settings .arcane.zip export & import round-trip
    page.locator("button[aria-label='Open settings']").click()
    page.wait_for_selector(".settings-drawer")
    page.locator(".settings-drawer summary", has_text="Saves & game files").click()
    assert page.locator(".settings-drawer button", has_text="Markdown ZIP").count() == 1
    assert page.locator(".settings-drawer button", has_text="Foundry JSON").count() == 1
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
        page.locator(".settings-drawer summary", has_text="Saves & game files").click()
        assert page.locator(".narrator-settings").get_by_text("Automatic narrator", exact=True).count() == 1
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
      const db = await import('/media/saves/db.js');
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
    page.locator(".composer-picker-btn", has_text="Spells").click()
    assert page.locator(".composer-skills-strip .composer-skill-chip").count() >= 8
    page.locator(".composer-skill-chip[data-skill-key='perception']").click()
    page.locator(".staged-action-bar").wait_for(state="visible", timeout=5000)
    page.locator(".command-input").press("Enter")
    page.wait_for_timeout(100)

    cmd_input.fill("/duel Guard Halden")
    cmd_input.press("Enter")
    page.locator(".social-duel-banner").wait_for(state="visible", timeout=5000)
    page.locator(".social-duel-banner button", has_text="Instill / Tempt").click()
    page.wait_for_timeout(80)
    page.locator(".social-duel-banner button", has_text="Yield / Close").click()
    assert page.locator(".social-duel-banner").count() == 0

    # A read-only question must not tick the clock or write a message.
    snapshot = "() => JSON.stringify([window.__arcaneState.turn, window.__arcaneState.history, window.__arcaneState.resources, window.__arcaneState.rngSeed])"
    frozen = page.evaluate(snapshot)
    page.locator(".mmo-story-btn", has_text="Info").click()
    panel = page.locator(".story-info")
    panel.locator("input").fill("What did I just see?")
    panel.locator("button[type=submit], button.btn-primary").click()
    panel.locator("p[role=status]:not(:empty)").wait_for()
    panel.get_by_role("button", name="Close").click()
    assert frozen == page.evaluate(snapshot)

    # This isolated test profile starts one roll from death. Exercise a real save + reload.
    page.evaluate('''async () => {
      const { Store } = await import('/media/saves/storage.js');
      const s = window.__arcaneState;
      s.character.hp = 0;
      s.deathSaves = { successes: 1, failures: 2, stable: false };
      await Store.saveAsync(s.username, 'auto', s);
    }''')
    page.reload(wait_until="networkidle")
    page.locator(".btn-load-saves").click()
    page.locator(".home-continue-primary").click()
    page.locator(".story-fate").wait_for()
    page.evaluate("window.originalRandom = Math.random; Math.random = () => 0")
    page.get_by_role("button", name="Hold on", exact=False).click()
    page.evaluate("Math.random = window.originalRandom")
    page.locator(".story-fate", has_text="has died").wait_for(timeout=4000)
    assert page.locator(".death-overlay, .death-modal").count() == 0
    assert page.locator(".narrative-entry.narration").last.is_visible()
    assert page.locator(".command-input").is_enabled()
    before = get_narration_count(page)
    page.locator(".command-input").fill("Follow my spirit downstream")
    page.locator(".command-input").press("Enter")
    wait_for_narration_count(page, before + 1)
    assert "officially died" in captured_prompts[-1]
