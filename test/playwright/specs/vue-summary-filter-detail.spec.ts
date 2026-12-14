import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
function diagnostics(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  return errors;
}
async function inventory(page: Page) {
  return page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({
    id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent,
  })));
}
async function filterPopup(table: Locator, column: string) {
  const trigger = table.getByRole('button', { name: `Filter ${column}`, exact: true });
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const id = await trigger.getAttribute('aria-controls');
  return table.page().locator(`[id="${id}"]`);
}
async function applyFilter(table: Locator, column: string, operator: string, value: string, upper?: string) {
  await table.getByRole('button', { name: `Filter ${column}`, exact: true }).click();
  const dialog = await filterPopup(table, column);
  await dialog.getByLabel('Filter operator', { exact: true }).selectOption(operator);
  const field = dialog.getByLabel('Filter value', { exact: true });
  if (await field.evaluate(node => node.tagName === 'SELECT')) await field.selectOption(value);
  else await field.fill(value);
  if (upper !== undefined) await dialog.getByLabel('Filter upper value', { exact: true }).fill(upper);
  await dialog.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(dialog).toHaveCount(0);
}
async function clearFilter(table: Locator, column: string) {
  await table.getByRole('button', { name: `Filter ${column}`, exact: true }).click();
  await (await filterPopup(table, column)).getByRole('button', { name: 'Clear', exact: true }).click();
}
const leaves = (table: Locator) => table.locator('tbody tr[data-comins-row-data-index]');

