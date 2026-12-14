import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
function diagnostics(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  return errors;
}
async function start(page: Page) {
  await page.goto('/vue/examples/fill-handle');
  const table = page.getByTestId('vue-clipboard-edit');
  await table.scrollIntoViewIfNeeded();
  await expect(table).toBeVisible();
  return table;
}
function cell(table: Locator, index: number, column = 'column1') {
  return table.locator(`tr[data-comins-row-data-index="${index}"] td[data-comins-column-id="${column}"]`);
}
async function select(table: Locator, first: number, last: number, column = 'column1') {
  await cell(table, first, column).click();
  await cell(table, last, column).click({ modifiers: ['Shift'] });
}
async function drag(page: Page, table: Locator, index: number, finish = true) {
  const handle = await table.getByTestId('cell-fill-handle').boundingBox();
  const target = await cell(table, index).boundingBox();
  expect(handle).not.toBeNull(); expect(target).not.toBeNull();
  await page.mouse.move(handle!.x + handle!.width - 5, handle!.y + handle!.height - 5);
  await page.mouse.down();
  await page.mouse.move(target!.x + target!.width / 2, target!.y + target!.height / 2, { steps: 8 });
  if (finish) await page.mouse.up();
}

test('Vue Fill exposes the real React TSV sources and controls without clipping at desktop or narrow widths', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/examples/fill-handle');
  await expect(page.getByTestId('feature-sample-card')).toBeVisible();
  const title = await page.getByTestId('feature-option-heading').textContent();
  await start(page);
  await expect(page.getByTestId('feature-option-heading')).toHaveText(title!);
  await expect(page.getByTestId('clipboard-edit-commits')).toHaveText('Data commits: 0');
  await expect(page.getByRole('button', { name: 'Automatic height', exact: true })).toHaveAttribute('aria-pressed', 'true');
  for (const width of [1280, 760]) {
    await page.setViewportSize({ width, height: 900 });
    for (const name of ['Two-value TSV source', 'Paste TSV source']) {
      const source = page.getByRole('textbox', { name, exact: true });
      const layout = await source.evaluate((element: HTMLTextAreaElement) => {
        const field = element.getBoundingClientRect(), label = element.closest('label')!;
        return { width: field.width, labelWidth: label.getBoundingClientRect().width,
          captionBottom: label.querySelector('span')!.getBoundingClientRect().bottom, top: field.top,
          clientHeight: element.clientHeight, scrollHeight: element.scrollHeight };
      });
      expect(layout.width).toBeGreaterThanOrEqual(layout.labelWidth * .9);
      expect(layout.top).toBeGreaterThan(layout.captionBottom);
      expect(layout.scrollHeight).toBeLessThanOrEqual(layout.clientHeight + 1);
    }
  }
  await page.locator('[data-feature-option="clipboard-edit"]').screenshot({ path: testInfo.outputPath('vue-fill-real-card.png') });
  expect(errors).toEqual([]);
});

