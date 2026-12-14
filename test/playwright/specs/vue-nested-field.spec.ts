import { fileURLToPath } from 'node:url';
import { expect, test, type Locator } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test('Vue nested fields keep browser content, sort/filter, clipboard and Fill values aligned', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  const entry = fileURLToPath(new URL('../../fixtures/vue-nested-field-browser.ts', import.meta.url));
  await initializePlaygroundLocale(page, 'en');
  await page.goto('/vue/examples/basic');
  await expect(page.getByTestId('data-table-viewport')).toBeVisible();
  // 실제 Vite HTML bootstrap의 refresh preamble을 준비한 뒤 독립 Vue fixture를 올린다.
  await page.evaluate(async path => {
    const root = document.createElement('div'); root.id = 'nested-root'; document.body.append(root);
    await import(path);
  }, `/@fs${entry}`);
  const host = page.locator('#nested-root');
  const rows = host.locator('tr[data-comins-row-data-index]');
  const cell = (index: number, id = 'score') => rows.nth(index).locator(`td[data-comins-column-id="${id}"]`);
  const state = async () => { await host.getByRole('button', { name: 'Read nested state', exact: true }).click();
    return host.getByTestId('nested-state').textContent().then(value => JSON.parse(value!)); };
  await expect(rows).toHaveCount(2);
  await expect(cell(0)).toHaveText('42');
  await expect(cell(0, 'formatted').locator('b')).toHaveText('format:42');
  await expect(cell(0, 'rendered').locator('i')).toHaveText('render:42');
  await cell(0, 'rendered').hover();
  await expect(page.getByRole('tooltip')).toHaveText('tooltip:42');
  await host.getByRole('button', { name: 'Sort Score', exact: true }).click();
  await expect(cell(0)).toHaveText('7');
  expect((await state()).sorted).toBeGreaterThan(0);
  await host.getByRole('button', { name: 'Toggle nested filter', exact: true }).click();
  await expect(rows).toHaveCount(1); await expect(cell(0)).toHaveText('42');
  expect((await state()).filterReads).toBeGreaterThan(0);
  await host.getByRole('button', { name: 'Toggle nested filter', exact: true }).click();
  await expect(rows).toHaveCount(2);
  await cell(0).click();
  await expect(host.locator('tr[aria-selected="true"]')).toHaveCount(0);
  await expect(host.locator('td[data-selected="true"]')).toHaveCount(1);
  await expect(cell(0)).toHaveAttribute('data-selected', 'true');
  const copy = await cell(0).evaluate(node => { const transfer = new DataTransfer();
    node.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: transfer }));
    return transfer.getData('text/plain'); });
  expect(copy).toBe('7');
  await paste(cell(0), '90');
  await expect(cell(0)).toHaveText('42'); await expect(cell(1)).toHaveText('90');
  expect((await state()).parsed).toBe(1);
  await cell(0).click(); await cell(1).click({ modifiers: ['Shift'] });
  await expect(host.locator('td[data-range-selected="true"]')).toHaveCount(2);
  await host.getByRole('button', { name: 'Fill nested down', exact: true }).click();
  await expect(cell(0)).toHaveText('42'); await expect(cell(1)).toHaveText('42');
  const result = await state();
  expect(result.commits).toBe(2); expect(result.filled).toBeGreaterThan(0);
  expect(result.originalUnchanged).toBe(true); expect(errors).toEqual([]);
});

async function paste(cell: Locator, value: string) {
  await cell.evaluate((node, text) => { const transfer = new DataTransfer(); transfer.setData('text/plain', text);
    node.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer }));
  }, value);
}
