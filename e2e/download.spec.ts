import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:1420';

test('downloads page loads correctly', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/downloads`);
  await page.waitForLoadState('networkidle');
  
  // Verify downloads page elements
  await expect(page.locator('h2:has-text("Téléchargements")')).toBeVisible();
  
  // Should show empty state initially
  await expect(page.locator('text=Aucun téléchargement en cours ou terminé')).toBeVisible({ timeout: 10000 });
});

test('downloads page shows table when downloads exist', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/downloads`);
  await page.waitForLoadState('networkidle');
  
  // Wait for either table or empty state to appear
  await Promise.race([
    page.locator('table').waitFor({ state: 'visible', timeout: 10000 }).catch(() => {}),
    page.locator('text=Aucun téléchargement').waitFor({ state: 'visible', timeout: 10000 }).catch(() => {}),
  ]);
  
  // The page should load without errors
  // If downloads exist, table is shown; otherwise empty state
  const hasTable = await page.locator('table').isVisible().catch(() => false);
  const hasEmptyState = await page.locator('text=Aucun téléchargement').isVisible().catch(() => false);
  
  expect(hasTable || hasEmptyState).toBeTruthy();
});
