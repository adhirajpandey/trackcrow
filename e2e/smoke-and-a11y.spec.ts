import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

import { authenticateContext, DEFAULT_E2E_BASE_URL } from "./auth-setup";

const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];
const BASELINE_A11Y_REPORT = process.env.BASELINE_A11Y_REPORT === "1";

const PUBLIC_ROUTES = ["/", "/login"] as const;
const AUTHENTICATED_ROUTES = [
  "/dashboard",
  "/transactions",
  "/insights",
  "/recipients",
  "/rules",
  "/settings",
] as const;

async function verifyRouteSmokeAndA11y(page: Page, route: string, projectName: string) {
  const pageErrors: string[] = [];
  page.on("pageerror", (error) => {
    pageErrors.push(error.message);
  });

  const response = await page.goto(route, { waitUntil: "domcontentloaded" });
  expect(response, `Expected HTTP response for ${route}`).not.toBeNull();
  expect(response!.status(), `Expected non-error HTTP status for ${route}`).toBeLessThan(400);

  await page.waitForLoadState("networkidle").catch(() => undefined);
  await page.evaluate(async () => {
    await document.fonts.ready;
  });

  const bodyText = await page.evaluate(() => document.body.innerText.trim());
  expect(bodyText.length, `Expected non-empty rendered content on ${route}`).toBeGreaterThan(0);
  expect(bodyText).not.toContain("Application error: a client-side exception has occurred");
  expect(bodyText).not.toContain("This page could not be found");

  expect(pageErrors, `Unexpected console pageerrors on ${route}`).toEqual([]);

  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    innerWidth: window.innerWidth,
  }));
  expect(
    overflow.scrollWidth,
    `Horizontal overflow on ${route} (${projectName}): scrollWidth=${overflow.scrollWidth}, innerWidth=${overflow.innerWidth}`
  ).toBeLessThanOrEqual(overflow.innerWidth);

  const axeResults = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();

  if (BASELINE_A11Y_REPORT) {
    if (axeResults.violations.length > 0) {
      const summary = axeResults.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        nodes: v.nodes.length,
        targets: v.nodes.slice(0, 3).map((n) => n.target.join(" ")),
      }));
      console.log(
        `[BASELINE_A11Y_REPORT] ${projectName} ${route}: ${axeResults.violations.length} violation(s)\n${JSON.stringify(summary, null, 2)}`
      );
    } else {
      console.log(`[BASELINE_A11Y_REPORT] ${projectName} ${route}: 0 violations`);
    }
    return;
  }

  expect(
    axeResults.violations,
    `Accessibility violations on ${route} (${projectName}):\n${JSON.stringify(
      axeResults.violations.map((v) => ({
        id: v.id,
        impact: v.impact,
        help: v.help,
        targets: v.nodes.map((n) => n.target),
      })),
      null,
      2
    )}`
  ).toEqual([]);
}

test.describe("public routes smoke & a11y", () => {
  for (const route of PUBLIC_ROUTES) {
    test(`renders ${route} cleanly`, async ({ page }, testInfo) => {
      await verifyRouteSmokeAndA11y(page, route, testInfo.project.name);
    });
  }
});

test.describe("authenticated routes smoke & a11y", () => {
  for (const route of AUTHENTICATED_ROUTES) {
    test(`renders ${route} cleanly`, async ({ context, page, baseURL }, testInfo) => {
      await authenticateContext(context, "stress", baseURL ?? DEFAULT_E2E_BASE_URL);
      await verifyRouteSmokeAndA11y(page, route, testInfo.project.name);
    });
  }
});
