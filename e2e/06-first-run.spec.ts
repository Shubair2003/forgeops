import { expect, test } from "@playwright/test";
import { errorToast } from "./helpers";

// Runs on the same fresh sandbox database as the other suites, which never set it up.
test.describe("first run", () => {
  test("a new install has no certification passed and offers the welcome step", async ({ page }) => {
    await page.goto("/certifications");
    await expect(page.getByText("Passed", { exact: true })).toHaveCount(0);

    await page.goto("/");
    await expect(page.getByTestId("welcome-card")).toBeVisible();
    await page.getByRole("link", { name: "Set up ForgeOps" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Welcome to ForgeOps");

    // Passed needs a date.
    await page.getByRole("group", { name: /AZ-900/ }).getByLabel("Passed", { exact: true }).check();
    await page.getByRole("button", { name: "Start learning" }).click();
    await expect(errorToast(page)).toContainText("Enter the date you passed AZ-900");

    await page.getByRole("group", { name: /AZ-900/ }).getByLabel("Not yet", { exact: true }).check();
    await page.getByLabel("Role you are working towards").fill("DevOps Engineer");
    await page.getByRole("button", { name: "Start learning" }).click();
    await expect(page).toHaveURL(/\/learning$/);
    await page.goto("/");
    await expect(page.getByTestId("welcome-card")).toHaveCount(0);
    await expect(page.getByText("DevOps Engineer · Azure-first")).toBeVisible();
  });
});
