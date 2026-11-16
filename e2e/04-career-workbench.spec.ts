import { expect, test } from "@playwright/test";
import { errorToast, successToast } from "./helpers";

const JD = `DevOps Engineer
Requirements:
- 3+ years with Azure and Terraform
- Kubernetes and Docker in production
- CI/CD pipelines with Jenkins
Nice to have:
- Helm`;

test.describe("career tracker", () => {
  test("an application with a job description gets a gap analysis from evidence", async ({ page }) => {
    await page.goto("/career/applications");
    const form = page.locator("#add form");
    await form.getByRole("button", { name: "Save application" }).click();
    await expect(page).toHaveURL(/\/career\/applications$/); // required fields stop an empty submit

    await form.getByLabel("Company").fill("Northwind Cloud");
    await form.getByLabel("Role").fill("DevOps Engineer");
    await form.getByLabel("Salary listed").fill("10-14 LPA");
    await form.getByLabel("Job link").fill("https://jobs.example.com/devops-1");
    await form.getByLabel(/Job description/).fill(JD);
    await form.getByRole("button", { name: "Save application" }).click();
    await expect(page).toHaveURL(/\/career\/applications\/\d+$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("DevOps Engineer");

    const gap = page.getByTestId("gap-analysis");
    // Terraform and Azure are backed by the verified, evidenced project requirement from the earlier spec.
    await expect(gap.locator('tr[data-level="demonstrated"]')).toHaveCount(2);
    await expect(gap.locator('tr[data-skill="terraform"]')).toContainText("Demonstrated");
    await expect(gap.locator('tr[data-skill="jenkins"]')).toContainText("Not on your roadmap");
    await expect(gap.locator('tr[data-skill="docker"]')).toContainText("Gap");
    await expect(gap.locator('tr[data-skill="helm"]')).toContainText("preferred");
    await expect(gap).toContainText("asks for 3+ years");
    // The verified bullet is offered for this job, marked as already saved instead of offering to save it twice.
    const bullets = page.getByTestId("bullet-suggestions");
    await expect(bullets.getByLabel("Bullet text")).toHaveValue(/Configured Terraform remote state/);
    await expect(bullets).toContainText("matches terraform");
    await expect(bullets).toContainText("In your bank");
    await expect(bullets.getByRole("button", { name: "Save to bank" })).toHaveCount(0);
  });

  test("status changes, interview stages and statistics stay consistent", async ({ page }) => {
    await page.goto("/career/applications");
    await expect(page.getByTestId("applications-table").locator("tbody tr")).toHaveCount(1);
    await page.getByLabel("Status of DevOps Engineer at Northwind Cloud").selectOption("screening");
    await expect(successToast(page)).toContainText("Moved to Screening");
    await expect(page.getByText("1 of 1 sent got a reply")).toBeVisible();

    await page.getByRole("link", { name: "DevOps Engineer" }).click();
    await page.getByLabel("New stage").fill("Technical round 1");
    const soon = new Date(Date.now() + 2 * 86_400_000);
    await page.getByLabel("Interview date").last().fill(`${soon.getFullYear()}-${String(soon.getMonth() + 1).padStart(2, "0")}-${String(soon.getDate()).padStart(2, "0")}`);
    await page.getByRole("button", { name: "Add stage" }).click();
    await expect(successToast(page)).toContainText("Interview stage added");
    await expect(page.getByText("Interview", { exact: true }).first()).toBeVisible();

    // The interview now leads the Command Centre priorities and appears under deadlines.
    await page.goto("/");
    await expect(page.locator('[data-priority="interview"]').first()).toContainText("Prepare for Technical round 1 at Northwind Cloud");
    await expect(page.getByText("Technical round 1: Northwind Cloud")).toBeVisible();
    await page.goto("/career");
    await expect(page.getByText("1 of 1 reached interview")).toBeVisible();
  });

  test("invalid applications are rejected and the form keeps what was typed", async ({ page }) => {
    await page.goto("/career/applications");
    const form = page.locator("#add form");
    await form.getByLabel("Company").fill("Bad Fit Ltd");
    await form.getByLabel("Role").fill("SRE");
    await form.getByLabel(/^Fit/).evaluate((el: HTMLInputElement) => el.removeAttribute("max"));
    await form.getByLabel(/^Fit/).fill("9");
    await form.getByRole("button", { name: "Save application" }).click();
    await expect(errorToast(page)).toContainText("Fit is a score from 1 to 5");
    await expect(form.getByLabel("Company")).toHaveValue("Bad Fit Ltd");
    await expect(form.locator("p[role=alert]")).toContainText("Fit is a score from 1 to 5");
    await page.goto("/career/applications");
    await expect(page.getByTestId("applications-table").locator("tbody tr")).toHaveCount(1);
  });

  test("CSV import adds rows once and reports skipped lines", async ({ page }) => {
    await page.goto("/career/applications");
    const csv = "company,role,status,url,date_applied\nContoso,Cloud Engineer,applied,https://jobs.example.com/c1,2026-11-10\nFabrikam,Platform Engineer,manual,,\n,No company,applied,,\n";
    await page.getByLabel("Or paste CSV text").fill(csv);
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(successToast(page)).toContainText("2 added, 0 updated, 0 unchanged. 1 skipped (first: line 4, missing company or role)");
    await expect(page.getByTestId("applications-table").locator("tbody tr")).toHaveCount(3);
    await page.getByLabel("Or paste CSV text").fill(csv);
    await page.getByRole("button", { name: "Import", exact: true }).click();
    await expect(successToast(page)).toContainText("0 added, 0 updated, 2 unchanged");
    await expect(page.getByTestId("applications-table").locator("tbody tr")).toHaveCount(3);

    const exported = await (await page.request.get("/api/applications/export")).text();
    expect(exported).toContain("Contoso,Cloud Engineer");
    await page.goto("/career/companies");
    await expect(page.getByText("Fabrikam")).toBeVisible();
  });

  test("the standalone analyser and the in-hand estimator work", async ({ page }) => {
    await page.goto("/career/jd");
    await page.getByRole("button", { name: "Analyse" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("Paste the full job description");
    await page.getByLabel("Job description text").fill(JD);
    await page.getByRole("button", { name: "Analyse" }).click();
    await expect(page.getByTestId("gap-analysis")).toContainText("Terraform");

    await page.goto("/career/compensation");
    const estimator = page.getByTestId("ctc-estimator");
    await expect(estimator.getByTestId("in-hand")).toHaveText(/₹7\d,\d{3}/); // 10 LPA fixed
    await estimator.getByLabel(/Fixed CTC/).fill("20");
    await expect(estimator.getByTestId("in-hand")).toHaveText(/₹1,[34]\d,\d{3}/);
  });
});

test.describe("workbench", () => {
  test("the CIDR calculator computes ranges, splits and overlaps", async ({ page }) => {
    await page.goto("/workbench/cidr");
    await page.getByRole("button", { name: "Calculate" }).click();
    const result = page.getByTestId("cidr-result");
    await expect(result.getByRole("heading", { name: "10.20.0.0/22" })).toBeVisible();
    await expect(result).toContainText("1,022"); // usable hosts in a /22
    await expect(result).toContainText("10.20.3.0/24");
    await expect(result).toContainText("the first contains the second");
    await expect(result).toContainText("/26");

    await page.getByLabel("CIDR block").fill("10.0.0.300/24");
    await page.getByRole("button", { name: "Calculate" }).click();
    await expect(page.locator("p[role=alert]")).toContainText("each part must be 0 to 255");
  });

  test("checkers report findings and say how they were produced", async ({ page }) => {
    await page.goto("/workbench/yaml");
    await page.getByRole("button", { name: "Load a sample with problems" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("findings")).toContainText("Map keys must be unique");
    await expect(page.getByTestId("engines")).toContainText("Real tool");
    await page.getByRole("textbox", { name: "YAML" }).fill("name: web\nports:   [80, 443]\n");
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("findings")).toContainText("No findings");
    await expect(page.getByText("Formatted output")).toBeVisible();

    await page.goto("/workbench/dockerfile");
    await page.getByRole("button", { name: "Load a sample with problems" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("engines")).toContainText("Static analysis");
    await expect(page.getByTestId("findings")).toContainText("looks like a secret with a literal value");
    await expect(page.getByTestId("findings").locator('[data-severity="error"]')).toHaveCount(1);

    await page.goto("/workbench/kubernetes");
    await page.getByRole("button", { name: "Load a sample with problems" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("findings")).toContainText("does not match the pod template labels");
    await expect(page.getByText("Deployment/web")).toBeVisible();

    await page.goto("/workbench/terraform");
    await page.getByRole("button", { name: "Load a sample with problems" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("findings")).toContainText("TF004");
    await expect(page.locator("pre").filter({ hasText: 'name     = "rg-demo"' })).toBeVisible(); // aligned by the formatter

    await page.goto("/workbench/compose");
    await page.getByRole("button", { name: "Load a sample with problems" }).click();
    await page.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("findings")).toContainText("not declared under top-level “volumes”");
  });

  test("generators update as options change, and the references are searchable", async ({ page }) => {
    await page.goto("/workbench/github-actions");
    await expect(page.locator("pre").first()).toContainText("actions/setup-node@v4");
    await page.getByLabel("Stack").selectOption("terraform");
    await expect(page.locator("pre").first()).toContainText("hashicorp/setup-terraform@v3");
    await page.getByLabel("Deploy to").selectOption("aks");
    await expect(page.locator("pre").first()).toContainText("--atomic --timeout 5m");

    await page.goto("/workbench/azure-devops");
    await expect(page.locator("pre").first()).toContainText("HelmDeploy@1");
    await page.getByLabel("Deploy with").selectOption("none");
    await expect(page.locator("pre").first()).not.toContainText("stage: Deploy");

    await page.goto("/workbench/linux");
    await page.getByLabel("Search the reference").fill("inode");
    await expect(page.locator("[data-ref]")).toHaveCount(1);
    await expect(page.locator('[data-ref="df"]')).toBeVisible();
    await page.getByLabel("Search the reference").fill("zzzz");
    await expect(page.getByText("Nothing matches")).toBeVisible();
  });
});
