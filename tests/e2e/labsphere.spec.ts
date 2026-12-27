import { test, expect } from '@playwright/test';

test.describe('LabSphere End-to-End Smoke Flow', () => {
  test('renders institutional login page and rejects invalid credentials', async ({ page }) => {
    await page.goto('/login');
    await expect(page.getByRole('heading', { name: /Sign in to LabSphere/i })).toBeVisible();
    await page.fill('#identifier', 'invalid@labsphere.edu.in');
    await page.fill('#password', 'WrongPass123!');
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page.getByText(/invalid credentials/i)).toBeVisible({ timeout: 10000 });
  });

  test('authenticated admin sees live institutional command center', async ({ page }) => {
    const email = process.env.E2E_ADMIN_EMAIL || 'admin@labsphere.edu.in';
    const password = process.env.E2E_ADMIN_PASSWORD;
    test.skip(!password, 'Set E2E_ADMIN_PASSWORD to run authenticated E2E test against seeded MySQL');

    await page.goto('/login');
    await page.fill('#identifier', email);
    await page.fill('#password', password!);
    await page.getByRole('button', { name: /Sign In/i }).click();
    await expect(page.getByRole('heading', { name: /Institutional Command Center/i })).toBeVisible();
    await expect(page.getByText(/Departments/i)).toBeVisible();
    await expect(page.getByText(/Active Equipment/i)).toBeVisible();
  });
});
