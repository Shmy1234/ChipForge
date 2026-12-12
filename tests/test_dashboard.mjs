import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import vm from "node:vm";

const ROOT = path.resolve(import.meta.dirname, "..");
const WEB_DIR = path.join(ROOT, "src", "chipforge", "web");
const APP_SRC = ["array.js", "app.js"].map((asset) => fs.readFileSync(path.join(WEB_DIR, asset), "utf8")).join("\n");
const HTML_SRC = fs.readFileSync(path.join(WEB_DIR, "index.html"), "utf8");
const CSS_SRC = fs.readFileSync(path.join(WEB_DIR, "style.css"), "utf8");

class MockClassList {
  constructor(el) {
    this.el = el;
  }

  _tokens() {
    return (this.el.attrs.class || "").split(/\s+/).filter(Boolean);
  }

  contains(name) {
    return this._tokens().includes(name);
  }

  toggle(name, force) {
    const tokens = new Set(this._tokens());
    const enable = force === undefined ? !tokens.has(name) : Boolean(force);
    if (enable) tokens.add(name);
    else tokens.delete(name);
    this.el.attrs.class = [...tokens].join(" ");
    return enable;
  }
}

class MockElement {
  constructor(tag, id = "") {
    this.tagName = tag.toLowerCase();
    this.attrs = {};
    if (id) this.attrs.id = id;
    this.children = [];
    this.style = {};
    this.dataset = {};
    this.hidden = false;
    this.checked = false;
    this.value = "";
    this._text = "";
    this.listeners = new Map();
    this.classList = new MockClassList(this);
    this.focused = false;
  }

  get id() {
    return this.attrs.id || "";
  }

  get className() {
    return this.attrs.class || "";
  }

  set className(val) {
    this.attrs.class = String(val);
  }

  get textContent() {
    if (this.children.length === 0) return this._text;
    return this._text + this.children.map((c) => (typeof c === "string" ? c : c.textContent)).join("");
  }

  set textContent(val) {
    this.children = [];
    this._text = String(val);
  }

  setAttribute(k, v) {
    const str = String(v);
    this.attrs[k] = str;
    if (k === "hidden") this.hidden = true;
    if (k === "value") this.value = str;
  }

  getAttribute(k) {
    return Object.prototype.hasOwnProperty.call(this.attrs, k) ? this.attrs[k] : null;
  }

  append(...nodes) {
    for (const node of nodes) this.children.push(node);
  }

  replaceChildren(...nodes) {
    this.children = [];
    this._text = "";
    for (const node of nodes) this.children.push(node);
  }

  addEventListener(type, fn) {
    if (!this.listeners.has(type)) this.listeners.set(type, []);
    this.listeners.get(type).push(fn);
  }

  dispatch(type, event = {}) {
    const payload = {
      target: this,
      prevented: false,
      preventDefault() {
        this.prevented = true;
      },
      ...event,
    };
    for (const fn of this.listeners.get(type) || []) fn(payload);
    return payload;
  }

  focus() {
    this.focused = true;
    if (this._ownerDoc) this._ownerDoc.activeElement = this;
  }

  walk(out = []) {
    for (const child of this.children) {
      if (child instanceof MockElement) {
        out.push(child);
        child.walk(out);
      }
    }
    return out;
  }

  querySelectorAll(selector) {
    const all = this.walk();
    if (selector.startsWith("tbody tr[data-idx=")) {
      const idx = selector.match(/"([^"]+)"/)[1];
      return all.filter((n) => n.tagName === "tr" && n.attrs["data-idx"] === idx);
    }
    if (selector.startsWith("[data-idx=")) {
      const idx = selector.match(/"([^"]+)"/)[1];
      return all.filter((n) => n.attrs["data-idx"] === idx);
    }
    if (selector.startsWith(".")) {
      const cls = selector.slice(1);
      return all.filter((n) => n.classList.contains(cls));
    }
    return all.filter((n) => n.tagName === selector.toLowerCase());
  }

  querySelector(selector) {
    return this.querySelectorAll(selector)[0] || null;
  }
}

