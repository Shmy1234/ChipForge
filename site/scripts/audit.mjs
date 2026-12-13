import { spawn } from "node:child_process";
import { launch } from "chrome-launcher";
import lighthouse from "lighthouse";
import { writeFile } from "node:fs/promises";
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-p", "3169"],
  { stdio: "inherit" },
);
const url = "http://localhost:3169";
let chrome;
try {
  for (let i = 0; i < 40; i++) {
    if (await fetch(url).catch(() => null)) break;
    await new Promise((r) => setTimeout(r, 500));
  }
  chrome = await launch({ chromeFlags: ["--headless", "--disable-gpu"] });
  const result = await lighthouse(url, {
    port: chrome.port,
    onlyCategories: ["performance", "accessibility"],
    logLevel: "error",
    output: "json",
  });
  await writeFile("../artifacts/audit.json", result.report);
  const { categories, audits } = result.lhr;
  console.log(
    categories.performance.score,
    categories.accessibility.score,
    audits["largest-contentful-paint"].displayValue,
    audits["cumulative-layout-shift"].displayValue,
  );
  if (
    Math.min(categories.performance.score, categories.accessibility.score) < 0.9
  )
    process.exitCode = 1;
} finally {
  await chrome?.kill();
  server.kill();
}
