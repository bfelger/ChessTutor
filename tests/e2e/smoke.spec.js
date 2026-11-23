// Spec: docs/adr/0004-testing-strategy.md
import { test, expect } from '@playwright/test';

test('page loads and #view is visible', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#view')).toBeVisible();
  await expect(page).toHaveTitle('Chess Tutor');
});