function makeSampleReport() {
  const points = [
    {
      rows: 2,
      cols: 2,
      scratch_bytes: 128,
      residency_regime: "none",
      cycles: 2076,
      compute_cycles: 1452,
      load_cycles: 624,
      throughput_per_kcycle: 3.853,
      predicted_cycles: 2076.0,
      cycle_residual: 0.0,
      cycle_relative_error: 0.0,
      coarse_predicted_cycles: 2210.0,
      coarse_relative_error: 0.0645,
      area_au: 1156.0,
      energy_pj: 109440.0,
      predicted_energy_pj: 109440.0,
      dram_bytes: 5200,
      sram_bytes: 4992,
      macs: 4992,
      intensity_macs_per_byte: 0.96,
      peak_macs_per_cycle: 4.0,
      attainable_macs_per_cycle: 4.0,
      macs_per_cycle: 2.404,
      on_front: true,
      on_model_front: true,
      in_training: true,
    },
    {
      rows: 4,
      cols: 8,
      scratch_bytes: 256,
      residency_regime: "partial",
      cycles: 480,
      compute_cycles: 300,
      load_cycles: 180,
      throughput_per_kcycle: 16.666,
      predicted_cycles: 480.0,
      cycle_residual: 0.0,
      cycle_relative_error: 0.0,
      coarse_predicted_cycles: 560.0,
      coarse_relative_error: 0.1667,
      area_au: 4212.0,
      energy_pj: 42000.0,
      predicted_energy_pj: 42000.0,
      dram_bytes: 1700,
      sram_bytes: 1920,
      macs: 4992,
      intensity_macs_per_byte: 2.936,
      peak_macs_per_cycle: 32.0,
      attainable_macs_per_cycle: 23.49,
      macs_per_cycle: 10.4,
      on_front: true,
      on_model_front: true,
      in_training: false,
    },
    {
      rows: 8,
      cols: 16,
      scratch_bytes: 512,
      residency_regime: "all",
      cycles: 259,
      compute_cycles: 139,
      load_cycles: 120,
      throughput_per_kcycle: 30.888,
      predicted_cycles: 259.0,
      cycle_residual: 0.0,
      cycle_relative_error: 0.0,
      coarse_predicted_cycles: 180.0,
      coarse_relative_error: 0.305,
      area_au: 14324.0,
      energy_pj: 36500.0,
      predicted_energy_pj: 36500.0,
      dram_bytes: 1200,
      sram_bytes: 1200,
      macs: 4992,
      intensity_macs_per_byte: 4.16,
      peak_macs_per_cycle: 128.0,
      attainable_macs_per_cycle: 33.28,
      macs_per_cycle: 19.27,
      on_front: false,
      on_model_front: false,
      in_training: false,
    },
  ];
  const sens = {
    by_residency: [
      { group: "partial", count: 1, mean_relative_error: 0.0, max_relative_error: 0.0, mean_signed_residual: 0.0, mae: 0.0 },
      { group: "all", count: 1, mean_relative_error: 0.0, max_relative_error: 0.0, mean_signed_residual: 0.0, mae: 0.0 },
    ],
    by_scratch_bytes: [
      { group: "256 B", count: 1, mean_relative_error: 0.0, max_relative_error: 0.0, mean_signed_residual: 0.0, mae: 0.0 },
      { group: "512 B", count: 1, mean_relative_error: 0.0, max_relative_error: 0.0, mean_signed_residual: 0.0, mae: 0.0 },
    ],
    by_rows: [
      { group: "4 rows", count: 1, mean_relative_error: 0.0, max_relative_error: 0.0, mean_signed_residual: 0.0, mae: 0.0 },
      { group: "8 rows", count: 1, mean_relative_error: 0.0, max_relative_error: 0.0, mean_signed_residual: 0.0, mae: 0.0 },
    ],
    by_cols: [
      { group: "8 cols", count: 1, mean_relative_error: 0.0, max_relative_error: 0.0, mean_signed_residual: 0.0, mae: 0.0 },
      { group: "16 cols", count: 1, mean_relative_error: 0.0, max_relative_error: 0.0, mean_signed_residual: 0.0, mae: 0.0 },
    ],
  };
  const coarseSens = {
    by_residency: [
      { group: "partial", count: 1, mean_relative_error: 0.1667, max_relative_error: 0.1667, mean_signed_residual: 80.0, mae: 80.0 },
      { group: "all", count: 1, mean_relative_error: 0.305, max_relative_error: 0.305, mean_signed_residual: -79.0, mae: 79.0 },
    ],
    by_scratch_bytes: [
      { group: "256 B", count: 1, mean_relative_error: 0.1667, max_relative_error: 0.1667, mean_signed_residual: 80.0, mae: 80.0 },
      { group: "512 B", count: 1, mean_relative_error: 0.305, max_relative_error: 0.305, mean_signed_residual: -79.0, mae: 79.0 },
    ],
    by_rows: [
      { group: "4 rows", count: 1, mean_relative_error: 0.1667, max_relative_error: 0.1667, mean_signed_residual: 80.0, mae: 80.0 },
      { group: "8 rows", count: 1, mean_relative_error: 0.305, max_relative_error: 0.305, mean_signed_residual: -79.0, mae: 79.0 },
    ],
    by_cols: [
      { group: "8 cols", count: 1, mean_relative_error: 0.1667, max_relative_error: 0.1667, mean_signed_residual: 80.0, mae: 80.0 },
      { group: "16 cols", count: 1, mean_relative_error: 0.305, max_relative_error: 0.305, mean_signed_residual: -79.0, mae: 79.0 },
    ],
  };
  return {
    version: 1,
    seed: 1234,
    workload: { dims: [16, 24, 10], batch: 8, kind: "synthetic" },
    bytes_per_cycle: 8,
    evidence: { cycles: "simulated", area_au: "estimated", energy_pj: "modeled" },
    assumptions: { evidence: "area estimated, energy modeled, neither measured", mac_pj: 1.0 },
    calibration: {
      model_variant: "partial_tile_residency",
      alpha: 1.0,
      beta: 1.0,
      train_count: 1,
      held_out_count: 2,
      held_out_max_error: 0.0,
      held_out_mean_error: 0.0,
      held_out_p95_error: 0.0,
      held_out_mae_cycles: 0.0,
      held_out_rmse_cycles: 0.0,
      held_out_r2: 1.0,
      limit: 0.1,
      gate: "pass",
      worst_held_out: { config: "4x8 / 256 B", relative_error: 0.0 },
      sensitivity: sens,
      baseline_coarse: {
        model_variant: "coarse_full_tile",
        alpha: 1.68,
        beta: -0.02,
        train_count: 1,
        held_out_count: 2,
        held_out_max_error: 0.305,
        held_out_mean_error: 0.236,
        held_out_p95_error: 0.298,
        held_out_mae_cycles: 79.5,
        held_out_rmse_cycles: 79.5,
        held_out_r2: 0.41,
        limit: 0.1,
        gate: "refused",
        worst_held_out: { config: "8x16 / 512 B", relative_error: 0.305 },
        sensitivity: coarseSens,
      },
    },
    budget: { simulator_runs: 3, model_evaluations: 3 },
    model_driven: { status: "ran", front_size: 2, coverage_of_exhaustive_front: 1.0, model_evaluations: 3 },
    points,
  };
}

