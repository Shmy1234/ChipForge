"use strict";
const NS = ["http:", "", "www.w3.org", "2000", "svg"].join("/");
const HTML_NS = ["http:", "", "www.w3.org", "1999", "xhtml"].join("/");
const AXES = {
  cycles: { label: "Cycles", unit: "cycles", evidence: "simulated", log: false },
  area_au: { label: "Area", unit: "a.u.", evidence: "estimated", log: false },
  energy_pj: { label: "Energy", unit: "pJ", evidence: "modeled", log: false },
  throughput_per_kcycle: { label: "Throughput", unit: "inferences / 1k cycles", evidence: "simulated", log: false },
};
const COLUMNS = [
  ["name", "Config", ""],
  ["cycles", "Cycles", "simulated"],
  ["throughput_per_kcycle", "Inf / 1k cyc", "simulated"],
  ["area_au", "Area a.u.", "estimated"],
  ["energy_pj", "Energy pJ", "modeled"],
  ["predicted_cycles", "Pred. cycles", "modeled"],
  ["macs_per_cycle", "MACs / cycle", "simulated"],
  ["dram_bytes", "DRAM bytes", "simulated"],
];
const SENS_KEYS = ["by_residency", "by_scratch_bytes", "by_rows", "by_cols"];
const COLUMN_KEYS = COLUMNS.map(([k]) => k);
const THEME_KEY = "chipforge-theme";
const DEFAULTS = {
  x: "area_au",
  y: "cycles",
  frontOnly: false,
  filter: "",
  sortKey: "cycles",
  sortDir: 1,
  calVariant: "improved",
  sensGroup: "by_residency",
  theme: "dark",
};
const state = {
  report: null,
  selected: 0,
  sort: [DEFAULTS.sortKey, DEFAULTS.sortDir],
  frontOnly: DEFAULTS.frontOnly,
  filter: DEFAULTS.filter,
  x: DEFAULTS.x,
  y: DEFAULTS.y,
  calVariant: DEFAULTS.calVariant,
  sensGroup: DEFAULTS.sensGroup,
  theme: DEFAULTS.theme,
};

