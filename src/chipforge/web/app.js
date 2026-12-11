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
const THEME_KEY = "chipforge-theme";
const state = {
  report: null,
  selected: 0,
  sort: ["cycles", 1],
  frontOnly: false,
  filter: "",
  x: "area_au",
  y: "cycles",
  calVariant: "improved",
  sensGroup: "by_residency",
  theme: "dark",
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
  s.textContent = message;
  s.className = "state error";
  s.hidden = false;
  $("app").hidden = true;
}

function readStoredTheme() {
  try {
    const saved = window.localStorage ? window.localStorage.getItem(THEME_KEY) : null;
    if (saved === "light" || saved === "dark") return saved;
  } catch (e) {
    return null;
  }
  if (window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches) return "light";
  return "dark";
}

function applyTheme(theme, persist = true) {
  state.theme = theme === "light" ? "light" : "dark";
  document.documentElement.dataset.theme = state.theme;
  const btn = $("themeToggle");
  if (btn) {
    btn.textContent = state.theme === "dark" ? "Light theme" : "Dark theme";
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

function load() {
  try {
    const report = JSON.parse($("report").textContent);
    if (!report || !Array.isArray(report.points) || report.points.length === 0) {
      throw new Error("The report contains no configurations.");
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

function frame(host, w, h, m, xs, ys, xlabel, ylabel, xticks, yticks) {
  host.replaceChildren();
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, role: "img", "aria-label": `${ylabel} against ${xlabel}` });
  for (const t of xticks) {
    const x = xs(t);
    svg.append(svgEl("line", { x1: x, x2: x, y1: m.t, y2: h - m.b, class: "grid-line" }));
    svg.append(svgEl("text", { x, y: h - m.b + 16, "text-anchor": "middle" }, fmt(t, t < 10 && t % 1 ? 1 : 0)));
  }
  for (const t of yticks) {
    const y = ys(t);
    svg.append(svgEl("line", { x1: m.l, x2: w - m.r, y1: y, y2: y, class: "grid-line" }));
    svg.append(svgEl("text", { x: m.l - 6, y: y + 4, "text-anchor": "end" }, fmt(t, t < 10 && t % 1 ? 1 : 0)));
  }
  svg.append(svgEl("line", { x1: m.l, x2: w - m.r, y1: h - m.b, y2: h - m.b, class: "axis" }));
  svg.append(svgEl("line", { x1: m.l, x2: m.l, y1: m.t, y2: h - m.b, class: "axis" }));
  svg.append(svgEl("text", { x: (m.l + w - m.r) / 2, y: h - 6, "text-anchor": "middle" }, xlabel));
  svg.append(svgEl("text", { x: 14, y: (m.t + h - m.b) / 2, "text-anchor": "middle", transform: `rotate(-90 14 ${(m.t + h - m.b) / 2})` }, ylabel));
  host.append(svg);
  return svg;
}

const tip = el("div", { class: "tip", hidden: "" });
if (document.body) document.body.append(tip);
function showTip(event, text) {
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left = `${Math.min(event.clientX + 12, window.innerWidth - 240)}px`;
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

function dot(svg, p, i, cx, cy, r, cls, chartId, navOrder) {
  const d = svgEl("circle", {
    cx,
    cy,
    r,
    class: `dot ${cls}${i === state.selected ? " sel" : ""}`,
    tabindex: "0",
    role: "button",
    "data-idx": i,
    "data-chart": chartId,
    "aria-label": `${name(p)}, ${fmt(p.cycles)} cycles, ${p.on_front ? "Pareto front" : "dominated"}`,
  });
  d.addEventListener("click", () => select(i));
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
  d.addEventListener("mousemove", (e) => showTip(e, `${name(p)}: ${fmt(p.cycles)} cyc`));
  d.addEventListener("mouseleave", hideTip);
  svg.append(d);
}

const radius = (p, all) => 4 + (2 * Math.log2(p.scratch_bytes / Math.min(...all.map((q) => q.scratch_bytes))));

function drawScatter() {
  const pts = state.report.points, ax = AXES[state.x], ay = AXES[state.y];
  const w = 640, h = 380, m = { l: 64, r: 16, t: 12, b: 40 };
  const ext = (k) => [Math.min(...pts.map((p) => p[k])), Math.max(...pts.map((p) => p[k]))];
  const pad = (e) => [Math.max(0, e[0] - (e[1] - e[0]) * 0.05), e[1] + (e[1] - e[0]) * 0.05];
  const [x0, x1] = pad(ext(state.x)), [y0, y1] = pad(ext(state.y));
  const xs = scale([x0, x1], [m.l, w - m.r]), ys = scale([y0, y1], [h - m.b, m.t]);
  const svg = frame($("scatter"), w, h, m, xs, ys, `${ax.label} (${ax.unit}, ${ax.evidence})`, `${ay.label} (${ay.unit}, ${ay.evidence})`, niceTicks(x0, x1), niceTicks(y0, y1));
  const navOrder = pts.map((p, i) => i).sort((a, b) => (pts[a][state.x] - pts[b][state.x]) || (pts[a][state.y] - pts[b][state.y]));
  const drawOrder = pts.map((p, i) => i).sort((a, b) => pts[a].on_front - pts[b].on_front);
  for (const i of drawOrder) {
    dot(svg, pts[i], i, xs(pts[i][state.x]), ys(pts[i][state.y]), radius(pts[i], pts), pts[i].on_front ? "front" : "rest", "scatter", navOrder);
  }
}

function drawRoofline() {
  const { points: pts, bytes_per_cycle: bw } = state.report;
  const w = 560, h = 340, m = { l: 56, r: 16, t: 12, b: 40 };
  const xmin = Math.min(...pts.map((p) => p.intensity_macs_per_byte)) / 1.5;
  const xmax = Math.max(...pts.map((p) => p.intensity_macs_per_byte)) * 1.5;
  const peaks = [...new Set(pts.map((p) => p.peak_macs_per_cycle))].sort((a, b) => a - b);
  const ymin = Math.min(...pts.map((p) => p.macs_per_cycle)) / 1.5, ymax = peaks[peaks.length - 1] * 1.3;
  const xs = scale([xmin, xmax], [m.l, w - m.r], true), ys = scale([ymin, ymax], [h - m.b, m.t], true);
  const svg = frame($("roofline"), w, h, m, xs, ys, "Arithmetic intensity (MACs / DRAM byte, modeled)", "MACs per cycle (simulated)", logTicks(xmin, xmax), logTicks(ymin, ymax));
  const clipY = (v) => Math.max(m.t, Math.min(h - m.b, v));
  for (const peak of peaks) {
    svg.append(svgEl("line", { x1: xs(Math.max(xmin, peak / bw)), x2: w - m.r, y1: ys(peak), y2: ys(peak), stroke: "var(--dim)", "stroke-dasharray": "4 4" }));
    svg.append(svgEl("text", { x: w - m.r - 2, y: ys(peak) - 3, "text-anchor": "end" }, `${peak} PEs`));
  }
  svg.append(svgEl("line", { x1: xs(xmin), y1: clipY(ys(bw * xmin)), x2: xs(peaks[peaks.length - 1] / bw), y2: ys(peaks[peaks.length - 1]), stroke: "var(--mod)", "stroke-width": 2 }));
  const navOrder = pts.map((p, i) => i).sort((a, b) => (pts[a].intensity_macs_per_byte - pts[b].intensity_macs_per_byte) || (pts[a].macs_per_cycle - pts[b].macs_per_cycle));
  pts.forEach((p, i) => dot(svg, p, i, xs(p.intensity_macs_per_byte), ys(p.macs_per_cycle), 4, p.on_front ? "front" : "rest", "roofline", navOrder));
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
  const table = el("table");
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
  const pts = state.report.points;
  const c = activeCalibration();
  const useCoarse = state.calVariant === "coarse" && Boolean(state.report.calibration.baseline_coarse);
  syncCalButtons();
  const gate = $("gate");
  gate.replaceChildren();
  const refused = c.gate === "refused";
  const prefix = useCoarse ? "Coarse v1 baseline" : "Partial-tile residency model";
  const text = refused
    ? `${prefix} refused: held-out maximum error ${pct(c.held_out_max_error)} exceeds the ${pct(c.limit)} limit (mean ${pct(c.held_out_mean_error)}, ${c.held_out_count} held-out, ${c.train_count} training). Exhaustive simulation is the reference.`
    : `${prefix} passed: held-out maximum error ${pct(c.held_out_max_error)} within the ${pct(c.limit)} limit (${c.held_out_count} held-out, ${c.train_count} training). Model-driven front coverage: ${state.report.model_driven.status === "ran" ? pct(state.report.model_driven.coverage_of_exhaustive_front) : "n/a"}.`;
  gate.append(el("div", { class: `gate ${refused ? "refused" : "pass"}`, role: "status" }, text));
  drawCalibrationStats(c);
  const predKey = useCoarse ? "coarse_predicted_cycles" : "predicted_cycles";
  const w = 560, h = 290, m = { l: 64, r: 16, t: 12, b: 40 };
  const all = pts.flatMap((p) => [p.cycles, Math.max(1, p[predKey])]);
  const lo = Math.max(1, Math.min(...all) / 1.2), hi = Math.max(...all) * 1.2;
  const xs = scale([lo, hi], [m.l, w - m.r], true), ys = scale([lo, hi], [h - m.b, m.t], true);
  const svg = frame($("calibration"), w, h, m, xs, ys, "Simulated cycles", useCoarse ? "Coarse predicted cycles (modeled)" : "Predicted cycles (modeled)", logTicks(lo, hi), logTicks(lo, hi));
  svg.append(svgEl("line", { x1: xs(lo), y1: ys(lo), x2: xs(hi), y2: ys(hi), stroke: "var(--dim)", "stroke-dasharray": "4 4" }));
  const navOrder = pts.map((p, i) => i).sort((a, b) => (pts[a].cycles - pts[b].cycles) || (pts[a][predKey] - pts[b][predKey]));
  pts.forEach((p, i) => dot(svg, p, i, xs(p.cycles), ys(Math.max(lo, p[predKey])), 4, p.in_training ? "train" : "held", "calibration", navOrder));
  const key = el("p", { class: "hint" });
  key.append(el("span", { style: "color:var(--sim)" }, "Blue: training. "), el("span", { style: "color:var(--warn)" }, "Amber: held out."));
  $("calibration").append(key);
  drawSensitivity(c);
}

function drawKpis() {
  const r = state.report, pts = r.points;
  const best = pts.reduce((a, b) => (b.throughput_per_kcycle > a.throughput_per_kcycle ? b : a));
  const small = pts.reduce((a, b) => (b.area_au < a.area_au ? b : a));
  const cal = r.calibration;
  const gateDetail = cal.gate === "pass" && r.model_driven.status === "ran"
    ? `held-out max ${pct(cal.held_out_max_error)} vs ${pct(cal.limit)} limit; ${pct(r.model_driven.coverage_of_exhaustive_front)} front coverage`
    : `held-out max error ${pct(cal.held_out_max_error)} vs ${pct(cal.limit)} limit`;
  const tiles = [
    ["Configurations simulated", fmt(r.budget.simulator_runs), `${r.workload.dims.join(" > ")} MLP, batch ${r.workload.batch}, seed ${r.seed}`, "simulated", ""],
    ["On the Pareto front", fmt(pts.filter((p) => p.on_front).length), "cycles, area and energy, all minimized", "simulated", "ok"],
    ["Peak throughput", fmt(best.throughput_per_kcycle, 1), `inferences / 1k cycles at ${name(best)}`, "simulated", ""],
    ["Smallest area", fmt(small.area_au), `a.u. at ${name(small)}`, "estimated", ""],
    ["Calibration gate", cal.gate === "pass" ? "Pass" : "Refused", gateDetail, "modeled", cal.gate === "pass" ? "ok" : "warn"],
  ];
  $("kpis").replaceChildren(...tiles.map(([label, value, detail, ev, tone]) => {
    const k = el("div", { class: `kpi ${tone}` });
    const head = el("div", { class: "label" });
    head.append(el("span", {}, label), el("span", { class: `badge ${ev}` }, ev));
    k.append(head, el("div", { class: "value" }, value), el("div", { class: "detail" }, detail));
    return k;
  }));
}

function drawDetail() {
  const p = state.report.points[state.selected], box = $("detail");
  box.replaceChildren(el("h2", {}, `Selected: ${name(p)}`));
  const rows = [
    ["Pareto front", p.on_front ? "yes" : "no"],
    ["Model-driven front", p.on_model_front ? "yes" : "no"],
    ["Cycles (simulated)", fmt(p.cycles)],
    ["compute / load", `${fmt(p.compute_cycles)} / ${fmt(p.load_cycles)}`],
    ["Throughput (simulated)", `${fmt(p.throughput_per_kcycle, 1)} inf / 1k cyc`],
    ["Predicted cycles (modeled)", fmt(p.predicted_cycles, 1)],
    ["Residual / rel. error", `${signed(p.cycle_residual ?? (p.predicted_cycles - p.cycles), 1)} cyc (${pct(p.cycle_relative_error ?? Math.abs(p.predicted_cycles - p.cycles) / p.cycles)})`],
    ["Area (estimated)", `${fmt(p.area_au)} a.u.`],
    ["Energy (modeled)", `${fmt(p.energy_pj)} pJ`],
    ["MACs / cycle", `${fmt(p.macs_per_cycle, 2)} of ${p.peak_macs_per_cycle}`],
    ["DRAM / SRAM bytes", `${fmt(p.dram_bytes)} / ${fmt(p.sram_bytes)}`],
    ["Weight residency", p.residency_regime || "unknown"],
    ["Role in calibration", p.in_training ? "training" : "held out"],
  ];
  const dl = el("dl");
  for (const [k, v] of rows) dl.append(el("dt", {}, k), el("dd", {}, v));
  box.append(dl);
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
  announce("Filters cleared.");
}

function drawTable() {
  const table = $("table"), rows = visibleRows();
  syncFilterReset();
  const head = el("tr");
  for (const [key, label, ev] of COLUMNS) {
    const th = el("th", { scope: "col", tabindex: "0" });
    th.append(label);
    if (ev) th.append(el("br"), el("span", { class: "unit" }, ev));
    if (state.sort[0] === key) th.setAttribute("aria-sort", state.sort[1] > 0 ? "ascending" : "descending");
    const act = () => {
      state.sort = [key, state.sort[0] === key ? -state.sort[1] : 1];
      drawTable();
      announce(`Sorted by ${label} ${state.sort[1] > 0 ? "ascending" : "descending"}.`);
    };
    th.addEventListener("click", act);
    th.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        act();
      }
    });
    head.append(th);
  }
  const body = el("tbody");
  const navOrder = rows.map(([, idx]) => idx);
  for (const [p, i] of rows) {
    const tr = el("tr", {
      class: `${p.on_front ? "front" : ""}${i === state.selected ? " sel" : ""}`,
      tabindex: "0",
      "data-idx": i,
      "aria-selected": i === state.selected ? "true" : "false",
    });
    const cells = [name(p), fmt(p.cycles), fmt(p.throughput_per_kcycle, 1), fmt(p.area_au), fmt(p.energy_pj), fmt(p.predicted_cycles), fmt(p.macs_per_cycle, 2), fmt(p.dram_bytes)];
    cells.forEach((c) => tr.append(el("td", {}, c)));
    tr.addEventListener("click", () => select(i));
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
}

function drawAssumptions() {
  const a = state.report.assumptions, box = $("assumptions");
  const cal = state.report.calibration;
  box.replaceChildren(el("h2", {}, "Assumptions and evidence"));
  box.append(el("p", {}, `Cycles come from a cycle-stepped Python simulator with a ${state.report.bytes_per_cycle} byte per cycle memory interface. Area is a linear estimate in arbitrary units; energy uses uncalibrated per-operation constants. ${a.evidence}.`));
  const consts = Object.entries(a).filter(([k]) => k !== "evidence").map(([k, v]) => `${k} = ${v}`).join(", ");
  box.append(el("p", {}, consts));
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
  announce(`Selected ${name(state.report.points[i])}.`);
}

function init() {
  applyTheme(readStoredTheme(), false);
  const themeBtn = $("themeToggle");
  if (themeBtn) {
    themeBtn.addEventListener("click", () => {
      applyTheme(state.theme === "dark" ? "light" : "dark", true);
      announce(`Switched to ${state.theme} theme.`);
    });
  }
  state.report = load();
  if (!state.report) return;
  for (const id of ["xaxis", "yaxis"]) {
    const sel = $(id);
    sel.replaceChildren();
    for (const [k, v] of Object.entries(AXES)) sel.append(el("option", { value: k }, v.label));
    sel.value = id === "xaxis" ? state.x : state.y;
    sel.addEventListener("change", () => {
      state[id === "xaxis" ? "x" : "y"] = sel.value;
      drawScatter();
    });
  }
  if ($("calImproved")) {
    $("calImproved").addEventListener("click", () => {
      state.calVariant = "improved";
      drawCalibration();
    });
  }
  if ($("calCoarse")) {
    $("calCoarse").addEventListener("click", () => {
      state.calVariant = "coarse";
      drawCalibration();
    });
  }
  if ($("sensGroup")) {
    $("sensGroup").value = state.sensGroup;
    $("sensGroup").addEventListener("change", (e) => {
      state.sensGroup = SENS_KEYS.includes(e.target.value) ? e.target.value : "by_residency";
      drawCalibration();
    });
  }
  $("frontOnly").addEventListener("change", (e) => {
    state.frontOnly = e.target.checked;
    drawTable();
  });
  $("filter").addEventListener("input", (e) => {
    state.filter = e.target.value;
    drawTable();
  });
  if ($("clearFilters")) $("clearFilters").addEventListener("click", resetFilters);
  if ($("resetEmpty")) $("resetEmpty").addEventListener("click", resetFilters);
  state.selected = state.report.points.reduce((a, p, i, arr) => (p.cycles < arr[a].cycles ? i : a), 0);
  drawKpis();
  drawAssumptions();
  select(state.selected);
  $("state").hidden = true;
  $("app").hidden = false;
}

if (typeof globalThis !== "undefined") {
  globalThis.__chipforge = {
    AXES,
    COLUMNS,
    SENS_KEYS,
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
    activeCalibration,
    applyTheme,
    resetFilters,
    select,
    load,
    init,
  };
}

init();