function bootDashboard(reportText, options = {}) {
  const ids = [
    "liveStatus",
    "themeToggle",
    "workload",
    "state",
    "app",
    "kpis",
    "xaxis",
    "yaxis",
    "scatter",
    "configSelect",
    "detail",
    "roofline",
    "calImproved",
    "calCoarse",
    "gate",
    "calStats",
    "calibration",
    "sensGroup",
    "sensitivity",
    "frontOnly",
    "filter",
    "clearFilters",
    "tableWrap",
    "table",
    "empty",
    "resetEmpty",
    "assumptions",
    "report",
  ];
  const elements = new Map();
  const doc = {
    documentElement: new MockElement("html"),
    body: new MockElement("body"),
    activeElement: null,
    getElementById(id) {
      return elements.get(id) || null;
    },
    createElementNS(ns, tag) {
      const node = new MockElement(tag);
      node._ownerDoc = doc;
      return node;
    },
  };
  for (const id of ids) {
    const el = new MockElement(id === "table" ? "table" : "div", id);
    el._ownerDoc = doc;
    elements.set(id, el);
  }
  elements.get("app").hidden = true;
  elements.get("empty").hidden = true;
  elements.get("clearFilters").hidden = true;
  elements.get("report").textContent = reportText;

  const storage = new Map(Object.entries(options.storage || {}));
  const winListeners = new Map();
  const win = {
    innerWidth: options.innerWidth || 1280,
    location: {
      hash: options.hash || "",
      search: options.search || "",
      protocol: options.protocol || "file:",
      pathname: "/dashboard/index.html",
    },
    history: {
      replaceState(_s, _t, url) {
        const hashIdx = String(url).indexOf("#");
        win.location.hash = hashIdx >= 0 ? String(url).slice(hashIdx) : "";
      },
    },
    localStorage: {
      getItem: (k) => (storage.has(k) ? storage.get(k) : null),
      setItem: (k, v) => storage.set(k, String(v)),
    },
    matchMedia: (query) => ({
      matches: String(query).includes("reduced-motion")
        ? Boolean(options.prefersReducedMotion)
        : Boolean(options.prefersLight),
    }),
    addEventListener(type, fn) {
      if (!winListeners.has(type)) winListeners.set(type, []);
      winListeners.get(type).push(fn);
    },
    dispatch(type) {
      for (const fn of winListeners.get(type) || []) fn({});
    },
  };

  const sandbox = {
    document: doc,
    window: win,
    URLSearchParams,
    Math,
    Number,
    Array,
    Object,
    Set,
    Map,
    JSON,
    Boolean,
    String,
    Error,
  };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(APP_SRC, sandbox, { filename: "app.js" });
  return { api: sandbox.__chipforge, doc, win, elements, storage };
}