const $ = (id) => document.getElementById(id);
const el = (tag, attrs = {}, text) => {
  const node = document.createElementNS(tag === "svg" || attrs.svg ? NS : HTML_NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (k !== "svg") node.setAttribute(k, String(v));
  if (text !== undefined) node.textContent = String(text);
  return node;
};
const svgEl = (tag, attrs = {}, text) => el(tag, { ...attrs, svg: 1 }, text);
const fmt = (v, d = 0) => Number(v).toLocaleString("en-US", { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = (v) => `${(Number(v) * 100).toFixed(1)}%`;
const signed = (v, d = 1) => `${Number(v) > 0 ? "+" : ""}${fmt(v, d)}`;
const name = (p) => `${p.rows}x${p.cols} / ${p.scratch_bytes} B`;
const configId = (p) => `${p.rows}x${p.cols}-${p.scratch_bytes}`;

function announce(message) {
  const node = $("liveStatus");
  if (node) node.textContent = message;
}

function showError(message) {
  const s = $("state");
  s.setAttribute("role", "alert");
  s.replaceChildren(
    el("strong", {}, "Report unavailable"),
    el("p", {}, message),
    el("a", { href: "report.json" }, "Open the report data"),
  );
  s.className = "state error";
  s.hidden = false;
  $("app").hidden = true;
}

function readStoredTheme() {
  try {
    const saved = window.localStorage ? window.localStorage.getItem(THEME_KEY) : null;
    if (saved === "light" || saved === "dark") return saved;
  } catch (e) {
    return window.matchMedia?.("(prefers-color-scheme: light)").matches ? "light" : "dark";
  }
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
  return "dark";
}

function applyTheme(theme, persist = true) {
  state.theme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = state.theme;
  const btn = $("themeToggle");
  if (btn) {
    btn.setAttribute("aria-pressed", state.theme === "light" ? "true" : "false");
  }
  if (persist) {
    try {
      if (window.localStorage) window.localStorage.setItem(THEME_KEY, state.theme);
    } catch (e) {
      return;
    }
  }
}

function serializeHashState(s) {
  const params = new URLSearchParams();
  if (s.theme && s.theme !== DEFAULTS.theme) params.set("theme", s.theme);
  if (s.x && s.x !== DEFAULTS.x) params.set("x", s.x);
  if (s.y && s.y !== DEFAULTS.y) params.set("y", s.y);
  if (s.frontOnly) params.set("front", "1");
  if (s.filter && s.filter.trim() !== "") params.set("q", s.filter.trim());
  if (s.sort && (s.sort[0] !== DEFAULTS.sortKey || s.sort[1] !== DEFAULTS.sortDir)) {
    params.set("sort", `${s.sort[0]}:${s.sort[1] > 0 ? "asc" : "desc"}`);
  }
  if (s.calVariant && s.calVariant !== DEFAULTS.calVariant) params.set("cal", s.calVariant);
  if (s.sensGroup && s.sensGroup !== DEFAULTS.sensGroup) params.set("sens", s.sensGroup);
  if (s.report && s.report.points && s.report.points[s.selected]) {
    params.set("sel", configId(s.report.points[s.selected]));
  }
  const encoded = params.toString();
  return encoded ? `#${encoded}` : "";
}

function parseHashState(rawHash, points) {
  const cleaned = String(rawHash || "").replace(/^[#?]+/, "");
  if (!cleaned) return {};
  const params = new URLSearchParams(cleaned);
  const out = {};
  const theme = params.get("theme");
  if (theme === "dark" || theme === "light") out.theme = theme;
  const x = params.get("x");
  if (x && Object.prototype.hasOwnProperty.call(AXES, x)) out.x = x;
  const y = params.get("y");
  if (y && Object.prototype.hasOwnProperty.call(AXES, y)) out.y = y;
  if (params.has("front")) out.frontOnly = params.get("front") === "1" || params.get("front") === "true";
  if (params.has("q")) out.filter = params.get("q") || "";
  const sortRaw = params.get("sort");
  if (sortRaw) {
    const [key, dir] = sortRaw.split(":");
    if (COLUMN_KEYS.includes(key)) out.sort = [key, dir === "desc" ? -1 : 1];
  }
  const cal = params.get("cal");
  if (cal === "improved" || cal === "coarse") out.calVariant = cal;
  const sens = params.get("sens");
  if (sens && SENS_KEYS.includes(sens)) out.sensGroup = sens;
  const sel = params.get("sel");
  if (sel && Array.isArray(points)) {
    const idx = points.findIndex((p) => configId(p) === sel);
    if (idx >= 0) out.selected = idx;
  }
  return out;
}

function syncHash() {
  if (typeof window === "undefined" || !window.location) return;
  const next = serializeHashState(state);
  try {
    if (window.location.hash !== next) {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, "", next || window.location.pathname + window.location.search);
      } else {
        window.location.hash = next;
      }
    }
  } catch (e) {
    return;
  }
}

function applyUrlState(rawHash, points) {
  const parsed = parseHashState(rawHash, points);
  if (parsed.theme) applyTheme(parsed.theme, false);
  if (parsed.x) state.x = parsed.x;
  if (parsed.y) state.y = parsed.y;
  if (parsed.frontOnly !== undefined) state.frontOnly = parsed.frontOnly;
  if (parsed.filter !== undefined) state.filter = parsed.filter;
  if (parsed.sort) state.sort = parsed.sort;
  if (parsed.calVariant) state.calVariant = parsed.calVariant;
  if (parsed.sensGroup) state.sensGroup = parsed.sensGroup;
  if (parsed.selected !== undefined) state.selected = parsed.selected;
  return parsed;
}

function syncControlsFromState() {
  if ($("xaxis")) $("xaxis").value = state.x;
  if ($("yaxis")) $("yaxis").value = state.y;
  if ($("frontOnly")) $("frontOnly").checked = state.frontOnly;
  if ($("filter")) $("filter").value = state.filter;
  if ($("sensGroup")) $("sensGroup").value = state.sensGroup;
}

function load() {
  try {
    const report = JSON.parse($("report").textContent);
    if (!report || !Array.isArray(report.points) || report.points.length === 0) {
      throw new Error("The report contains no configurations.");
    }
    if (!report.workload?.dims?.length || !report.budget || !report.calibration || !report.model_driven || !report.assumptions) {
      throw new Error("The report is missing workload or calibration data.");
    }
    return report;
  } catch (e) {
    showError(`Could not read the report: ${e.message}`);
    return null;
  }
}

function scale(domain, range, log) {
  const f = log ? Math.log10 : (v) => v;
  const [d0, d1] = domain.map(f);
  const span = d1 - d0 || 1;
  return (v) => range[0] + ((f(v) - d0) / span) * (range[1] - range[0]);
}

function niceTicks(lo, hi, count = 5) {
  const step = Math.pow(10, Math.floor(Math.log10((hi - lo) / count || 1)));
  const err = ((hi - lo) / count) / step;
  const mult = err >= 7 ? 10 : err >= 3 ? 5 : err >= 1.5 ? 2 : 1;
  const s = step * mult;
  const out = [];
  for (let v = Math.ceil(lo / s) * s; v <= hi + 1e-9; v += s) out.push(v);
  return out;
}

function logTicks(lo, hi) {
  const out = [];
  for (let e = Math.floor(Math.log10(lo)); e <= Math.ceil(Math.log10(hi)); e++) {
    for (const m of [1, 2, 5]) if (m * 10 ** e >= lo && m * 10 ** e <= hi) out.push(m * 10 ** e);
  }
  return out;
}

function chartWidth(id, fallback) {
  return Math.max(265, $(id).clientWidth || fallback);
}

function frame(host, w, h, m, xs, ys, xlabel, ylabel, xticks, yticks) {
  host.replaceChildren();
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, role: "group", "aria-label": `${ylabel} against ${xlabel}` });
  for (const t of xticks) {
    const x = xs(t);
    svg.append(svgEl("line", { x1: x, x2: x, y1: m.t, y2: h - m.b, class: "grid-line" }));
    svg.append(svgEl("text", { x, y: h - m.b + 19, "text-anchor": "middle", "aria-hidden": "true" }, fmt(t, t < 10 && t % 1 ? 1 : 0)));
  }
  for (const t of yticks) {
    const y = ys(t);
    svg.append(svgEl("line", { x1: m.l, x2: w - m.r, y1: y, y2: y, class: "grid-line" }));
    svg.append(svgEl("text", { x: m.l - 6, y: y + 4, "text-anchor": "end", "aria-hidden": "true" }, fmt(t, t < 10 && t % 1 ? 1 : 0)));
  }
  svg.append(svgEl("line", { x1: m.l, x2: w - m.r, y1: h - m.b, y2: h - m.b, class: "axis" }));
  svg.append(svgEl("line", { x1: m.l, x2: m.l, y1: m.t, y2: h - m.b, class: "axis" }));
  svg.append(svgEl("text", { x: (m.l + w - m.r) / 2, y: h - 8, "text-anchor": "middle", class: "axis-label", "aria-hidden": "true" }, xlabel));
  svg.append(svgEl("text", { x: 16, y: (m.t + h - m.b) / 2, "text-anchor": "middle", class: "axis-label", "aria-hidden": "true", transform: `rotate(-90 16 ${(m.t + h - m.b) / 2})` }, ylabel));
  host.append(svg);
  return svg;
}

const tip = el("div", { class: "tip", hidden: "", "aria-hidden": "true" });
if (document.body) document.body.append(tip);
function showTip(event, text) {
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left = `${Math.max(8, Math.min(event.clientX + 12, window.innerWidth - 238))}px`;
  tip.style.top = `${event.clientY + 12}px`;
}
const hideTip = () => { tip.hidden = true; };

function nextIndexFromKey(order, currentIdx, key) {
  if (!order || order.length === 0) return null;
  const pos = order.indexOf(currentIdx);
  if (key === "Home") return order[0];
  if (key === "End") return order[order.length - 1];
  if (key === "ArrowRight" || key === "ArrowDown") {
    return order[(pos < 0 ? 0 : pos + 1) % order.length];
  }
  if (key === "ArrowLeft" || key === "ArrowUp") {
    return order[((pos < 0 ? 0 : pos) - 1 + order.length) % order.length];
  }
  return null;
}

function focusSelectedTarget(i, options) {
  if (!options) return;
  if (options.focusChart) {
    const host = $(options.focusChart);
    const target = host && host.querySelector ? host.querySelector(`[data-idx="${i}"]`) : null;
    if (target && target.focus) target.focus();
  }
  if (options.focusTable) {
    const table = $("table");
    const row = table && table.querySelector ? table.querySelector(`tbody tr[data-idx="${i}"]`) : null;
    if (row && row.focus) row.focus();
  }
}

function dot(svg, p, i, cx, cy, r, cls, chartId, navOrder, detail) {
  const d = svgEl("circle", {
    cx,
    cy,
    r,
    class: `dot ${cls}${i === state.selected ? " sel" : ""}`,
    tabindex: i === state.selected ? "0" : "-1",
    role: "button",
    "data-idx": i,
    "data-chart": chartId,
    "aria-pressed": i === state.selected ? "true" : "false",
    "aria-label": detail,
  });
  d.addEventListener("click", () => select(i, { focusChart: chartId }));
  d.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      select(i, { focusChart: chartId });
      return;
    }
    const next = nextIndexFromKey(navOrder, i, e.key);
    if (next !== null) {
      e.preventDefault();
      select(next, { focusChart: chartId });
    }
  });
  d.addEventListener("mousemove", (e) => showTip(e, detail));
  d.addEventListener("mouseleave", hideTip);
  svg.append(d);
}

