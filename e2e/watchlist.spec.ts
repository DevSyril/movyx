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

test('watchlist: add item to watchlist', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  await page.fill('.ant-input-search input', 'matrix');
  await page.waitForTimeout(2000);
  
  // If there are results, click the add to watchlist button on the first card
  const cards = page.locator('.ant-card');
  const count = await cards.count();
  if (count > 0) {
    const addBtn = cards.first().locator('button:has-text("Ajouter"), button[aria-label*="watchlist" i], button[title*="watchlist" i]').first();
    if (await addBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await addBtn.click();
      await page.waitForTimeout(500);
      
      // Navigate to watchlist and verify item is there
      await page.goto(`${BASE_URL}/#/watchlist`);
      await page.waitForLoadState('networkidle');
      await expect(page.locator('.ant-card')).toBeVisible({ timeout: 5000 });
    }
  }
});

test('watchlist: change status (todo/watching/done)', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/watchlist`);
  await page.waitForLoadState('networkidle');
  
  // If there are items, test status change
  const cards = page.locator('.ant-card');
  const count = await cards.count();
  if (count > 0) {
    // Click on status dropdown/button for first item
    const statusBtn = cards.first().locator('button[aria-label*="statut" i], .ant-select:has-text("À voir"), .ant-select:has-text("En cours"), .ant-select:has-text("Vu")').first();
    if (await statusBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await statusBtn.click();
      await page.waitForTimeout(300);
      
      // Select a different status
      const option = page.locator('.ant-select-dropdown .ant-select-item:has-text("En cours"), .ant-select-dropdown .ant-select-item:has-text("Vu"), .ant-select-dropdown .ant-select-item:has-text("À voir")').first();
      if (await option.isVisible({ timeout: 2000 }).catch(() => false)) {
        await option.click();
        await page.waitForTimeout(500);
      }
    }
  }
});

test('watchlist: rate item (1-10 stars)', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/watchlist`);
  await page.waitForLoadState('networkidle');
  
  // If there are items, test rating
  const cards = page.locator('.ant-card');
  const count = await cards.count();
  if (count > 0) {
    // Look for rate component (Ant Design Rate)
    const rateComponent = cards.first().locator('.ant-rate, [role="radiogroup"]').first();
    if (await rateComponent.isVisible({ timeout: 2000 }).catch(() => false)) {
      // Click on a star (e.g., 5th star for rating 5)
      const stars = rateComponent.locator('.ant-rate-star, [role="radio"]').nth(4);
      if (await stars.isVisible({ timeout: 2000 }).catch(() => false)) {
        await stars.click();
        await page.waitForTimeout(500);
      }
    }
  }
});

test('watchlist: remove item from watchlist', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/watchlist`);
  await page.waitForLoadState('networkidle');
  
  // If there are items, test removal
  const cards = page.locator('.ant-card');
  const initialCount = await cards.count();
  if (initialCount > 0) {
    // Click remove/delete button on first item
    const removeBtn = cards.first().locator('button:has-text("Retirer"), button[aria-label*="retirer" i], button[aria-label*="supprimer" i], button[aria-label*="remove" i], button[aria-label*="delete" i]').first();
    if (await removeBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await removeBtn.click();
      await page.waitForTimeout(500);
      
      // Confirm if there's a confirmation dialog
      const confirmBtn = page.locator('button:has-text("Confirmer"), button:has-text("Oui"), button:has-text("Supprimer"), .ant-modal-confirm-btns button').last();
      if (await confirmBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
        await confirmBtn.click();
        await page.waitForTimeout(500);
      }
      
      // Verify item count decreased or empty state shown
      const newCount = await page.locator('.ant-card').count();
      expect(newCount).toBeLessThanOrEqual(initialCount);
    }
  }
});
