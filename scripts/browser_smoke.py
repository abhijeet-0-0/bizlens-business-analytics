import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


BASE = os.getenv("BIZLENS_TEST_ORIGIN", "http://127.0.0.1:5173")
ROOT = Path(__file__).resolve().parents[1]
SCREENSHOTS = Path(os.getenv("BIZLENS_SCREENSHOT_DIR", ROOT / "docs/screenshots"))
SCREENSHOTS.mkdir(parents=True, exist_ok=True)


with sync_playwright() as playwright:
    browser = playwright.chromium.launch(
        executable_path=os.getenv("BIZLENS_CHROMIUM"),
        args=["--no-sandbox", "--disable-dev-shm-usage"],
    )
    page = browser.new_page(viewport={"width": 1440, "height": 1060})
    page.set_default_timeout(12000)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.goto(BASE, wait_until="domcontentloaded")
    expect(page.get_by_role("heading", name="Research a product before you stock it.")).to_be_visible()
    page.screenshot(path=SCREENSHOTS / "landing.png", animations="disabled")

    page.get_by_role("searchbox", name="Product idea").fill("cordless drill")
    page.get_by_role("button", name="Research", exact=True).click()
    expect(page.get_by_role("link", name="U.S. Census Bureau via FRED")).to_be_visible(timeout=15000)
    page.get_by_role("button", name="Drill Tool used to create holes").click()
    expect(page.get_by_role("link", name="Wikimedia data")).to_be_visible(timeout=15000)
    page.get_by_role("button", name="Add to watchlist").click()
    expect(page.locator(".watch-list")).to_contain_text("Drill")
    page.screenshot(path=SCREENSHOTS / "overview.png", animations="disabled")
    page.get_by_text("Your business records", exact=True).click()
    expect(page.get_by_text("No records in this period")).to_be_visible()

    nav = page.get_by_role("navigation", name="Workspace navigation")
    nav.get_by_role("link", name="Data management").click()
    page.get_by_role("button", name="Enter a sale", exact=True).click()
    modal = page.get_by_role("dialog")
    for label, value in [
        ("Product name", "Cordless drill"),
        ("Category (optional)", "Power tools"),
        ("Quantity sold", "3"),
        ("Selling price per unit", "100"),
        ("Cost per unit", "60"),
    ]:
        modal.get_by_label(label, exact=True).fill(value)
    modal.get_by_role("button", name="Save sale").click()
    expect(page.get_by_text("Sale saved", exact=False)).to_be_visible()

    nav.get_by_role("link", name="Product performance").click()
    expect(page.get_by_text("Choose a product to see its performance")).to_be_visible()
    expect(page.locator(".recharts-wrapper")).to_have_count(0)
    page.get_by_role("button", name="Power tools", exact=False).click()
    page.get_by_role("button", name="Cordless drill", exact=False).click()
    expect(page.locator(".product-metrics")).to_contain_text("Gross profit")
    expect(page.locator(".product-metrics")).to_contain_text("₹120")
    expect(page.locator(".recharts-wrapper")).to_be_visible()

    nav.get_by_role("link", name="What-if simulator").click()
    expect(page.get_by_role("heading", name="Projected outcomes")).to_be_visible()
    expect(page.locator(".watch-list")).to_contain_text("Drill")
    page.get_by_label("Discount %", exact=True).fill("15")
    button = page.get_by_role("button", name="PDF", exact=True)
    expect(button).to_be_enabled()
    with page.expect_download() as pdf:
        button.click()
    assert pdf.value.suggested_filename.endswith(".pdf")
    page.screenshot(path=SCREENSHOTS / "simulator.png", animations="disabled")

    nav.locator("summary").get_by_text("More tools", exact=True).click()
    for label, heading in [
        ("Sales analytics", "Sales analytics"),
        ("Profitability", "Expenses & profitability"),
        ("Business insights", "Business insights"),
        ("Sales forecast", "Sales forecast"),
        ("Reports", "Reports"),
        ("Settings", "Settings"),
    ]:
        nav.get_by_role("link", name=label, exact=True).click()
        expect(page.get_by_role("heading", name=heading, exact=True)).to_be_visible()

    page.get_by_role("button", name="Dark theme").click()
    page.set_viewport_size({"width": 390, "height": 844})
    page.emulate_media(reduced_motion="reduce")
    page.goto(BASE + "/app", wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-theme", "dark")
    expect(page.get_by_role("heading", name="What do you want to sell?")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    page.get_by_role("button", name="Open sidebar").click()
    nav.get_by_role("link", name="Product performance").click()
    expect(page.get_by_role("heading", name="Product performance")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
    assert not errors, errors
    browser.close()

print("Browser smoke test passed: market research, editable demo, category drilldown, simulator, reports, theme and mobile navigation.")