const radius = (p, all) => 4 + (2 * Math.log2(p.scratch_bytes / Math.min(...all.map((q) => q.scratch_bytes))));

function drawScatter() {
  const pts = state.report.points, ax = AXES[state.x], ay = AXES[state.y];
  const w = chartWidth("scatter", 808), h = w < 460 ? 296 : 446;
  const m = { l: 69, r: 24, t: 23, b: 47 };
  const ext = (k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))];
  const pad = ([lo, hi]) => {
    const padding = (hi - lo || Math.max(1, Math.abs(hi))) * 0.07;
    return [Math.max(0, lo - padding), hi + padding];
  };
  const [x0, x1] = pad(ext(state.x)), [y0, y1] = pad(ext(state.y));
  const xs = scale([x0, x1], [m.l, w - m.r]), ys = scale([y0, y1], [h - m.b, m.t]);
  const axisLabel = (axis) => axis.unit === "cycles" ? "Cycles (simulated)" : `${axis.unit === "inferences / 1k cycles" ? "Inf. / 1k cycles" : `${axis.label}, ${axis.unit}`} (${axis.evidence})`;
  const svg = frame($("scatter"), w, h, m, xs, ys, axisLabel(ax), axisLabel(ay), niceTicks(x0, x1, w < 460 ? 3 : 6), niceTicks(y0, y1));
  const navOrder = pts.map((p, i) => i).sort((a, b) => (pts[a][state.x] - pts[b][state.x]) || (pts[a][state.y] - pts[b][state.y]));
  const priority = (i) => i === state.selected ? 2 : Number(pts[i].on_front);
  const drawOrder = navOrder.slice().sort((a, b) => priority(a) - priority(b));
  const value = (axis, amount) => `${fmt(amount, axis.unit.startsWith("inferences") ? 1 : 0)} ${axis.unit} (${axis.evidence})`;
  for (const i of drawOrder) {
    const p = pts[i];
    const detail = `${name(p)}, ${value(ax, p[state.x])}, ${value(ay, p[state.y])}, ${p.on_front ? "Pareto front" : "dominated"}`;
    dot(svg, p, i, xs(p[state.x]), ys(p[state.y]), radius(p, pts), p.on_front ? "front" : "rest", "scatter", navOrder, detail);
  }
}

