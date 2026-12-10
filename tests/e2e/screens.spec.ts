import { test, expect, devices } from '@playwright/test';

const VIEWPORTS = {
  mobile: { ...devices['iPhone 13'], defaultBrowserType: undefined },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
} as const;
const PAGES = [
  ['home', '/'], ['place', '/places/palm-courtyard-kitchen-dev-seed'], ['feed', '/feed'], ['search', '/search?city=accra'],
  ['map', '/map'], ['contribute', '/contribute'], ['budget', '/budget?budget=300&people=2'], ['profile', '/u/dev_seed_ama'],
  ['photos', '/places/palm-courtyard-kitchen-dev-seed/photos'], ['login', '/login'], ['guidelines', '/guidelines'], ['not-found', '/places/nowhere-at-all'],
] as const;

for (const [vp, opts] of Object.entries(VIEWPORTS)) {
  test(`screenshots at ${vp}`, async ({ browser }) => {
    const { defaultBrowserType: _d, ...contextOpts } = opts as Record<string, unknown>;
    const ctx = await browser.newContext(contextOpts);
    const page = await ctx.newPage();
    for (const [name, path] of PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle').catch(() => {});
      // Responsive check: nothing may force horizontal scrolling. Compare with the configured
      // viewport, not innerWidth: mobile browsers widen the layout viewport to fit overflow.
      const width = page.viewportSize()!.width;
      expect(await page.evaluate(() => document.documentElement.scrollWidth), `${name} overflows at ${vp}`).toBeLessThanOrEqual(width);
      await page.screenshot({ path: `artifacts/screenshots/${vp}-${name}.png`, fullPage: true });
    }
    await ctx.close();
  });
}
