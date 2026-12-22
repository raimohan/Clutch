"""Rebuild the GitHub cover and social preview with bundled assets."""

import os
from pathlib import Path

from playwright.sync_api import sync_playwright

ART = Path(__file__).resolve().parents[1] / "docs/brand"
with sync_playwright() as pl:
    browser = pl.chromium.launch(executable_path=os.getenv("CHROME_BIN") or None)
    for name, height, scale, hash_value in [
        ("cover", 468, 2, ""),
        ("social-preview", 640, 1, "#social"),
    ]:
        page = browser.new_page(
            viewport={"width": 1280, "height": height}, device_scale_factor=scale
        )
        page.goto((ART / "cover.html").as_uri() + hash_value)
        page.evaluate("document.fonts.ready")
        assert page.locator("img").evaluate("el => el.naturalWidth>0")
        page.screenshot(path=str(ART / (name + ".png")), omit_background=True)
        page.close()
    browser.close()
