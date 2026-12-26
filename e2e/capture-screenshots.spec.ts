import fs from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { authenticateContext, DEFAULT_E2E_BASE_URL, type E2eUserKind } from "./auth-setup";

const FROZEN_IST_TIME = new Date("2026-12-26T10:30:00+05:30");

interface CaptureTarget {
  slug: string;
  route: string;
  userKind: E2eUserKind | "public";
}

const CAPTURE_TARGETS: readonly CaptureTarget[] = [
  { slug: "home", route: "/", userKind: "public" },
  { slug: "login", route: "/login", userKind: "public" },
  { slug: "dashboard", route: "/dashboard", userKind: "stress" },
  { slug: "transactions", route: "/transactions", userKind: "stress" },
  { slug: "insights", route: "/insights", userKind: "stress" },
  { slug: "recipients", route: "/recipients", userKind: "stress" },
  { slug: "rules", route: "/rules", userKind: "stress" },
  { slug: "settings", route: "/settings", userKind: "stress" },
  { slug: "dashboard-empty", route: "/dashboard", userKind: "empty" },
];

async function stabilizePage(page: Page) {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.addStyleTag({
    content: `
      *, *::before, *::after {
        animation-duration: 0s !important;
        animation-delay: 0s !important;
        transition-duration: 0s !important;
        transition-delay: 0s !important;
        caret-color: transparent !important;
      }
    `,
  });
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
}

test.describe("deterministic screenshot capture", () => {
  test.skip(!process.env.SCREENSHOT_OUT_DIR, "Set SCREENSHOT_OUT_DIR to capture screenshots.");

  for (const target of CAPTURE_TARGETS) {
    test(`capture ${target.slug} (${target.route})`, async ({ context, page, baseURL }, testInfo) => {
      const outDir = process.env.SCREENSHOT_OUT_DIR!;
      const projectDir = path.join(outDir, testInfo.project.name);
      fs.mkdirSync(projectDir, { recursive: true });

      await page.clock.install({ time: FROZEN_IST_TIME });

      if (target.userKind !== "public") {
        await authenticateContext(context, target.userKind, baseURL ?? DEFAULT_E2E_BASE_URL);
      }

      const response = await page.goto(target.route, { waitUntil: "domcontentloaded" });
      expect(response).not.toBeNull();
      expect(response!.status()).toBeLessThan(400);

      await page.waitForLoadState("networkidle").catch(() => undefined);
      await stabilizePage(page);

      const outputPath = path.join(projectDir, `${target.slug}.png`);
      await page.screenshot({
        path: outputPath,
        fullPage: true,
        animations: "disabled",
      });
    });
  }
});
