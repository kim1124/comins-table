import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
const dataRows = (table: Locator) => table.locator('tr[data-comins-row-data-index]');
function diagnostics(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['error', 'warning'].includes(message.type())) errors.push(message.text()); });
  return errors;
}

test('Vue Basic uses the exact thirty-row three-column React card with stable sorting and selection', async ({ page }) => {
  const errors = diagnostics(page);
  await page.goto('/examples/basic');
  const react = page.getByTestId('data-table-viewport');
  await expect(dataRows(react)).toHaveCount(30);
  // React assigns this test id to its body viewport; the header is a sibling.
  const reactRoot = react.locator('xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " comins-table ")][1]');
  await expect(reactRoot.locator('th[data-comins-column-id]')).toHaveCount(3);
  const headers = await reactRoot.locator('th[data-comins-column-id]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-column-id')));
  expect(headers).toEqual(['name', 'age', 'role']);
  await page.goto('/vue/examples/basic');
  const table = page.getByTestId('data-table-viewport');
  const rows = dataRows(table);
  await expect(rows).toHaveCount(30);
  expect(await table.locator('th[data-comins-column-id]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-column-id')))).toEqual(headers);
  await expect(page.locator('[data-feature-option]')).toHaveAttribute('data-feature-option', 'basic');
  await expect(rows.first()).toContainText('Data 1');
  await table.getByRole('button', { name: 'Sort age', exact: true }).click();
  await expect(rows.first()).toHaveAttribute('data-comins-row-data-index', '3');
  await rows.first().locator('td').first().click();
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
  await table.getByRole('button', { name: 'Sort age', exact: true }).click();
  await expect(rows.first()).toHaveAttribute('data-comins-row-data-index', '1');
  expect(errors).toEqual([]);
});

test('Vue CRUD edits real selected JSON, preserves invalid data and IDs, deletes multiple rows and commits drag changes', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/crud');
  const table = page.getByTestId('data-table-viewport');
  const rows = dataRows(table);
  const editor = page.getByRole('textbox', { name: 'Selected row JSON', exact: true });
  const error = page.getByTestId('crud-error');
  await expect(rows).toHaveCount(30);
  expect(await table.locator('th[data-comins-column-id]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-column-id'))))
    .toEqual(['column1', 'column2', 'column3', 'column4', 'column5', 'column6']);
  // Actual React controls remain enabled and show explicit errors before selection.
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(error).toHaveText('Select a row to update first.');
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(error).toHaveText('Select rows to delete first.');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(rows).toHaveCount(31);
  await expect(rows.first().locator('[data-comins-column-id="column4"]')).toHaveText('new-1');
  await rows.first().locator('td').first().click();
  const original = JSON.parse(await editor.inputValue());
  expect(original).toMatchObject({ column1: 'Data 1', column2: 31, column4: 'new-1', column5: true });
  expect(original).not.toHaveProperty('id');
  await editor.fill('{invalid');
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(error).toHaveText('The selected row JSON is invalid.');
  await expect(rows.first().locator('td').first()).toContainText('Data 1');
  await editor.fill(JSON.stringify({ ...original, column1: 'Edited row', id: 'must-not-replace-id' }));
  await page.getByRole('button', { name: 'Update', exact: true }).click();
  await expect(rows.first().locator('td').first()).toContainText('Edited row');
  await expect(error).toHaveCount(0);
  await rows.nth(1).locator('td').first().click({ modifiers: ['ControlOrMeta'] });
  await expect(table.locator('tr[aria-selected="true"]')).toHaveCount(2);
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect(rows).toHaveCount(29);
  await expect(editor).toHaveValue('');
  await expect(table.locator('tbody')).not.toContainText('Edited row');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(rows).toHaveCount(30);
  await expect(rows.first().locator('[data-comins-column-id="column4"]')).toHaveText('a');
  const handle = rows.first().getByRole('button', { name: 'Move row', exact: true });
  await handle.scrollIntoViewIfNeeded();
  const start = await handle.boundingBox();
  const target = await rows.nth(2).boundingBox();
  expect(start).not.toBeNull(); expect(target).not.toBeNull();
  await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2);
  await page.mouse.down();
  await page.mouse.move(target!.x + target!.width / 2, target!.y + target!.height / 2, { steps: 8 });
  await page.mouse.up();
  await expect(rows.nth(2).locator('[data-comins-column-id="column4"]')).toHaveText('a');
  await rows.nth(2).locator('td').first().click();
  expect(JSON.parse(await editor.inputValue()).column4).toBe('a');
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(rows.first().locator('[data-comins-column-id="column4"]')).toHaveText('new-1');
  await page.getByTestId('crud-detail-pane').screenshot({ path: testInfo.outputPath('vue-crud-detail.png') });
  expect(errors).toEqual([]);
});

