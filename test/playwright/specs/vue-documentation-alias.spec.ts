import { expect, test } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

for (const locale of ['en', 'ko'] as const) {
  test(`Vue Filter documentation shows current nested callback configuration in ${locale}`, async ({ page }) => {
    await initializePlaygroundLocale(page, locale);
    const errors: string[] = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
    await page.goto('/vue/examples/column-filtering');
    const api = page.getByTestId('feature-api-table'); await expect(api).toBeVisible();
    for (const callback of ['onChangeModel', 'onChangeOpenColumnId']) {
      const row = api.locator('tbody tr').filter({ has: page.getByText(`columnFiltering.${callback}`, { exact: true }) });
      await expect(row).toHaveCount(1);
      await expect(row.locator('td').nth(1)).toContainText(`columnFiltering: { ${callback}: handle }`);
      await expect(row.locator('td').nth(1)).not.toContainText('no corresponding public Vue API');
      await expect(row.locator('td').nth(1)).not.toContainText('대응하지 않는 항목');
      await expect(row.locator('td').nth(1)).not.toContainText('controlled openColumnId is unavailable');
    }
    await expect(page.getByTestId('vue-parity-incomplete')).toBeVisible();
    expect(errors).toEqual([]);
  });
}
