"use strict";
// Times outside the current year say their year, and the upcoming-launch table always does.
const test = require("node:test"), assert = require("node:assert/strict");
const fs = require("node:fs"), vm = require("node:vm"), path = require("node:path");
const SITE = path.join(__dirname, "..", "site");

function ticTime(now) {
  const Clock = class extends Date { constructor(...a) { super(...(a.length ? a : [now])); } static now() { return now; } };
  const w = { location: { hostname: "localhost", protocol: "https:" }, localStorage: { getItem: () => null, setItem() {} },
    document: { cookie: "tic_time=" + encodeURIComponent("America/Chicago|12") }, addEventListener() {},
    navigator: { language: "en-US" }, Date: Clock, Intl };
  w.window = w;
  vm.runInNewContext(fs.readFileSync(path.join(SITE, "tic-time.js"), "utf8"), w);
  return w.TicTime;
}

test("a time outside the current year carries its year", () => {
  const t = ticTime(Date.UTC(2027, 0, 4, 12));
  assert.match(t.format(Date.UTC(2026, 11, 31, 23, 50)), /2026/);
  assert.match(t.format(Date.UTC(2027, 0, 1, 2)), /31 Dec 2026/);
  assert.doesNotMatch(t.format(Date.UTC(2027, 0, 3, 12)), /2027/);
});

test("the upcoming-launch table always asks for the year", () => {
  assert.match(fs.readFileSync(path.join(SITE, "tools", "launch-site-database.js"), "utf8"), /TB\.time\(l\.netMs, \{ year: true \}\)/);
});