test("dashboard assets have valid JS syntax and required HTML/CSS landmarks", () => {
  assert.doesNotThrow(() => new vm.Script(APP_SRC, { filename: "app.js" }));
  assert.match(HTML_SRC, /id="themeToggle"/);
  assert.match(HTML_SRC, /id="scatter"/);
  assert.match(HTML_SRC, /id="roofline"/);
  assert.match(HTML_SRC, /id="calibration"/);
  assert.match(HTML_SRC, /id="sensitivity"/);
  assert.match(HTML_SRC, /id="table"/);
  assert.match(HTML_SRC, /id="empty"/);
  assert.match(CSS_SRC, /:root\[data-theme="light"\]/);
  assert.match(CSS_SRC, /overflow-x:\s*clip/);
});

test("dashboard renders KPIs, charts, detail panel and table on valid report", () => {
  const { elements, api } = bootDashboard(JSON.stringify(makeSampleReport()));
  assert.equal(elements.get("state").hidden, true);
  assert.equal(elements.get("app").hidden, false);
  assert.equal(elements.get("kpis").children.length, 5);
  assert.equal(elements.get("scatter").querySelectorAll("circle").length, 3);
  assert.equal(elements.get("roofline").querySelectorAll("circle").length, 3);
  assert.equal(elements.get("calibration").querySelectorAll("circle").length, 3);
  assert.equal(elements.get("table").querySelectorAll("tbody").length, 1);
  assert.equal(elements.get("table").querySelector("tbody").children.length, 3);
  assert.equal(api.state.selected, 2);
  assert.match(elements.get("detail").textContent, /8x16 \/ 512 B/);
});

test("filtering by text, Pareto-only toggle and empty-state reset work accurately", () => {
  const { elements, api } = bootDashboard(JSON.stringify(makeSampleReport()));
  const frontCheckbox = elements.get("frontOnly");
  frontCheckbox.checked = true;
  frontCheckbox.dispatch("change");
  assert.equal(api.visibleRows().length, 2);
  assert.equal(elements.get("clearFilters").hidden, false);

  const filterInput = elements.get("filter");
  filterInput.value = "4x8";
  filterInput.dispatch("input");
  assert.equal(api.visibleRows().length, 1);
  assert.equal(elements.get("empty").hidden, true);

  filterInput.value = "does-not-exist";
  filterInput.dispatch("input");
  assert.equal(api.visibleRows().length, 0);
  assert.equal(elements.get("empty").hidden, false);

  elements.get("resetEmpty").dispatch("click");
  assert.equal(api.visibleRows().length, 3);
  assert.equal(elements.get("empty").hidden, true);
  assert.equal(elements.get("clearFilters").hidden, true);
});

