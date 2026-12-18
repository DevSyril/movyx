import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:1420';

test('cinema nights page loads correctly', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/nights`);
  await page.waitForLoadState('networkidle');
  
  // Verify page elements
  await expect(page.locator('h1:has-text("Soirées ciné")')).toBeVisible();
  await expect(page.locator('input[placeholder="Nom de la soirée (ex. Nuit SF chez Léa)"]')).toBeVisible();
  await expect(page.locator('button:has-text("Créer")')).toBeVisible();
  await expect(page.locator('text=À venir')).toBeVisible();
  
  // Verify date picker is present
  await expect(page.locator('.ant-picker')).toBeVisible();
});

test('cinema night form validation', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/nights`);
  await page.waitForLoadState('networkidle');
  
  // Button should be disabled initially
  const createBtn = page.locator('button:has-text("Créer")');
  await expect(createBtn).toBeDisabled();
  
  // Fill title only
  await page.fill('input[placeholder="Nom de la soirée (ex. Nuit SF chez Léa)"]', 'Test Night');
  await page.waitForTimeout(100);
  await expect(createBtn).toBeDisabled();
  
  // The date picker needs interaction - we can't easily test full form submission
  // without complex DatePicker interaction, so we just verify the form elements exist
  await expect(page.locator('.ant-picker-input input')).toBeVisible();
});
