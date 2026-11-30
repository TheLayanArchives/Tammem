import { expect, test } from '@playwright/test';

test('prototype home opens without an authenticated Django session', async ({ page }) => {
  await page.goto('/home?demo=sample');

  await expect(page).toHaveURL(/\/home\?demo=sample$/);
  await expect(page.locator('.prototype-preview-banner')).toBeVisible();
  await expect(page.locator('.hero__title')).toBeVisible();
});

test('prototype mode persists when navigating to My Businesses', async ({ page }) => {
  await page.goto('/home?demo=sample');
  await page.locator('.app-header__nav a').nth(1).click();

  await expect(page).toHaveURL(/\/businesses\?demo=sample$/);
  await expect(page.locator('.prototype-preview-banner')).toBeVisible();
  await expect(page.locator('.businesses-page')).toBeVisible();
});

test('sample café monitoring dashboard renders its mock data', async ({ page }) => {
  await page.goto('/businesses/12/dashboard?demo=sample');

  await expect(page.locator('.prototype-preview-banner')).toBeVisible();
  await expect(page.locator('.dash-body')).toBeVisible();
  await expect(page.locator('.dash-body')).toContainText(/sample|illustrative|demo|تجريبية/i);
});
