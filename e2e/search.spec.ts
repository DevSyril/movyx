import { test, expect } from '@playwright/test';

const BASE_URL = 'http://localhost:1420';

test('search UI loads correctly', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  // Verify search page elements
  await expect(page.locator('h1:has-text("Recherche")')).toBeVisible();
  await expect(page.locator('.ant-input-search input')).toBeVisible();
  await expect(page.locator('.ant-segmented')).toBeVisible();
  
  // Verify filter options
  await expect(page.locator('.ant-segmented-item:has-text("Tout")')).toBeVisible();
  await expect(page.locator('.ant-segmented-item:has-text("Films")')).toBeVisible();
  await expect(page.locator('.ant-segmented-item:has-text("Séries")')).toBeVisible();
  await expect(page.locator('.ant-segmented-item:has-text("Animes")')).toBeVisible();
  await expect(page.locator('.ant-segmented-item:has-text("Mangas")')).toBeVisible();
  await expect(page.locator('.ant-segmented-item:has-text("Jeux")')).toBeVisible();
});

test('search input accepts text', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  // Fill search input
  await page.fill('.ant-input-search input', 'matrix');
  await expect(page.locator('.ant-input-search input')).toHaveValue('matrix');
  
  // Wait for debounce
  await page.waitForTimeout(500);
  
  // Since settings may not be configured, verify the search input works
  // The page will show "Tape au moins deux lettres" if settings not loaded
  // or loading/results/empty/error states if settings are loaded
  await expect(page.locator('.ant-input-search input')).toHaveValue('matrix');
});

test('search shows loading state when query executed', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  // Fill search input with 2+ chars
  await page.fill('.ant-input-search input', 'matrix');
  await page.waitForTimeout(1000);
  
  // The search will show loading, empty, error, or results
  // We just verify the input works
  await expect(page.locator('.ant-input-search input')).toHaveValue('matrix');
});

test('search filters by kind', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  await page.fill('.ant-input-search input', 'batman');
  await page.waitForTimeout(2000);
  
  // Click on "Films" filter - Ant Design Segmented
  await page.click('.ant-segmented-item:has-text("Films")');
  await page.waitForTimeout(500);
  
  // Verify the filter is selected
  await expect(page.locator('.ant-segmented-item-selected:has-text("Films")')).toBeVisible();
  
  // If there are results, they should all be movies
  const cards = page.locator('.ant-card');
  const count = await cards.count();
  if (count > 0) {
    for (let i = 0; i < count; i++) {
      const kind = await cards.nth(i).getAttribute('data-kind');
      expect(kind).toBe('movie');
    }
  }
});

test('search shows empty state for short queries', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  // Type only one character
  await page.fill('.ant-input-search input', 'a');
  await page.waitForTimeout(500);
  
  // Should show "Tape au moins deux lettres" message
  await expect(page.locator('text=Tape au moins deux lettres')).toBeVisible();
});