test('Vue Fill pastes real OS TSV atomically with trailing empty values, multiline text, protected rows and native textarea ownership', async ({ page, context }) => {
  const errors = diagnostics(page);
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const table = await start(page), commits = page.getByTestId('clipboard-edit-commits');
  const reset = page.getByRole('button', { name: 'Reset editing example', exact: true });
  const paste = async (text: string, index = 0) => {
    await page.evaluate(value => navigator.clipboard.writeText(value), text);
    await cell(table, index).click();
    await page.keyboard.press('ControlOrMeta+V');
  };
  const twoValues = page.getByRole('textbox', { name: 'Two-value TSV source', exact: true });
  await twoValues.click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.press('ControlOrMeta+C');
  await cell(table, 0).click(); await page.keyboard.press('ControlOrMeta+V');
  await expect(cell(table, 0)).toHaveText('Sheet 1');
  await expect(cell(table, 0, 'column2')).toHaveText('100');
  await expect(cell(table, 0, 'column3')).toHaveText('Value 1');
  await expect(commits).toHaveText('Data commits: 1');
  await paste('Trailing\t111\t');
  await expect(cell(table, 0, 'column3')).toHaveText('');
  await expect(cell(table, 0, 'column4')).toHaveText('Locked 1');
  await expect(commits).toHaveText('Data commits: 2');
  await reset.click();
  const multiline = page.getByRole('textbox', { name: 'Paste TSV source', exact: true });
  await multiline.click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.press('ControlOrMeta+C');
  await cell(table, 0).click(); await page.keyboard.press('ControlOrMeta+V');
  await expect(cell(table, 1, 'column2')).toHaveText('200');
  expect(await cell(table, 0, 'column3').textContent()).toBe('First line\nSecond line');
  await expect(commits).toHaveText('Data commits: 1');
  await paste('valid\t900\ninvalid\tnot-number');
  await expect(page.getByTestId('clipboard-edit-error')).toContainText('finite number');
  await expect(cell(table, 0)).toHaveText('Sheet 1');
  await expect(cell(table, 0, 'column2')).toHaveText('100');
  await expect(commits).toHaveText('Data commits: 1');
  await paste('changed\t12\tvalue\tblocked\nskipped\t13\tvalue\tblocked\nlast\t14\tvalue\tblocked', 3);
  await expect(cell(table, 3)).toHaveText('changed');
  await expect(cell(table, 4)).toHaveText('Data 5');
  await expect(cell(table, 5)).toHaveText('last');
  await expect(cell(table, 3, 'column4')).toHaveText('Locked 4');
  await expect(commits).toHaveText('Data commits: 2');
  await expect(page.getByTestId('clipboard-edit-error')).toHaveText('');
  await multiline.click(); await page.keyboard.press('ControlOrMeta+A'); await page.keyboard.press('ControlOrMeta+V');
  await expect(multiline).toHaveValue(/changed/);
  await expect(commits).toHaveText('Data commits: 2');
  await reset.click();
  await expect(commits).toHaveText('Data commits: 0');
  await expect(cell(table, 0)).toHaveText('Data 1');
  await expect(table.locator('[data-range-selected="true"]')).toHaveCount(0);
  await expect(table.getByRole('menu')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Vue Fill real pointer previews four cells before one pattern commit and Escape or shrinking never writes', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  const table = await start(page), commits = page.getByTestId('clipboard-edit-commits');
  await select(table, 0, 1);
  await drag(page, table, 3, false);
  await expect(table.locator('.comins-cell-fill-preview')).toHaveCount(4);
  await expect(cell(table, 2)).toHaveText('Data 3');
  await expect(commits).toHaveText('Data commits: 0');
  // Do not take an element screenshot while a pointer is down: its implicit
  // scrolling could alter the real gesture being verified.
  await page.screenshot({ path: testInfo.outputPath('vue-fill-active-preview.png') });
  await page.mouse.up();
  await expect(cell(table, 2)).toHaveText('Data 1');
  await expect(cell(table, 3)).toHaveText('Data 2');
  await expect(commits).toHaveText('Data commits: 1');
  await expect(table.locator('.comins-cell-fill-preview')).toHaveCount(0);
  await select(table, 0, 1);
  await drag(page, table, 5, false);
  await page.keyboard.press('Escape'); await page.mouse.up();
  await expect(cell(table, 5)).toHaveText('Data 6');
  await expect(commits).toHaveText('Data commits: 1');
  await expect(table.locator('.comins-cell-fill-preview')).toHaveCount(0);
  await drag(page, table, 0);
  await expect(commits).toHaveText('Data commits: 1');
  expect(errors).toEqual([]);
});

test('Vue Fill real direction menu disables impossible directions and preserves focus, protected targets, scroll and blur cleanup', async ({ page }) => {
  const errors = diagnostics(page);
  const table = await start(page), handle = table.getByTestId('cell-fill-handle');
  const menu = table.getByRole('menu', { name: 'Fill directions', exact: true });
  await select(table, 0, 2);
  await handle.click();
  await expect(menu.getByRole('menuitem', { name: 'Fill down', exact: true })).toBeFocused();
  await expect(menu.getByRole('menuitem', { name: 'Fill right', exact: true })).toBeDisabled();
  await page.keyboard.press('Escape');
  await expect(menu).toHaveCount(0); await expect(handle).toBeFocused();
  await handle.click(); await page.keyboard.press('Enter');
  await expect(cell(table, 2)).toHaveText('Data 1');
  await expect(page.getByTestId('clipboard-edit-commits')).toHaveText('Data commits: 1');
  await expect(handle).toBeFocused();
  await cell(table, 0, 'column2').click(); await cell(table, 0, 'column4').click({ modifiers: ['Shift'] });
  await handle.click();
  await expect(menu.getByRole('menuitem', { name: 'Fill down', exact: true })).toBeDisabled();
  await expect(menu.getByRole('menuitem', { name: 'Fill right', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(cell(table, 0, 'column3')).toHaveText('1');
  await expect(cell(table, 0, 'column4')).toHaveText('Locked 1');
  await expect(page.getByTestId('clipboard-edit-commits')).toHaveText('Data commits: 2');
  await handle.click();
  await expect(menu).toBeInViewport({ ratio: 1 });
  await table.locator('.comins-table__body-viewport').evaluate(node => { node.scrollTop = 40; node.dispatchEvent(new Event('scroll')); });
  await expect(menu).toHaveCount(0);
  await table.locator('.comins-table__body-viewport').evaluate(node => { node.scrollTop = 0; node.dispatchEvent(new Event('scroll')); });
  await select(table, 0, 1); await handle.click(); await expect(menu).toBeVisible();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expect(menu).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset editing example', exact: true }).click();
  await expect(page.getByTestId('clipboard-edit-commits')).toHaveText('Data commits: 0');
  expect(errors).toEqual([]);
});

test('Vue Fill 1000-row pinned auto-height edge scrolling keeps DOM bounded and commits after the source handle unmounts @perf', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  const table = await start(page), body = table.locator('.comins-table__body-viewport');
  await cell(table, 0).click();
  const handle = await table.getByTestId('cell-fill-handle').boundingBox(), bounds = await body.boundingBox();
  expect(handle).not.toBeNull(); expect(bounds).not.toBeNull();
  await page.mouse.move(handle!.x + handle!.width - 5, handle!.y + handle!.height - 5); await page.mouse.down();
  await page.mouse.move(bounds!.x + 80, bounds!.y + bounds!.height - 5, { steps: 4 });
  await expect.poll(() => body.evaluate(node => node.scrollTop)).toBeGreaterThan(600);
  await expect(table.getByTestId('cell-fill-handle')).toHaveCount(0);
  await expect(page.getByTestId('clipboard-edit-commits')).toHaveText('Data commits: 0');
  expect(await table.locator('tr[data-comins-row-data-index]').count()).toBeLessThan(45);
  await page.mouse.up();
  await expect(page.getByTestId('clipboard-edit-commits')).toHaveText('Data commits: 1');
  await expect(table.locator('.comins-cell-fill-preview')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset editing example', exact: true }).click();
  const automatic = page.getByRole('button', { name: 'Automatic height', exact: true });
  await automatic.click(); await expect(automatic).toHaveAttribute('aria-pressed', 'false');
  await page.setViewportSize({ width: 760, height: 900 });
  await body.evaluate(node => { node.scrollLeft = 120; node.dispatchEvent(new Event('scroll')); });
  await expect.poll(() => body.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  const pins = await table.evaluate(root => {
    const viewport = root.querySelector('.comins-table__body-viewport')!.getBoundingClientRect();
    const first = root.querySelector('tbody td[data-comins-column-id="column1"]')!.getBoundingClientRect();
    const last = root.querySelector('tbody td[data-comins-column-id="column4"]')!.getBoundingClientRect();
    return { left: first.left - viewport.left, right: viewport.right - last.right };
  });
  expect(Math.abs(pins.left)).toBeLessThan(2); expect(Math.abs(pins.right)).toBeLessThan(2);
  await body.evaluate(node => { node.scrollTop = node.scrollHeight; node.dispatchEvent(new Event('scroll')); });
  await expect(cell(table, 999)).toHaveText('Data 1000');
  expect(await table.locator('tr[data-comins-row-data-index]').count()).toBeLessThan(45);
  await table.screenshot({ path: testInfo.outputPath('vue-fill-1000-last-row.png') });
  expect(errors).toEqual([]);
});