test('Vue Cell preserves six columns, tooltip, typed value classes, VNode format and native renderer ownership', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/cell');
  const table = page.getByTestId('data-table-viewport');
  const rows = dataRows(table);
  await expect(rows).toHaveCount(30);
  expect(await table.locator('th[data-comins-column-id]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-column-id'))))
    .toEqual(['name', 'age', 'style', 'renderer', 'locked', 'event']);
  const owner = rows.first().locator('[data-comins-column-id="style"]');
  const muted = rows.nth(1).locator('[data-comins-column-id="style"]');
  await expect(owner).toHaveClass(/cell-role-owner/);
  await expect(muted).toHaveClass(/cell-role-muted/);
  await expect(owner.locator('strong')).toHaveText('Owner');
  await expect(owner).toHaveCSS('text-align', 'left');
  await rows.first().locator('[data-comins-column-id="name"]').hover();
  await expect(page.getByRole('tooltip')).toHaveText('name:Data 1');
  const alert = page.getByTestId('cell-event-alert');
  const button = table.getByTestId('cell-renderer-a').getByRole('button', { name: 'renderer:Data 1', exact: true });
  await button.click();
  await expect(button).toBeFocused();
  await expect(alert).toContainText('Waiting for a cell event');
  await expect(rows.first()).toHaveAttribute('aria-selected', 'false');
  await button.press('Space');
  await expect(alert).toContainText('Waiting for a cell event');
  await page.locator('[data-feature-option="cell"]').screenshot({ path: testInfo.outputPath('vue-cell-six-columns.png') });
  expect(errors).toEqual([]);
});

test('Vue Cell reports native click double context and key coordinates without fake sort or ref controls', async ({ page }) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/cell');
  const table = page.getByTestId('data-table-viewport');
  const rows = dataRows(table);
  const alert = page.getByTestId('cell-event-alert');
  const active = rows.first().locator('[data-comins-column-id="event"]');
  await active.click();
  await expect(alert).toContainText('Cell click');
  await expect(alert).toContainText('a / event');
  await active.dblclick();
  await expect(alert).toContainText('Cell double click');
  await active.click({ button: 'right' });
  await expect(alert).toContainText('Cell context menu');
  await active.press('ArrowDown');
  await expect(alert).toContainText('Cell keydown');
  await expect(alert).toContainText('a / event / ArrowDown');
  await rows.nth(1).locator('[data-comins-column-id="locked"]').click();
  await expect(alert).toContainText('Blocked cell');
  await expect(alert).toContainText('b / locked');
  await expect(rows.nth(1).locator('[data-comins-column-id="locked"]')).toHaveText('Data 2');
  await page.getByRole('button', { name: '한', exact: true }).click();
  await expect(alert).toContainText('차단된 셀');
  expect(errors).toEqual([]);
});

test('Vue Theme @perf uses all six real themes and aligned thirty-two-pixel virtual rows through the last source row', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  async function snapshots(route: string) {
    await page.goto(route);
    const table = page.locator('.theme-example-table.comins-table');
    await expect(dataRows(table).first()).toBeVisible();
    await dataRows(table).first().locator('td').first().click();
    const colors: Array<{ header: string; selected: string; text: string }> = [];
    for (const value of ['basic', 'dark', 'skyblue', 'mint', 'gray', 'orange']) {
      await page.getByTestId('theme-select').selectOption(value);
      await expect(table).toHaveClass(new RegExp(`comins-table-theme--${value}`));
      await expect(dataRows(table).first()).toHaveAttribute('aria-selected', 'true');
      await expect(dataRows(table).first()).toHaveCSS('height', '32px');
      colors.push(await table.evaluate(root => ({
        header: getComputedStyle(root.querySelector('th')!).backgroundColor,
        selected: getComputedStyle(root.querySelector('tr[aria-selected="true"]')!).backgroundColor,
        text: getComputedStyle(root.querySelector('td')!).color,
      })));
    }
    return { table, colors };
  }
  const reference = await snapshots('/examples/theme');
  const expected = reference.colors;
  const view = await snapshots('/vue/examples/theme');
  expect(view.colors).toEqual(expected);
  expect(new Set(view.colors.map(color => color.header)).size).toBeGreaterThanOrEqual(4);
  expect(new Set(view.colors.map(color => color.selected)).size).toBe(6);
  const viewport = view.table.locator('.comins-table__body-viewport');
  await viewport.evaluate(node => { node.scrollTop = 32 * 900; node.dispatchEvent(new Event('scroll')); });
  await expect.poll(() => dataRows(view.table).first().getAttribute('data-comins-row-data-index').then(Number)).toBeGreaterThanOrEqual(899);
  expect(await dataRows(view.table).count()).toBeLessThan(40);
  const positions = await dataRows(view.table).evaluateAll(nodes => nodes.slice(0, 2).map(node => node.getBoundingClientRect().top));
  expect(positions[1]! - positions[0]!).toBeCloseTo(32, 0);
  await viewport.evaluate(node => { node.scrollTop = node.scrollHeight; node.dispatchEvent(new Event('scroll')); });
  await expect(dataRows(view.table).last()).toHaveAttribute('data-comins-row-data-index', '999');
  await page.setViewportSize({ width: 375, height: 720 });
  await expect(dataRows(view.table).last()).toHaveCSS('height', '32px');
  await view.table.screenshot({ path: testInfo.outputPath('vue-theme-32px-virtual.png') });
  expect(errors).toEqual([]);
});
