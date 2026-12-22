"""Exercise the local controller and Windows panel without a PC, secrets or OBS."""

import os
import sys
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / "web"
SHOTS = ROOT / "docs/screenshots"
CAPTURE = "--capture" in sys.argv
ORIGIN = "https://appassets.androidplatform.net/"


def capture(page, name):
    if CAPTURE:
        page.screenshot(path=str(SHOTS / (name + ".png")), animations="disabled")


def check_controller(browser):
    errors = []
    page = browser.new_page(
        viewport={"width": 393, "height": 814},
        has_touch=True,
        is_mobile=True,
        device_scale_factor=2,
        reduced_motion="reduce",
    )
    page.on("pageerror", lambda error: errors.append(str(error)))

    def assets(route):
        url = route.request.url
        path = WEB / url.removeprefix(ORIGIN)
        if url.startswith(ORIGIN) and path.parent == WEB and path.is_file():
            route.fulfill(path=str(path))
        else:
            route.abort()

    page.route("**/*", assets)
    page.add_init_script("""window.bars = [];
        window.Device = { immersive: on=>bars.push(on), orientation:()=>{},
        buzz:()=>{}, awake:()=>{}, recall:()=>'', forget:()=>{}, remember:()=>true }""")
    page.goto(ORIGIN + "index.html")
    page.evaluate("document.fonts.ready")
    assert page.evaluate("document.fonts.check('500 16px \"Plus Jakarta Sans\"')")
    assert page.evaluate(
        "Array.from(document.fonts).some(f=>f.status==='loaded' && f.family.includes('Jakarta'))"
    )
    assert page.evaluate("Object.keys(icons).length") == 88
    assert page.locator("#scan").is_visible()
    capture(page, "connect")
    page.locator("#manual").click()
    assert page.locator("#host").is_visible()
    page.evaluate("""()=>{
      sessionStorage.setItem('clutch.fullHint','1');
      link.ready = true;
      link.cfg = {host:'127.0.0.1',port:4455};
      $('#setup').hidden=true;$('#app').hidden=false;
      Object.assign(state, {online:true, ping:6, program:'Gameplay', mic:'Mic/Aux',
        scenes:['Gameplay','Facecam','Break'], audio:[
        {name:'Mic/Aux',db:-5,muted:false},{name:'Desktop Audio',db:-3,muted:true},
        {name:'Gameplay audio',db:-9,muted:false},{name:'Music',db:-16,muted:false}]});
      render();
    }""")
    capture(page, "deck")
    for width, height in [(393, 814), (320, 568), (740, 360), (854, 393)]:
        page.set_viewport_size({"width": width, "height": height})
        page.locator("#deckFull").click()
        page.wait_for_function("deckImmersive && bars.at(-1)===true")
        assert page.locator(".keypad .cap").count() == 9
        assert page.evaluate("""Array.from(document.querySelectorAll('.keypad .cap')).every(e=>{
            const b=e.getBoundingClientRect();
            return b.left>=-1 && b.top>=-1 && b.right<=innerWidth+1 && b.bottom<=innerHeight+1
            && b.width>40 && b.height>40 && e.scrollWidth<=e.clientWidth+1 && e.scrollHeight<=e.clientHeight+1
        })"""), (width, height)
        if width == 854:
            capture(page, "landscape")
        page.evaluate("handleBack()")
        assert page.evaluate("!deckImmersive && bars.at(-1)===false")
    page.set_viewport_size({"width": 393, "height": 814})
    assert page.locator(".micTile").inner_text().lower().strip() == "mic on"
    page.evaluate("mainMic().muted=true;render()")
    assert page.locator(".micTile").inner_text().lower().strip() == "mic muted"
    page.evaluate("mainMic().muted=false;show('Mixer')")
    assert page.locator(".channel").count() == 4
    capture(page, "mixer")
    page.evaluate("show('Scenes')")
    assert page.locator(".scene").count() == 3
    capture(page, "scenes")
    assert page.evaluate("""()=>{
        localStorage.removeItem("clutch.grid21");
        const legacy = Array.from({length:129},(_,i)=>({name:String(i),tiles:Array.from({length:9},()=>make('record'))}));
        localStorage.setItem(layoutKey,JSON.stringify(legacy));
        const upgraded=loadPages();
        return upgraded.length===130 && upgraded.at(-1).tiles[0].key==='mic' &&
          JSON.stringify(upgraded.slice(0,129))===JSON.stringify(legacy);
    }""")
    assert not errors, errors
    page.close()
    print(
        "Controller OK · setup, font, 88 icons, 4 grid sizes, mic state, mixer, scenes and migration"
    )


def check_panel(browser):
    page = browser.new_page(
        viewport={"width": 1072, "height": 935}, device_scale_factor=1.5
    )
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))

    def mock(route):
        if route.request.url == "http://localhost:45919/panel":
            route.fulfill(
                json={
                    "adapters": [
                        {"Name": "Ethernet", "IP": "192.0.2.8", "Kind": "USB"}
                    ],
                    "obsOK": True,
                    "address": "",
                    "custom": {},
                    "extension": "",
                    "client": "",
                    "code": "",
                    "warning": "",
                    "error": "",
                }
            )
        elif route.request.url == "http://localhost:45919/":
            route.fulfill(
                path=str(ROOT / "desktop/console.html"), content_type="text/html"
            )
        else:
            route.abort()

    page.route("**/*", mock)
    page.goto("http://localhost:45919/")
    page.wait_for_function(
        "document.querySelector('#adapter').options.length===1", timeout=3500
    )
    assert page.locator("#qr").is_hidden() and page.locator("#start").is_visible()
    assert page.locator("#err").inner_text() == ""
    assert page.locator("#ext").input_value() == ""
    capture(page, "desktop")
    assert not errors, errors
    page.close()
    print("Desktop panel OK · simulated adapter, no active pairing or QR")


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_BIN") or None)
    check_controller(browser)
    check_panel(browser)
    browser.close()
