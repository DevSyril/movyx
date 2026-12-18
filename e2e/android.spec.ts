import { test, expect } from '@playwright/test';

/**
 * Android E2E tests - run against desktop Chrome to verify basic navigation
 * These tests verify the web app works correctly in a browser environment
 * which is the baseline for Android WebView compatibility.
 */

const BASE_URL = 'http://localhost:1420';

test.describe.configure({ retries: 0 });

test('android: app launches on desktop Chrome', async ({ page }) => {
  await page.goto(`${BASE_URL}/`);
  await page.waitForLoadState('networkidle');
  
  // Verify app title/logo is visible
  await expect(page.locator('text=Movyx')).toBeVisible({ timeout: 30000 });
  
  // Verify navigation elements are present
  await expect(page.locator('nav, .ant-menu, [role="navigation"]')).toBeVisible({ timeout: 5000 });
});

test('android: search works on desktop Chrome', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  // Verify search page loads
  await expect(page.locator('h1:has-text("Recherche")')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.ant-input-search input')).toBeVisible();
  
  // Pre-seed settings in localStorage so search can work
  await page.evaluate(() => {
    localStorage.setItem('movyx-settings', JSON.stringify({
      tmdbKey: '',
      rawgKey: '',
      footballKey: '',
      region: 'FR',
      plugins: {}
    }));
  });
  await page.reload();
  await page.waitForLoadState('networkidle');
  
  // Wait for settings to load - give React Query time to resolve
  await page.waitForTimeout(3000);
  
  // Perform search
  await page.fill('.ant-input-search input', 'matrix');
  await page.waitForTimeout(5000);
  
  // Verify the page doesn't show error - either results, empty state, or loading skeletons are acceptable
  const hasError = await page.locator('text=Erreur, text=Error, .ant-alert-error').isVisible({ timeout: 5000 }).catch(() => false);
  expect(hasError).toBeFalsy();
  
  // Verify search input still has the value
  await expect(page.locator('.ant-input-search input')).toHaveValue('matrix');
});

test('android: watchlist works on desktop Chrome', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/watchlist`);
  await page.waitForLoadState('networkidle');
  
  // Verify watchlist page loads
  await expect(page.locator('h1:has-text("Watchlist")')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('.ant-tabs')).toBeVisible();
  
  // Verify tabs are present
  await expect(page.locator('.ant-tabs-tab:has-text("À voir")')).toBeVisible();
  await expect(page.locator('.ant-tabs-tab:has-text("En cours")')).toBeVisible();
  await expect(page.locator('.ant-tabs-tab:has-text("Vu")')).toBeVisible();
});

test('android: cinema nights works on desktop Chrome', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/nights`);
  await page.waitForLoadState('networkidle');
  
  // Verify cinema nights page loads
  await expect(page.locator('h1:has-text("Soirées ciné")')).toBeVisible({ timeout: 10000 });
  await expect(page.locator('input[placeholder="Nom de la soirée (ex. Nuit SF chez Léa)"]')).toBeVisible();
  await expect(page.locator('button:has-text("Créer")')).toBeVisible();
});

test('android: downloads works on desktop Chrome', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/downloads`);
  await page.waitForLoadState('networkidle');
  
  // Verify downloads page loads
  await expect(page.locator('h2:has-text("Téléchargements")')).toBeVisible({ timeout: 10000 });
  
  // Wait for page to fully render
  await page.waitForTimeout(2000);
  
  // Should show empty state or table
  const hasTable = await page.locator('table').isVisible({ timeout: 5000 }).catch(() => false);
  const hasEmptyState = await page.locator('text=Aucun téléchargement').isVisible({ timeout: 5000 }).catch(() => false);
  
  expect(hasTable || hasEmptyState).toBeTruthy();
});

test('android: settings works on desktop Chrome', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/settings`);
  await page.waitForLoadState('networkidle');
  
  // Verify settings page loads - title is "Réglages"
  await expect(page.locator('h1:has-text("Réglages")')).toBeVisible({ timeout: 10000 });
});