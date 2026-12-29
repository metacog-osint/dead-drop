// The pages themselves, read as text. Two rules:
//   1. A script or stylesheet loaded from another host carries Subresource Integrity (W3C SRI: an integrity
//      attribute with a sha384 digest, and crossorigin="anonymous"), so the browser refuses a file that is not
//      byte for byte the one the page was written against. The same URL has the same digest on every page.
//      The page view counter is the exception: Cloudflare updates that file in place, so it has no fixed digest.
//   2. The photo geocoder does not move the map to the photo's recorded position by itself. Zooming there asks the
//      tile server for the tiles of that place, so it waits for the Show on map button.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.join(__dirname, "..", "site");
const pages = [path.join(SITE, "index.html")].concat(
  fs.readdirSync(path.join(SITE, "tools")).filter((f) => f.endsWith(".html")).map((f) => path.join(SITE, "tools", f)));

test("pages: only the page view counter comes from another host, and each page carries a CSP that allows it", () => {
  for (const page of pages) {
    const html = fs.readFileSync(page, "utf8");
    const where = path.basename(page);
    assert.deepEqual([...html.matchAll(/<script\b[^>]*\bsrc="(https?:\/\/[^"]+)"/g)].map((s) => s[1]),
      ["https://static.cloudflareinsights.com/beacon.min.js"], "one page view counter and no other outside script, " + where);
    assert.match(html, /data-cf-beacon='\{"token": "[0-9a-f]{32}", "spa": false\}'><\/script>\s*<\/body>/, where);
    assert.equal((html.match(/<link\b[^>]*\bhref="https?:\/\/[^>]*rel="stylesheet"|<link\b[^>]*rel="stylesheet"[^>]*\bhref="https?:\/\//g) || []).length, 0, "outside stylesheet, " + where);
    const m = /<meta http-equiv="Content-Security-Policy" content="([^"]+)">/.exec(html);
    assert.ok(m, "no CSP meta tag, " + where);
    assert.match(m[1], /(^|; )script-src 'self' https:\/\/static\.cloudflareinsights\.com(;|$)/, where);
    assert.match(m[1], /connect-src [^;]*https:\/\/cloudflareinsights\.com(;|$)/, where);
    assert.match(m[1], /(^|; )object-src 'none'(;|$)/, where);
    assert.doesNotMatch(m[1], /unsafe-eval|script-src[^;]*unsafe-inline/, where);
    assert.ok(html.indexOf("Content-Security-Policy") < html.indexOf("<script"), "CSP comes after a script, " + where);
  }
});

test("pages: the vendored libraries are the exact files the pages were first checked against", () => {
  const want = {
    "leaflet/leaflet.css": "sha384-sHL9NAb7lN7rfvG5lfHpm643Xkcjzp4jFvuavGOndn6pjVqS6ny56CAt3nsEVT4H",
    "leaflet/leaflet.js": "sha384-cxOPjt7s7Iz04uaHJceBmS+qpjv2JkIHNVcuOrM+YHwZOmJGBXI00mdUXEq65HTH",
    "exif.js": "sha384-mjCisVk+9cQGYprByJbHxzwFO7BVEgR6iCftsCqnmHNKA8uzLYoRng5h1qKMvHjp",
    "mgrs.min.js": "sha384-K7JFTkvfohKIXBRmUcvTKo5UjrVEx3XkNYCe2NMx5CjESWxArZ0B0w71Pl/C/AbY",
    "satellite.min.js": "sha384-e6V1JVpc+kVNTxT0gEOla7yL4c92Romsw7itPoipfzHbEjzUwPhTv6oeVDMHHzqT",
    "html2canvas.min.js": "sha384-ZZ1pncU3bQe8y31yfZdMFdSpttDoPmOZg2wguVK9almUodir1PghgT0eY7Mrty8H",
    "jszip.min.js": "sha384-+mbV2IY1Zk/X1p/nWllGySJSUN8uMs+gUAN10Or95UBH0fpj6GfKgPmgC5EXieXG"
  };
  const root = path.join(SITE, "vendor");
  for (const f of Object.keys(want)) {
    const d = "sha384-" + require("node:crypto").createHash("sha384").update(fs.readFileSync(path.join(root, f))).digest("base64");
    assert.equal(d, want[f], f + " differs from the checked copy");
  }
  // every local script/stylesheet a page names exists
  for (const page of pages) {
    const html = fs.readFileSync(page, "utf8");
    for (const m of html.matchAll(/<(?:script|link)\b[^>]*?(?:src|href)="([^"#:]+\.(?:js|css))"/g)) {
      assert.ok(fs.existsSync(path.join(path.dirname(page), m[1])), path.basename(page) + " names missing " + m[1]);
    }
  }
});

test("pages: the photo geocoder zooms to the recorded position only when asked", () => {
  const js = fs.readFileSync(path.join(SITE, "tools", "reverse-image-geocoder.js"), "utf8");
  const html = fs.readFileSync(path.join(SITE, "tools", "reverse-image-geocoder.html"), "utf8");
  assert.match(html, /<button type="button" id="showOnMap" hidden>/);
  const draw = js.slice(js.indexOf("function drawMap()"), js.indexOf("function handle("));
  assert.ok(draw.length > 0);
  assert.doesNotMatch(draw, /setView|fitBounds|flyTo|panTo/);
  const click = /TB\.\$\("showOnMap"\)\.addEventListener\("click", function \(\) \{([\s\S]*?)\}\);/.exec(js);
  assert.ok(click, "no click handler on Show on map");
  assert.match(click[1], /map\.setView\(\[last\.gps\.lat, last\.gps\.lon\]/);
});
