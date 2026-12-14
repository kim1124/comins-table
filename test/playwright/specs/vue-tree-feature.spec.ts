import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
function diagnostics(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  page.on('request', request => { const url = new URL(request.url()); if (['http:', 'https:'].includes(url.protocol) && !['127.0.0.1', 'localhost'].includes(url.hostname)) errors.push(`External request: ${url.origin}`); });
  return errors;
}
const row = (table: Locator, id: string) => table.locator(`tr[data-comins-row-key="data:string:${encodeURIComponent(id)}"]`);
const rows = (table: Locator) => table.locator('tbody tr[data-comins-row-data-index]');
const handle = (table: Locator, id: string) => table.getByTestId(`row-drag-handle-${id}`);
const ids = (table: Locator) => rows(table).evaluateAll(nodes => nodes.map(node => decodeURIComponent(node.getAttribute('data-comins-row-key')!.slice('data:string:'.length))));
const inventory = (page: Page) => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })));
async function open(page: Page) {
  await page.goto('/vue/examples/tree-grid');
  await expect.poll(() => page.locator('[data-feature-option]').count()).toBe(8);
  await expect(page.getByTestId('vue-tree-showcase')).toBeVisible();
}
async function pointerMove(page: Page, source: Locator, target: Locator, fraction = .5) {
  await source.scrollIntoViewIfNeeded(); const start = await source.boundingBox(); expect(start).not.toBeNull();
  await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2); await page.mouse.down();
  // Resolve the destination after source activation; do not reuse pre-scroll or
  // animated geometry, and never take an element screenshot while holding it.
  const end = await target.boundingBox(); expect(end).not.toBeNull();
  await page.mouse.move(end!.x + end!.width / 2, end!.y + end!.height * fraction, { steps: 6 });
}

test('Vue Tree matches all eight actual React cards, 30-node controls/styles and immutable component edits', async ({ page }, testInfo) => {
  const errors = diagnostics(page); await page.goto('/examples/tree-grid');
  await expect.poll(() => page.locator('[data-feature-option]').count()).toBe(8); const expected = await inventory(page);
  await open(page); await expect.poll(() => inventory(page)).toEqual(expected);
  const basic = page.getByTestId('vue-tree-grid-basic'); await expect(rows(basic)).toHaveCount(30);
  await expect(page.getByTestId('tree-basic-node-count')).toHaveText('30 nodes'); await expect(basic.getByTestId('summary-cell-age')).toHaveText('387');
  await basic.getByTestId('tree-expander-department-1').click(); await expect(rows(basic)).toHaveCount(21);
  await expect(basic.getByTestId('summary-cell-age')).toHaveText('387'); await basic.getByTestId('tree-expander-department-1').click(); await expect(rows(basic)).toHaveCount(30);
  const controls = page.getByTestId('tree-grid-controls'), table = page.getByTestId('tree-grid-controls-viewport');
  await expect(rows(table)).toHaveCount(3); await controls.getByRole('button', { name: 'Expand team 1-1', exact: true }).click(); await expect(rows(table)).toHaveCount(3);
  await controls.getByRole('button', { name: 'Expand department 1', exact: true }).click(); await expect(rows(table)).toHaveCount(6);
  await controls.getByRole('button', { name: 'Expand team 1-1', exact: true }).click(); await expect(rows(table)).toHaveCount(8);
  await controls.getByRole('button', { name: 'Expand all', exact: true }).click(); await expect(rows(table)).toHaveCount(30);
  await controls.getByRole('button', { name: 'Fold all', exact: true }).click(); await expect(rows(table)).toHaveCount(3);
  const styled = page.getByTestId('tree-style-viewport'); await expect(row(styled, 'department-1')).toHaveClass(/tree-row-root/);
  await expect(row(styled, 'department-1')).toHaveCSS('font-weight', '800');
  const checkbox = page.getByRole('checkbox', { name: 'Active Department 1', exact: true }); await expect(checkbox).toBeChecked(); await checkbox.click(); await expect(checkbox).not.toBeChecked();
  const component = page.getByTestId('tree-components-viewport');
  await row(component, 'department-1').locator('td').first().click();
  const select = page.getByRole('combobox', { name: 'Role Department 1', exact: true }); await select.selectOption('Viewer'); await expect(select).toHaveValue('Viewer');
  await component.getByTestId('tree-expander-department-1').click(); await expect(rows(component)).toHaveCount(21);
  await component.getByTestId('tree-expander-department-1').click(); await expect(checkbox).not.toBeChecked();
  await expect(row(component, 'department-1')).toHaveAttribute('aria-selected', 'false'); await expect(select).toHaveCount(0);
  await expect(row(component, 'department-1').locator('td[data-comins-column-id="role"]')).toHaveText('Viewer');
  await row(component, 'department-1').locator('td').first().click(); await expect(select).toHaveValue('Viewer');
  await expect(page.getByTestId('tree-custom-renderer-department-1')).toHaveText('Department 1 Owner');
  await page.getByRole('button', { name: '한', exact: true }).click();
  await expect(page.locator('[data-feature-option="tree-grid-slots"] h2')).toHaveText('Tree 노드 슬롯');
  await page.screenshot({ path: testInfo.outputPath('vue-tree-eight-cards.png'), fullPage: true }); expect(errors).toEqual([]);
});

