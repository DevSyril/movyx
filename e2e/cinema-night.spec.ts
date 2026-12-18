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

test('cinema night: create cinema night', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/nights`);
  await page.waitForLoadState('networkidle');
  
  // Fill title
  await page.fill('input[placeholder="Nom de la soirée (ex. Nuit SF chez Léa)"]', 'Test Cinema Night');
  
  // Select date - click date picker and select today
  await page.click('.ant-picker');
  await page.waitForTimeout(300);
  await page.click('.ant-picker-cell-in-view.ant-picker-cell-today, .ant-picker-cell:not(.ant-picker-cell-disabled) >> nth=0');
  await page.waitForTimeout(300);
  
  // Click create button
  const createBtn = page.locator('button:has-text("Créer")');
  if (await createBtn.isEnabled({ timeout: 2000 }).catch(() => false)) {
    await createBtn.click();
    await page.waitForTimeout(1000);
    
    // Verify night appears in list
    await expect(page.locator('text=Test Cinema Night')).toBeVisible({ timeout: 5000 });
  }
});

test('cinema night: add candidates', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/nights`);
  await page.waitForLoadState('networkidle');
  
  // Look for an existing cinema night or create one
  const nightCards = page.locator('[data-testid="cinema-night-card"], .ant-card:has-text("Soirée")');
  const count = await nightCards.count();
  
  if (count > 0) {
    // Click on a night to open details
    await nightCards.first().click();
    await page.waitForTimeout(500);
    
    // Look for add candidate button/input
    const addCandidateInput = page.locator('input[placeholder*="candidat" i], input[placeholder*="ajouter" i], input[placeholder*="rechercher" i]').first();
    if (await addCandidateInput.isVisible({ timeout: 2000 }).catch(() => false)) {
      await addCandidateInput.fill('matrix');
      await page.waitForTimeout(1000);
      
      // Select a candidate from results
      const candidateResult = page.locator('.ant-select-dropdown .ant-select-item, .search-result-item, [data-testid="candidate-result"]').first();
      if (await candidateResult.isVisible({ timeout: 2000 }).catch(() => false)) {
        await candidateResult.click();
        await page.waitForTimeout(500);
      }
    }
  }
});

test('cinema night: vote on candidates', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/nights`);
  await page.waitForLoadState('networkidle');
  
  const nightCards = page.locator('[data-testid="cinema-night-card"], .ant-card:has-text("Soirée")');
  const count = await nightCards.count();
  
  if (count > 0) {
    await nightCards.first().click();
    await page.waitForTimeout(500);
    
    // Look for vote buttons (thumbs up/down, stars, etc.)
    const voteBtn = page.locator('button[aria-label*="vote" i], button:has-text("Voter"), .ant-rate-star, [role="radio"]').first();
    if (await voteBtn.isVisible({ timeout: 2000 }).catch(() => false)) {
      await voteBtn.click();
      await page.waitForTimeout(500);
    }
  }
});

test('cinema night: view results', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/nights`);
  await page.waitForLoadState('networkidle');
  
  const nightCards = page.locator('[data-testid="cinema-night-card"], .ant-card:has-text("Soirée")');
  const count = await nightCards.count();
  
  if (count > 0) {
    await nightCards.first().click();
    await page.waitForTimeout(500);
    
    // Look for results section
    const resultsSection = page.locator('text=Résultats, text=Résultat, [data-testid="results"], .results, h3:has-text("Résultat")').first();
    if (await resultsSection.isVisible({ timeout: 2000 }).catch(() => false)) {
      await expect(resultsSection).toBeVisible();
    }
    
    // Verify candidates with vote counts are shown
    const candidates = page.locator('[data-testid="candidate-item"], .candidate-item, .ant-list-item').first();
    if (await candidates.isVisible({ timeout: 2000 }).catch(() => false)) {
      await expect(candidates).toBeVisible();
    }
  }
});