test("table column header sorting toggles ascending and descending order", () => {
  const { elements, api } = bootDashboard(JSON.stringify(makeSampleReport()));
  const headers = elements.get("table").querySelectorAll("th");
  assert.equal(headers.length, api.COLUMNS.length);

  headers[3].dispatch("click");
  assert.deepEqual([...api.state.sort], ["area_au", 1]);
  assert.deepEqual([...api.visibleRows().map(([p]) => p.area_au)], [1156, 4212, 14324]);

  elements.get("table").querySelectorAll("th")[3].dispatch("click");
  assert.deepEqual([...api.state.sort], ["area_au", -1]);
  assert.deepEqual([...api.visibleRows().map(([p]) => p.area_au)], [14324, 4212, 1156]);

  elements.get("table").querySelectorAll("th")[0].dispatch("keydown", { key: " " });
  assert.deepEqual([...api.state.sort], ["name", 1]);
  assert.equal(elements.get("table").querySelectorAll("th")[0].getAttribute("aria-sort"), "ascending");
});

test("error states render safely on invalid JSON, empty points, or missing points", () => {
  for (const bad of ["{not-json", JSON.stringify({ points: [] }), JSON.stringify({})]) {
    const { elements } = bootDashboard(bad);
    assert.equal(elements.get("state").hidden, false);
    assert.equal(elements.get("app").hidden, true);
    assert.match(elements.get("state").className, /error/);
    assert.match(elements.get("state").textContent, /Could not read the report/);
  }
});

test("calibration variant toggle, sensitivity group switch and theme toggle work", () => {
  const { elements, api, doc, storage } = bootDashboard(JSON.stringify(makeSampleReport()));
  assert.match(elements.get("gate").textContent, /passed/);
  assert.equal(elements.get("calImproved").getAttribute("aria-pressed"), "true");

  elements.get("calCoarse").dispatch("click");
  assert.equal(api.state.calVariant, "coarse");
  assert.match(elements.get("gate").textContent, /refused/);
  assert.match(elements.get("sensitivity").textContent, /30\.5%/);

  const sensSelect = elements.get("sensGroup");
  sensSelect.value = "by_scratch_bytes";
  sensSelect.dispatch("change");
  assert.match(elements.get("sensitivity").textContent, /256 B/);

  assert.equal(doc.documentElement.dataset.theme, "dark");
  elements.get("themeToggle").dispatch("click");
  assert.equal(doc.documentElement.dataset.theme, "light");
  assert.equal(storage.get("chipforge-theme"), "light");
  assert.equal(elements.get("themeToggle").getAttribute("aria-pressed"), "true");
});

test("keyboard navigation moves selection and preserves focus in charts and table", () => {
  const { elements, api, doc } = bootDashboard(JSON.stringify(makeSampleReport()));
  assert.equal(api.nextIndexFromKey([0, 1, 2], 0, "ArrowRight"), 1);
  assert.equal(api.nextIndexFromKey([0, 1, 2], 0, "ArrowLeft"), 2);
  assert.equal(api.nextIndexFromKey([0, 1, 2], 1, "Home"), 0);
  assert.equal(api.nextIndexFromKey([0, 1, 2], 1, "End"), 2);
  assert.equal(api.nextIndexFromKey([0, 1, 2], 1, "Tab"), null);

  const scatterDot = elements.get("scatter").querySelector('[data-idx="2"]');
  const rightEvt = scatterDot.dispatch("keydown", { key: "ArrowRight" });
  assert.equal(rightEvt.prevented, true);
  assert.notEqual(api.state.selected, 2);
  assert.equal(doc.activeElement.getAttribute("data-chart"), "scatter");
  assert.equal(doc.activeElement.getAttribute("data-idx"), String(api.state.selected));

  const roofDot = elements.get("roofline").querySelector(`[data-idx="${api.state.selected}"]`);
  const homeEvt = roofDot.dispatch("keydown", { key: "Home" });
  assert.equal(homeEvt.prevented, true);
  assert.equal(doc.activeElement.getAttribute("data-chart"), "roofline");

  const calDot = elements.get("calibration").querySelector(`[data-idx="${api.state.selected}"]`);
  const endEvt = calDot.dispatch("keydown", { key: "End" });
  assert.equal(endEvt.prevented, true);
  assert.equal(doc.activeElement.getAttribute("data-chart"), "calibration");

  const rows = elements.get("table").querySelector("tbody").children;
  const firstIdx = Number(rows[0].getAttribute("data-idx"));
  const secondIdx = Number(rows[1].getAttribute("data-idx"));
  const downEvt = rows[0].dispatch("keydown", { key: "ArrowDown" });
  assert.equal(downEvt.prevented, true);
  assert.equal(api.state.selected, secondIdx);
  assert.equal(doc.activeElement.tagName, "tr");
  assert.equal(doc.activeElement.getAttribute("data-idx"), String(secondIdx));

  const activeRow = elements.get("table").querySelector(`tbody tr[data-idx="${secondIdx}"]`);
  activeRow.dispatch("keydown", { key: "ArrowUp" });
  assert.equal(api.state.selected, firstIdx);
});

