import { expect, test } from "@playwright/test";
import { errorToast, successToast } from "./helpers";

test.describe("learning and labs", () => {
  test("a skill cannot be marked competent before the gate is satisfied", async ({ page }) => {
    await page.goto("/learning/git-fundamentals");
    await expect(page.getByTestId("competency-gate").locator('[data-met="false"]')).toHaveCount(3);
    // The button stays disabled until the gate is met (the server refuses it too; see the integration tests).
    await expect(page.getByRole("button", { name: "Mark competent" })).toBeDisabled();
    await expect(page.getByTestId("step-learn")).toHaveAttribute("data-step-state", "current");
    await expect(page.getByLabel("Skill status")).toHaveValue("not_started");
  });

  test("ticking a criterion and reading a resource are saved, and reading does not change status", async ({ page }) => {
    await page.goto("/learning/git-fundamentals");
    await page.getByLabel(/^Read: Pro Git/).check();
    await expect(successToast(page)).toContainText("does not change the skill's status");
    await page.reload();
    await expect(page.getByLabel(/^Read: Pro Git/)).toBeChecked();
    await expect(page.getByLabel("Skill status")).toHaveValue("not_started");

    await page.getByLabel(/Explain fetch vs pull/).check();
    await expect(successToast(page)).toContainText("Criterion met");
    await page.reload();
    await expect(page.getByLabel(/Explain fetch vs pull/)).toBeChecked();
    await expect(page.getByLabel("Skill status")).toHaveValue("learning"); // first real progress
    await expect(page.getByText("1 of 3 ticked")).toBeVisible();
  });

  test("notes are saved and rendered", async ({ page }) => {
    await page.goto("/learning/git-fundamentals");
    await page.getByLabel("Study notes").fill("## Three areas\n- working tree\n- index\n- repository");
    await page.getByRole("button", { name: "Save notes" }).click();
    await expect(successToast(page)).toContainText("Notes saved");
    await page.reload();
    await expect(page.getByRole("heading", { name: "Three areas" })).toBeVisible();
  });

  test("a lab that costs money cannot start without acknowledging the cost", async ({ page }) => {
    await page.goto("/labs/aks-terraform-cluster");
    await expect(page.getByText("Cost and clean-up")).toBeVisible();
    await page.getByRole("button", { name: "Start attempt" }).click();
    await expect(errorToast(page)).toContainText("Read the cost note");
    await expect(page.getByText("Attempt in progress")).toHaveCount(0);
  });

  test("completing a lab updates the linked skill's history", async ({ page }) => {
    await page.goto("/labs/git-history-surgery");
    await page.getByRole("button", { name: "Start attempt" }).click();
    await expect(page.getByText("Attempt in progress")).toBeVisible();

    // Completing early is refused.
    await page.getByLabel(/Reflection/).fill("Reflog saved me after a hard reset. Revert is the safe undo on shared branches.");
    await page.getByLabel("Could you repeat this unaided?").selectOption("4");
    await page.getByRole("button", { name: "Complete lab" }).click();
    await expect(errorToast(page)).toContainText("validation checks are not ticked");

    const checks = page.getByTestId("validation").getByRole("checkbox");
    const count = await checks.count();
    expect(count).toBeGreaterThan(1);
    for (let i = 0; i < count; i++) {
      await checks.nth(i).check();
      await expect(page.getByTestId("validation").getByRole("checkbox").nth(i)).toBeChecked();
    }
    await page.getByLabel("Step 1 done").check();

    await page.getByLabel(/Reflection/).fill("Reflog saved me after a hard reset. Revert is the safe undo on shared branches.");
    await page.getByLabel("Could you repeat this unaided?").selectOption("4");
    await page.getByLabel("Minutes spent").fill("40");
    await page.getByRole("button", { name: "Complete lab" }).click();
    await expect(successToast(page)).toContainText("Lab completed. Practice logged for");
    await expect(successToast(page)).toContainText("Git fundamentals");
    await expect(page.locator('[data-attempt="completed"]')).toContainText("Completed · 4/5");

    // The skill it practises now shows the lab in its history and its gate.
    await page.goto("/learning/git-recovery");
    await expect(page.getByLabel("Skill status")).toHaveValue("practising");
    await expect(page.getByText("Completed lab “Git history surgery”")).toBeVisible();
    await expect(page.getByTestId("competency-gate").locator('[data-gate="lab"]')).toHaveAttribute("data-met", "true");

    await page.goto("/labs?state=done");
    await expect(page.getByRole("link", { name: "Git history surgery" })).toBeVisible();
    await page.goto("/");
    await expect(page.getByText("1 of 29 labs")).toBeVisible();
  });

  test("a skill moves through learn, practise and prove from its own buttons", async ({ page }) => {
    // Earlier tests started a Git skill, so the Learning page offers to continue that one.
    await page.goto("/learning");
    await expect(page.getByTestId("up-next")).toContainText("Continue where you left off");
    await page.goto("/learning/linux-filesystem-permissions");
    await page.getByRole("button", { name: "Start this skill" }).click();
    await expect(successToast(page)).toContainText("Learning");
    await page.getByRole("button", { name: /go to practice/ }).click();
    await expect(page.getByTestId("step-practise")).toHaveAttribute("data-step-state", "current");
    await expect(page.getByTestId("step-learn")).toHaveAttribute("data-step-state", "done");
    await page.getByRole("button", { name: /check myself/ }).click();
    await expect(page.getByTestId("step-prove")).toHaveAttribute("data-step-state", "current");
    await page.goto("/learning");
    // Linux comes before Git on the roadmap, so this is now the skill to continue.
    await expect(page.getByTestId("up-next")).toContainText("Filesystem, users and permissions");
  });

  test("adding a skill requires a completion criterion", async ({ page }) => {
    await page.goto("/learning");
    await page.getByText("Customise the roadmap").click();
    const form = page.locator("form").filter({ hasText: "Add skill" });
    await form.getByLabel("Skill name").fill("Ansible playbooks");
    await form.getByLabel(/Completion criteria/).fill("short");
    await form.getByRole("button", { name: "Add skill" }).click();
    await expect(errorToast(page)).toContainText("at least 8 characters");
    await expect(form.getByLabel("Skill name")).toHaveValue("Ansible playbooks"); // nothing has to be retyped
    await form.getByLabel(/Completion criteria/).fill("Write a playbook that configures nginx idempotently");
    await form.getByRole("button", { name: "Add skill" }).click();
    await expect(page).toHaveURL(/\/learning\/ansible-playbooks$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Ansible playbooks");
  });
});
