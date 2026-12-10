import { test, devices } from '@playwright/test';

const VIEWPORTS = {
  mobile: { ...devices['iPhone 13'], defaultBrowserType: undefined },
  tablet: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2 },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
} as const;
const PAGES = [['home', '/'], ['place', '/places/palm-courtyard-kitchen-dev-seed'], ['search', '/search?q=cafe'], ['budget', '/budget?budget=300&people=2']] as const;

for (const [vp, opts] of Object.entries(VIEWPORTS)) {
  test(`screenshots at ${vp}`, async ({ browser }) => {
    const { defaultBrowserType: _d, ...contextOpts } = opts as Record<string, unknown>;
    const ctx = await browser.newContext(contextOpts);
    const page = await ctx.newPage();
    for (const [name, path] of PAGES) {
      await page.goto(path);
      await page.waitForLoadState('networkidle').catch(() => {});
      await page.screenshot({ path: `artifacts/screenshots/${vp}-${name}.png`, fullPage: true });
    }
    await ctx.close();
  });
}