test("URL hash persists and restores theme, axes, filters, sort, calibration and selection", () => {
  const initialHash = "#theme=light&x=energy_pj&y=throughput_per_kcycle&front=1&q=4x8&sort=area_au%3Adesc&cal=coarse&sens=by_rows&sel=4x8-256";
  const { elements, api, doc, win } = bootDashboard(JSON.stringify(makeSampleReport()), {
    hash: initialHash,
    protocol: "https:",
  });
  assert.equal(doc.documentElement.dataset.theme, "light");
  assert.equal(api.state.x, "energy_pj");
  assert.equal(api.state.y, "throughput_per_kcycle");
  assert.equal(api.state.frontOnly, true);
  assert.equal(api.state.filter, "4x8");
  assert.deepEqual([...api.state.sort], ["area_au", -1]);
  assert.equal(api.state.calVariant, "coarse");
  assert.equal(api.state.sensGroup, "by_rows");
  assert.equal(api.state.selected, 1);
  assert.equal(elements.get("xaxis").value, "energy_pj");
  assert.equal(elements.get("frontOnly").checked, true);
  assert.equal(elements.get("filter").value, "4x8");

  elements.get("calImproved").dispatch("click");
  assert.doesNotMatch(win.location.hash, /cal=coarse/);

  win.location.hash = "#theme=dark&sel=2x2-128&front=0&q=";
  win.dispatch("hashchange");
  assert.equal(doc.documentElement.dataset.theme, "dark");
  assert.equal(api.state.selected, 0);
  assert.equal(api.state.frontOnly, false);
  assert.equal(api.state.filter, "");
});

test("URL hash parser safely ignores invalid or unknown parameters", () => {
  const { api } = bootDashboard(JSON.stringify(makeSampleReport()), {
    hash: "#theme=neon&x=bogus&y=nope&sort=unknown:sideways&cal=magic&sens=fake&sel=99x99-1",
  });
  assert.equal(api.state.theme, "dark");
  assert.equal(api.state.x, "area_au");
  assert.equal(api.state.y, "cycles");
  assert.deepEqual([...api.state.sort], ["cycles", 1]);
  assert.equal(api.state.calVariant, "improved");
  assert.equal(api.state.sensGroup, "by_residency");
  assert.equal(api.state.selected, 2);
});

