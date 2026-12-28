import { expect, test } from "@playwright/test";

const demoQuery =
  "How are multi-agent AI systems evaluated for reliability, safety, and coordination?";

test("saved research workflow is usable and grounded", async ({ page }, testInfo) => {
  await page.goto("/");
  await expect(page).toHaveTitle(/MARA/);
  await expect(
    page.getByRole("main").getByText("Multi Agentic Research Assistant", { exact: true })
  ).toBeVisible();

  await page.getByRole("button", { name: /Explore the saved demonstration/i }).click();
  await expect(page.getByText(demoQuery, { exact: true }).first()).toBeVisible({ timeout: 10_000 });
  await expect(page.getByText("Saved demo snapshot", { exact: true })).toBeVisible();
  await expect(page.getByText("Key concepts found in the research", { exact: true })).toBeVisible();
  await expect(page.getByText("Research findings from retrieved sources", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "How should coordination be evaluated?" }).click();
  await expect(page.getByText(/Coordination should be evaluated at workflow level/)).toBeVisible();
  await expect(page.getByText("Sources used", { exact: true })).toBeVisible();

  if (testInfo.project.name === "desktop-edge") {
    const downloadPromise = page.waitForEvent("download");
    await page.getByRole("button", { name: "Export Markdown" }).click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toMatch(/\.md$/);
  }

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(1);
});
