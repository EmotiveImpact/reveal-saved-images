"""Run with python test_reveal.py after installing playwright and Chromium."""
import os
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.route("**/*", lambda route: route.fulfill(
        content_type="image/svg+xml",
        body='<svg xmlns="http://www.w3.org/2000/svg" width="120" height="120"/>'))
    page.set_content("""
      <base href="https://www.google.com/interests/saved">
      <div data-storage-id="one"><a href="/imgres?imgurl=https://example.org/photo.jpg">A</a></div>
      <div data-storage-id="two"><a id="tile" href="/imgres?imgurl=https://example.org/render">B</a></div>
      <div><a href="/imgres?tbnid=abc">C</a></div>
      <div><a data-imgurl="javascript:alert(1)">D</a></div>
      <div role="dialog" data-sid="two" style="position:fixed;width:440px;height:500px">
        <div style="height:200px"><img id="preview"></div>
        <a href="/imgres?imgurl=https://example.org/unrelated.jpg">Related</a>
      </div>
    """)
    page.add_script_tag(path=os.getenv("SCRIPT", "content.js"))
    page.wait_for_timeout(600)
    assert not errors, errors
    images = page.locator(".reveal-img")
    urls = images.evaluate_all("els => els.map(e => e.src)")
    print("Initial overlays", urls)
    assert urls == ["https://example.org/photo.jpg", "https://example.org/render",
                    "https://encrypted-tbn0.gstatic.com/images?q=tbn:abc"]
    page.set_default_timeout(2500)
    def check_preview(path):
        page.wait_for_function("url => preview.src === url && preview.naturalWidth > 0",
                               arg="https://example.org/" + path)
    check_preview("render")
    page.evaluate("tile.href = '/imgres?imgurl=https://example.org/new'")
    check_preview("new")
    assert images.nth(1).get_attribute("src") == "https://example.org/new"
    page.evaluate("document.querySelector('[role=dialog]').dataset.sid='one'")
    check_preview("photo.jpg")
    page.evaluate("tile.removeAttribute('href')")
    page.wait_for_function("document.querySelectorAll('.reveal-img').length === 2")
    page.evaluate("""document.body.insertAdjacentHTML('afterbegin', `
      <div data-storage-id="three"><img src="https://example.org/placeholder.svg"
          data-iurl="//example.org/original"></div>
      <div><a href="/url?q=%2Fimgres%3Fimgurl%3Dhttps%253A%252F%252Fexample.org%252Fwrapped">E</a></div>
      <div data-storage-id="four" data-tbnid="xyz"></div>`)""")
    page.wait_for_function("document.querySelectorAll('.reveal-img').length === 5")
    assert images.evaluate_all("els => els.slice(0,3).map(e=>e.src)") == [
        "https://example.org/original", "https://example.org/wrapped",
        "https://encrypted-tbn0.gstatic.com/images?q=tbn:xyz"]
    page.evaluate("window.__revealSavedImages.stop()")
    assert images.count() == 0
    assert page.locator("#preview").get_attribute("src") is None
    assert page.evaluate("document.querySelector('[data-storage-id]').style.position") == ""
    assert not errors, errors
    browser.close()
    print("Passed")
