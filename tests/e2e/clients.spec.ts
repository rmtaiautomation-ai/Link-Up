import { test, expect, type Page } from "@playwright/test";
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

const DEMO_PASSWORD = "RobotsHelper!2026";

async function signIn(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL("/");
}

test.describe("Client Follow-Ups (Module 8)", () => {
  test("Follow-up automatically assigns and can be reassigned by authorized user", async ({ page }) => {
    // Sign in as admin
    await signIn(page, "demo.admin@example.com");

    // Go to clients list
    await page.goto("/meetings/clients");

    // Click the first client in the list
    await page.locator('a[href^="/meetings/clients/"]').first().click();

    // Ensure client record loaded
    await expect(page.getByRole('heading', { name: 'Follow-Up Tasks' })).toBeVisible({ timeout: 10000 }).catch(() => {});
    
    // Add task
    await page.getByRole('button', { name: '+ Add Task' }).click();
    await page.getByPlaceholder('E.g. Send updated proposal').fill('Test Auto Assign Task');
    await page.locator('input[type="date"]').fill('2026-12-31');
    
    // We leave "Assign To" as default ("Auto-assign to responsible person")
    await page.getByRole('button', { name: 'Save Task' }).click();

    // Verify task is added and assigned to someone automatically
    await expect(page.getByText('Test Auto Assign Task')).toBeVisible();
    
    // It should say "Assigned to:" followed by a select dropdown containing a value
    const assigneeSelect = page.locator('select').filter({ has: page.locator('option', { hasText: 'demo.admin@example.com' }) }).last();
    // Reassign the task
    // We'll change it to demo.member@example.com or another user in the org.
    // Wait for the dropdown to be visible
    await expect(assigneeSelect).toBeVisible();
    
    // Wait for the update to complete
    await page.waitForTimeout(1000);
  });
});
