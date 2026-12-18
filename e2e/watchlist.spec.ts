import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:1420';

test('watchlist page loads correctly', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/watchlist`);
  await page.waitForLoadState('networkidle');
  
  // Verify watchlist page elements
  await expect(page.locator('h1:has-text("Watchlist")')).toBeVisible();
  await expect(page.locator('.ant-tabs')).toBeVisible();
  await expect(page.locator('.ant-tabs-tab:has-text("À voir")')).toBeVisible();
  await expect(page.locator('.ant-tabs-tab:has-text("En cours")')).toBeVisible();
  await expect(page.locator('.ant-tabs-tab:has-text("Vu")')).toBeVisible();
  await expect(page.locator('.ant-select')).toBeVisible();
});

test('watchlist shows empty state initially', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/watchlist`);
  await page.waitForLoadState('networkidle');
  
  // Should show empty state with link to search
  await expect(page.locator('text=Rien ici pour l\'instant')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('a:has-text("Chercher un titre")')).toBeVisible();
});

test('watchlist tabs work', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/watchlist`);
  await page.waitForLoadState('networkidle');
  
  // Click on "En cours" tab
  await page.click('.ant-tabs-tab:has-text("En cours")');
  await expect(page.locator('.ant-tabs-tab-active:has-text("En cours")')).toBeVisible();
  
  // Click on "Vu" tab
  await page.click('.ant-tabs-tab:has-text("Vu")');
  await expect(page.locator('.ant-tabs-tab-active:has-text("Vu")')).toBeVisible();
  
  // Back to "À voir"
  await page.click('.ant-tabs-tab:has-text("À voir")');
  await expect(page.locator('.ant-tabs-tab-active:has-text("À voir")')).toBeVisible();
});

test('watchlist filter by kind dropdown opens', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/watchlist`);
  await page.waitForLoadState('networkidle');
  
  // Open kind filter dropdown
  await page.click('.ant-select-selector');
  await page.waitForTimeout(300);
  
  // Verify dropdown is open (check for dropdown container)
  await expect(page.locator('.ant-select-dropdown')).toBeVisible({ timeout: 5000 });
});
