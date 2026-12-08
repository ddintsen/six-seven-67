import { expect, test } from '@playwright/test';
import type { Browser, Page } from '@playwright/test';
import { connectAdena, MockChain } from './support/mockChain';

// Phones and upright tablets get the app shell. A touch device without the
// Adena extension cannot sign, and must say so at the action.
async function phone(browser: Browser, touch: boolean) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch });
  const page = await context.newPage();
  const problems: string[] = [];
  page.on('pageerror', error => problems.push(error.message));
  return { context, page, problems };
}
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Buy', exact: true });
const tab = (page: Page, name: string) => page.getByRole('navigation', { name: 'App', exact: true }).getByRole('link', { name, exact: true });

test('without a signing wallet a phone reads everything and says where buying happens', async ({ browser }) => {
  const { context, page, problems } = await phone(browser, true);
  const chain = new MockChain();
  await chain.installNetwork(page);
  await page.goto('/#/');
  await expect(tab(page, 'Take a side')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('banner').getByRole('button', { name: 'Read only on this device' })).toBeVisible();
  await tab(page, 'Markets').click();
  await expect(page.getByRole('heading', { level: 1, name: 'Markets', exact: true })).toBeVisible();
  await page.goto('/#/market/btc-vs-gold-2026');
  await page.locator('.trade-bar').getByRole('button', { name: 'Buy No 0.58', exact: true }).tap();
  await expect(sheet(page)).toBeVisible();
  await expect(sheet(page).getByText('Buying needs Adena, a Chrome extension on a computer. Nothing can be signed on this device.')).toBeVisible();
  await expect(sheet(page).getByRole('button', { name: /Connect Adena|Review trade/ })).toHaveCount(0);
  await expect(sheet(page).getByRole('button', { name: 'Copy the link', exact: true })).toBeVisible();
  // Back closes the sheet and stays on the market.
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/#\/market\/btc-vs-gold-2026$/);
  await tab(page, 'Portfolio').click();
  await expect(page.getByRole('heading', { name: 'Positions open on a computer' })).toBeVisible();
  await tab(page, 'Guide').click();
  await page.getByRole('navigation', { name: 'Guide', exact: true }).getByRole('link', { name: 'Contract', exact: true }).click();
  await expect(page).toHaveURL(/#\/contract$/);
  await expect(tab(page, 'Guide')).toHaveAttribute('aria-current', 'page');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(chain.calls).toEqual([]);
  expect(problems).toEqual([]);
  await context.close();
});

test('with Adena on a narrow screen the ticket and review are sheets that Back closes in turn', async ({ browser }) => {
  const { context, page, problems } = await phone(browser, false);
  const chain = new MockChain();
  await chain.install(page);
  await page.goto('/#/markets');
  await page.goto('/#/market/apple-new-line-2026');
  await connectAdena(page);
  const buy = page.locator('.trade-bar').getByRole('button', { name: /^Buy No/ });
  await buy.click();
  await sheet(page).getByLabel('Amount', { exact: true }).fill('0.42');
  await sheet(page).getByRole('button', { name: 'Review trade', exact: true }).click();
  const review = page.getByRole('dialog', { name: 'Review your position', exact: true });
  await expect(review).toBeVisible();
  await page.goBack();
  await expect(review).toBeHidden();
  await expect(sheet(page)).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toBeHidden();
  await expect(page).toHaveURL(/apple-new-line-2026$/);
  // The purchase itself works inside the sheet, and leaving from it is not a dead end.
  await buy.click();
  await sheet(page).getByRole('button', { name: 'Review trade', exact: true }).click();
  await review.getByRole('button', { name: 'Confirm in Adena', exact: true }).click();
  const confirmed = page.getByRole('dialog', { name: 'Position confirmed', exact: true });
  await expect(confirmed).toBeVisible();
  expect(chain.calls).toHaveLength(1);
  await confirmed.getByRole('link', { name: 'View portfolio', exact: true }).click();
  await expect(page).toHaveURL(/#\/portfolio$/);
  await expect(page.getByText('2.00 No shares', { exact: true })).toBeVisible();
  expect(problems).toEqual([]);
  await context.close();
});

test('the app can be installed', async ({ page, request }) => {
  await page.goto('/#/');
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', /manifest[.]webmanifest$/);
  const manifest = await (await request.get('/manifest.webmanifest')).json() as { display: string; icons: { src: string }[] };
  expect(manifest.display).toBe('standalone');
  for (const icon of manifest.icons) expect((await request.get(icon.src)).headers()['content-type']).toContain('image/png');
});