function drawRoofline() {
  const { points: pts, bytes_per_cycle: bw } = state.report;
  const w = chartWidth("roofline", 560), h = w < 460 ? 285 : 330;
  const m = { l: 59, r: 20, t: 20, b: 47 };
  const xmin = Math.min(...pts.map((p) => p.intensity_macs_per_byte)) / 1.5;
  const xmax = Math.max(...pts.map((p) => p.intensity_macs_per_byte)) * 1.5;
  const peaks = [...new Set(pts.map((p) => p.peak_macs_per_cycle))].sort((a, b) => a - b);
  const ymin = Math.min(...pts.map((p) => p.macs_per_cycle)) / 1.5, ymax = peaks[peaks.length - 1] * 1.3;
  const xs = scale([xmin, xmax], [m.l, w - m.r], true), ys = scale([ymin, ymax], [h - m.b, m.t], true);
  const svg = frame($("roofline"), w, h, m, xs, ys, "MACs / DRAM byte (modeled)", "MACs / cycle (simulated)", logTicks(xmin, xmax), logTicks(ymin, ymax));
  const bwStart = Math.max(xmin, ymin / bw);
  const bwEnd = Math.min(xmax, peaks[peaks.length - 1] / bw);
  for (const peak of peaks) {
    const ridge = peak / bw;
    const x1 = ridge <= xmax ? xs(Math.max(xmin, ridge)) : Math.max(m.l, w - m.r - 56);
    svg.append(svgEl("line", { x1, x2: w - m.r, y1: ys(peak), y2: ys(peak), class: "roof-guide" }));
    svg.append(svgEl("text", { x: w - m.r - 3, y: ys(peak) - 4, "text-anchor": "end", class: "roof-label" }, `${peak} PEs`));
  }
  if (bwEnd > bwStart) {
    svg.append(svgEl("line", { x1: xs(bwStart), y1: ys(bw * bwStart), x2: xs(bwEnd), y2: ys(bw * bwEnd), class: "bandwidth-guide" }));
  }
  const navOrder = pts.map((p, i) => i).sort((a, b) => (pts[a].intensity_macs_per_byte - pts[b].intensity_macs_per_byte) || (pts[a].macs_per_cycle - pts[b].macs_per_cycle));
  for (const i of navOrder.filter((index) => index !== state.selected).concat(state.selected)) {
    const p = pts[i];
    const detail = `${name(p)}, ${fmt(p.intensity_macs_per_byte, 2)} MACs per DRAM byte, ${fmt(p.macs_per_cycle, 2)} MACs per cycle, ${p.on_front ? "Pareto front" : "dominated"}`;
    dot(svg, p, i, xs(p.intensity_macs_per_byte), ys(p.macs_per_cycle), 4.5, p.on_front ? "front" : "rest", "roofline", navOrder, detail);
  }
}

function activeCalibration() {
  const c = state.report.calibration;
  if (state.calVariant === "coarse" && c.baseline_coarse) return c.baseline_coarse;
  return c;
}

function syncCalButtons() {
  const imp = $("calImproved"), coarse = $("calCoarse");
  const hasCoarse = Boolean(state.report && state.report.calibration && state.report.calibration.baseline_coarse);
  if (coarse) coarse.hidden = !hasCoarse;
  if (imp && coarse) {
    const isCoarse = state.calVariant === "coarse" && hasCoarse;
    imp.classList.toggle("active", !isCoarse);
    coarse.classList.toggle("active", isCoarse);
    imp.setAttribute("aria-pressed", isCoarse ? "false" : "true");
    coarse.setAttribute("aria-pressed", isCoarse ? "true" : "false");
  }
}

function drawCalibrationStats(c) {
  const host = $("calStats");
  if (!host) return;
  const chips = [
    ["Alpha / Beta", `${fmt(c.alpha, 3)} / ${fmt(c.beta, 3)}`],
    ["Held-out max", pct(c.held_out_max_error)],
    ["Held-out mean", pct(c.held_out_mean_error)],
  ];
  if (c.held_out_rmse_cycles !== undefined) chips.push(["Held-out RMSE", `${fmt(c.held_out_rmse_cycles, 1)} cyc`]);
  if (c.held_out_r2 !== undefined) chips.push(["Held-out R2", fmt(c.held_out_r2, 4)]);
  if (c.worst_held_out) chips.push(["Worst held-out", `${c.worst_held_out.config} (${pct(c.worst_held_out.relative_error)})`]);
  host.replaceChildren(...chips.map(([k, v]) => {
    const box = el("div", { class: "stat-chip" });
    box.append(el("span", { class: "k" }, k), el("span", { class: "v" }, v));
    return box;
  }));
}

function drawSensitivity(c) {
  const host = $("sensitivity");
  if (!host) return;
  const sens = c.sensitivity && c.sensitivity[state.sensGroup];
  if (!sens || sens.length === 0) {
    host.replaceChildren(el("div", { class: "state" }, "Sensitivity breakdown unavailable for this report."));
    return;
  }
  const table = el("table", { "aria-labelledby": "sensitivity-title" });
  const thead = el("thead");
  const hr = el("tr");
  for (const label of ["Group", "N", "Mean err", "Max err", "Signed bias", "MAE cyc"]) {
    hr.append(el("th", { scope: "col" }, label));
  }
  thead.append(hr);
  const tbody = el("tbody");
  for (const row of sens) {
    const tr = el("tr");
    const cells = [
      row.group,
      fmt(row.count),
      pct(row.mean_relative_error),
      pct(row.max_relative_error),
      signed(row.mean_signed_residual, 1),
      fmt(row.mae, 1),
    ];
    cells.forEach((val) => tr.append(el("td", {}, val)));
    tbody.append(tr);
  }
  table.append(thead, tbody);
  host.replaceChildren(table);
}


