# ChipForge v3 design notes (silicon instrument)

## Direction and palette

ChipForge uses a blueprint-graphite dark theme by default and a warm engineering-paper light alternate, honoring `prefers-color-scheme` unless overridden by URL hash or local storage.

- Semantic tokens in `src/chipforge/web/style.css` define `--canvas`, `--surface`, `--surface-raised`, `--surface-inset`, `--border`, `--border-strong`, `--text`, `--text-secondary`, `--text-muted`, `--brand`, `--accent`, `--sim`, `--est`, `--mod`, `--success`, `--warning`, `--danger`, and `--focus-ring`, with sRGB hex fallbacks and `@supports (color: oklch(0% 0 0))` OKLCH refinements.
- Copper (`#d8a266` dark / `#9a4d21` light) highlights the exhaustive Pareto front and estimated quantities; blue (`#93aeff` dark / `#3157b7` light) marks simulated quantities and focus rings; violet marks modeled quantities.
- A static dot-lattice backdrop is limited to the conceptual PE array diagram and never placed behind dense tables or plots.

## Functionality matrix

| Capability | Classification | Notes |
| --- | --- | --- |
| Design-space scatter plot with selectable axes and Pareto front | Existing (redesigned) | 48 simulated configs, keyboard arrow/Home/End/Enter navigation |
| Linked configuration inspector and `#configSelect` picker | Presentation + state sync | Keeps scatter, roofline, calibration, table and URL hash synchronized |
| Conceptual output-stationary PE array diagram | Presentation-only | Drawn from selected `rows x cols` and `scratch_bytes`; explicitly labeled conceptual and not RTL; optional user-triggered diagonal wavefront paused by default and omitted under `prefers-reduced-motion: reduce` |
| Sortable/filterable configuration table | Existing (redesigned) | Full-cell `.sort-button` controls, Pareto-only toggle, empty-state reset |
| Roofline and calibration diagnostics (Improved vs Coarse v1) | Existing (redesigned) | Preserves 10% calibration gate; refuses ranking when held-out error exceeds threshold |
| C runtime, SystemVerilog RTL, cocotb/Verilator/Yosys | Explicitly future | Not exposed as actionable controls; limitations kept visible |

## States and accessibility

- Loading, empty filter (`#empty` with focus-returning reset), refused calibration gate, and invalid-report error (`role="alert"` with direct `report.json` link) are explicitly rendered.
- Verified in headless Chrome via Playwright at 1440px and 375px in dark and light themes, plus Coarse v1 refused, empty filter, and `prefers-reduced-motion: reduce` states: 0 console errors, 0 horizontal or SVG overflows, and 0 axe-core WCAG 2.2 AA / best-practice violations.
