"""Desktop and mobile viewport checks against the actual Streamlit UI with offline fixtures."""
import os,subprocess,sys,time,urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
root=Path(__file__).resolve().parents[1]
base="http://127.0.0.1:8502"
server=subprocess.Popen([sys.executable,"-m","streamlit","run","tests/browser_app.py","--global.developmentMode=false","--server.headless=true","--server.address=127.0.0.1","--server.port=8502"],cwd=root,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
    for i in range(60):
        if server.poll() is not None:raise RuntimeError("Streamlit fixture exited during startup")
        try:
            urllib.request.urlopen(base+"/_stcore/health",timeout=1).close();break
        except Exception:time.sleep(1)
    else:raise RuntimeError("Streamlit fixture did not start")
    with sync_playwright() as p:
        options={"headless":True}
        if os.getenv("LOCAL_CHROMIUM"):options.update(executable_path=os.environ["LOCAL_CHROMIUM"],args=["--no-sandbox","--disable-dev-shm-usage"])
        browser=p.chromium.launch(**options)
        for width,height in [(1366,900),(390,844)]:
            page=browser.new_page(viewport={"width":width,"height":height},is_mobile=width<500,device_scale_factor=1,has_touch=width<500)
            page.goto(base);expect(page.get_by_role("heading",name="The market, in focus.")).to_be_visible(timeout=60000)
            expect(page.get_by_role("button",name="Explore company research")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 3"),"Horizontal page overflow"
            page.get_by_role("button",name="Explore company research").click()
            expect(page.get_by_role("heading",name="Zoom into the business.")).to_be_visible(timeout=30000)
            page.get_by_role("tab",name="SEC annual filings").click()
            page.get_by_role("button",name="Load / refresh SEC annual filings").click()
            expect(page.get_by_role("button",name="Export SEC facts")).to_be_visible(timeout=30000)
            page.get_by_role("tab",name="Earnings & news").click()
            page.get_by_role("button",name="Load earnings and news").click()
            expect(page.get_by_text("Provider date / window: 2027-01-30")).to_be_visible(timeout=30000)
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 3")
            page.goto(base+"/?view=comparison")
            expect(page.get_by_text("Financial landscape",exact=True)).to_be_visible(timeout=30000)
            page.get_by_text("3D",exact=True).click()
            expect(page.get_by_text("Rotate or tilt the 3D projection.",exact=False)).to_be_visible(timeout=30000)
            assert not page.get_by_text("WebGL is not supported",exact=False).count()
            page.close()
            print(f"{width}×{height} browser layout and research screens: passed",flush=True)
        browser.close()
finally:
    server.terminate()
    try:server.wait(timeout=10)
    except subprocess.TimeoutExpired:server.kill()