test("generated dashboard report.json and index.html satisfy schema parity and boot cleanly", () => {
  const dashDir = path.join(ROOT, "dashboard");
  const reportText = fs.readFileSync(path.join(dashDir, "report.json"), "utf8");
  const htmlText = fs.readFileSync(path.join(dashDir, "index.html"), "utf8");
  const report = JSON.parse(reportText);

  for (const token of ["STYLE", "REPORT", "SCRIPT"]) {
    const marker = "/" + "*" + token + "*" + "/";
    assert.equal(htmlText.includes(marker), false);
  }
  const reportMatch = htmlText.match(/id="report">([\s\S]*?)<\/script>/);
  assert.ok(reportMatch);
  assert.deepEqual(JSON.parse(reportMatch[1]), report);

  const scriptMatches = [...htmlText.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(scriptMatches.length, 1);
  assert.doesNotThrow(() => new vm.Script(scriptMatches[0][1], { filename: "dashboard-inline.js" }));

  assert.equal(report.version, 1);
  assert.equal(report.points.length, 48);
  assert.equal(report.calibration.model_variant, "partial_tile_residency");
  assert.equal(report.calibration.gate, "pass");
  assert.equal(report.calibration.baseline_coarse.gate, "refused");
  assert.equal(report.model_driven.status, "ran");
  assert.equal(report.model_driven.coverage_of_exhaustive_front, 1.0);
  for (const p of report.points) {
    for (const key of [
      "rows",
      "cols",
      "scratch_bytes",
      "residency_regime",
      "cycles",
      "predicted_cycles",
      "cycle_residual",
      "cycle_relative_error",
      "coarse_predicted_cycles",
      "area_au",
      "energy_pj",
      "intensity_macs_per_byte",
      "macs_per_cycle",
    ]) {
      assert.ok(Object.prototype.hasOwnProperty.call(p, key), `missing point field ${key}`);
    }
  }

  const { elements } = bootDashboard(reportText);
  assert.equal(elements.get("app").hidden, false);
  assert.equal(elements.get("scatter").querySelectorAll("circle").length, 48);
  assert.equal(elements.get("roofline").querySelectorAll("circle").length, 48);
  assert.equal(elements.get("calibration").querySelectorAll("circle").length, 48);
  assert.equal(elements.get("table").querySelector("tbody").children.length, 48);
});

test("inspector selector updates conceptual array diagram and respects reduced motion", () => {
  const reportText = JSON.stringify(makeSampleReport());
  const { elements, api } = bootDashboard(reportText);
  const configSelect = elements.get("configSelect");
  assert.equal(configSelect.value, "2");
  assert.equal(elements.get("detail").querySelectorAll(".cell").length, 8 * 16);
  assert.match(elements.get("detail").textContent, /Not RTL/);
  assert.match(elements.get("detail").textContent, /Conceptual output-stationary dataflow \(not RTL\)/);

  configSelect.value = "0";
  configSelect.dispatch("change");
  assert.equal(api.state.selected, 0);
  assert.equal(elements.get("detail").querySelectorAll(".cell").length, 2 * 2);
  assert.match(elements.get("detail").textContent, /2x2/);

  const rm = bootDashboard(reportText, { prefersReducedMotion: true });
  assert.equal(rm.elements.get("detail").querySelector(".array-play").hidden, true);
  assert.equal(rm.elements.get("detail").querySelectorAll(".cell").length, 8 * 16);
});

test("manual array steps expose the tile stages and reset to the static frame", () => {
  const { elements } = bootDashboard(JSON.stringify(makeSampleReport()), {
    hash: "#sel=2x2-128",
    prefersReducedMotion: true,
  });
  const detail = elements.get("detail");
  const phase = detail.querySelector(".array-phase");
  const step = detail.querySelector(".array-step");
  const reset = detail.querySelector(".array-reset");
  assert.match(phase.textContent, /Inputs ready/);
  assert.match(detail.textContent, /First layer output: 2 x 2 tile of 8 x 24/);
  step.dispatch("click");
  assert.match(phase.textContent, /Accumulate.*1 of 3/);
  assert.match(elements.get("liveStatus").textContent, /Accumulate/);
  step.dispatch("click");
  step.dispatch("click");
  step.dispatch("click");
  assert.match(phase.textContent, /Tile complete/);
  assert.equal(step.getAttribute("aria-disabled"), "true");
  reset.dispatch("click");
  assert.match(phase.textContent, /Inputs ready/);
  assert.equal(step.getAttribute("aria-disabled"), "false");
});

test("an explicit dark theme survives sharing into a light browser", () => {
  const reportText = JSON.stringify(makeSampleReport());
  const author = bootDashboard(reportText, { prefersLight: true });
  author.elements.get("themeToggle").dispatch("click");
  const guest = bootDashboard(reportText, { prefersLight: true, hash: author.win.location.hash });
  assert.equal(guest.doc.documentElement.dataset.theme, "dark");
});

test("a malformed configuration shows an actionable report error", () => {
  const report = makeSampleReport();
  report.points[0] = null;
  const { elements } = bootDashboard(JSON.stringify(report));
  assert.equal(elements.get("app").hidden, true);
  assert.equal(elements.get("state").getAttribute("role"), "alert");
  assert.match(elements.get("state").textContent, /invalid dimensions or metrics/);
});

test("error state exposes alert role and recovery guidance", () => {
  const { elements } = bootDashboard("{invalid");
  assert.equal(elements.get("state").getAttribute("role"), "alert");
  assert.match(elements.get("state").textContent, /Report unavailable/);
});
