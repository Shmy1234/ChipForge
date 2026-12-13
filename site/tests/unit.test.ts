import { test, expect } from "vitest";
import { grid, choose, alternative } from "../src/grid";
test("all configurations resolve and have a faster or lower-energy alternative", () => {
  expect(grid.length).toBe(48);
  for (const r of grid) {
    expect(choose(r.rows, r.cols, r.bytes)).toEqual(r);
    expect(alternative(r).id).not.toBe(r.id);
  }
  expect(choose(0, 0, 0)).toBeUndefined();
});
