import { expect, test } from "@playwright/test";
import { ALL_NAV_ITEMS } from "../src/lib/nav";
import { TOOLS } from "../src/lib/workbench/catalog";
import { watchForErrors } from "./helpers";

test.describe("navigation", () => {
  test("every sidebar destination renders without errors", async ({ page }) => {
    const problems = watchForErrors(page);
    for (const item of ALL_NAV_ITEMS) {
      const response = await page.goto(item.href);
      expect(response?.status(), item.href).toBe(200);
      await expect(page.locator("h1"), item.href).toBeVisible();
      await expect(page.getByText("Something went wrong")).toHaveCount(0);
      // The matching sidebar entry is marked as the current page.
      await expect(page.locator('aside nav a[aria-current="page"]').first(), item.href).toHaveText(item.label);
    }
    expect(problems).toEqual([]);
  });

  test("sidebar links navigate", async ({ page }) => {
    await page.goto("/");
    await page.locator("aside").getByRole("link", { name: "Labs", exact: true }).click();
    await expect(page).toHaveURL(/\/labs$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Hands-on labs");
    await page.locator("aside").getByRole("link", { name: "Home", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Home");
  });

  test("detail pages, tabs and every workbench tool render", async ({ page }) => {
    const problems = watchForErrors(page);
    const paths = ["/?tab=today", "/?tab=analytics", "/?tab=activity", "/learning/tf-state", "/certifications/az-104", "/labs/aks-terraform-cluster", "/labs/new", "/projects/cicd-container-pipeline", "/projects/cicd-container-pipeline?tab=plan", "/projects/cicd-container-pipeline?tab=checklist", "/projects/cicd-container-pipeline?tab=evidence", "/projects/cicd-container-pipeline?tab=docs", "/interview/start?mode=mock", ...TOOLS.map((t) => `/workbench/${t.slug}`)];
    for (const path of paths) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(200);
      await expect(page.locator("h1"), path).toBeVisible();
    }
    expect(problems).toEqual([]);
  });

  test("unknown pages show a helpful not-found page", async ({ page }) => {
    for (const path of ["/does-not-exist", "/learning/no-such-skill", "/labs/no-such-lab", "/projects/nope", "/workbench/nope", "/career/applications/99999", "/interview/attempts/99999"]) {
      const response = await page.goto(path);
      expect(response?.status(), path).toBe(404);
      await expect(page.getByText("Page not found")).toBeVisible();
    }
    await page.getByRole("link", { name: "Back to Home" }).click();
    await expect(page).toHaveURL(/\/$/);
  });

  test("a fresh install shows honest zeros and useful empty states", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByText("0 of 70 skills")).toBeVisible();
    await expect(page.getByText("0 of 29 labs")).toBeVisible();
    await expect(page.getByText("A chart appears here after three days of use.")).toBeVisible();
    await expect(page.getByTestId("next-step")).toContainText("Your next step");
    await page.goto("/career/applications");
    await expect(page.getByText("No applications yet")).toBeVisible();
    await page.goto("/assistant");
    await expect(page.getByTestId("assistant-disabled")).toContainText("every other part of ForgeOps works without it");
    await expect(page.getByRole("button", { name: "Run" })).toBeDisabled();
  });
});
