// site/toolbox.js, loaded into a small stand-in for the page (no browser): TB.fix, TB.forget and the two footer
// lines it adds. TB.save keeps inputs in localStorage under keys that start "deaddrop:"; TB.forget removes those and
// nothing else (the time-zone setting and the menu's keys belong to other scripts).
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const SRC = fs.readFileSync(path.join(__dirname, "..", "site", "toolbox.js"), "utf8");

function node(tag) {
  return {
    tag: tag, children: [], attrs: {}, listeners: {}, textContent: "", className: "",
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { this.children.splice(this.children.indexOf(c), 1); },
    get firstChild() { return this.children[0] || null; },
    setAttribute(k, v) { this.attrs[k] = v; },
    addEventListener(k, fn) { this.listeners[k] = fn; },
  };
}
const text = (n) => (n.text !== undefined ? n.text : n.textContent + n.children.map(text).join(""));
const find = (n, tag) => (n.tag === tag ? n : (n.children || []).map((c) => find(c, tag)).find(Boolean));

function page(opts) {
  const store = new Map(Object.entries(opts.stored || {}));
  const foot = node("div");
  let reloads = 0;
  const win = {
    document: {
      readyState: "complete",
      getElementById: () => null,
      querySelector: (sel) => (sel === "footer.foot .wrap" ? foot : (sel.indexOf("leaflet") >= 0 && opts.map ? node("script") : null)),
      createElement: node,
      createTextNode: (s) => ({ text: s }),
    },
    localStorage: {
      get length() { return store.size; },
      key: (i) => Array.from(store.keys())[i] || null,
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    },
    location: { reload: () => { reloads++; } },
    navigator: {},
  };
  win.window = win;
  vm.runInNewContext(SRC, win);
  return { TB: win.TB, store: store, foot: foot, reloads: () => reloads };
}

test("toolbox: fix never prints a negative zero", () => {
  const { TB } = page({});
  assert.equal(TB.fix(-5.9e-14, 1), "0.0");
  assert.equal(TB.fix(-0.0004, 3), "0.000");
  assert.equal(TB.fix(-0, 0), "0");
  assert.equal(TB.fix(-0.06, 1), "-0.1");
  assert.equal(TB.fix(12.345, 2), (12.345).toFixed(2));
  assert.equal(TB.fix(NaN, 1), "–");
});

test("toolbox: forget removes the saved inputs and nothing else", () => {
  const p = page({ stored: { "deaddrop:slant-range": "{}", "tic-time": "{}", "deaddrop:kml": "{}", other: "1" } });
  p.TB.save("csv-map", { a: 1 });
  assert.equal(p.store.size, 5);
  assert.equal(p.TB.forget(), 3);
  assert.deepEqual(Array.from(p.store.keys()).sort(), ["other", "tic-time"]);
  assert.equal(p.TB.forget(), 0);
});

test("toolbox: the footer says inputs are remembered and offers to forget them", () => {
  const p = page({ stored: { "deaddrop:x": "{}" } });
  assert.match(text(p.foot), /remembered in this browser/);
  assert.doesNotMatch(text(p.foot), /OpenStreetMap/);
  const btn = find(p.foot, "button");
  assert.ok(btn, "no Forget button");
  btn.listeners.click();
  assert.equal(p.store.size, 0);
  assert.equal(p.reloads(), 1);
});

test("toolbox: a page with a map says what the tiles tell OpenStreetMap", () => {
  const p = page({ map: true });
  assert.match(text(p.foot), /tiles from OpenStreetMap for the area you view/);
  assert.match(text(p.foot), /IP address/);
});
