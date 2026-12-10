// The pages themselves, read as text. Two rules:
//   1. A script or stylesheet loaded from another host carries Subresource Integrity (W3C SRI: an integrity
//      attribute with a sha384 digest, and crossorigin="anonymous"), so the browser refuses a file that is not
//      byte for byte the one the page was written against. The same URL has the same digest on every page.
//   2. The photo geocoder does not move the map to the photo's recorded position by itself. Zooming there asks the
//      tile server for the tiles of that place, so it waits for the Show on map button.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const SITE = path.join(__dirname, "..", "site");
const pages = [path.join(SITE, "index.html")].concat(
  fs.readdirSync(path.join(SITE, "tools")).filter((f) => f.endsWith(".html")).map((f) => path.join(SITE, "tools", f)));

test("pages: every script and stylesheet from another host has an integrity digest", () => {
  const digests = new Map();
  let found = 0;
  for (const page of pages) {
    const html = fs.readFileSync(page, "utf8");
    const tags = html.match(/<script\b[^>]*\bsrc="https?:\/\/[^>]*>|<link\b[^>]*\bhref="https?:\/\/[^>]*>/g) || [];
    for (const tag of tags) {
      if (tag.startsWith("<link") && !/rel="stylesheet"/.test(tag)) continue;
      found++;
      const where = path.basename(page) + ": " + tag;
      const url = /(?:src|href)="([^"]+)"/.exec(tag)[1];
      const sri = /\bintegrity="(sha384-[A-Za-z0-9+/]{64})"/.exec(tag);
      assert.ok(sri, "no sha384 integrity attribute, " + where);
      assert.match(tag, /\bcrossorigin="anonymous"/, where);
      assert.match(url, /@\d+\.\d+\.\d+\/|\/\d+\.\d+\.\d+\//, "the URL names no exact version, " + where);
      if (digests.has(url)) assert.equal(sri[1], digests.get(url), "a different digest for the same URL, " + where);
      digests.set(url, sri[1]);
    }
  }
  assert.ok(found > 0, "no outside scripts found: the pattern no longer matches the pages");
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
