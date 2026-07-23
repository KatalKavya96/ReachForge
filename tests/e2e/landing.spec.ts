import { expect, test } from "@playwright/test";

test("public product journey hands anonymous visitors into sign in", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: /Find leads that reply/i })).toBeVisible();
  await expect(page.getByRole("link", { name: /Enter your workspace/i })).toHaveAttribute("href", "/login?next=/app");

  await page.getByRole("link", { name: /Enter your workspace/i }).click();
  await expect(page).toHaveURL(/\/login\?next=\/app$/);
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
});

test("the workspace redirects anonymous visitors to sign in and preserves their destination", async ({ page }) => {
  await page.goto("/app");

  await expect(page).toHaveURL(/\/login\?next=%2Fapp$/);
  await expect(page.getByRole("button", { name: /Sign in to workspace/i })).toBeVisible();
});
