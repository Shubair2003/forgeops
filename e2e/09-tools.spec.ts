import { expect, test } from "@playwright/test";

test.describe("small tools and skill links", () => {
  test("a skill offers its tool, and the tool links back to the skill", async ({ page }) => {
    await page.goto("/learning/linux-filesystem-permissions");
    await page.getByTestId("skill-tools").getByRole("link", { name: "Chmod calculator" }).click();
    await expect(page).toHaveURL(/\/workbench\/chmod$/);
    await page.getByLabel("Permissions (755 or rwxr-xr-x)").fill("drwxrwxrwt");
    await expect(page.getByTestId("tool-result")).toContainText("Number: 1777");
    await expect(page.getByTestId("tool-result")).toContainText("sticky");
    await page.getByTestId("tool-skills").getByRole("link", { name: /Filesystem, users and permissions/ }).click();
    await expect(page).toHaveURL(/\/learning\/linux-filesystem-permissions$/);
  });

  test("generators work from their settings alone, and bad input gets a message", async ({ page }) => {
    await page.goto("/workbench/k8s-deployment");
    await expect(page.getByTestId("tool-result")).toContainText("kind: Deployment");
    await page.locator("#opt-name").fill("Bad_Name");
    await expect(page.getByTestId("tool-result")).toContainText("isn't a valid Kubernetes name");
  });

  test("the Workbench list filters, and the calculators are linked from Compensation", async ({ page }) => {
    await page.goto("/workbench");
    await page.getByLabel("Filter tools").fill("jwt");
    await expect(page.getByRole("link", { name: /JWT decoder and verifier/ })).toBeVisible();
    await expect(page.getByRole("link", { name: /Chmod calculator/ })).toHaveCount(0);
    await page.goto("/career/compensation");
    await page.getByTestId("career-calculators").getByRole("link", { name: "Old or new tax regime" }).click();
    await expect(page.getByTestId("tool-result")).toContainText("regime");
  });
});
