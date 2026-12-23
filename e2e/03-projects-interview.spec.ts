import { expect, test } from "@playwright/test";
import { errorToast, successToast } from "./helpers";

test.describe("projects", () => {
  const checklist = "/projects/azure-terraform-platform?tab=checklist";

  test("a ticked requirement only counts once evidence is attached", async ({ page }) => {
    await page.goto(checklist);
    await expect(page.getByText("0 of 41 weighted points verified")).toBeVisible();
    const row = page.locator("li").filter({ hasText: "Remote state in Azure Storage with locking" }).first();
    await row.getByRole("checkbox").check();
    await expect(successToast(page)).toContainText("will not count toward the quality score until evidence is attached");
    await expect(row).toHaveAttribute("data-req-state", "claimed");
    await expect(page.getByText("0 of 41 weighted points verified")).toBeVisible();

    await row.locator("summary").click();
    await row.getByLabel("Evidence title").fill("Pipeline run 42");
    await row.getByLabel("Evidence link").fill("https://github.com/example/infra/actions/runs/42");
    await row.getByRole("button", { name: "Attach evidence" }).click();
    await expect(successToast(page)).toContainText("Evidence attached");
    await expect(row).toHaveAttribute("data-req-state", "verified");
    await expect(page.getByText("3 of 41 weighted points verified")).toBeVisible();
    await expect(row.getByRole("link", { name: "Pipeline run 42" })).toBeVisible();
  });

  test("invalid evidence is rejected with a reason", async ({ page }) => {
    await page.goto("/projects/azure-terraform-platform?tab=evidence");
    await page.getByLabel("Evidence type").selectOption("note");
    await page.getByLabel("Evidence title").fill("Too short");
    await page.getByLabel("Evidence note").fill("short note");
    await page.getByRole("button", { name: "Attach evidence" }).click();
    await expect(successToast(page)).toContainText("Evidence attached"); // exactly 10 characters is allowed
    await page.getByLabel("Evidence type").selectOption("link");
    await page.getByLabel("Evidence title").fill("Bad link");
    // A well-formed address the browser accepts but the server must refuse: evidence links are http(s) only.
    await page.getByLabel("Evidence link").fill("ftp://example.com/file.txt");
    await page.getByRole("button", { name: "Attach evidence" }).click();
    await expect(errorToast(page)).toContainText("needs a full http(s) URL");
  });

  test("tasks respect dependencies and the repository link is verified automatically", async ({ page }) => {
    await page.goto("/projects/azure-terraform-platform?tab=plan");
    await page.getByLabel("Status of Bootstrap the state backend").selectOption("in_progress");
    await expect(errorToast(page)).toContainText("is blocked by a task that must be done first");
    await page.getByLabel("Status of Create the repository structure").selectOption("done");
    await expect(successToast(page)).toContainText("Task done");
    await page.getByLabel("Status of Bootstrap the state backend").selectOption("in_progress");
    await expect(successToast(page)).toContainText("Task started");

    await page.goto("/projects/azure-terraform-platform");
    await expect(page.getByText("Active").first()).toBeVisible(); // finishing a task started the project
    await page.getByLabel("Repository link").fill("https://github.com/example/azure-terraform-platform");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(successToast(page)).toContainText("Project saved");
    await page.goto(checklist);
    await expect(page.locator("li").filter({ hasText: "Public repository linked on this project" })).toHaveAttribute("data-req-state", "verified");
    await expect(page.getByText("4 of 41 weighted points verified")).toBeVisible();

    await page.goto("/projects/azure-terraform-platform?tab=docs");
    await expect(page.getByText("- [x] Remote state in Azure Storage with locking").first()).toBeVisible();
    const download = await page.request.get("/api/projects/azure-terraform-platform/docs?file=readme");
    expect(await download.text()).toContain("**Repository:** https://github.com/example/azure-terraform-platform");
  });

  test("verified work becomes a resume bullet", async ({ page }) => {
    await page.goto("/career/resume");
    const suggestions = page.getByTestId("bullet-suggestions");
    await expect(suggestions.getByLabel("Bullet text")).toHaveValue(/Configured Terraform remote state in Azure Storage/);
    await suggestions.getByRole("button", { name: "Save to bank" }).click();
    await expect(successToast(page)).toContainText("Bullet saved");
    await expect(page.getByText("Every available bullet is already in your bank")).toBeVisible();
  });
});