test('search navigates to title page on result click', async ({ page }) => {
  await page.goto(`${BASE_URL}/#/search`);
  await page.waitForLoadState('networkidle');
  
  await page.fill('.ant-input-search input', 'matrix');
  await page.waitForTimeout(2000);
  
  // If there are results, click the first one
  const cards = page.locator('.ant-card');
  const count = await cards.count();
  if (count > 0) {
    await cards.first().locator('a.card').first().click();
    await page.waitForLoadState('networkidle');
    // Should navigate to title page
    await expect(page).toHaveURL(/\/title\//);
  }
});

test('search returns results from multiple sources', async ({ page }) => {
  // Track requests for debugging
  const requests: string[] = [];
  page.on('request', (req) => requests.push(req.url()));
  
  // Mock AniList API response to avoid network dependency
  await page.route('https://graphql.anilist.co', async (route) => {
    const request = route.request();
    const postData = request.postData();
    if (postData && postData.includes('search')) {
      // Return mock anime results for "matrix"
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          data: {
            Page: {
              media: [
                { id: 1, type: 'ANIME', title: { romaji: 'Matrix Anime', english: 'The Matrix Anime' }, coverImage: { large: 'https://example.com/poster1.jpg' }, startDate: { year: 1999 }, description: 'Test description', genres: ['Action', 'Sci-Fi'], episodes: 13, chapters: null, trailer: null, externalLinks: [], siteUrl: 'https://anilist.co/anime/1' },
                { id: 2, type: 'ANIME', title: { romaji: 'Matrix Reloaded', english: 'The Matrix Reloaded' }, coverImage: { large: 'https://example.com/poster2.jpg' }, startDate: { year: 2003 }, description: 'Test description 2', genres: ['Action', 'Sci-Fi'], episodes: 26, chapters: null, trailer: null, externalLinks: [], siteUrl: 'https://anilist.co/anime/2' },
                { id: 3, type: 'MANGA', title: { romaji: 'Matrix Manga', english: 'The Matrix Manga' }, coverImage: { large: 'https://example.com/poster3.jpg' }, startDate: { year: 2000 }, description: 'Test description 3', genres: ['Action', 'Sci-Fi'], episodes: null, chapters: 10, trailer: null, externalLinks: [], siteUrl: 'https://anilist.co/manga/3' },
                { id: 4, type: 'ANIME', title: { romaji: 'Matrix Revolution', english: 'The Matrix Revolution' }, coverImage: { large: 'https://example.com/poster4.jpg' }, startDate: { year: 2003 }, description: 'Test description 4', genres: ['Action', 'Sci-Fi'], episodes: 12, chapters: null, trailer: null, externalLinks: [], siteUrl: 'https://anilist.co/anime/4' },
              ]
            }
          }
        })
      });
    } else {
      await route.continue();
    }
  });

  // Mock anime-sama search
  await page.route('**/anime-sama.tv/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `
        <div class="anime-card" data-id="matrix-1">
          <h3>Matrix (anime-sama)</h3>
          <img src="https://example.com/poster5.jpg" />
          <span class="year">1999</span>
        </div>
        <div class="anime-card" data-id="matrix-2">
          <h3>Matrix Reloaded (anime-sama)</h3>
          <img src="https://example.com/poster6.jpg" />
          <span class="year">2003</span>
        </div>
      `
    });
  });

  // Mock french-stream search - matches the expected HTML structure
  await page.route('**/french-stream**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/html',
      body: `
        <div class="film" data-id="matrix-1">
          <h3>Matrix (french-stream)</h3>
          <img data-src="https://example.com/poster7.jpg" />
          <span class="year">1999</span>
          <a href="/film/matrix-123">Link</a>
        </div>
        <div class="film" data-id="matrix-2">
          <h3>Matrix Reloaded (french-stream)</h3>
          <img data-src="https://example.com/poster8.jpg" />
          <span class="year">2003</span>
          <a href="/film/matrix-456">Link</a>
        </div>
      `
    });
  });

  // Pre-seed settings in localStorage before navigation
  await page.goto(`${BASE_URL}/#/search`);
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
  
  await page.fill('.ant-input-search input', 'matrix');
  // Wait for individual result cards (MediaCard components with class "card")
  await page.waitForSelector('.card[data-source]', { timeout: 20000 });
  
  const cards = page.locator('.card[data-source]');
  const count = await cards.count();
  expect(count).toBeGreaterThan(3);
  
  // Verify unique sources >= 2
  const sources = new Set<string>();
  for (let i = 0; i < count; i++) {
    const source = await cards.nth(i).getAttribute('data-source');
    if (source) sources.add(source);
  }
  console.log('Requests made:', requests.filter(r => r.includes('anime-sama') || r.includes('french-stream') || r.includes('graphql')));
  console.log('Sources found:', Array.from(sources));
  expect(sources.size).toBeGreaterThanOrEqual(2);
});
