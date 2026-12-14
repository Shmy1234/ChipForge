import data from "../data/runs/grid.json";
export const grid = data;
export type Run = (typeof grid)[number];
export const workloads = [...new Set(grid.map((r) => r.workload))];
export const title = (r: Run) =>
  r.rows +
  " × " +
  r.cols +
  " / " +
  r.bytes +
  " B" +
  (r.workload === workloads[0] ? "" : " · " + r.workload);
export const choose = (
  s: Pick<Run, "rows" | "cols" | "bytes" | "workload">,
  set = grid,
) =>
  set.find(
    (r) =>
      r.rows === s.rows &&
      r.cols === s.cols &&
      r.bytes === s.bytes &&
      (set !== grid || r.workload === s.workload),
  );
export const alternative = (r: Run) =>
  grid
    .filter((p) => p.id !== r.id && p.on_front && p.workload === r.workload)
    .sort((a, b) =>
      r.cycles >
      Math.min(
        ...grid.filter((p) => p.workload === r.workload).map((p) => p.cycles),
      )
        ? a.cycles - b.cycles
        : a.energy_pj - b.energy_pj,
    )[0];
export const examples = ["8x16-128", "2x2-128", "4x16-512"].map((id) =>
  grid.find((r) => r.id === id)!,
);
export type Item = {
  id: string;
  name: string;
  parent: string | null;
  star: boolean;
  run: Run | null;
  updated: string;
};
export const guest = "guest@demo.invalid";
const by = (w: string) => grid.filter((r) => r.workload === w);
const speedup = (w: string) =>
  Math.max(...by(w).map((r) => r.cycles)) /
  Math.min(...by(w).map((r) => r.cycles));
export const headline = [
  [
    String(grid.length),
    "simulated runs across " + workloads.length + " workloads",
  ],
  [
    Math.max(...workloads.map(speedup)).toFixed(1) + "×",
    "fewer cycles from the smallest to the fastest array",
  ],
  [
    Math.max(...grid.map((r) => r.error))
      ? (Math.max(...grid.map((r) => r.error)) * 100).toFixed(1) + "%"
      : "Exact",
    "held-out cycle fit: the model shares the simulator's compute and load terms; the coarse baseline is off by " +
      Math.round(Math.min(...grid.map((r) => r.coarse)) * 100) +
      "–" +
      Math.round(Math.max(...grid.map((r) => r.coarse)) * 100) +
      "%",
  ],
  [
    String(grid.filter((r) => r.on_front).length),
    "designs on their workload's Pareto front of cycles, area and energy",
  ],
];
