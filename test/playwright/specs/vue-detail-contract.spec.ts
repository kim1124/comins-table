import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

async function start(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await initializePlaygroundLocale(page, 'en');
  await page.goto('/vue/examples/basic');
  await expect(page.getByTestId('data-table-viewport')).toBeVisible();
  const entry = fileURLToPath(new URL('../../fixtures/vue-detail-browser.ts', import.meta.url));
  await page.evaluate(async path => {
    const root = document.createElement('div'); root.id = 'detail-browser-root'; document.body.append(root);
    await import(path);
  }, `/@fs${entry}`);
  const primary = page.getByTestId('detail-primary'), secondary = page.getByTestId('detail-secondary');
  await expect(primary.locator('.comins-row-detail-expander')).toHaveCount(2);
  await expect(secondary.locator('.comins-row-detail-expander')).toHaveCount(1);
  return { primary, secondary, errors };
}
const regions = (host: Locator) => host.locator('.comins-table__row-detail[role="region"]');

test('Vue Details normalize browser heights and remeasure real growth and width changes', async ({ page }) => {
  const { primary, errors } = await start(page);
  const detail = regions(primary).first(), mode = primary.getByRole('combobox', { name: 'Detail height mode', exact: true });
  for (const value of ['default', 'auto', 'zero', 'negative', 'nan', 'infinity', 'negative-infinity']) {
    await mode.selectOption(value);
    await expect(detail).toBeAttached();
    expect(await detail.evaluate(element => (element as HTMLElement).style.height)).toBe('');
    await expect(primary.locator('tr[data-comins-detail-key]')).toHaveCount(2);
  }
  for (const value of [240, 960]) {
    await mode.selectOption(`fixed${value}`);
    await expect(detail).toHaveCSS('height', `${value}px`);
    await expect(primary.locator('tr[data-comins-detail-key]')).toHaveCount(0);
  }
  await mode.selectOption('default');
  const originalHeight = await detail.evaluate(element => element.getBoundingClientRect().height);
  await detail.getByRole('button', { name: 'Grow Detail content', exact: true }).click();
  await expect(detail.getByTestId('detail-grown-content')).toBeAttached();
  await expect.poll(() => detail.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(originalHeight + 100);
  const grownHeight = await detail.evaluate(element => element.getBoundingClientRect().height);
  await primary.getByRole('button', { name: 'Narrow Detail width', exact: true }).click();
  await expect.poll(() => detail.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(grownHeight + 50);
  await expect(primary.getByTestId('detail-expanded-ids')).toHaveText('[1,"1"]');
  await expect(primary.getByTestId('detail-original-unchanged')).toHaveText('true');
  expect(errors).toEqual([]);
});

test('Vue Detail relations remain unique across apps, preserve dormant owners and restore native focus', async ({ page }) => {
  const { primary, secondary, errors } = await start(page);
  const first = primary.locator('.comins-row-detail-expander').first();
  const ids: string[] = [];
  for (const host of [primary, secondary]) {
    const toggles = host.locator('.comins-row-detail-expander');
    for (let index = 0; index < await toggles.count(); index++) {
      const toggle = toggles.nth(index), region = regions(host).nth(index);
      const toggleId = await toggle.getAttribute('id'), regionId = await region.getAttribute('id');
      expect(toggleId).toBeTruthy(); expect(regionId).toBeTruthy();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(toggle).toHaveAttribute('aria-controls', regionId!);
      await expect(region).toHaveAttribute('aria-labelledby', toggleId!);
      await expect(region).toHaveAccessibleName('Toggle row detail');
      ids.push(toggleId!, regionId!);
    }
  }
  expect(new Set(ids).size).toBe(6);
  const secondaryToggle = secondary.locator('.comins-row-detail-expander');
  const numericId = await regions(secondary).getAttribute('id');
  await secondary.getByRole('button', { name: 'Change Detail page', exact: true }).click();
  await expect(secondary.locator('tr[data-comins-row-data-index]')).toContainText('String owner');
  const stringId = await regions(secondary).getAttribute('id');
  expect(stringId).not.toBe(numericId);
  expect(await page.evaluate(id => document.getElementById(id!), numericId)).toBeNull();
  await expect(secondary.getByTestId('detail-expanded-ids')).toHaveText('[1,"1"]');
  await secondary.getByRole('button', { name: 'Change Detail page', exact: true }).click();
  await expect(regions(secondary)).toHaveAttribute('id', numericId!);
  await expect(secondaryToggle).toHaveAttribute('aria-controls', numericId!);

  const primaryRegionId = await regions(primary).first().getAttribute('id');
  await regions(primary).first().getByRole('textbox', { name: 'Detail native input', exact: true }).focus();
  await regions(primary).first().getByRole('button', { name: 'Close this Detail', exact: true }).click();
  await expect(first).toBeFocused(); await expect(first).toHaveAttribute('aria-expanded', 'false');
  await expect(first).not.toHaveAttribute('aria-controls', /.+/);
  expect(await page.evaluate(id => document.getElementById(id!), primaryRegionId)).toBeNull();
  await expect(primary.getByTestId('detail-expanded-ids')).toHaveText('["1"]');
  await first.press('Enter'); await expect(first).toHaveAttribute('aria-expanded', 'true');
  await first.press('Space'); await expect(first).toHaveAttribute('aria-expanded', 'false');
  await expect(primary.locator('tr[aria-selected="true"]')).toHaveCount(0);
  await first.click(); await expect(first).toHaveAttribute('aria-expanded', 'true');
  await primary.getByRole('button', { name: 'Remove numeric owner', exact: true }).click();
  expect(await page.evaluate(id => document.getElementById(id!), primaryRegionId)).toBeNull();
  await expect(regions(primary)).toHaveCount(1);
  await expect(regions(secondary)).toHaveAttribute('id', numericId!);
  await expect(primary.getByTestId('detail-original-unchanged')).toHaveText('true');
  expect(errors).toEqual([]);
});
