import { test, expect } from '@playwright/test';
import { db, jpeg, signIn } from './helpers';

test.describe('signed-in contributor', () => {
  test.beforeEach(async ({ context }) => { await signIn(context, 'dev_seed_kofi'); });

  test('saves a place and finds it under Saved', async ({ page }) => {
    // dev_seed_kofi founded this place and has not saved it.
    await page.goto('/places/east-legon-book-bean-dev-seed');
    await page.waitForLoadState('networkidle');
    const save = page.getByRole('button', { name: 'Save', exact: true }).first();
    await expect(save).toHaveAttribute('aria-pressed', 'false');
    const done = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/places/'));
    await save.click();
    expect((await done).ok()).toBe(true);
    await expect(page.getByRole('button', { name: 'Saved', exact: true }).first()).toHaveAttribute('aria-pressed', 'true');
    await page.goto('/saved');
    await expect(page.getByRole('link', { name: /East Legon Book & Bean/ }).first()).toBeVisible();
  });

  test('posts photos with client compression, progress and server processing', async ({ page }) => {
    await page.goto('/places/ridge-garden-park-dev-seed/photos/new');
    await page.locator('input[type="file"]').first().setInputFiles({ name: 'park.jpg', mimeType: 'image/jpeg', buffer: await jpeg('park') });
    await expect(page.getByText(/Uploaded|Ready/i).first()).toBeVisible({ timeout: 30_000 });
    await page.getByLabel(/Caption for the visit/).fill('E2E: quiet morning walk');
    await page.getByLabel(/These are my own photos/).check();
    await page.getByRole('button', { name: 'Post photos' }).click();
    await expect(page).toHaveURL(/\/places\/ridge-garden-park-dev-seed/);
    await expect(page.getByText('E2E: quiet morning walk')).toBeVisible();
  });

  test('writes a review; spending is shown per person', async ({ page }) => {
    await page.goto('/places/kente-loom-gallery-dev-seed/review');
    await page.locator('label:has(input[name="rating"][value="4"])').click();
    await page.getByLabel('Your review').fill('E2E review: the weaving demonstration was the highlight, staff explained every pattern.');
    await page.getByLabel(/Total/).fill('120');
    await page.getByLabel('People').fill('2');
    await expect(page.getByText(/per person/)).toBeVisible();
    await page.getByRole('button', { name: 'Post review' }).click();
    await expect(page).toHaveURL(/kente-loom-gallery-dev-seed/);
    await expect(page.getByText(/E2E review: the weaving/)).toBeVisible();
  });

  test('cannot create an obvious duplicate of an existing place', async ({ page }) => {
    const sql = db();
    const [p] = await sql<{ lat: number; lng: number }[]>`select st_y(geog::geometry) as lat, st_x(geog::geometry) as lng from locations where slug = 'blue-shutter-cafe-dev-seed'`;
    await sql.end();
    await page.goto('/places/new');
    await page.getByLabel('Name').fill('Blue Shutter Cafe (dev seed)');
    await page.getByLabel('Category').selectOption('cafes');
    await page.getByLabel('City').selectOption('accra');
    await page.getByLabel('Neighbourhood or area').fill('Labone');
    // Use device location (granted + mocked) so the pin lands on the existing place.
    await page.context().grantPermissions(['geolocation']);
    await page.context().setGeolocation({ latitude: p!.lat, longitude: p!.lng });
    await page.getByRole('button', { name: /Use my location/ }).click();
    await expect(page.getByRole('heading', { name: /already on BeenThere/ })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Add this place' })).toBeDisabled();
  });
});

test('moderator can open the dashboard; members cannot', async ({ browser }) => {
  const member = await browser.newContext();
  await signIn(member, 'dev_seed_kofi');
  const mp = await member.newPage();
  expect((await mp.goto('/moderation'))?.status()).toBe(404);
  const mod = await browser.newContext();
  await signIn(mod, 'dev_seed_ama');
  const p = await mod.newPage();
  await p.goto('/moderation');
  await expect(p.getByRole('heading', { name: 'Moderation' })).toBeVisible();
  await p.goto('/moderation/log');
  await expect(p.getByRole('heading', { name: 'Audit log' })).toBeVisible();
});
