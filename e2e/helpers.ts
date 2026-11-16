import { expect, type Page } from "@playwright/test";

export const successToast = (page: Page) => page.locator('[data-toast="success"]').last();
export const errorToast = (page: Page) => page.locator('[data-toast="error"]').last();

/** Fail the test if the page logs an error or a request fails on the server. */
export function watchForErrors(page: Page): string[] {
  const problems: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error") problems.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("response", (r) => {
    if (r.status() >= 500) problems.push(`HTTP ${r.status()} ${r.url()}`);
  });
  return problems;
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `page scrolls sideways by ${overflow}px at ${page.url()}`).toBeLessThanOrEqual(1);
}
