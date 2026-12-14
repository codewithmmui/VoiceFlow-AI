import { expect, test } from "@playwright/test";

test("a visitor can switch sample transcripts and reach downloads", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Stop typing\.\s*Start talking\./);
  await page.getByRole("button", { name: "Notes", exact: true }).click();
  await expect(page.getByText("1. Send the draft to Priya.", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: /Download for (Linux|macOS|Windows|your device)/ }).click();
  await expect(page.getByRole("heading", { name: "Find VoiceFlow for your device." })).toBeVisible();
});

test("mobile navigation opens the registration form", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByLabel("Open navigation").click();
  await page.getByRole("navigation", { name: "Mobile navigation" }).getByRole("link", { name: "Get started free" }).click();
  await expect(page.getByRole("heading", { name: "Create your workspace" })).toBeVisible();
  await expect(page.getByLabel("Email address")).toBeVisible();
});

test("registered user can save a dictionary entry and clear data", async ({ page }) => {
  test.skip(process.env.VOICEFLOW_TEST_API !== "1", "Requires a migrated API.");
  await page.goto("/register");
  await page.getByLabel("Name", { exact: true }).fill("Test User");
  await page.getByLabel("Email address").fill(`browser-${Date.now()}@example.com`);
  await page.getByLabel("Password").fill("browser-test-password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Dictation Studio" })).toBeVisible();
  await page.getByRole("link", { name: "Dictionary" }).click();
  await page.getByRole("button", { name: "Add word" }).click();
  await page.getByLabel("Spoken phrase").fill("Kuber net ease");
  await page.getByLabel("Preferred spelling").fill("Kubernetes");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByText("Kubernetes", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Delete my account" }).click();
  await page.getByLabel("Confirm your password").fill("browser-test-password");
  await page.getByRole("button", { name: "Permanently delete account" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(/Stop typing/);
});