test('Vue Tree preserves its first-column position and semantic 24px disclosure controls', async ({ page }) => {
  const errors = diagnostics(page); await open(page); const table = page.getByTestId('vue-tree-grid-basic');
  await expect(table.locator('th[data-comins-column-id="name"]')).toHaveAttribute('data-column-position-locked', 'true');
  await expect(table.getByTestId('column-move-handle-name')).toHaveCount(0); await expect(table.getByTestId('column-move-handle-age')).toBeVisible();
  const expander = table.getByTestId('tree-expander-department-1');
  await expect(expander).toHaveCSS('width', '24px'); await expect(expander).toHaveCSS('height', '24px');
  const icon = expander.locator('svg[data-comins-icon="disclosureExpanded"]');
  await expect(icon).toHaveCSS('width', '15px'); await expect(icon).toHaveCSS('height', '15px'); await expect(icon).toHaveAttribute('aria-hidden', 'true'); await expect(icon).toHaveAttribute('focusable', 'false');
  await expander.click(); await expect(expander.locator('svg[data-comins-icon="disclosureCollapsed"]')).toBeVisible();
  await expect(table.locator('.comins-tree-expander-spacer').first()).toHaveCSS('width', '24px'); expect(errors).toEqual([]);
});

test('Vue Tree slots retain native action/clipboard ownership, leaf-selection cleanup and disclosure/alignment', async ({ page }, testInfo) => {
  const errors = diagnostics(page); await open(page); const table = page.getByTestId('tree-slots-viewport');
  const action = table.getByRole('button', { name: 'Documents details', exact: true });
  await action.click(); await expect(page.getByTestId('tree-slots-actions')).toHaveText('1'); await expect(page.getByTestId('tree-slots-selected')).toHaveText('0');
  await action.focus(); await page.keyboard.press('Space'); await expect(page.getByTestId('tree-slots-actions')).toHaveText('2'); await expect(page.getByTestId('tree-slots-selected')).toHaveText('0');
  const documentCell = row(table, 'documents').locator('td').first(); await documentCell.locator('[data-comins-tree-slot="content"]').click();
  await expect(page.getByTestId('tree-slots-selected')).toHaveText('1'); await action.click(); await expect(page.getByTestId('tree-slots-selected')).toHaveText('1');
  const clipboard = await action.evaluate(element => { const data = new DataTransfer(); data.setData('text/plain', 'native control clipboard');
    const event = new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: data }); element.dispatchEvent(event);
    return { prevented: event.defaultPrevented, text: data.getData('text/plain') }; });
  expect(clipboard).toEqual({ prevented: false, text: 'native control clipboard' });
  await row(table, 'guide').locator('[data-comins-tree-slot="content"]').click(); await expect(page.getByTestId('tree-slots-selected')).toHaveText('1');
  await table.getByTestId('tree-expander-documents').click(); await expect(row(table, 'guide')).toHaveCount(0); await expect(page.getByTestId('tree-slots-selected')).toHaveText('0');
  await table.getByTestId('tree-expander-documents').click(); await expect(row(table, 'guide')).toBeVisible(); await expect(row(table, 'guide')).toHaveAttribute('aria-selected', 'false');
  for (const width of [1280, 640]) {
    await page.setViewportSize({ width, height: 720 }); await action.scrollIntoViewIfNeeded();
    const bounds = await documentCell.boundingBox(), trailing = await documentCell.locator('[data-comins-tree-slot="trailing"]').boundingBox();
    const leading = await documentCell.locator('[data-comins-tree-slot="leading"]').boundingBox(), disclosure = await table.getByTestId('tree-expander-documents').boundingBox();
    expect(bounds).not.toBeNull(); expect(trailing).not.toBeNull(); expect(leading).not.toBeNull(); expect(disclosure).not.toBeNull();
    expect(trailing!.x + trailing!.width).toBeLessThanOrEqual(bounds!.x + bounds!.width + 1); expect(trailing!.x + trailing!.width).toBeGreaterThan(bounds!.x + bounds!.width - 20);
    expect(leading!.x).toBeGreaterThanOrEqual(disclosure!.x + disclosure!.width);
  }
  await table.screenshot({ path: testInfo.outputPath('vue-tree-slots.png') }); expect(errors).toEqual([]);
});

