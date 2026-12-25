import { expect, test } from "@playwright/test";

test.describe("search everything", () => {
  test("Cmd/Ctrl+K finds a skill and Enter opens it", async ({ page }) => {
    await page.goto("/");
    await page.keyboard.press("ControlOrMeta+k");
    const box = page.getByRole("combobox", { name: "Search" });
    await expect(box).toBeFocused();
    await box.fill("terraform state");
    await expect(page.getByRole("option").first()).toContainText("State management");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/learning\/tf-state$/);

    // It is remembered as a recent result.
    await page.keyboard.press("/");
    await expect(page.getByRole("option").first()).toContainText("State management");
    await expect(page.getByRole("option").first()).toContainText("Recent");
  });

  test("the sidebar button opens it, and a typo-free miss says so", async ({ page }) => {
    await page.goto("/career");
    await page.getByTestId("search-trigger").click();
    await page.getByRole("combobox", { name: "Search" }).fill("zzqqxx");
    await expect(page.getByText("Nothing matches “zzqqxx”")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("combobox", { name: "Search" })).toBeHidden();
  });
});

test.describe("workbench", () => {
  test("a pasted Dockerfile is recognised, checked, and a token under an innocent name is caught", async ({ page }) => {
    await page.goto("/workbench");
    await page.getByLabel("File to check").fill("FROM node:20-alpine\nWORKDIR /app\nENV GH=ghp_abcdefghijklmnopqrstuvwxyz0123456789\nUSER node\nCMD [\"node\", \"server.js\"]\n");
    await expect(page.getByText("This looks like a Dockerfile.")).toBeVisible();
    await page.getByRole("button", { name: /Check with the Dockerfile checker/ }).click();
    await expect(page).toHaveURL(/\/workbench\/dockerfile$/);
    await expect(page.getByLabel("Dockerfile")).toHaveValue(/ENV GH=ghp_/);
    await expect(page.getByText("A GitHub token is written in this file")).toBeVisible();
  });

  test("starred and recent tools appear on the Workbench page", async ({ page }) => {
    await page.goto("/workbench/cidr");
    await page.getByRole("button", { name: "Star" }).click();
    await expect(page.getByRole("button", { name: "Starred" })).toHaveAttribute("aria-pressed", "true");
    await page.goto("/workbench");
    const shelf = page.getByTestId("tool-shelf");
    await expect(shelf).toContainText("Starred");
    await expect(shelf.getByRole("link", { name: "CIDR and subnet calculator" }).first()).toBeVisible();
    await expect(shelf).toContainText("Recently used");
  });

  test("a YAML bomb gets a clear message, not an error page", async ({ page }) => {
    await page.goto("/workbench/kubernetes");
    const bomb = ['a: &a ["x","x","x","x","x","x","x","x","x"]', "b: &b [*a,*a,*a,*a,*a,*a,*a,*a,*a]", "c: &c [*b,*b,*b,*b,*b,*b,*b,*b,*b]", "d: &d [*c,*c,*c,*c,*c,*c,*c,*c,*c]", "e: [*d,*d,*d,*d,*d,*d,*d,*d,*d]"].join("\n");
    await page.getByLabel("Kubernetes manifests").fill(bomb);
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByText(/YAML bomb/)).toBeVisible();
  });
});
