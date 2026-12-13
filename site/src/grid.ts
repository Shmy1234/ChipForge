import data from "../data/runs/grid.json";
export const grid = data;
export type Run = (typeof grid)[number];
export const title = (r: Run) =>
  r.rows + " × " + r.cols + " / " + r.bytes + " B";
export const choose = (rows: number, cols: number, bytes: number, set = grid) =>
  set.find((r) => r.rows === rows && r.cols === cols && r.bytes === bytes);
export const alternative = (r: Run) =>
  grid
    .filter((p) => p.id !== r.id && p.on_front)
    .sort((a, b) =>
      r.cycles > Math.min(...grid.map((p) => p.cycles))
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
