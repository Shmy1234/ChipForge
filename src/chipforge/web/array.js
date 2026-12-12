"use strict";

let disposeArray = () => {};

function buildArrayDiagram(p, tile) {
  const cell = Math.min(12, 118 / Math.max(p.rows, p.cols));
  const width = p.cols * cell, height = p.rows * cell;
  const x = (320 - width) / 2, y = 46 + (122 - height) / 2;
  const mid = y + height / 2;
  const svg = svgEl("svg", {
    viewBox: "0 0 320 176",
    role: "img",
    "aria-label": `Conceptual output-stationary array for ${p.rows} rows by ${p.cols} columns with a ${fmt(p.scratch_bytes)} byte scratchpad. Not RTL. Activations enter from the left, weights enter from above, and tile outputs leave to the right.`,
  });
  const defs = svgEl("defs");
  for (const [id, cls] of [["flow-arrow", "flow"], ["flow-arrow-w", "flow-w"]]) {
    const marker = svgEl("marker", { id, markerWidth: 7, markerHeight: 7, refX: 6, refY: 3, orient: "auto" });
    marker.append(svgEl("path", { d: "M1 1 L6 3 L1 5", class: cls }));
    defs.append(marker);
  }
  const output = svgEl("line", { x1: x + width + 6, x2: 316, y1: mid, y2: mid, class: "flow output-path", "marker-end": "url(#flow-arrow)" });
  svg.append(
    defs,
    svgEl("rect", { x: 88, y: 4, width: 144, height: 22, rx: 4, class: "sram-box" }),
    svgEl("text", { x: 160, y: 18, "text-anchor": "middle", class: "sram-label" }, `Scratchpad ${fmt(p.scratch_bytes)} B`),
    svgEl("text", { x: 169, y: 40 }, "Weights"),
    svgEl("text", { x: 4, y: mid - 9 }, "Activations"),
    svgEl("text", { x: 316, y: mid - 9, "text-anchor": "end" }, "Outputs"),
    svgEl("rect", { x: x - 4, y: y - 4, width: width + 8, height: height + 8, rx: 3, class: "pe-frame" }),
    svgEl("line", { x1: 160, x2: 160, y1: 26, y2: y - 6, class: "flow-w", "marker-end": "url(#flow-arrow-w)" }),
    svgEl("line", { x1: 4, x2: x - 6, y1: mid, y2: mid, class: "flow", "marker-end": "url(#flow-arrow)" }),
    output,
  );
  const diagonals = appendTileCells(svg, p, tile, { x, y, cell });
  return { svg, diagonals, output };
}

function appendTileCells(svg, config, tile, { x, y, cell }) {
  const { rows: tileRows, cols: tileCols } = tile;
  const { rows, cols } = config;
  const diagonals = Array.from({ length: tileRows + tileCols - 1 }, () => svgEl("g"));
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      const active = row < tileRows && col < tileCols;
      const rect = svgEl("rect", {
        x: x + col * cell,
        y: y + row * cell,
        width: cell * 0.76,
        height: cell * 0.76,
        rx: Math.max(1, cell / 7),
        class: active ? "cell" : "cell unused",
      });
      (active ? diagonals[row + col] : svg).append(rect);
    }
  }
  svg.append(...diagonals);
  return diagonals;
}

