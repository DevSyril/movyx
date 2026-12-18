import { test, expect } from '@playwright/test';

/**
 * Android E2E tests - these require an Android emulator to be running
 * Run with: pnpm playwright test e2e/android.spec.ts --project=android
 * 
 * To set up Android emulator:
 * 1. Install Android Studio
 * 2. Create an AVD (API 24+)
 * 3. Start emulator: emulator -avd <avd_name>
 * 4. Build Tauri Android app: pnpm tauri android build
 * 5. Install on emulator: adb install <apk_path>
 */

const BASE_URL = 'http://localhost:1420';

test.describe.configure({ retries: 0 });

test('android: app launches', async ({ page }) => {
  // This test requires the Android app to be installed and running
  // The baseURL should be set to the Android app's webview
  // For now, this is a placeholder that will be configured in CI
  test.skip(!process.env.ANDROID_EMULATOR, 'Android emulator not configured');
  
  await page.goto(`${BASE_URL}/`);
  await expect(page.locator('text=Movyx')).toBeVisible({ timeout: 30000 });
});

test('android: search works', async ({ page }) => {
  test.skip(!process.env.ANDROID_EMULATOR, 'Android emulator not configured');
  
  await page.goto(`${BASE_URL}/#/search`);
  await page.fill('.ant-input-search input', 'matrix');
  await page.waitForTimeout(1500);
  await expect(page.locator('.ant-card')).toBeVisible({ timeout: 20000 });
});

test('android: watchlist works', async ({ page }) => {
  test.skip(!process.env.ANDROID_EMULATOR, 'Android emulator not configured');
  
  await page.goto(`${BASE_URL}/#/watchlist`);
  await expect(page.locator('h1:has-text("Watchlist")')).toBeVisible({ timeout: 20000 });
});

test('android: cinema nights works', async ({ page }) => {
  test.skip(!process.env.ANDROID_EMULATOR, 'Android emulator not configured');
  
  await page.goto(`${BASE_URL}/#/nights`);
  await expect(page.locator('h1:has-text("Soirées ciné")')).toBeVisible({ timeout: 20000 });
});
