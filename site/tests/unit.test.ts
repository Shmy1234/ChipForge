import { test, expect, vi } from "vitest";
import { grid, choose, alternative } from "../src/grid";
import {
  mountTurnstile,
  type TurnstileApi,
} from "../src/components/ui/challenge";
test("all configurations resolve and have a faster or lower-energy alternative", () => {
  expect(grid.length).toBe(48);
  for (const r of grid) {
    expect(choose(r.rows, r.cols, r.bytes)).toEqual(r);
    expect(alternative(r).id).not.toBe(r.id);
  }
  expect(choose(0, 0, 0)).toBeUndefined();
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
