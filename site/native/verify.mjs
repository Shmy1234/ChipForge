import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { readFileSync, mkdtempSync } from "node:fs";
import { createServer } from "node:net";
import { once } from "node:events";
import { join, resolve } from "node:path";
import { chromium, expect } from "@playwright/test";

const [folder, cli] = process.argv.slice(2).map((p) => resolve(p));
const cwd = mkdtempSync(join(folder, "Offline run "));
const env = {
  ...Object.fromEntries(
    Object.entries(process.env).filter(([key]) =>
      /^(systemroot|windir|localappdata|appdata|programfiles.*|programdata|userprofile|username|temp|tmp|comspec|homedrive|homepath|processor_architecture|systemdrive)$/i.test(
        key,
      ),
    ),
  ),
  PATH: process.env.SystemRoot + "\\System32;" + process.env.SystemRoot,
  PYTHONPATH: "",
  WEBVIEW2_USER_DATA_FOLDER: cwd,
};
const options = { cwd, env, windowsHide: true, encoding: "utf8" };
const read = (path) => readFileSync(join(cwd, path), "utf8");

function compareEngine(seed) {
  execFileSync(cli, ["report", "--seed", seed, "--out", seed], options);
  const report = JSON.parse(read(join(seed, "report.json")));
  const runs = JSON.parse(
    execFileSync(join(folder, "engine.exe"), [seed], options),
  );
  assert.equal(report.seed, Number(seed));
  assert.equal(report.points.length, 48);
  assert.equal(runs.length, report.points.length);
  report.points.forEach((point, i) => {
    const run = runs[i];
    assert.equal(run.seed, report.seed);
    assert.equal(
      run.id,
      point.rows + "x" + point.cols + "-" + point.scratch_bytes,
    );
    assert.equal(run.bytes, point.scratch_bytes);
    assert.deepEqual(run.dims, report.workload.dims);
    assert.equal(run.gate, report.calibration.gate);
    for (const key of Object.keys(point))
      assert.deepEqual(run[key], point[key]);
  });
  console.log(seed, runs.length, "engine points match CLI");
  return report.points;
}

async function select(page, points, rows, cols, bytes) {
  for (const [name, value] of [
    ["Rows", rows],
    ["Columns", cols],
    ["Scratchpad", bytes],
  ]) {
    await page.getByLabel(name).selectOption(String(value));
  }
  const p = points.find(
    (r) => r.rows === rows && r.cols === cols && r.scratch_bytes === bytes,
  );
  await expect(page.locator(".evidence dd")).toHaveText([
    String(p.cycles),
    String(p.compute_cycles),
    String(p.load_cycles),
    p.area_au + " a.u.",
    p.energy_pj.toFixed(1) + " pJ",
    p.dram_bytes + " B",
    String(p.residency_regime),
  ]);
  console.log(rows, cols, bytes, p.cycles, "cycles");
}

async function exercise(page, first, second) {
  const input = page.getByLabel("Simulation seed");
  const run = page.getByRole("button", { name: "Run locally" });
  const result = page.locator(".evidence");
  await input.fill("1234");
  await run.click();
  await expect(result).toContainText("seed 1234", { timeout: 120000 });
  await select(page, first, 2, 2, 128);
  await select(page, first, 8, 16, 512);
  for (const value of ["", "-1", "4294967296", "1.5"]) {
    await input.fill(value);
    await expect(input).toHaveValue(value);
    await run.click();
    await expect(page.locator("input:invalid[type=number]")).toHaveCount(1);
    await expect(result).toHaveCount(0);
    await expect(page.getByText("Push to Library")).toHaveCount(0);
  }
  await input.fill("7");
  await run.click();
  await expect(result).toContainText("seed 7", { timeout: 120000 });
  await select(page, second, 4, 8, 256);
  await expect(page.getByText("Push to Library")).toBeDisabled();
}

const first = compareEngine("1234");
const second = compareEngine("7");
const probe = createServer().listen(0, "127.0.0.1");
await once(probe, "listening");
const { port } = probe.address();
probe.close();
await once(probe, "close");
env.WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = "--remote-debugging-port=" + port;
const app = spawn(join(folder, "chipforge-desktop.exe"), [], options);
try {
  const url = "http://127.0.0.1:" + port;
  await expect
    .poll(
      async () => {
        if (app.exitCode !== null)
          throw new Error("Tauri exited before attaching");
        return fetch(url + "/json/version").then(
          (r) => r.ok,
          () => false,
        );
      },
      { timeout: 60000 },
    )
    .toBe(true);
  const browser = await chromium.connectOverCDP(url);
  try {
    const context = browser.contexts()[0];
    const page = context.pages()[0] ?? (await context.waitForEvent("page"));
    await exercise(page, first, second);
    console.log("Offline controls and retry passed", cwd);
  } finally {
    await browser.close();
  }
} finally {
  if (app.exitCode === null) app.kill();
}
