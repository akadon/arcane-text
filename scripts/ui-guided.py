"""Exercise the actual guided UI without a GM or image server. Uses only public page elements."""
import os
import re
from playwright.sync_api import sync_playwright, expect


def run(browser, url, serve=None, snapshot=None):
    page = browser.new_page(viewport={"width": 390, "height": 844}, service_workers="block")
    page.set_default_timeout(6000)
    errors, requests = [], []
    page.on("pageerror", lambda exc: errors.append(exc.stack))
    if serve:
        page.route("**/*", serve)

    def offline(route):
        requests.append(route.request.url)
        route.fulfill(status=503, body="offline")

    page.route(re.compile(r"/(?:api/text|llm|comfy|img|v1)/"), offline)
    page.goto(url)
    expect(page.locator(".btn-play-now")).to_have_count(0)
    if snapshot:
        snapshot(page, "gate")
    page.get_by_role("button", name=re.compile("I am 18")).click()
    start = page.locator(".btn-play-now")
    expect(start).to_be_enabled()
    if snapshot:
        snapshot(page, "home390")
    start.click()

    def move(label):
        page.locator(".action-choice", has_text=label).click()

    def enter(command):
        box = page.locator(".command-input")
        box.fill(command)
        box.press("Enter")

    expect(page.locator(".action-choice").first).to_contain_text("Arcana +6")
    expect(page.locator(".composer-picker-btn", has_text="Spells")).to_be_visible()
    enter("bounty")
    expect(page.locator(".narrative-entry.narration")).to_contain_text("strongbox")
    move("Open the cylinder")
    move("Wait for the fire")
    move("Collect the guild bounty")
    expect(page.locator(".mmo-wallet")).to_contain_text("60")
    enter("bounty")
    expect(page.locator(".mmo-wallet")).to_contain_text("60")
    move("Explore Hollowbone")
    move("Enter the six-floor")
    expect(page.locator(".action-choice").first).to_contain_text("DC 10")
    move("Muffle the bells")
    move("Read the names")
    expect(page.locator(".narrative-entry.narration")).to_contain_text("A portal")
    if snapshot:
        snapshot(page, "landing")
    page.wait_for_function("() => Object.keys(localStorage).some(k => k.startsWith('at_saves_') && JSON.parse(localStorage[k]).slot_auto?.flags?.rift_step === 4)")
    page.evaluate("localStorage.setItem('at_saves_broken', '{broken')")
    page.reload()
    resume = page.locator(".home-continue-primary")
    expect(resume).to_contain_text("Hollowbone")
    resume.click()
    move("Risk the next floor")
    expect(page.locator(".narrative-entry.narration")).to_contain_text("Floor 3")
    move("Pull the emergency rope")
    expect(page.locator(".narrative-entry.narration")).to_contain_text("gear is safe")
    page.get_by_role("button", name="Save and return home").click()
    expect(resume).to_contain_text("Hollowbone")
    assert page.evaluate("() => JSON.parse(localStorage.getItem('at_saves_Wanderer')).slot_auto.flags.rift_closed")
    start.click()
    expect(page.locator(".chapter")).to_contain_text("Aurelia")
    page.wait_for_function("() => !!localStorage.getItem('at_saves_Wanderer (2)')")
    page.reload()
    expect(resume).to_contain_text("Aurelia")
    page.locator(".all-saves summary").click()
    expect(page.locator(".all-saves .bookmark", has_text="Hollowbone")).to_have_count(1)
    if snapshot:
        snapshot(page, "continued")
    page.set_viewport_size({"width": 1440, "height": 900})
    resume.click()
    page.get_by_role("button", name="Focus", exact=True).click()
    expect(page.locator(".mmo-sidebar")).not_to_be_visible()
    page.get_by_role("button", name="Exit focus").click()
    page.get_by_role("button", name="Map", exact=True).click()
    expect(page.locator(".context-map-canvas")).to_be_visible()
    page.get_by_role("button", name="Hide map").click()
    page.get_by_label("Toggle light or dark theme").click()
    page.wait_for_function("""() => getComputedStyle(document.documentElement).getPropertyValue('--bg').trim() !== '#0a141c'""")
    if snapshot:
        snapshot(page, "light")
    for width in [320, 390, 768, 1024, 1440]:
        page.set_viewport_size({"width": width, "height": 800})
        assert page.evaluate("""() => ['.mmo-grid','.mmo-chat-pane','.mmo-story-bar','.command-area']
            .every(sel => {const e=document.querySelector(sel); return e.scrollWidth <= e.clientWidth+1})"""), width

    assert not errors, errors
    assert not requests, requests
    page.close()
    print("Guided UI passed. No automatic GM or art requests.")


if __name__ == "__main__":
    with sync_playwright() as playwright:
        channel = os.environ.get("ARCANE_BROWSER", "msedge")
        browser = playwright.chromium.launch(channel=channel or None, headless=True)
        run(browser, os.environ.get("ARCANE_UI_URL", "http://localhost:5173"))
        browser.close()
