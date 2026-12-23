import { expect, test } from "@playwright/test";

test.describe("appearance", () => {
  test("System follows the computer, and Light or Dark is remembered", async ({ page }) => {
    const html = page.locator("html");
    const bg = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);

    // System (the default) has no forced theme and follows the computer's setting.
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto("/");
    await expect(html).not.toHaveAttribute("data-theme");
    const systemLight = await bg();
    await page.emulateMedia({ colorScheme: "dark" });
    expect(await bg()).not.toBe(systemLight);

    // Light, from the sidebar, wins over a dark computer and survives a reload.
    await page.locator("aside").getByRole("radio", { name: "Light theme" }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "light");
    expect(await bg()).toBe(systemLight);

    // The same switch in Settings, with words.
    await page.goto("/settings");
    await expect(page.getByRole("radio", { name: "Light" }).last()).toHaveAttribute("aria-checked", "true");
    await page.getByRole("main").getByRole("radio", { name: "Dark" }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.getByRole("main").getByRole("radio", { name: "System" }).click();
    await expect(html).not.toHaveAttribute("data-theme");
    await page.reload();
    await expect(html).not.toHaveAttribute("data-theme");
  });
});
