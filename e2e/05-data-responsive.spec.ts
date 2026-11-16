import { expect, test } from "@playwright/test";
import { expectNoHorizontalScroll, successToast, watchForErrors } from "./helpers";

test.describe("planner, settings and data", () => {
  test("a suggested priority can be planned and ticked off", async ({ page }) => {
    await page.goto("/?tab=today");
    const first = page.locator("[data-priority]").first();
    const title = (await first.getByRole("link").first().innerText()).trim();
    await first.getByRole("button", { name: /to today's plan/ }).click();
    await expect(successToast(page)).toContainText("Added to the plan");
    await expect(first.getByText("Planned")).toBeVisible();
    await page.getByLabel("New plan item").fill("Read the AKS networking docs");
    await page.getByLabel("Minutes").fill("30");
    await page.getByRole("button", { name: "Add", exact: true }).first().click();
    await expect(successToast(page)).toContainText("Added to the plan");
    await page.getByLabel(`Done: ${title}`).check();
    await expect(page.getByText("1 of 2 done")).toBeVisible(); // the save has completed and the page has refreshed
    await page.reload();
    await expect(page.getByLabel(`Done: ${title}`)).toBeChecked();
    await expect(page.getByText("1 of 2 done")).toBeVisible();
    await page.goto("/plan");
    await expect(page.getByText("Read the AKS networking docs")).toBeVisible();
  });

  test("the profile is editable and validated", async ({ page }) => {
    await page.goto("/settings");
    const form = page.locator("#profile form");
    await form.getByLabel("Name").fill("Test Engineer");
    await form.getByLabel("Location").fill("Chennai");
    await form.getByLabel("Study hours per week").fill("12");
    await form.getByRole("button", { name: "Save profile" }).click();
    await expect(successToast(page)).toContainText("Profile saved");
    await page.reload();
    await expect(form.getByLabel("Name")).toHaveValue("Test Engineer");
    await expect(page.locator("aside").getByText("Test Engineer")).toBeVisible();
    await page.goto("/");
    await expect(page.getByText("target 12 h")).toBeVisible();
    await expect(page.locator('[data-priority="setup"]')).toHaveCount(0); // the profile is now complete
  });

  test("turning the assistant on without a key is reported, not hidden", async ({ page }) => {
    await page.goto("/settings");
    const form = page.locator("#ai form");
    await form.getByLabel("Enable the assistant").check();
    await form.getByRole("button", { name: "Save AI settings" }).click();
    await expect(successToast(page)).toContainText("the assistant is not ready: No API key is configured");
    await page.goto("/assistant");
    await expect(page.getByText("The assistant is on but not ready")).toBeVisible();
    await expect(page.getByRole("button", { name: "Run" })).toBeDisabled();
    await expect(page.getByText("## Profile")).toBeVisible(); // the context preview still shows what would be sent
    await page.goto("/settings");
    await form.getByLabel("Enable the assistant").uncheck();
    await form.getByRole("button", { name: "Save AI settings" }).click();
    await expect(successToast(page)).toContainText("AI assistant is off");
  });

  test("export, backup, and import restore the data", async ({ page }) => {
    await page.goto("/settings");
    const exported = await page.request.get("/api/export");
    expect(exported.ok()).toBe(true);
    const payload = await exported.json();
    expect(payload.counts.applications).toBe(3);
    expect(payload.tables.profile[0].name).toBe("Test Engineer");
    expect(payload.tables.ai_settings[0].apiKeyEnc).toBeNull();

    await page.getByRole("button", { name: "Back up now" }).click();
    await expect(successToast(page)).toContainText("Backup written: data/backups/forgeops-");
    await expect(page.locator("#backups li").first()).toContainText("manual.db");

    // Change something, then bring the export back.
    const created = await page.request.post("/api/applications", { data: { company: "Temporary Co", role: "Intern", status: "wishlist" } });
    expect(created.status()).toBe(201);
    await page.goto("/career/applications");
    await expect(page.getByTestId("applications-table").locator("tbody tr")).toHaveCount(4);

    await page.goto("/settings");
    await page.getByLabel("Export file to import").setInputFiles({ name: "forgeops-export.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(payload)) });
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Import and replace" }).click();
    await expect(successToast(page)).toContainText("Import complete. Previous data saved as data/backups/");
    await page.goto("/career/applications");
    await expect(page.getByTestId("applications-table").locator("tbody tr")).toHaveCount(3);
    await expect(page.getByText("Temporary Co")).toHaveCount(0);

    // A file that is not an export is refused and changes nothing.
    await page.goto("/settings");
    await page.getByLabel("Export file to import").setInputFiles({ name: "wrong.json", mimeType: "application/json", buffer: Buffer.from('{"hello":"world"}') });
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Import and replace" }).click();
    await expect(page.locator('[data-toast="error"]').last()).toContainText("not a ForgeOps export");
    const after = await (await page.request.get("/api/export")).json();
    expect(after.counts.applications).toBe(3);
    expect(after.counts.lab_attempts).toBe(1);
  });

  test("the theme toggle switches and is remembered", async ({ page }) => {
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    await page.locator("aside").getByRole("button", { name: "Switch to light theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await page.locator("aside").getByRole("button", { name: "Switch to dark theme" }).click();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });
});

test.describe("phone layout", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("navigation moves into a drawer and pages do not scroll sideways", async ({ page }) => {
    const problems = watchForErrors(page);
    await page.goto("/");
    await expect(page.locator("aside").first()).toBeHidden();
    await page.getByRole("button", { name: "Open navigation" }).click();
    const drawer = page.getByRole("dialog", { name: "Navigation" });
    await expect(drawer).toBeVisible();
    await drawer.getByRole("link", { name: "Labs", exact: true }).click();
    await expect(page).toHaveURL(/\/labs$/);
    await expect(drawer).toBeHidden(); // closes after navigating

    for (const path of ["/", "/?tab=today", "/?tab=analytics", "/learning", "/learning/tf-state", "/certifications/az-104", "/labs", "/labs/tf-local-workflow", "/projects", "/projects/azure-terraform-platform?tab=plan", "/projects/azure-terraform-platform?tab=checklist", "/interview", "/interview/questions", "/career", "/career/applications", "/career/compensation", "/workbench", "/workbench/cidr", "/workbench/yaml", "/assistant", "/settings"]) {
      await page.goto(path);
      await expect(page.locator("h1")).toBeVisible();
      await expectNoHorizontalScroll(page);
    }
    expect(problems).toEqual([]);
  });
});