function drawCalibration() {
  const { points: pts, workload, bytes_per_cycle: bus, model_driven: ranking } = state.report;
  const c = activeCalibration();
  const useCoarse = state.calVariant === "coarse" && Boolean(state.report.calibration.baseline_coarse);
  syncCalButtons();
  const refused = c.gate === "refused";
  const prefix = useCoarse ? "Coarse v1 baseline" : "Partial-tile residency model";
  const aligned = workload.dims.slice(0, -1).every((width) => width % bus === 0);
  const split = `${c.train_count} training, ${c.held_out_count} held out. ${aligned ? "Bus-aligned" : "Non-bus-aligned"} workload.`;
  const summary = refused
    ? `Held-out max error ${pct(c.held_out_max_error)} exceeds the ${pct(c.limit)} limit. Ranking is unavailable. ${split}`
    : `Held-out max error ${pct(c.held_out_max_error)} is within the ${pct(c.limit)} limit. ${split}`;
  const gate = el("div", { class: `gate ${refused ? "refused" : "pass"}` });
  gate.append(el("strong", {}, `${prefix} ${refused ? "refused" : "passed"}`), el("p", {}, summary));
  if (!refused && !useCoarse && ranking.status === "ran") {
    gate.append(el("p", {}, `Model-driven front coverage: ${pct(ranking.coverage_of_exhaustive_front)}.`));
  }
  $("gate").replaceChildren(gate);
  drawCalibrationStats(c);
  const predKey = useCoarse ? "coarse_predicted_cycles" : "predicted_cycles";
  const w = chartWidth("calibration", 560), h = w < 460 ? 278 : 300;
  const m = { l: 64, r: 20, t: 20, b: 47 };
  const all = pts.flatMap((p) => [p.cycles, Math.max(1, p[predKey])]);
  const lo = Math.max(1, Math.min(...all) / 1.2), hi = Math.max(...all) * 1.2;
  const xs = scale([lo, hi], [m.l, w - m.r], true), ys = scale([lo, hi], [h - m.b, m.t], true);
  const svg = frame($("calibration"), w, h, m, xs, ys, "Simulated cycles", useCoarse ? "Coarse cycles (modeled)" : "Predicted cycles (modeled)", logTicks(lo, hi), logTicks(lo, hi));
  svg.append(svgEl("line", { x1: xs(lo), y1: ys(lo), x2: xs(hi), y2: ys(hi), class: "roof-guide" }));
  const navOrder = pts.map((p, i) => i).sort((a, b) => (pts[a].cycles - pts[b].cycles) || (pts[a][predKey] - pts[b][predKey]));
  for (const i of navOrder.filter((index) => index !== state.selected).concat(state.selected)) {
    const p = pts[i];
    const detail = `${name(p)}, ${fmt(p.cycles)} simulated cycles, ${fmt(p[predKey], 1)} modeled cycles, ${p.in_training ? "training" : "held out"}`;
    dot(svg, p, i, xs(p.cycles), ys(Math.max(lo, p[predKey])), 4.5, p.in_training ? "train" : "held", "calibration", navOrder, detail);
  }
  drawSensitivity(c);
}

function drawKpis() {
  const r = state.report, pts = r.points;
  const workload = $("workload");
  if (workload) {
    const details = el("dl");
    details.append(
      el("dt", {}, "Synthetic workload"),
      el("dd", {}, `${r.workload.dims.join(" / ")} MLP | batch ${r.workload.batch} | seed ${r.seed}`),
      el("dd", {}, `${r.bytes_per_cycle} B/cycle memory bus`),
    );
    workload.replaceChildren(details);
    workload.hidden = false;
  }
  const best = pts.reduce((a, b) => (b.throughput_per_kcycle > a.throughput_per_kcycle ? b : a));
  const small = pts.reduce((a, b) => (b.area_au < a.area_au ? b : a));
  const cal = r.calibration;
  const gateDetail = cal.gate === "pass" && r.model_driven.status === "ran"
    ? `held-out max ${pct(cal.held_out_max_error)} vs ${pct(cal.limit)} limit; ${pct(r.model_driven.coverage_of_exhaustive_front)} front coverage`
    : `held-out max error ${pct(cal.held_out_max_error)} vs ${pct(cal.limit)} limit`;
  const tiles = [
    ["Configurations simulated", fmt(r.budget.simulator_runs), "Exhaustive sweep", "simulated", ""],
    ["On the Pareto front", fmt(pts.filter((p) => p.on_front).length), "Cycles, area and energy minimized", "sim / est / mod", ""],
    ["Peak throughput", fmt(best.throughput_per_kcycle, 1), `inferences / 1k cycles at ${name(best)}`, "simulated", ""],
    ["Smallest area", fmt(small.area_au), `a.u. at ${name(small)}`, "estimated", ""],
    ["Calibration gate", cal.gate === "pass" ? "Pass" : "Refused", gateDetail, "modeled", cal.gate === "pass" ? "ok" : "warn"],
  ];
  $("kpis").replaceChildren(...tiles.map(([label, value, detail, ev, tone]) => {
    const k = el("div", { class: `kpi ${tone}` });
    const head = el("div", { class: "label" });
    head.append(el("span", {}, label));
    if (ev) {
      const badgeClass = ev.includes("/") ? "mixed" : ev;
      head.append(el("span", { class: `badge ${badgeClass}` }, ev));
    }
    k.append(head, el("div", { class: "value" }, value), el("div", { class: "detail" }, detail));
    return k;
  }));
}


let arrayFlowTimer = null;

