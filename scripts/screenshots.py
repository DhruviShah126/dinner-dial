"""Screenshots for PR descriptions.

Serves the built app (dist/) with fake API responses (sample data only, no
real keys or accounts) and captures each screen at Pixel 9 size in light and
dark. Usage: npm run build && python3 scripts/screenshots.py dist <out-dir>
Needs: pip install playwright, plus a local Chrome.
"""
import json, sys
from playwright.sync_api import sync_playwright
DIST = sys.argv[1]; OUT = sys.argv[2]
quota = {"left": 38, "used": 12, "at": "2027-01-01T10:00:00Z"}
img = "data:image/svg+xml;utf8," + "<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'><rect width='10' height='10' fill='%23c98a3d'/></svg>"
cards = [dict(id=i, title=t, image=img, minutes=m, protein=p, calories=c, cuisines=[cu], sourceName=s, sourceUrl="https://example.com/r")
         for i,(t,m,p,c,cu,s) in enumerate([("Chana masala with spinach",30,24,420,"Indian","Veg Kitchen"),
           ("Crispy tofu Thai basil stir-fry",25,31,480,"Thai","Simple Plates"),
           ("Black bean & paneer burrito bowls with lime",20,28,560,"Mexican","Weeknight Veg")],1)]
detail = dict(cards[0], servings=2, ingredients=[
  dict(name="chickpeas", original="1 ½ cups cooked chickpeas", amount=1.5, unit="cups"),
  dict(name="spinach", original="200 g spinach", amount=200, unit="g"),
  dict(name="onion", original="1 onion, diced", amount=1, unit="")],
  steps=["Sauté the onion until golden.","Add spices and tomatoes; simmer 10 minutes.","Stir in chickpeas and spinach."],
  credits="Veg Kitchen", nonVegTerm=None, cached=False, quota=quota)
routes = {"/api/me": {"email":"owner@example.com"}, "/api/health": {"ok":True,"db":"ok","keys":{"spoonacular":True,"gemini":True,"usda":True}},
          "/api/quota": {"quota": quota}, "/api/search": {"results":cards,"totalResults":3,"hidden":1,"cached":False,"quota":quota},
          "/api/recipes/1": detail}
with sync_playwright() as pw:
    b = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--disable-background-networking","--disable-component-update"])
    for scheme in ["light","dark"]:
        ctx = b.new_context(viewport={"width":412,"height":915}, device_scale_factor=2, color_scheme=scheme)
        def handle(route):
            from urllib.parse import urlparse
            path = urlparse(route.request.url).path
            if path.startswith("/api/"):
                body = routes.get(path, {"error":"not found"})
                return route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
            f = DIST + (path if path != "/" else "/index.html")
            try: return route.fulfill(path=f)
            except Exception: return route.fulfill(path=DIST+"/index.html")
        ctx.route("http://app.test/**", handle)
        pg = ctx.new_page()
        errs=[]; pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type=="error" and errs.append(m.text))
        pg.goto("http://app.test/"); pg.wait_for_timeout(600)
        pg.get_by_role("button", name="Healthy", exact=False).click(); pg.get_by_role("button", name="Cuisine").click()
        pg.get_by_role("button", name="Thai", exact=True).click(); pg.get_by_role("button", name="Indian", exact=True).click()
        pg.wait_for_timeout(200); pg.screenshot(path=f"{OUT}/home-{scheme}.png", full_page=True)
        pg.get_by_role("button", name="Find dinners").click(); pg.wait_for_selector(".card"); pg.wait_for_timeout(200)
        pg.screenshot(path=f"{OUT}/results-{scheme}.png", full_page=True)
        pg.locator(".card").first.click(); pg.wait_for_selector(".recipe-title")
        pg.get_by_role("button", name="More servings").click(); pg.wait_for_timeout(200)
        pg.screenshot(path=f"{OUT}/recipe-{scheme}.png", full_page=True)
        print(scheme, "errors:", errs)
    b.close()
