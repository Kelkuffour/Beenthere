import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const a11y = async (page: import('@playwright/test').Page) => {
  const r = await new AxeBuilder({ page: page as unknown as ConstructorParameters<typeof AxeBuilder>[0]['page'] }).withTags(['wcag2a', 'wcag2aa']).exclude('.leaflet-container').analyze();
  const serious = r.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(', ')}`)).toEqual([]);
};

test('home shows community sections and passes accessibility checks', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('See somewhere new');
  await expect(page.getByText('(dev seed)').first()).toBeVisible();
  await a11y(page);
});

test('search tolerates typos and opens a place profile', async ({ page }) => {
  await page.goto('/search?q=waakey');
  const link = page.getByRole('link', { name: /Gold Coast Waakye Corner/ }).first();
  await expect(link).toBeVisible();
  await link.click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Gold Coast Waakye Corner');
  await expect(page.getByText(/First (discovered|added) by/i)).toBeVisible();
  await a11y(page);
});

test('place gallery opens a fullscreen viewer', async ({ page }) => {
  await page.goto('/places/blue-shutter-cafe-dev-seed/photos');
  await page.getByRole('button', { name: /Open photo 1/ }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await page.keyboard.press('ArrowRight');
  await expect(dialog.getByText(/^2 \//)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('budget discovery is honest about the data', async ({ page }) => {
  await page.goto('/budget?budget=400&people=2&city=accra');
  await expect(page.getByText(/per person/).first()).toBeVisible();
  await expect(page.getByText(/community spending reports/i)).toBeVisible();
});

test('signed-out visitors are sent to sign in for contribution pages, and moderation is hidden', async ({ page }) => {
  await page.goto('/places/new');
  await expect(page).toHaveURL(/\/login\?next=%2Fplaces%2Fnew/);
  const res = await page.goto('/moderation');
  expect(res?.status()).toBe(404);
});

test('missing places return a real 404', async ({ page }) => {
  const res = await page.goto('/places/no-such-place-anywhere');
  expect(res?.status()).toBe(404);
  await expect(page.getByRole('heading', { name: /Nobody’s been here yet/ })).toBeVisible();
});

test('unsafe redirect targets are ignored on sign-in page', async ({ page }) => {
  await page.goto('/login?next=//evil.example.com');
  await expect(page.locator('input[name="next"]')).toHaveValue('/');
});

test('security headers are present', async ({ request }) => {
  const res = await request.get('/');
  const h = res.headers();
  expect(h['content-security-policy']).toContain("frame-ancestors 'none'");
  expect(h['content-security-policy']).toMatch(/script-src 'self' 'nonce-/);
  expect(h['x-content-type-options']).toBe('nosniff');
  expect(h['referrer-policy']).toBeTruthy();
});

test('upload API rejects anonymous and cross-origin requests', async ({ request }) => {
  const anon = await request.post('/api/uploads', { multipart: { file: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') } } });
  expect([401, 403]).toContain(anon.status());
  const cross = await request.post('/api/uploads', { headers: { origin: 'https://evil.example.com' }, multipart: { file: { name: 'a.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('x') } } });
  expect(cross.status()).toBe(403);
});

for (const [name, path] of [
  ['place profile', '/places/palm-courtyard-kitchen-dev-seed'],
  ['feed', '/feed'],
  ['search', '/search?city=accra'],
  ['map', '/map'],
  ['contribute', '/contribute'],
  ['budget', '/budget?budget=300&people=2'],
  ['profile', '/u/dev_seed_ama'],
  ['sign in', '/login'],
  ['guidelines', '/guidelines'],
] as const) {
  test(`${name} passes accessibility checks`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle').catch(() => {});
    await a11y(page);
  });
}

test('search suggestions offer places as you type', async ({ page }) => {
  await page.goto('/search');
  const box = page.getByRole('combobox');
  await box.fill('waakye');
  await expect(page.getByRole('option', { name: /Gold Coast Waakye Corner/ })).toBeVisible();
  await box.press('ArrowDown');
  await box.press('ArrowDown');
  await box.press('Enter');
  await expect(page).toHaveURL(/\/places\/gold-coast-waakye-corner-dev-seed/);
});

test('feed filters switch between discover, recent and trending', async ({ page }) => {
  await page.goto('/feed');
  const filters = page.getByRole('navigation', { name: 'Feed filter' });
  await expect(filters.getByRole('link', { name: 'Discover' })).toHaveAttribute('aria-current', 'page');
  await filters.getByRole('link', { name: 'Recent' }).click();
  await expect(page).toHaveURL(/tab=recent/);
  await expect(page.getByRole('article').first()).toBeVisible();
  await filters.getByRole('link', { name: 'Trending' }).click();
  await expect(page).toHaveURL(/tab=trending/);
});

test('contribute starts by finding an existing place', async ({ page }) => {
  await page.goto('/contribute');
  await page.getByLabel('Which place did you visit?').fill('blue shutter');
  await expect(page.getByText(/Blue Shutter Café/).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'Add a new place' })).toBeVisible();
});

test('map lists places and opens a preview from the list sheet', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/map');
  const sheet = page.locator('[aria-controls="map-sheet-list"]');
  await expect(sheet).toContainText(/places? in this area/, { timeout: 15_000 });
  const box = await sheet.boundingBox();
  expect(box!.width).toBeLessThanOrEqual(390);
  await sheet.click();
  await expect(page.locator('#map-sheet-list').getByRole('link').first()).toBeVisible();
});