function stopArrayFlow() {
  if (arrayFlowTimer !== null && typeof clearInterval === "function") {
    clearInterval(arrayFlowTimer);
  }
  arrayFlowTimer = null;
}

function prefersReducedMotion() {
  return Boolean(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
}

function drawArray(p) {
  stopArrayFlow();
  const cell = Math.min(12, 118 / Math.max(p.rows, p.cols));
  const width = p.cols * cell, height = p.rows * cell;
  const x = (320 - width) / 2, y = 44 + (122 - height) / 2;
  const mid = y + height / 2;
  const residency = p.residency_regime || "unknown";
  const svg = svgEl("svg", {
    viewBox: "0 0 320 176",
    role: "img",
    "aria-label": `Conceptual output-stationary array for ${p.rows} rows by ${p.cols} columns with ${fmt(p.scratch_bytes)} byte scratchpad. Not RTL. Activations enter from the left, weights enter from the scratchpad above, and outputs leave to the right.`,
  });
  const arrowA = svgEl("marker", { id: "flow-arrow", markerWidth: 7, markerHeight: 7, refX: 6, refY: 3, orient: "auto" });
  arrowA.append(svgEl("path", { d: "M1 1 L6 3 L1 5", class: "flow" }));
  const arrowW = svgEl("marker", { id: "flow-arrow-w", markerWidth: 7, markerHeight: 7, refX: 6, refY: 3, orient: "auto" });
  arrowW.append(svgEl("path", { d: "M1 1 L6 3 L1 5", class: "flow-w" }));
  const defs = svgEl("defs");
  defs.append(arrowA, arrowW);
  svg.append(defs);
  svg.append(
    svgEl("rect", { x: 64, y: 4, width: 192, height: 22, rx: 4, class: "sram-box" }),
    svgEl("text", { x: 160, y: 18, "text-anchor": "middle", class: "sram-label" }, `Scratchpad ${fmt(p.scratch_bytes)} B · ${residency}`),
    svgEl("text", { x: 4, y: mid - 9 }, "Activations"),
    svgEl("text", { x: 316, y: mid - 9, "text-anchor": "end" }, "Outputs"),
    svgEl("rect", { x: x - 4, y: y - 4, width: width + 8, height: height + 8, rx: 3, class: "pe-frame" }),
  );
  svg.append(svgEl("line", { x1: 160, x2: 160, y1: 26, y2: y - 6, class: "flow-w", "marker-end": "url(#flow-arrow-w)" }));
  for (const attrs of [
    { x1: 4, x2: x - 6, y1: mid, y2: mid },
    { x1: x + width + 6, x2: 316, y1: mid, y2: mid },
  ]) svg.append(svgEl("line", { ...attrs, class: "flow", "marker-end": "url(#flow-arrow)" }));
  const cells = [];
  for (let row = 0; row < p.rows; row += 1) {
    for (let col = 0; col < p.cols; col += 1) {
      const rect = svgEl("rect", {
        x: x + col * cell,
        y: y + row * cell,
        width: cell * 0.76,
        height: cell * 0.76,
        rx: Math.max(1, cell / 7),
        class: "cell",
        "data-diag": row + col,
      });
      cells.push(rect);
      svg.append(rect);
    }
  }
  const head = el("div", { class: "array-head" });
  head.append(el("span", { class: "array-title" }, `${p.rows}x${p.cols} · ${p.rows * p.cols} PEs`));
  const controls = el("div", { class: "array-controls" });
  controls.append(el("span", { class: "array-tag" }, "Not RTL"));
  if (!prefersReducedMotion() && typeof setInterval === "function") {
    let step = -1;
    const maxDiag = p.rows + p.cols;
    const playBtn = el("button", { type: "button", id: "arrayPlay", class: "btn array-play", "aria-pressed": "false" }, "Play flow");
    const paintWave = (activeStep) => {
      for (const rect of cells) {
        const d = Number(rect.getAttribute("data-diag"));
        rect.setAttribute("class", d === activeStep ? "cell wave" : d === activeStep - 1 ? "cell trail" : "cell");
      }
    };
    playBtn.addEventListener("click", () => {
      if (arrayFlowTimer !== null) {
        stopArrayFlow();
        paintWave(-2);
        playBtn.textContent = "Play flow";
        playBtn.setAttribute("aria-pressed", "false");
        return;
      }
      playBtn.textContent = "Pause flow";
      playBtn.setAttribute("aria-pressed", "true");
      step = 0;
      paintWave(step);
      arrayFlowTimer = setInterval(() => {
        if (document.hidden) {
          stopArrayFlow();
          playBtn.textContent = "Play flow";
          playBtn.setAttribute("aria-pressed", "false");
          return;
        }
        step = (step + 1) % (maxDiag + 1);
        paintWave(step);
      }, 210);
    });
    controls.append(playBtn);
  }
  head.append(controls);
  const figure = el("figure", { class: "array-figure" });
  figure.append(head, svg, el("figcaption", {}, "Conceptual output-stationary dataflow (not RTL). Each cell accumulates one output element per tile."));
  return figure;
}

function drawDetail() {
  const p = state.report.points[state.selected], box = $("detail");
  if ($("configSelect")) $("configSelect").value = String(state.selected);
  const metrics = el("dl", { class: "config-metrics" });
  for (const [label, value, unit, evidence] of [
    ["Cycles", fmt(p.cycles), "cycles", "simulated"],
    ["Area", fmt(p.area_au), "a.u.", "estimated"],
    ["Energy", fmt(p.energy_pj), "pJ", "modeled"],
  ]) {
    const group = el("div");
    const term = el("dt", {}, label);
    term.append(el("br"), el("span", { class: `badge ${evidence}` }, evidence));
    const dd = el("dd", {}, value);
    dd.append(el("span", { class: "metric-unit" }, unit));
    group.append(term, dd);
    metrics.append(group);
  }
  const rows = [
    ["Pareto front", p.on_front ? "yes" : "no"],
    ["Model-driven front", state.report.model_driven.status === "ran" ? (p.on_model_front ? "yes" : "no") : "ranking unavailable"],
    ["Compute / load cycles", `${fmt(p.compute_cycles)} / ${fmt(p.load_cycles)}`],
    ["Throughput (simulated)", `${fmt(p.throughput_per_kcycle, 1)} inf / 1k cyc`],
    ["Predicted cycles (modeled)", fmt(p.predicted_cycles, 1)],
    ["Residual / relative error", `${signed(p.cycle_residual ?? (p.predicted_cycles - p.cycles), 1)} cyc (${pct(p.cycle_relative_error ?? Math.abs(p.predicted_cycles - p.cycles) / p.cycles)})`],
    ["MACs / cycle", `${fmt(p.macs_per_cycle, 2)} of ${p.peak_macs_per_cycle}`],
    ["DRAM / SRAM bytes", `${fmt(p.dram_bytes)} / ${fmt(p.sram_bytes)}`],
    ["Weight residency", p.residency_regime || "unknown"],
    ["Role in calibration", p.in_training ? "training" : "held out"],
  ];
  const dl = el("dl", { class: "detail-list" });
  for (const [k, v] of rows) dl.append(el("dt", {}, k), el("dd", {}, v));
  box.replaceChildren(el("h3", { class: "sr-only" }, name(p)), drawArray(p), metrics, dl);
}

function visibleRows() {
  const f = state.filter.trim().toLowerCase();
  const [key, dir] = state.sort;
  const val = (p) => (key === "name" ? p.rows * 1e6 + p.cols * 1e3 + p.scratch_bytes / 1e3 : p[key]);
  return state.report.points
    .map((p, i) => [p, i])
    .filter(([p]) => (!state.frontOnly || p.on_front) && (!f || name(p).toLowerCase().includes(f)))
    .sort((a, b) => (val(a[0]) - val(b[0])) * dir);
}

function syncFilterReset() {
  const clearBtn = $("clearFilters");
  if (clearBtn) clearBtn.hidden = !state.frontOnly && state.filter.trim() === "";
}

function resetFilters() {
  state.frontOnly = false;
  state.filter = "";
  if ($("frontOnly")) $("frontOnly").checked = false;
  if ($("filter")) $("filter").value = "";
  drawTable();
  syncHash();
  $("filter")?.focus();
  announce("Filters cleared.");
}

function drawTable() {
  const table = $("table"), rows = visibleRows();
  syncFilterReset();
  const head = el("tr");
  for (const [column, [key, label, ev]] of COLUMNS.entries()) {
    const th = el("th", { scope: "col" });
    const button = el("button", { type: "button", class: "sort-button" });
    const title = el("span", { class: "sort-label" }, label);
    if (state.sort[0] === key) {
      th.setAttribute("aria-sort", state.sort[1] > 0 ? "ascending" : "descending");
      title.append(el("span", { class: "sort-ind", "aria-hidden": "true" }, state.sort[1] > 0 ? "\u2191" : "\u2193"));
    }
    button.append(title);
    if (ev) button.append(el("span", { class: "unit" }, ev));
    th.append(button);
    const act = () => {
      state.sort = [key, state.sort[0] === key ? -state.sort[1] : 1];
      drawTable();
      table.querySelectorAll("th")[column]?.querySelector("button")?.focus();
      syncHash();
      announce(`Sorted by ${label} ${state.sort[1] > 0 ? "ascending" : "descending"}.`);
    };
    th.addEventListener("click", act);
    th.addEventListener("keydown", (e) => {
      if (e.target === th && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        act();
      }
    });
    head.append(th);
  }
  const body = el("tbody");
  const navOrder = rows.map(([, idx]) => idx);
  const tabRow = navOrder.includes(state.selected) ? state.selected : navOrder[0];
  for (const [p, i] of rows) {
    const tr = el("tr", {
      class: `${p.on_front ? "front" : ""}${i === state.selected ? " sel" : ""}`,
      tabindex: i === tabRow ? "0" : "-1",
      "data-idx": i,
      "aria-current": i === state.selected ? "true" : "false",
    });
    const cells = [name(p), fmt(p.cycles), fmt(p.throughput_per_kcycle, 1), fmt(p.area_au), fmt(p.energy_pj), fmt(p.predicted_cycles), fmt(p.macs_per_cycle, 2), fmt(p.dram_bytes)];
    cells.forEach((c, column) => {
      const td = el("td", {}, c);
      if (column === 0 && p.on_front) {
        td.append(el("span", { class: "row-marker", "aria-label": "Pareto front" }, "+"));
      }
      tr.append(td);
    });
    tr.addEventListener("click", () => select(i, { focusTable: true }));
    tr.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        select(i, { focusTable: true });
        return;
      }
      if (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === "Home" || e.key === "End") {
        const next = nextIndexFromKey(navOrder, i, e.key);
        if (next !== null) {
          e.preventDefault();
          select(next, { focusTable: true });
        }
      }
    });
    body.append(tr);
  }
  const thead = el("thead");
  thead.append(head);
  table.replaceChildren(thead, body);
  $("empty").hidden = rows.length > 0;
  if ($("tableWrap")) $("tableWrap").hidden = rows.length === 0;
}

