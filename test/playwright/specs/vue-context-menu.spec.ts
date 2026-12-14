import { expect, test, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
function diagnostics(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  return errors;
}

test('Vue Context Tree keeps typed selection, cell and row payloads, native controls and keyboard focus independent of flat CRUD', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/context-menu');
  const area = page.getByTestId('context-combinations');
  const table = area.getByTestId('context-combination-viewport');
  const rows = table.locator('tr[data-comins-row-data-index]');
  const selected = area.getByTestId('context-combination-selection');
  const payload = area.getByTestId('context-combination-payload');
  const menu = page.getByRole('menu', { name: 'Combination context menu', exact: true });
  const childScore = rows.nth(1).locator('td[data-comins-column-id="score"]');
  await expect(rows).toHaveCount(3);
  await area.getByRole('button', { name: 'Select two Rows', exact: true }).click();
  await expect(selected).toHaveText('[1,"1"]');
  await childScore.click({ button: 'right' });
  await expect(menu).toBeVisible();
  await expect(selected).toHaveText('[1,"1"]');
  await expect.poll(() => payload.textContent().then(value => JSON.parse(value!))).toMatchObject({
    kind: 'cell', rowId: '1', dataIndex: 1, index: 1, columnId: 'score', value: 20,
  });
  await page.keyboard.press('Escape');
  await expect(childScore).toBeFocused();
  await childScore.press('Shift+F10');
  await expect(menu.getByRole('menuitem', { name: 'View', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(area.getByTestId('context-combination-action')).toHaveText('View selected.');
  await expect(childScore).toBeFocused();
  await rows.nth(1).focus();
  await rows.nth(1).press('ContextMenu');
  await expect(menu).toBeVisible();
  await expect.poll(() => payload.textContent().then(value => JSON.parse(value!))).toMatchObject({ kind: 'row', rowId: '1', index: 1 });
  await page.keyboard.press('Escape');
  await area.getByRole('textbox', { name: 'Native context input', exact: true }).click({ button: 'right' });
  await expect(menu).toHaveCount(0);
  await table.getByRole('button', { name: 'Toggle tree row', exact: true }).click({ button: 'right' });
  await expect(menu).toHaveCount(0);
  await expect(selected).toHaveText('[1,"1"]');
  await expect(page.getByTestId('context-row-count')).toHaveText('30 Rows');
  await expect(page.getByTestId('context-data-preview')).toContainText('Right-clicked row or cell data appears here.');
  await page.screenshot({ path: testInfo.outputPath('vue-context-tree-combination.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('Vue Context Group heading is not a leaf and disabled Cell and Row guards preserve enabled targets', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/context-menu');
  const area = page.getByTestId('context-combinations');
  const mode = area.getByTestId('context-combination-mode');
  const table = area.getByTestId('context-combination-viewport');
  const rows = table.locator('tr[data-comins-row-data-index]');
  const selected = area.getByTestId('context-combination-selection');
  const payload = area.getByTestId('context-combination-payload');
  const menu = page.getByRole('menu', { name: 'Combination context menu', exact: true });
  await mode.selectOption('grouped');
  await table.locator('.comins-table__group-cell').click({ button: 'right' });
  await expect(menu).toHaveCount(0);
  await expect(selected).toHaveText('[]');
  await rows.nth(1).locator('td[data-comins-column-id="score"]').click({ button: 'right' });
  await expect(menu).toBeVisible();
  await expect.poll(() => payload.textContent().then(value => JSON.parse(value!))).toMatchObject({
    kind: 'cell', rowId: '1', dataIndex: 1, index: 1,
  });
  await page.keyboard.press('Escape');
  const blocked = rows.nth(2);
  await expect(blocked).toHaveAttribute('tabindex', '0');
  await expect(blocked.locator('td[data-comins-column-id="score"]')).toHaveAttribute('aria-disabled', 'true');
  await blocked.locator('td[data-comins-column-id="score"]').click({ button: 'right' });
  await expect(menu).toHaveCount(0);
  await expect(selected).toHaveText('["1"]');
  await blocked.locator('td[data-comins-column-id="name"]').click({ button: 'right' });
  await expect(menu).toBeVisible();
  await expect(selected).toHaveText('["blocked"]');
  await page.keyboard.press('Escape');
  await mode.selectOption('disabled');
  await expect(blocked).toHaveAttribute('aria-disabled', 'true');
  await expect(blocked).toHaveAttribute('tabindex', '-1');
  await rows.first().locator('td[data-comins-column-id="name"]').click({ button: 'right' });
  await page.keyboard.press('Escape');
  await blocked.locator('td').first().click({ button: 'right' });
  await expect(menu).toHaveCount(0);
  await expect(selected).toHaveText('[1]');
  await rows.first().focus();
  await rows.first().press('Shift+F10');
  await expect(menu).toBeVisible();
  await expect.poll(() => payload.textContent().then(value => JSON.parse(value!))).toMatchObject({ kind: 'row', rowId: 1, dataIndex: 0 });
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: '한', exact: true }).click();
  await expect(area.getByRole('heading')).toHaveText('Tree / Group / 비활성화 조합');
  await expect(page.getByTestId('context-row-count')).toHaveText('30 개 Row');
  await page.screenshot({ path: testInfo.outputPath('vue-context-group-disabled.png'), fullPage: true });
  await page.goto('/vue/examples/row');
  await expect(page.getByRole('menu')).toHaveCount(0);
  expect(errors).toEqual([]);
});