function connectArrayPlayback(diagram, { phase, explanation }, { play, step, reset }) {
  const { svg, diagonals, output } = diagram;
  const motion = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const end = diagonals.length + 1;
  let frame = 0;
  let timer = null;
  let visible = false;

  function paint(next) {
    frame = next;
    for (const [index, diagonal] of diagonals.entries()) {
      diagonal.classList.toggle("wave", index === frame - 1);
      diagonal.classList.toggle("accumulated", index < frame - 1);
    }
    output.classList.toggle("complete", frame === end);
    if (frame === 0) {
      phase.textContent = "Inputs ready";
      explanation.textContent = "Activations enter from the left and weights enter from above.";
    } else if (frame === end) {
      phase.textContent = "Tile complete";
      explanation.textContent = "Outputs leave the array. The same cells can work on the next tile.";
    } else {
      phase.textContent = `Accumulate ${frame} of ${diagonals.length}`;
      explanation.textContent = "Operands move across the array. Each cell keeps its own running sum.";
    }
    step.setAttribute("aria-disabled", String(frame === end));
  }

  function pause() {
    if (timer !== null) clearTimeout(timer);
    timer = null;
    play.textContent = frame === end ? "Replay flow" : "Play flow";
  }

  function tick() {
    if (!visible || document.hidden || motion?.matches) {
      pause();
      return;
    }
    paint(frame + 1);
    if (frame === end) {
      pause();
      announce(`${phase.textContent}. ${explanation.textContent}`);
    } else {
      timer = setTimeout(tick, 210);
    }
  }

  play.addEventListener("click", () => {
    if (timer !== null) {
      pause();
      return;
    }
    if (play.hidden || document.hidden || motion?.matches) return;
    if (!visible) svg.scrollIntoView({ block: "nearest" });
    if (frame === end) paint(0);
    play.textContent = "Pause flow";
    timer = setTimeout(tick, 210);
  });
  step.addEventListener("click", () => {
    if (frame === end) return;
    paint(frame + 1);
    pause();
    announce(`${phase.textContent}. ${explanation.textContent}`);
  });
  reset.addEventListener("click", () => {
    paint(0);
    pause();
    announce(`${phase.textContent}. ${explanation.textContent}`);
  });

  paint(0);
  return watchArrayPlayback({ svg, motion, play, step }, pause, (inView) => { visible = inView; });
}

function watchArrayPlayback({ svg, motion, play, step }, pause, setVisible) {
  const observer = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(([entry]) => {
    setVisible(entry.isIntersecting);
    if (!entry.isIntersecting) pause();
  });
  const syncPreference = () => {
    play.hidden = !observer || Boolean(motion?.matches);
    if (play.hidden) {
      pause();
      if (document.activeElement === play) step.focus();
    }
  };
  const pauseOnHide = () => { if (document.hidden) pause(); };
  observer?.observe(svg);
  motion?.addEventListener?.("change", syncPreference);
  document.addEventListener?.("visibilitychange", pauseOnHide);
  window.addEventListener?.("pagehide", pause);
  syncPreference();

  return () => {
    pause();
    observer?.disconnect();
    motion?.removeEventListener?.("change", syncPreference);
    document.removeEventListener?.("visibilitychange", pauseOnHide);
    window.removeEventListener?.("pagehide", pause);
  };
}

function drawArray(p, workload) {
  disposeArray();
  const [, outputs] = workload.dims;
  const tileRows = Math.min(p.rows, workload.batch);
  const tileCols = Math.min(p.cols, outputs);
  const diagram = buildArrayDiagram(p, { rows: tileRows, cols: tileCols });
  const head = el("div", { class: "array-head" });
  head.append(
    el("span", { class: "array-title" }, `${p.rows}x${p.cols} | ${p.rows * p.cols} PEs`),
    el("span", { class: "array-tag" }, "Conceptual / Not RTL"),
  );
  const caption = el("figcaption");
  caption.append(
    el("strong", {}, "Conceptual output-stationary dataflow (not RTL)."),
    el("span", {}, `First layer output: ${tileRows} x ${tileCols} tile of ${workload.batch} x ${outputs}.`),
  );
  const play = el("button", { type: "button", class: "btn array-play" }, "Play flow");
  const step = el("button", { type: "button", class: "btn array-step" }, "Step flow");
  const reset = el("button", { type: "button", class: "btn array-reset" }, "Reset flow");
  const controls = el("div", { class: "array-controls", role: "group", "aria-label": "Conceptual flow controls" });
  controls.append(play, step, reset);
  const phase = el("strong", { class: "array-phase" });
  const explanation = el("span");
  const description = el("p", { class: "array-description" });
  description.append(phase, explanation);
  const figure = el("figure", { class: "array-figure" });
  figure.append(head, diagram.svg, caption, controls, description);
  disposeArray = connectArrayPlayback(diagram, { phase, explanation }, { play, step, reset });
  return figure;
}
