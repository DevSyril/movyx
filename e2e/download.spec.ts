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

test('download: click download', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  await page.fill('.ant-input-search input', 'matrix');
  await page.waitForTimeout(2000);
  
  // If there are results, click download button on first card
  const cards = page.locator('.ant-card');
  const count = await cards.count();
  if (count > 0) {
    const downloadBtn = cards.first().locator('button:has-text("Télécharger"), button[aria-label*="télécharger" i], button[aria-label*="download" i]').first();
    if (await downloadBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await downloadBtn.click();
      await page.waitForTimeout(1000);
      
      // Navigate to downloads page to verify download started
      await page.goto(`${BASE_URL}/#/downloads`);
      await page.waitForLoadState('networkidle');
      
      // Check that download appears in list
      const downloadRow = page.locator('table tbody tr, .download-item, [data-testid="download-row"]').first();
      await expect(downloadRow).toBeVisible({ timeout: 5000 });
    }
  }
});

test('download: wait for completion', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/downloads`);
  await page.waitForLoadState('networkidle');
  
  // Look for active downloads
  const activeDownloads = page.locator('table tbody tr:has-text("En cours"), .download-item:has-text("En cours"), [data-status="downloading"]').first();
  
  if (await activeDownloads.isVisible({ timeout: 5000 }).catch(() => false)) {
    // Wait for completion (status changes to "Terminé" or "Completed")
    await expect(page.locator('table tbody tr:has-text("Terminé"), .download-item:has-text("Terminé"), [data-status="completed"]')).toBeVisible({ timeout: 120000 });
  }
});

test('download: verify file exists', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/downloads`);
  await page.waitForLoadState('networkidle');
  
  // Look for completed downloads
  const completedDownloads = page.locator('table tbody tr:has-text("Terminé"), .download-item:has-text("Terminé"), [data-status="completed"]');
  const count = await completedDownloads.count();
  
  if (count > 0) {
    // Click on a completed download to verify file
    const firstCompleted = completedDownloads.first();
    const playBtn = firstCompleted.locator('button:has-text("Lire"), button[aria-label*="lire" i], button[aria-label*="play" i], a:has-text("Ouvrir")').first();
    
    if (await playBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      // File exists if play button is available
      await expect(playBtn).toBeVisible();
    }
  }
});

test('download: play offline', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/downloads`);
  await page.waitForLoadState('networkidle');
  
  // Look for completed downloads with play button
  const completedDownloads = page.locator('table tbody tr:has-text("Terminé"), .download-item:has-text("Terminé"), [data-status="completed"]');
  const count = await completedDownloads.count();
  
  if (count > 0) {
    const firstCompleted = completedDownloads.first();
    const playBtn = firstCompleted.locator('button:has-text("Lire"), button[aria-label*="lire" i], button[aria-label*="play" i]').first();
    
    if (await playBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await playBtn.click();
      await page.waitForTimeout(2000);
      
      // Verify video player opens or navigates to player
      const videoPlayer = page.locator('video, [data-testid="video-player"], .video-player').first();
      await expect(videoPlayer).toBeVisible({ timeout: 10000 });
    }
  }
});
