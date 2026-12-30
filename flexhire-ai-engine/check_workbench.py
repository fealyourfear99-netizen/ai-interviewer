"""Run against an offline local Studio on port 8177."""
from playwright.sync_api import sync_playwright


def exercise(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 860}, reduced_motion="reduce")
    page.set_default_timeout(6500)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto("http://127.0.0.1:8177")

    def click(action):
        page.locator('[data-action="' + action + '"]:visible').first.click()

    def send(text):
        page.fill("#input", text)
        page.press("#input", "Enter")
        page.locator("#input:enabled").wait_for()

    def fills_screen(selector):
        assert page.locator(selector).bounding_box() == {
            "x": 0, "y": 0, "width": width, "height": 860
        }, selector

    def shot(label):
        page.screenshot(path=f"/tmp/fh-room-{width}-{label}.png")
        assert page.evaluate("""() => [document.documentElement,document.querySelector('dialog'),
        document.querySelector('#wbPreview')].every(el=>!el||el.scrollWidth<=el.clientWidth+1)"""), label

    try:
        send("Revenue analyst")
        click("chooseManual")
        send("two")
        click("manual")
        page.route("**/api/formats/recommend", lambda route: route.fulfill(json={
            "mode": "workspace", "confidence": "high", "reason": "A forecast needs a supporting brief.",
            "tools": ["calculator", "notes"],
        }))
        page.evaluate("model='Test provider'")
        page.fill("#question", "Forecast our staffing requirements for next winter.")
        page.locator("#question").blur()
        page.locator("#prediction").get_by_text("AI suggestion", exact=False).wait_for()
        assert page.evaluate("editor.item.tools") == ["calculator", "notes"]
        assert page.inner_text("#wbState") == "Review required"
        page.evaluate("model='Manual'")
        page.select_option("#kind", "")
        page.fill("#question", "Analyze monthly sales data, chart revenue and present your findings.")
        page.fill(".seed textarea", "April, 8400\nMay, 9900\nJune, 12600")
        page.fill("#expectedAnswer", "PRIVATE_REVIEW_ONLY")
        page.click("#previewTools")
        assert page.locator("#wbPreview .wbPlot rect").count() == 3
        assert "PRIVATE" not in page.inner_text("#wbPreview")
        fills_screen("#wbPreview")
        shot("builder")
        preview = page.locator("#wbPreview")
        preview.locator(".roomGuide summary").click()
        assert "two complete rows" in preview.locator(".roomGuide").inner_text()
        preview.locator(".roomGuide summary").click()
        preview.locator('.wbAdd').click()
        preview.locator('[aria-label="Row 4 value"]').fill('700')
        assert "Excluded rows (4)" in preview.locator(".wbError").inner_text()
        assert "30,900" in preview.locator(".wbTotals").inner_text()
        assert preview.locator(".wbPlot rect").count() == 3
        preview.locator('[aria-label="Row 4 label"]').fill('July')
        assert "31,600" in preview.locator(".wbTotals").inner_text()
        assert preview.locator(".wbPlot rect").count() == 4
        preview.locator('[aria-label="Remove row 4"] svg').click()
        preview.locator(".wbUndo").click()
        assert preview.locator('[aria-label="Row 4 label"]').input_value() == "July"
        preview.locator('[aria-label="Operation"]').select_option("change")
        preview.locator('[aria-label="First number"]').fill("0")
        preview.locator('[aria-label="Second number"]').fill("12600")
        assert preview.locator(".wbInsert").is_disabled()
        preview.locator('[aria-label="First number"]').fill("8400")
        assert preview.locator("output").inner_text() == "50%"
        preview.locator(".wbInsert").click()
        assert preview.locator('[aria-label="Transcript preview"]').input_value() == "50%"
        assert preview.locator(".wbWords").inner_text() == "1 word"
        page.click('#wbPreview [data-jump="voice"]')
        assert page.locator('[aria-label="Transcript preview"]').evaluate(
            "(el) => el === document.activeElement && el.getBoundingClientRect().top < innerHeight"
        )
        page.keyboard.press("Escape")
        fills_screen("#dialog")
        assert page.input_value("#expectedAnswer") == "PRIVATE_REVIEW_ONLY"
        shot("editor")
        page.click("#previewTools")
        page.click("#backToEditor")
        page.click("#previewTools")
        page.click("#approveTools")
        page.fill(".seed textarea", "April, 8400\nMay, 9900\nJune, 12700")
        assert page.inner_text("#wbState") == "Review required"
        click("saveItem")
        page.locator("#error").get_by_text("approve", exact=False).wait_for()
        page.click("#previewTools")
        page.fill('#wbPreview [aria-label="Row 1 value"]', "9999")
        page.click("#approveTools")
        click("saveItem")
        click("manual")
        page.fill("#question", "Draw a deployment diagram and draft an email for the operations lead.")
        assert page.evaluate("editor.item.tools") == ["diagram", "email"]
        page.check('.wbChoices input[value="notes"]')
        page.click("#previewTools")
        page.click("#approveTools")
        click("saveItem")
        if width < 800:
            click("draft")
        click("see")
        fills_screen("#screen")
        assert not page.is_visible("#draft")
        shot("draft-preview")
        click("next")
        click("prev")
        page.locator('#screenHead [data-action="draft"]').click()
        assert page.is_visible("#draft")
        click("review")
        with page.expect_download():
            click("approve")
        with page.expect_popup() as popup:
            page.click("#lastSession a")
        room = popup.value
        room.on("pageerror", lambda error: errors.append(str(error)))
        room.set_default_timeout(6500)
        room.click("#begin")
        assert room.input_value('[aria-label="Row 1 value"]') == "8400"
        assert "PRIVATE" not in room.inner_text("body")
        room.click('[data-jump="voice"]')
        assert room.locator(".voiceTools").evaluate("(el)=>el.getBoundingClientRect().top<innerHeight")
        room.fill("#answer", "Sales grew in both months.")
        room.click("#sendAnswer")
        room.get_by_role("button", name="+ Server").click()
        room.fill(".wbSubject", "Update")
        room.fill(".wbMessage", "Use the staging server first.")
        room.fill(".wbNotes", "Keep a rollback copy.")
        assert room.evaluate("document.documentElement.scrollWidth<=innerWidth")
        room.screenshot(path=f"/tmp/fh-room-{width}-diagram.png")
        room.click("#sendAnswer")
        room.get_by_text("Thank you").wait_for()
        page.evaluate("showReports()")
        page.locator("dialog details.coverageRow > summary").first.click()
        assert page.locator(".submission .wbPlot rect").count() == 3
        assert page.locator(".submission .paper g").count() == 1
        assert "Keep a rollback copy" in page.locator(".submission").last.inner_text()
        assert page.locator(".submission [data-grade]").count() == 2
        assert not errors, errors
        print("Approved workspace, private preview, sheet, voice, diagram + email + notes passed", width)
    except Exception:
        page.screenshot(path=f"/tmp/fh-room-{width}-error.png")
        print(errors, page.inner_text("body")[-550:])
        raise


with sync_playwright() as api:
    chrome = api.chromium.launch(channel="chrome", headless=True, args=["--disable-gpu"])
    for screen in (1280, 375):
        exercise(chrome, screen)
    chrome.close()