function drawAssumptions() {
  const a = state.report.assumptions, box = $("assumptions");
  const cal = state.report.calibration;
  box.replaceChildren(el("h2", {}, "Assumptions and evidence"));
  box.append(el("p", {}, `Cycles come from a cycle-stepped Python simulator with a memory bus of ${state.report.bytes_per_cycle} B/cycle. Area is a linear estimate in arbitrary units; energy uses uncalibrated per-operation constants. ${a.evidence}.`));
  const consts = Object.entries(a).filter(([k]) => k !== "evidence").map(([k, v]) => `${k} = ${v}`).join(", ");
  box.append(el("p", {}, consts));
  box.append(el("p", {}, "All results come from simulation or analytical models. Hardware measurements are unavailable."));
  const baselineText = cal.baseline_coarse
    ? ` Coarse v1 baseline held-out max error: ${pct(cal.baseline_coarse.held_out_max_error)} (${cal.baseline_coarse.gate}).`
    : "";
  box.append(el("p", {}, `The workload is synthetic and dense-only. Model-driven front coverage: ${state.report.model_driven.status === "ran" ? pct(state.report.model_driven.coverage_of_exhaustive_front) : "not computed because the gate refused"}.${baselineText}`));
}

function select(i, options = null) {
  state.selected = i;
  drawScatter();
  drawRoofline();
  drawCalibration();
  drawDetail();
  drawTable();
  focusSelectedTarget(i, options);
  if (!options || options.sync !== false) syncHash();
  announce(`Selected ${name(state.report.points[i])}.`);
}