test.describe("interview practice", () => {
  test("a practice session can be answered, marked and reviewed", async ({ page }) => {
    await page.goto("/interview");
    const form = page.getByTestId("session-form");
    await form.getByLabel("Category").selectOption("git");
    await form.getByRole("spinbutton", { name: "Questions" }).fill("3");
    await form.getByRole("button", { name: "Start session" }).click();
    await expect(page).toHaveURL(/\/interview\/session\/\d+$/);
    await expect(page.getByTestId("session-runner")).toBeVisible();

    for (let i = 0; i < 3; i++) {
      await expect(page.getByText(`${i + 1} of 3`)).toBeVisible();
      const radios = page.getByRole("main").getByRole("radio"); // the answer options, not the theme switch
      if ((await radios.count()) > 0) {
        await expect(page.getByRole("button", { name: "Check answer" })).toBeDisabled();
        await radios.first().click();
        await page.getByRole("button", { name: "Check answer" }).click();
      } else {
        // The model answer stays hidden until an answer has been written.
        await page.getByRole("button", { name: "Reveal model answer" }).click();
        await expect(errorToast(page)).toContainText("Write your answer first");
        await expect(page.getByTestId("reveal")).toHaveCount(0);
        await page.getByLabel("Your answer").fill("Revert on shared branches, reset only locally, reflog to recover.");
        await page.getByRole("button", { name: "Reveal model answer" }).click();
        const points = page.getByTestId("reveal").getByRole("checkbox");
        for (let n = 0; n < (await points.count()); n++) await points.nth(n).check();
        await page.getByRole("button", { name: "Save marking" }).click();
      }
      await expect(page.getByTestId("reveal")).toContainText("Model answer");
      await expect(page.getByTestId("reveal").getByText(/^(Correct|Partly right|Not yet)$/)).toBeVisible();
      if (i < 2) await page.getByRole("button", { name: "Next" }).click();
    }
    await expect(page.getByText("3 of 3 answered")).toBeVisible();
    await page.getByRole("button", { name: "Finish session" }).click();
    await expect(page).toHaveURL(/\/interview\/attempts\/\d+$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Git practice");
    await expect(page.locator("[data-result]")).toHaveCount(3);

    await page.goto("/interview");
    await expect(page.getByText("Git practice")).toBeVisible();
    await expect(page.getByText(/of 125 on the latest attempt/)).toBeVisible();
    await page.goto("/interview/questions?category=git&state=new");
    await expect(page.locator("[data-question]")).toHaveCount(5); // 8 Git questions, 3 now answered
  });

  test("an unfinished session resumes where it stopped and skipped questions are recorded", async ({ page }) => {
    await page.goto("/interview/start?mode=timed&category=docker");
    await expect(page.getByLabel("Category")).toHaveValue("docker");
    await page.getByRole("spinbutton", { name: "Questions" }).fill("2");
    await page.getByRole("button", { name: "Start session" }).click();
    await expect(page.getByTestId("session-runner")).toBeVisible();
    const url = page.url();
    await page.getByRole("button", { name: "Skip" }).click();
    await expect(page.getByText("2 of 2")).toBeVisible();
    await page.goto("/interview");
    await page.getByRole("link", { name: /Timed assessment: Docker/ }).click();
    await expect(page).toHaveURL(url);
    await expect(page.getByText("2 of 2")).toBeVisible(); // reopened on the first unanswered question

    // Finishing with nothing answered is refused.
    page.once("dialog", (d) => d.accept());
    await page.getByRole("button", { name: "Finish session" }).click();
    await expect(errorToast(page)).toContainText("Answer at least one question");
  });

  test("a question added to the bank is validated and searchable", async ({ page }) => {
    await page.goto("/interview/questions");
    const form = page.locator("#add form");
    await form.locator('textarea[name="prompt"]').fill("Your pods cannot pull from ACR after a cluster rebuild. Why?");
    await form.locator('textarea[name="modelAnswer"]').fill("The kubelet identity lost its AcrPull role assignment. Re-attach the registry.");
    await form.getByRole("button", { name: "Add question" }).click();
    await expect(errorToast(page)).toContainText("at least two rubric points");
    await form.locator('textarea[name="rubric"]').fill("Kubelet identity\nAcrPull role assignment\nRe-attach or re-apply Terraform");
    await form.getByRole("button", { name: "Add question" }).click();
    await expect(successToast(page)).toContainText("Question added");
    await page.goto("/interview/questions?q=cluster+rebuild");
    await expect(page.locator("[data-question]")).toHaveCount(1);
    await expect(page.getByText("Yours")).toBeVisible();
  });
});
