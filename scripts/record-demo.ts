import type { AddressInfo } from "node:net";
import path from "node:path";
import { chromium, type Locator, type Page } from "@playwright/test";
import { createApp } from "../server/app";

const pause = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

async function focusOn(page: Page, locator: Locator, milliseconds = 3_500) {
  await locator.scrollIntoViewIfNeeded();
  await page.waitForTimeout(600);
  const box = await locator.boundingBox();
  if (box) {
    await page.mouse.move(box.x + Math.min(box.width / 2, 240), box.y + Math.min(box.height / 2, 80), {
      steps: 18,
    });
  }
  await locator.hover().catch(() => undefined);
  await page.waitForTimeout(milliseconds);
}

async function showOverlay(
  page: Page,
  title: string,
  subtitle: string,
  duration = 4_000
) {
  await page.evaluate(({ title, subtitle }) => {
    document.getElementById("mara-video-overlay")?.remove();
    const overlay = document.createElement("div");
    overlay.id = "mara-video-overlay";
    overlay.style.cssText = [
      "position:fixed",
      "inset:0",
      "z-index:999999",
      "display:flex",
      "flex-direction:column",
      "align-items:center",
      "justify-content:center",
      "text-align:center",
      "padding:64px",
      "color:white",
      "background:radial-gradient(circle at 50% 30%,#2563eb 0%,#172554 48%,#020617 100%)",
      "font-family:Inter,system-ui,sans-serif",
      "opacity:1",
      "transition:opacity 700ms ease",
    ].join(";");
    const heading = document.createElement("div");
    heading.textContent = title;
    heading.style.cssText = "font-size:68px;font-weight:900;letter-spacing:-0.04em;";
    const description = document.createElement("div");
    description.textContent = subtitle;
    description.style.cssText =
      "max-width:920px;margin-top:18px;font-size:25px;line-height:1.45;color:#dbeafe;";
    const badge = document.createElement("div");
    badge.textContent = "MULTI-AGENT RESEARCH INTELLIGENCE";
    badge.style.cssText =
      "margin-bottom:24px;padding:9px 16px;border:1px solid rgba(255,255,255,.28);border-radius:999px;font-size:12px;font-weight:800;letter-spacing:.22em;color:#bfdbfe;";
    overlay.append(badge, heading, description);
    document.body.appendChild(overlay);
  }, { title, subtitle });
  await pause(duration);
  await page.evaluate(() => {
    const overlay = document.getElementById("mara-video-overlay");
    if (overlay) overlay.style.opacity = "0";
  });
  await pause(800);
  await page.evaluate(() => document.getElementById("mara-video-overlay")?.remove());
}

const app = createApp();
const server = app.listen(0, "127.0.0.1");
await new Promise<void>((resolve) => server.once("listening", resolve));
const { port } = server.address() as AddressInfo;
const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  deviceScaleFactor: 1,
  colorScheme: "light",
  recordVideo: {
    dir: path.resolve(".recordings"),
    size: { width: 1440, height: 900 },
  },
});
const page = await context.newPage();
const video = page.video();
const output = path.resolve("docs/media/mara-demo.webm");

try {
  await page.goto(`http://127.0.0.1:${port}`, { waitUntil: "domcontentloaded" });
  await showOverlay(
    page,
    "MARA",
    "Turn one research question into a traceable map of evidence, concepts, findings, and grounded answers."
  );

  const demoButton = page.getByRole("button", { name: /Explore the saved demonstration/i });
  await focusOn(page, demoButton, 2_500);
  await demoButton.click();
  await page.getByText("Saved demo snapshot", { exact: true }).waitFor({ timeout: 10_000 });
  await pause(3_500);

  const graphHeading = page.getByText("Key concepts found in the research", { exact: true });
  await focusOn(page, graphHeading, 5_000);

  const coordination = page.getByRole("button", { name: /^Coordination ·/ });
  await focusOn(page, coordination, 1_500);
  await coordination.click();
  await pause(4_000);

  const findings = page.getByText("Research findings from retrieved sources", { exact: true });
  await focusOn(page, findings, 3_500);
  const firstHighlight = page.getByRole("button", { name: "Highlight evidence" }).first();
  if (await firstHighlight.isVisible().catch(() => false)) {
    await firstHighlight.hover();
    await pause(1_200);
    await firstHighlight.click();
    await pause(3_000);
  }

  const intelligence = page.getByText("Agent Intelligence", { exact: true });
  await focusOn(page, intelligence, 4_000);

  const consensus = page.getByText("Consensus", { exact: true });
  await focusOn(page, consensus, 4_000);

  const sources = page.getByText("Information retrieved from sources", { exact: true });
  await focusOn(page, sources, 5_000);

  const followUp = page.getByRole("button", { name: "How should coordination be evaluated?" });
  await focusOn(page, followUp, 2_000);
  await followUp.click();
  const answer = page.getByText(/Coordination should be evaluated at workflow level/);
  await answer.waitFor({ timeout: 10_000 });
  await focusOn(page, answer, 6_000);

  await showOverlay(
    page,
    "Research you can inspect",
    "Multi-source retrieval · Evidence graph · Grounded synthesis · Traceable citations",
    5_000
  );
} finally {
  await context.close();
  if (video) await video.saveAs(output);
  await browser.close();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
}

if (!video) throw new Error("Playwright did not create a video recording.");
process.stdout.write(`Recorded MARA demo: ${output}\n`);