test('Vue Tree keyboard moves real siblings, before/inside/outdent destinations and restores focus without selection', async ({ page }) => {
  const errors = diagnostics(page); await open(page); const table = page.getByTestId('tree-drag-viewport'), result = page.getByTestId('tree-drag-result');
  await handle(table, 'a-1').focus(); await page.keyboard.press('Space'); await page.keyboard.press('ArrowDown');
  await expect(row(table, 'a-2')).toHaveAttribute('data-comins-tree-drop', 'after'); await page.keyboard.press('Enter');
  await expect.poll(() => ids(table)).toEqual(['root-a', 'a-2', 'a-1', 'root-b', 'b-1']); await expect(handle(table, 'a-1')).toBeFocused();
  await expect(result).toContainText('"result":"moved"'); await expect(page.getByTestId('tree-drag-selected')).toHaveText('[]');
  await page.keyboard.press('Space'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('Enter');
  await expect.poll(() => ids(table)).toEqual(['root-a', 'a-1', 'a-2', 'root-b', 'b-1']);
  await handle(table, 'root-b').focus(); await page.keyboard.press('Space'); await page.keyboard.press('ArrowUp'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  await expect(result).toContainText('"position":"inside"'); await expect(result).toContainText('"parentId":"a-2"');
  await expect(row(table, 'root-b')).toHaveCount(0); await expect(handle(table, 'a-2')).toBeFocused();
  await table.getByTestId('tree-expander-a-2').click(); await expect(row(table, 'root-b')).toBeVisible();
  await handle(table, 'root-b').focus(); await page.keyboard.press('Space'); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('Enter');
  await expect(result).toContainText('"parentId":"root-a"'); await expect(result).toContainText('"position":"after"');
  await expect(handle(table, 'root-b')).toBeFocused(); expect(errors).toEqual([]);
});

test('Vue Tree pointer reparents a complete collapsed subtree and preserves scroll/focus with actual row geometry', async ({ page }) => {
  const errors = diagnostics(page); await open(page); const table = page.getByTestId('tree-drag-viewport');
  const viewport = table.locator('.comins-table__body-viewport'), before = await viewport.evaluate(node => node.scrollTop);
  await handle(table, 'a-2').focus(); await pointerMove(page, handle(table, 'a-2'), row(table, 'root-b'));
  await expect(row(table, 'root-b')).toHaveAttribute('data-comins-tree-drop-valid', 'true'); await expect(row(table, 'root-b')).toHaveAttribute('data-comins-tree-drop', 'inside');
  await page.mouse.up(); await expect(page.getByTestId('tree-drag-result')).toContainText('"parentId":"root-b"');
  await expect(row(table, 'hidden-child')).toHaveCount(0); await expect(handle(table, 'root-b')).toBeFocused();
  expect(Math.abs(await viewport.evaluate(node => node.scrollTop) - before)).toBeLessThanOrEqual(1);
  await table.getByTestId('tree-expander-a-2').click(); await expect(row(table, 'hidden-child')).toBeVisible();
  await expect.poll(() => ids(table)).toEqual(['root-a', 'a-1', 'root-b', 'b-1', 'a-2', 'hidden-child']); expect(errors).toEqual([]);
});

test('Vue Tree keyboard survives offscreen source unmount and reveals/restores the moved native handle @perf', async ({ page }, testInfo) => {
  const errors = diagnostics(page); await open(page); await page.getByTestId('tree-many-rows').click();
  const table = page.getByTestId('tree-drag-viewport'); await expect(handle(table, 'child-0')).toBeVisible();
  await handle(table, 'child-0').focus(); await page.keyboard.press('Space');
  for (let index = 0; index < 60; index++) await page.keyboard.press('ArrowDown');
  await expect(row(table, 'child-0')).toHaveCount(0); await expect(row(table, 'child-60')).toHaveAttribute('data-comins-tree-drop', 'after');
  await expect(handle(table, 'child-60')).toBeFocused(); await page.keyboard.press('Enter');
  await expect(page.getByTestId('tree-drag-result')).toContainText('"rowId":"child-0","result":"moved"');
  await expect(handle(table, 'child-0')).toBeFocused(); await expect(row(table, 'child-0')).toHaveAttribute('data-comins-row-data-index', '61');
  expect(await rows(table).count()).toBeLessThan(50); await table.screenshot({ path: testInfo.outputPath('vue-tree-keyboard-window.png') }); expect(errors).toEqual([]);
});

test('Vue Tree virtual card renders all 10000 typed nodes through a bounded 32px window @perf', async ({ page }, testInfo) => {
  const errors = diagnostics(page); await open(page); const table = page.getByTestId('vue-tree-grid-virtual'), viewport = table.locator('.comins-table__body-viewport');
  await table.scrollIntoViewIfNeeded(); await expect(page.getByTestId('tree-virtual-node-count')).toHaveText('10000 nodes');
  await expect(rows(table).first()).toContainText('Virtual Department 1'); expect(await rows(table).count()).toBeLessThan(50);
  expect(await rows(table).first().evaluate(node => node.getBoundingClientRect().height)).toBe(32);
  await viewport.evaluate(node => { node.scrollTop = node.scrollHeight; node.dispatchEvent(new Event('scroll')); });
  await expect(row(table, 'virtual-member-100-9-10')).toBeVisible(); expect(await rows(table).count()).toBeLessThan(50);
  await viewport.evaluate(node => { node.scrollTop = 0; node.dispatchEvent(new Event('scroll')); }); await expect(row(table, 'virtual-department-1')).toBeVisible();
  await table.screenshot({ path: testInfo.outputPath('vue-tree-10000-nodes.png') }); expect(errors).toEqual([]);
});

test('Vue Tree cancels Escape/policy changes, disables sorted drag, and clears selected IDs on external node replacement/reset', async ({ page }) => {
  const errors = diagnostics(page); await open(page); const table = page.getByTestId('tree-drag-viewport'), result = page.getByTestId('tree-drag-result');
  await handle(table, 'a-1').focus(); await page.keyboard.press('Space'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Escape');
  await expect(result).toContainText('"reason":"escape"'); await expect.poll(() => ids(table)).toEqual(['root-a', 'a-1', 'a-2', 'root-b', 'b-1']);
  await handle(table, 'a-1').focus(); await page.keyboard.press('Space'); await page.keyboard.press('ArrowDown'); await page.getByTestId('tree-allow-reparent').click();
  await expect(result).toContainText('"reason":"stale-target"'); await page.keyboard.press('Enter');
  await expect.poll(() => ids(table)).toEqual(['root-a', 'a-1', 'a-2', 'root-b', 'b-1']);
  await table.locator('th[data-comins-column-id="name"]').click(); await expect(table.locator('.comins-row-drag-handle')).toHaveCount(0);
  await table.locator('th[data-comins-column-id="name"]').click(); await table.locator('th[data-comins-column-id="name"]').click(); await expect(handle(table, 'b-1')).toBeVisible();
  await row(table, 'b-1').locator('td').first().click(); await expect(page.getByTestId('tree-drag-selected')).toHaveText('["b-1"]');
  await page.getByTestId('tree-many-rows').click(); await expect(page.getByTestId('tree-drag-selected')).toHaveText('[]');
  await page.getByTestId('tree-reset').click(); await expect.poll(() => ids(table)).toEqual(['root-a', 'a-1', 'a-2', 'root-b', 'b-1']);
  await expect(row(table, 'b-1')).toHaveAttribute('aria-selected', 'false');
  await page.getByTestId('tree-auto-height').click(); await expect(row(table, 'root-a')).not.toHaveAttribute('data-comins-row-auto-height', 'true');
  await handle(table, 'a-1').focus(); await page.keyboard.press('Space'); await page.goto('/vue/examples/header');
  await expect(page.locator('[data-row-dragging="true"]')).toHaveCount(0); expect(errors).toEqual([]);
});
