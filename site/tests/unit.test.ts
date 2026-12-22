import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Workbench } from "../src/components/ui/workbench";
import { test, expect, vi } from "vitest";
import { grid, choose, alternative } from "../src/grid";
import {
  mountTurnstile,
  type TurnstileApi,
} from "../src/components/ui/challenge";
test("all configurations resolve and have a faster or lower-energy alternative", () => {
  expect(grid.length).toBe(192);
  expect(new Set(grid.map((r) => r.id)).size).toBe(grid.length);
  for (const r of grid) {
    expect(choose(r)).toEqual(r);
    expect(alternative(r).id).not.toBe(r.id);
    expect(alternative(r).workload).toBe(r.workload);
  }
  expect(
    choose({ rows: 0, cols: 0, bytes: 0, workload: "mlp-s" }),
  ).toBeUndefined();
});
test("turnstile lifecycle mounts explicitly, resets after submission and removes on unmount", () => {
  const tokens: string[] = [];
  let callbacks: Parameters<TurnstileApi["render"]>[1] | undefined;
  const api: TurnstileApi = {
    render: vi.fn((_el, opts) => {
      callbacks = opts;
      return "widget-1";
    }),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  const handle = mountTurnstile(api, {} as HTMLElement, "site-key", (t) =>
    tokens.push(t),
  );
  expect(api.render).toHaveBeenCalledTimes(1);
  expect(callbacks?.sitekey).toBe("site-key");
  callbacks?.callback("tok-1");
  expect(tokens.at(-1)).toBe("tok-1");
  handle.reset();
  expect(tokens.at(-1)).toBe("");
  expect(api.reset).toHaveBeenCalledWith("widget-1");
  callbacks?.callback("tok-2");
  callbacks?.["expired-callback"]();
  expect(tokens.at(-1)).toBe("");
  handle.remove();
  expect(api.remove).toHaveBeenCalledWith("widget-1");
});

test("a missing live design keeps the selectors without offering stale evidence or actions", () => {
  const action = vi.fn(() => "Save");
  const html = renderToStaticMarkup(
    createElement(Workbench, {
      initial: grid[0],
      live: [grid[1]],
      action,
    }),
  );
  expect(html).toContain("unavailable");
  expect(html).toContain("Scratchpad");
  expect(html).not.toContain("Simulated cycles");
  expect(action).not.toHaveBeenCalled();
});

test("cleared desktop runs hide the panel while the web grid stays available", () => {
  const action = vi.fn(() => "Save");
  expect(
    renderToStaticMarkup(createElement(Workbench, { live: [], action })),
  ).toBe("");
  expect(action).not.toHaveBeenCalled();
  const html = renderToStaticMarkup(createElement(Workbench, { action }));
  expect(html).toContain("Workload");
  expect(html).toContain("Simulated cycles");
  expect(action).toHaveBeenCalledWith(grid[0]);
});