test('Vue Summary matches all four React cards with five exact aggregates, spans, VNode formats and row/cell style', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/examples/summary-row');
  await expect(page.getByTestId('feature-sample-card').first()).toBeVisible();
  const cards = await inventory(page);
  expect(cards).toHaveLength(4);
  await page.goto('/vue/examples/summary-row');
  await expect.poll(() => inventory(page)).toEqual(cards);
  const basic = page.getByTestId('vue-summary-basic');
  await expect(basic.locator('tfoot td')).toHaveText(['3', '10', '200', '1500', '70']);
  const colspan = page.getByTestId('vue-summary-colspan');
  await expect(colspan.locator('tfoot td')).toHaveText(['Grand Total', '2300', '80']);
  await expect(colspan.locator('tfoot td').first()).toHaveAttribute('colspan', '3');
  const format = page.getByTestId('vue-summary-format');
  await expect(format.locator('tfoot strong')).toHaveText('₩2,300');
  await expect(format.locator('tfoot td').last()).toHaveText('80.0 points');
  const style = page.getByTestId('vue-summary-style');
  await expect(style.locator('tfoot tr')).toHaveClass(/summary-row-highlight/);
  await expect(style.locator('tfoot tr')).toHaveCSS('font-weight', '800');
  await expect(style.getByTestId('summary-cell-amount')).toHaveAttribute('colspan', '2');
  await expect(style.getByTestId('summary-cell-amount')).toHaveCSS('text-align', 'right');
  await expect(style.getByTestId('summary-cell-amount')).toHaveText('2300');
  const widths = await basic.evaluate(root => ({
    header: [...root.querySelectorAll('thead th')].map(node => node.getBoundingClientRect().width),
    summary: [...root.querySelectorAll('tfoot td')].map(node => node.getBoundingClientRect().width),
  }));
  widths.header.forEach((width, index) => expect(Math.abs(width - widths.summary[index]!)).toBeLessThan(1));
  await page.getByRole('button', { name: '한', exact: true }).click();
  await expect(format.locator('tfoot td').last()).toHaveText('80.0점');
  await expect(colspan.locator('tfoot td').first()).toHaveText('총합');
  for (const id of ['summary-basic', 'summary-colspan', 'summary-format', 'summary-style']) {
    await page.locator(`[data-feature-option="${id}"]`).screenshot({ path: testInfo.outputPath(`vue-${id}-card.png`) });
  }
  await page.screenshot({ path: testInfo.outputPath('vue-summary-four-cards.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('Vue Filtering uses text number UTC date and Boolean AND rules, controlled summaries and clear/cancel', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/examples/column-filtering');
  await expect(page.getByTestId('feature-sample-card').first()).toBeVisible();
  const cards = await inventory(page);
  expect(cards).toHaveLength(2);
  await page.goto('/vue/examples/column-filtering');
  await expect.poll(() => inventory(page)).toEqual(cards);
  const table = page.getByTestId('vue-column-filtering-controlled');
  await expect(leaves(table)).toHaveCount(6);
  await expect(table.getByTestId('summary-cell-amount')).toHaveText('825');
  await applyFilter(table, 'amount', 'greaterThan', '120');
  await expect(leaves(table)).toHaveCount(3);
  await expect(table.getByTestId('summary-cell-amount')).toHaveText('530');
  await applyFilter(table, 'name', 'contains', 'ta');
  await expect(leaves(table)).toHaveCount(2);
  await expect(table.getByTestId('summary-cell-amount')).toHaveText('320');
  await applyFilter(table, 'joinedAt', 'between', '2026-03-01', '2026-03-31');
  await expect(leaves(table)).toHaveCount(1);
  await expect(leaves(table).first()).toContainText('Delta');
  await applyFilter(table, 'active', 'equals', 'false');
  await expect(leaves(table)).toHaveCount(1);
  const model = page.getByTestId('column-filtering-model');
  await expect.poll(() => model.textContent().then(value => JSON.parse(value!))).toEqual([
    { columnId: 'amount', operator: 'greaterThan', value: 120 },
    { columnId: 'name', operator: 'contains', value: 'ta' },
    { columnId: 'joinedAt', operator: 'between', value: '2026-03-01', valueTo: '2026-03-31' },
    { columnId: 'active', operator: 'equals', value: false },
  ]);
  await table.getByRole('button', { name: 'Filter name', exact: true }).click();
  const draft = await filterPopup(table, 'name');
  await draft.getByLabel('Filter value', { exact: true }).fill('Uncommitted');
  await draft.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(leaves(table)).toHaveCount(1);
  await expect(model).not.toContainText('Uncommitted');
  await applyFilter(table, 'active', 'equals', 'true');
  await expect(leaves(table)).toHaveCount(0);
  await expect(table.getByTestId('summary-cell-name')).toHaveText('0');
  for (const column of ['active', 'joinedAt', 'name', 'amount']) await clearFilter(table, column);
  await expect(leaves(table)).toHaveCount(6);
  await expect(model).toHaveText('[]');
  await table.locator('th[data-comins-column-id="amount"]').click();
  await expect(leaves(table).first()).toContainText('Beta');
  await expect(leaves(table).first()).toHaveAttribute('data-comins-row-data-index', '1');
  await page.screenshot({ path: testInfo.outputPath('vue-filter-four-kinds.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('Vue Filtering retains initial Active and empty Group positions and bounds the actual 100000-row filtered window @perf', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/column-filtering?fixture=large');
  const grouped = page.getByTestId('vue-column-filtering-grouping');
  await expect(leaves(grouped)).toHaveCount(3);
  await expect(grouped.locator('.comins-table__group-row')).toHaveCount(3);
  await expect(grouped.locator('.comins-table__group-row').nth(1)).toContainText('Empty');
  await expect(grouped.getByRole('button', { name: 'Move row', exact: true })).toHaveCount(0);
  await applyFilter(grouped, 'name', 'equals', 'Missing');
  await expect(leaves(grouped)).toHaveCount(0);
  await expect(grouped.locator('.comins-table__group-row')).toHaveCount(3);
  await clearFilter(grouped, 'name');
  await expect(leaves(grouped)).toHaveCount(3);
  const large = page.getByTestId('vue-column-filtering-virtual');
  await expect(page.getByTestId('column-filtering-virtual-count')).toHaveText('100000 source rows');
  await large.scrollIntoViewIfNeeded();
  await expect.poll(() => leaves(large).count()).toBeGreaterThan(0);
  expect(await leaves(large).count()).toBeLessThan(50);
  const body = large.locator('.comins-table__body-viewport');
  await body.evaluate(node => { node.scrollTop = node.scrollHeight; node.dispatchEvent(new Event('scroll')); });
  await expect(large.locator('tbody')).toContainText('Virtual filtered row 100000');
  expect(await leaves(large).count()).toBeLessThan(50);
  const amounts = await leaves(large).locator('td[data-comins-column-id="amount"]').allTextContents();
  expect(amounts.every(value => Number(value) > 98)).toBe(true);
  await large.screenshot({ path: testInfo.outputPath('vue-filter-large-end.png') });
  expect(errors).toEqual([]);
});

test('Vue fixed Detail keeps 240px, controlled owner ID, real paging, column layout and collapse actions', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/examples/row-expand');
  await expect(page.getByTestId('feature-sample-card').first()).toBeVisible();
  const cards = await inventory(page);
  expect(cards).toHaveLength(3);
  await page.goto('/vue/examples/row-expand');
  await expect.poll(() => inventory(page)).toEqual(cards);
  const card = page.locator('[data-feature-option="row-expand-fixed"]');
  const table = page.getByTestId('vue-row-expand-fixed');
  await expect(leaves(table)).toHaveCount(4);
  const previous = card.getByRole('button', { name: 'Previous Row Expand page', exact: true });
  const next = card.getByRole('button', { name: 'Next Row Expand page', exact: true });
  await expect(previous).toBeDisabled();
  await leaves(table).first().getByRole('button', { name: 'Toggle row detail', exact: true }).click();
  const detail = table.locator('.comins-table__row-detail');
  await expect(detail).toHaveCSS('height', '240px');
  await expect(table.getByTestId('fixed-detail-fixed-1')).toContainText('Stable owner id: fixed-1');
  await next.click();
  await expect(next).toBeDisabled();
  await expect(detail).toHaveCount(0);
  await expect(leaves(table).first()).toContainText('Epsilon');
  await previous.click();
  await expect(detail).toHaveCSS('height', '240px');
  await card.getByRole('button', { name: 'Move Status first and hide Age', exact: true }).click();
  await expect.poll(() => table.locator('thead th').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-column-id'))))
    .toEqual(['status', 'name', 'role', 'id']);
  await expect(table.locator('.comins-table__detail-cell')).toHaveAttribute('colspan', '4');
  await expect(detail).toContainText('Fixed Detail for Alpha');
  await table.getByTestId('fixed-detail-action-fixed-1').click();
  await expect(detail).toHaveCount(0);
  await card.getByRole('button', { name: 'Restore Columns', exact: true }).click();
  await leaves(table).nth(1).getByRole('button', { name: 'Toggle row detail', exact: true }).click();
  await expect(detail).toContainText('Fixed Detail for Beta');
  await card.getByRole('button', { name: 'Collapse all fixed Details', exact: true }).click();
  await expect(page.getByTestId('row-expand-fixed-state')).toHaveText('[]');
  await expect(detail).toHaveCount(0);
  await table.screenshot({ path: testInfo.outputPath('vue-detail-fixed-paging.png') });
  expect(errors).toEqual([]);
});

test('Vue auto and 960px tall Details remeasure real content and retain outer scrolling and native focus @perf', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/vue/examples/row-expand');
  const auto = page.getByTestId('vue-row-expand-auto');
  await auto.getByRole('button', { name: 'Toggle row detail', exact: true }).first().click();
  const detail = auto.locator('.comins-table__row-detail');
  const initialHeight = await detail.evaluate(node => node.getBoundingClientRect().height);
  await auto.getByTestId('auto-detail-grow-auto-1').click();
  await expect(auto.getByTestId('auto-detail-grown-content')).toBeVisible();
  await expect.poll(() => detail.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(initialHeight + 50);
  const grownHeight = await detail.evaluate(node => node.getBoundingClientRect().height);
  await page.setViewportSize({ width: 640, height: 900 });
  await expect.poll(() => detail.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(grownHeight);
  await expect(page.getByTestId('row-expand-auto-state')).toContainText('auto-1');
  const tall = page.getByTestId('vue-row-expand-tall');
  const frame = page.getByTestId('row-expand-tall-frame');
  await expect(frame).toHaveCSS('height', '480px');
  await expect(tall).toHaveCSS('height', '480px');
  await leaves(tall).nth(1).getByRole('button', { name: 'Toggle row detail', exact: true }).click();
  await expect(tall.locator('.comins-table__row-detail')).toHaveCSS('height', '960px');
  const body = tall.locator('.comins-table__body-viewport');
  await body.evaluate(node => { node.scrollTop = 700; node.dispatchEvent(new Event('scroll')); });
  await expect(tall.getByTestId('tall-detail-tall-owner')).toHaveCount(1);
  await tall.getByTestId('tall-detail-secondary-action').focus();
  await page.keyboard.press('Tab');
  await expect(tall.getByTestId('tall-detail-last-action')).toBeFocused();
  expect(await body.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
  await expect(page.getByTestId('row-expand-tall-state')).toContainText('tall-owner');
  await tall.screenshot({ path: testInfo.outputPath('vue-detail-tall-last-action.png') });
  await page.goto('/vue/examples/summary-row');
  await expect(page.getByTestId('auto-detail-grown-content')).toHaveCount(0);
  expect(errors).toEqual([]);
});
