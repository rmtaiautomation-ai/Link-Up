import { expect, test } from "@playwright/test";

test("a remembered email does not silently leave the guest email form", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("rh_guest_email", "old-client@example.com"));
  const submissions: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") submissions.push(request.url());
  });
  await page.goto("/guest/join");
  await expect(page.getByRole("button", { name: "Join Meeting", exact: true })).toBeVisible();
  // The reported defect redirects after roughly two seconds; assert the form remains.
  await page.waitForTimeout(3000);
  await expect(page).toHaveURL(/\/guest\/join$/);
  await expect(page.getByLabel("Email address")).toHaveValue("");
  expect(submissions).toEqual([]);
});

test("an email link prefills an editable email without submitting it", async ({ page }) => {
  const submissions: string[] = [];
  page.on("request", (request) => {
    if (request.method() === "POST") submissions.push(request.url());
  });
  await page.goto("/guest/join?email=invited%40example.com");
  await expect(page.getByLabel("Email address")).toHaveValue("invited@example.com");
  await page.getByLabel("Email address").fill("different-client@example.com");
  await page.waitForTimeout(3000);
  await expect(page).toHaveURL(/\/guest\/join\?email=/);
  await expect(page.getByLabel("Email address")).toHaveValue("different-client@example.com");
  expect(submissions).toEqual([]);
});

test("a fresh guest form requires an email before Join is enabled", async ({ page }) => {
  await page.goto("/guest/join");
  await expect(page.getByLabel("Email address")).toHaveValue("");
  await expect(page.getByRole("button", { name: "Join Meeting", exact: true })).toBeDisabled();
  await page.getByLabel("Email address").fill("qa-client@example.com");
  await expect(page.getByRole("button", { name: "Join Meeting", exact: true })).toBeEnabled();
});
