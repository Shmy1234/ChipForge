import { test, expect, type Page } from "@playwright/test";
import { AxeBuilder } from "@axe-core/playwright";
import { examples, grid } from "../src/grid";
import { mkdir } from "node:fs/promises";
async function scan(page: Page) {
  await page.locator("h1").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  const report = await new AxeBuilder({ page }).analyze();
  expect
    .soft(
      report.violations
        .filter((v) => ["serious", "critical"].includes(v.impact || ""))
        .map((v) => [page.url(), v.id, v.nodes.map((n) => n.target)]),
    )
    .toEqual([]);
  expect
    .soft(await page.evaluate(() => document.body.scrollWidth <= innerWidth))
    .toBeTruthy();
}
test("demo, design sweep, guest protections and daily cap", async ({
  page,
}) => {
  await mkdir("docs/screenshots", { recursive: true });
  await page.goto("/");
  await page.getByText("Try the demo").click();
  await expect(page).toHaveURL(/\/app$/);
  await scan(page);
  for (const r of examples) {
    await page.goto("/app/results/" + r.id);
    await page.evaluate(() => document.fonts.ready);
    await page
      .locator(".evidence")
      .screenshot({ path: "public/brand/" + r.id + ".png" });
  }
  expect(
    (
      await page.request.post("/api/items", {
        data: { name: "Forbidden" },
        headers: { Origin: "http://localhost:3169" },
      })
    ).status(),
  ).toBe(403);
  for (const path of [
    "library",
    "workbench",
    "designs",
    "results",
    "settings",
    "ask",
  ]) {
    await page.goto("/app/" + path);
    await scan(page);
  }
  for (let i = 0; i < 3; i++) {
    await page.getByRole("button", { name: "Ask AI", exact: true }).click();
    await expect(page.getByRole("status").last()).toContainText(
      i === 2 ? "Daily limit" : "simulated results",
    );
  }
  await page.keyboard.press("Control+j");
  await expect(page.getByRole("dialog")).toBeVisible();
});
test("personal account, folder and one-time device pairing", async ({
  page,
}) => {
  const email = "test" + Date.now() + "@example.com";
  await page.goto("/sign-up");
  await page.getByLabel("Name", { exact: true }).fill("Ada");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Test-only-password-124");
  await page.getByRole("button", { name: "Sign up" }).click();
  await expect(page).toHaveURL(/\/app$/, { timeout: 15000 });
  await page.goto("/app/library");
  await expect(page.getByText("Getting started")).toBeVisible();
  await page.getByPlaceholder("Folder name").fill("Lab");
  await page.getByText("New folder").click();
  await page.getByText("Lab", { exact: true }).click();
  await expect(page.getByText("Nothing saved", { exact: false })).toBeVisible();
  await page.goto("/app/settings");
  await page.getByText("Get device code").click();
  const message = page.getByRole("status").first();
  await expect(message).toContainText("Enter");
  const code = (await message.innerText()).split(" ")[1];
  const pair = () => page.request.post("/api/device", { data: { code } });
  const token = (await (await pair()).json()).token;
  expect(token).toBeTruthy();
  expect((await pair()).status()).toBe(403);
  expect(
    (
      await page.request.post("/api/device", { data: { token, run: grid[0] } })
    ).ok(),
  ).toBeTruthy();
  await page.getByText("Sign out").click();
  await page.waitForURL("**/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill("Test-only-password-124");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/app$/);
});
test("public pages", async ({ page }) => {
  for (const path of [
    "sign-in",
    "sign-up",
    "terms",
    "privacy",
    "ai",
    "download",
  ]) {
    await page.goto("/" + path);
    await scan(page);
  }
});
test("both themes on desktop and phone", async ({ page }) => {
  for (const theme of ["light", "dark"] as const)
    for (const width of [1440, 390]) {
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      await page.setViewportSize({ width, height: width === 390 ? 844 : 960 });
      await page.goto("/");
      await scan(page);
      await expect(page.locator(".cases img")).toHaveJSProperty(
        "complete",
        true,
      );
      await page.screenshot({
        path: "docs/screenshots/home-" + theme + "-" + width + ".png",
        fullPage: true,
      });
      await page.getByText("Open in demo").click();
      await page.waitForURL("**/app/results/*");
      await scan(page);
      await page.screenshot({
        path: "docs/screenshots/results-" + theme + "-" + width + ".png",
      });
    }
});