function observeCharts() {
  if (typeof ResizeObserver === "undefined") return;
  const charts = [["scatter", drawScatter], ["roofline", drawRoofline], ["calibration", drawCalibration]];
  for (const [id, draw] of charts) {
    const host = $(id);
    let width = host.clientWidth;
    new ResizeObserver(() => {
      if (width === host.clientWidth) return;
      width = host.clientWidth;
      const focused = document.activeElement?.getAttribute("data-chart") === id;
      draw();
      if (focused) focusSelectedTarget(state.selected, { focusChart: id });
    }).observe(host);
  }
}

function init() {
  const rawUrl = (typeof window !== "undefined" && window.location)
    ? (window.location.hash || window.location.search || "")
    : "";
  const preUrl = parseHashState(rawUrl, null);
  applyTheme(preUrl.theme || readStoredTheme(), false);
  const themeBtn = $("themeToggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark", true);
      syncHash();
      announce(`Switched to ${state.theme} theme.`);
    });
  }
  state.report = load();
  if (!state.report) return;
  for (const id of ["xaxis", "yaxis"]) {
    const sel = $(id);
    sel.replaceChildren();
    for (const [k, v] of Object.entries(AXES)) sel.append(el("option", { value: k }, v.label));
    sel.addEventListener("change", () => {
      state[id === "xaxis" ? "x" : "y"] = sel.value;
      drawScatter();
      syncHash();
    });
  }
  const configs = $("configSelect");
  if (configs) {
    configs.replaceChildren(...state.report.points.map((p, i) => el("option", { value: i }, name(p))));
    configs.addEventListener("change", () => select(Number(configs.value)));
  }
  if ($("calImproved")) {
    $("calImproved").addEventListener("click", () => {
      state.calVariant = "improved";
      drawCalibration();
      syncHash();
    });
  }
  if ($("calCoarse")) {
    $("calCoarse").addEventListener("click", () => {
      state.calVariant = "coarse";
      drawCalibration();
      syncHash();
    });
  }
  if ($("sensGroup")) {
    $("sensGroup").addEventListener("change", (e) => {
      state.sensGroup = SENS_KEYS.includes(e.target.value) ? e.target.value : "by_residency";
      drawCalibration();
      syncHash();
    });
  }
  $("frontOnly").addEventListener("change", (e) => {
    state.frontOnly = e.target.checked;
    drawTable();
    syncHash();
  });
  $("filter").addEventListener("input", (e) => {
    state.filter = e.target.value;
    drawTable();
    syncHash();
  });
  if ($("clearFilters")) $("clearFilters").addEventListener("click", resetFilters);
  if ($("resetEmpty")) $("resetEmpty").addEventListener("click", resetFilters);
  state.selected = state.report.points.reduce((a, p, i, arr) => (p.cycles < arr[a].cycles ? i : a), 0);
  applyUrlState(rawUrl, state.report.points);
  syncControlsFromState();
  $("app").hidden = false;
  drawKpis();
  drawAssumptions();
  select(state.selected, { sync: false });
  if (typeof window !== "undefined" && window.addEventListener) {
    window.addEventListener("hashchange", () => {
      if (!state.report) return;
      applyUrlState(window.location.hash, state.report.points);
      syncControlsFromState();
      select(state.selected, { sync: false });
    });
  }
  $("state").hidden = true;
  observeCharts();
}

if (typeof globalThis !== "undefined") {
  globalThis.__chipforge = {
    AXES,
    COLUMNS,
    SENS_KEYS,
    DEFAULTS,
    state,
    fmt,
    pct,
    signed,
    name,
    configId,
    scale,
    niceTicks,
    logTicks,
    visibleRows,
    nextIndexFromKey,
    serializeHashState,
    parseHashState,
    syncHash,
    activeCalibration,
    applyTheme,
    resetFilters,
    select,
    load,
    init,
  };
}

init();
