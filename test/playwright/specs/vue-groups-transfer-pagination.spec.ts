import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';
import { bodyViewport, collectVueDiagnostics, dataRows } from '../helpers/vue-async';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
async function drag(page: Page, handle: Locator, target: Locator) {
  async function center(element: Locator) {
    const box = await element.boundingBox(); expect(box).not.toBeNull();
    const point = { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
    expect(await element.evaluate((node, position) => {
      const hit = node.ownerDocument.elementFromPoint(position.x, position.y);
      return hit !== null && node.contains(hit);
    }, point), 'The naturally scrolled drag endpoint must receive the pointer').toBe(true);
    return point;
  }
  await handle.scrollIntoViewIfNeeded();
  const from = await center(handle);
  await page.mouse.move(from.x, from.y); await page.mouse.down();
  try {
    // Activate the source before scrolling its viewport to the destination.
    // Reading both rectangles after destination scrolling can put the source behind the clipped viewport.
    await target.scrollIntoViewIfNeeded();
    const to = await center(target);
    await page.mouse.move(to.x, to.y, { steps: 12 });
  } finally { await page.mouse.up(); }
}
async function inventory(page: Page, count: number) {
  const cards = page.getByTestId('feature-sample-card');
  await expect(cards).toHaveCount(count);
  await expect(cards.locator('.comins-table__body-viewport').first()).toBeVisible();
  return cards.evaluateAll(cards => cards.map(card => ({ id: card.getAttribute('data-feature-option'), title: card.querySelector('h2')?.textContent })));
}
const group = (table: Locator, id: string) => table.locator('.comins-table__group-row').filter({ has: table.page().getByRole('button', { name: `Toggle group ${id}`, exact: true }) });
const row = (table: Locator, id: string) => table.locator(`tr[data-comins-row-key="data:string:${id}"]`);

test('Vue Pagination follows React three columns and all controlled boundaries with exact stable IDs', async ({ page }) => {
  const issues = collectVueDiagnostics(page);
  await page.goto('/performance/pagination'); const expected = await inventory(page, 1);
  await page.goto('/vue/performance/pagination'); expect(await inventory(page, 1)).toEqual(expected);
  const table = page.getByTestId('pagination-viewport'), nav = page.getByRole('navigation', { name: 'Table pagination', exact: true });
  await expect(table.locator('thead th')).toHaveCount(3);
  expect(await table.locator('thead th').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-column-id')))).toEqual(['name', 'age', 'role']);
  const first = nav.getByRole('button', { name: 'First page', exact: true }), previous = nav.getByRole('button', { name: 'Previous page', exact: true });
  const next = nav.getByRole('button', { name: 'Next page', exact: true }), last = nav.getByRole('button', { name: 'Last page', exact: true });
  async function pageRows(start: number, count: number, index: number) {
    await expect(dataRows(table)).toHaveCount(count); await expect(dataRows(table).first()).toContainText(`Data ${start}`);
    await expect(dataRows(table).last()).toContainText(`Data ${start + count - 1}`);
    await expect(page.getByTestId('pagination-state')).toHaveText(`Page ${index} / Size 30`);
    expect(await dataRows(table).evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-row-key')))).toEqual(Array.from({ length: count }, (_, offset) => {
      const index = start + offset - 1;
      return `data:string:${index < 3 ? ['a', 'b', 'c'][index] : `row-${index}`}`;
    }));
  }
  await pageRows(1, 30, 1); await expect(first).toBeDisabled(); await expect(previous).toBeDisabled();
  await next.click(); await pageRows(31, 30, 2);
  await last.click(); await pageRows(91, 10, 4); await expect(next).toBeDisabled(); await expect(last).toBeDisabled();
  await previous.click(); await pageRows(61, 30, 3); await first.click(); await pageRows(1, 30, 1);
  await initializePlaygroundLocale(page, 'ko'); await page.reload();
  await expect(page.getByRole('navigation', { name: 'Table 페이지 이동', exact: true })).toBeVisible();
  await expect(page.getByTestId('pagination-state')).toHaveText('페이지 1 / 크기 30');
  await expect(page.getByRole('button', { name: '첫 페이지', exact: true })).toHaveAttribute('title', '첫 페이지');
  await expect(page.getByTestId('pagination-control').locator('[data-example-icon]')).toHaveCount(4); expect(issues).toEqual([]);
});

test('Vue Grouping uses actual explicit models, custom native actions and Detail, and restores every model on reset', async ({ page }, testInfo) => {
  const issues = collectVueDiagnostics(page);
  await page.goto('/examples/row-grouping'); const expected = await inventory(page, 3);
  await page.goto('/vue/examples/row-grouping'); expect(await inventory(page, 3)).toEqual(expected);
  const single = page.getByTestId('row-grouping-single-viewport'), custom = page.getByTestId('row-grouping-nested-viewport');
  await expect(single.locator('.comins-table__group-row')).toHaveCount(3); await expect(dataRows(single)).toHaveCount(0);
  await expect(group(single, 'east')).toContainText('amount: 630'); await expect(group(single, 'west')).toContainText('amount: 425');
  await page.getByRole('button', { name: 'Expand all groups', exact: true }).click(); await expect(dataRows(single)).toHaveCount(8);
  await page.getByRole('button', { name: 'Add empty group', exact: true }).click(); await expect(group(single, 'archived')).toContainText('0 Rows');
  await page.getByRole('button', { name: 'Rename empty group', exact: true }).click(); await expect(group(single, 'empty')).toContainText('Renamed');
  await drag(page, row(single, 'group-a').getByRole('button', { name: 'Move row', exact: true }), group(single, 'empty'));
  await expect(group(single, 'empty')).toContainText('1 Rows'); await expect(row(single, 'group-a').locator('[data-comins-column-id="region"]')).toHaveText('empty');
  await drag(page, group(single, 'west').getByRole('button', { name: 'Move group', exact: true }), group(single, 'east'));
  await expect(page.getByTestId('row-grouping-single-groups')).toHaveText('["west","east","empty","archived"]');
  await page.getByRole('button', { name: 'Allow Row and Group movement', exact: true }).click();
  await expect(single.getByRole('button', { name: 'Move row', exact: true })).toHaveCount(0); await expect(single.getByRole('button', { name: 'Move group', exact: true })).toHaveCount(0);
  await page.getByRole('button', { name: 'Collapse all groups', exact: true }).click(); await expect(dataRows(single)).toHaveCount(0);
  await expect(custom.getByTestId('custom-group-content-product')).toContainText('1. Product · 4 Rows · Avg 118.75');
  await expect(group(custom, 'product')).toHaveCSS('--comins-table-group-row-background', '#cbd5e1');
  await expect(group(custom, 'unassigned')).toHaveCSS('--comins-table-group-row-background', '#e2e8f0');
  await custom.getByTestId('rename-group-product').click(); await expect(custom.getByTestId('custom-group-content-product')).toContainText('Product*');
  await expect(custom.getByRole('button', { name: 'Toggle group product', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await custom.getByRole('button', { name: 'Toggle group product', exact: true }).click();
  await row(custom, 'group-b').getByRole('button', { name: 'Toggle row detail', exact: true }).click();
  await expect(custom.getByTestId('row-grouping-detail-group-b')).toContainText('west / product / Review');
  await page.getByRole('button', { name: 'Collapse all Details', exact: true }).click(); await expect(custom.locator('.comins-table__row-detail')).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect(page.getByTestId('row-grouping-single-groups')).toHaveText('["east","empty","west"]'); await expect(page.getByTestId('row-grouping-single-state')).toHaveText('[]');
  await expect(dataRows(single)).toHaveCount(0); await expect(custom.getByTestId('custom-group-content-product')).toContainText('1. Product ·');
  await page.getByRole('button', { name: 'Expand all groups', exact: true }).click(); await expect(dataRows(single)).toHaveCount(8);
  await expect(row(single, 'group-a').locator('[data-comins-column-id="region"]')).toHaveText('east');
  await expect(single.getByRole('button', { name: 'Move row', exact: true })).toHaveCount(8);
  await single.screenshot({ path: testInfo.outputPath('vue-grouping-explicit.png') }); expect(issues).toEqual([]);
});

test('Vue grouped 100000 leaves keep a bounded window through collapse and reset @perf', async ({ page }) => {
  const issues = collectVueDiagnostics(page); await page.goto('/vue/examples/row-grouping');
  const table = page.getByTestId('row-grouping-virtual-viewport'), viewport = bodyViewport(table);
  await table.getByRole('button', { name: 'Toggle group all', exact: true }).click();
  await expect(dataRows(table).first()).toContainText('Virtual grouped row 1'); expect(await dataRows(table).count()).toBeLessThan(40);
  await viewport.evaluate(element => { element.scrollTop = element.scrollHeight; element.dispatchEvent(new Event('scroll')); });
  await expect(dataRows(table).last()).toContainText('Virtual grouped row 100000'); expect(await dataRows(table).count()).toBeLessThan(40);
  await viewport.evaluate(element => { element.scrollTop = 0; element.dispatchEvent(new Event('scroll')); });
  await table.getByRole('button', { name: 'Toggle group all', exact: true }).click(); await expect(dataRows(table)).toHaveCount(0);
  await page.getByRole('button', { name: 'Reset', exact: true }).click(); await expect(table.getByRole('button', { name: 'Toggle group all', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await table.getByRole('button', { name: 'Toggle group all', exact: true }).click(); await expect(dataRows(table).first()).toContainText('Virtual grouped row 1'); expect(issues).toEqual([]);
});

test('Vue Transfer uses real duplicate rejection feedback then one atomic overwrite and restores transfer data', async ({ page }, testInfo) => {
  const issues = collectVueDiagnostics(page); await page.goto('/examples/cross-table-drag'); const expected = await inventory(page, 2);
  await page.goto('/vue/examples/cross-table-drag'); expect(await inventory(page, 2)).toEqual(expected);
  const left = page.getByTestId('cross-table-flat-left'), right = page.getByTestId('cross-table-flat-right'), models = page.getByTestId('cross-table-models');
  const before = await models.textContent();
  await expect(dataRows(left)).toHaveCount(2); await expect(dataRows(right)).toHaveCount(22);
  await drag(page, row(left, 'shared').getByRole('button', { name: 'Move row', exact: true }), row(right, 'flat-b'));
  const feedback = page.getByTestId('transfer-rejection-tooltip');
  await expect(feedback).toHaveAttribute('role', 'status');
  await expect(feedback).toContainText('Duplicate ID'); await expect(feedback).toContainText('The ID "shared" already exists.');
  await expect(models).toHaveText(before!); await expect(page.getByTestId('cross-table-transfer-count')).toHaveText('0');
  await page.getByRole('button', { name: 'Duplicate IDs: Reject', exact: true }).click(); await expect(models).toHaveText(before!);
  await drag(page, row(left, 'shared').getByRole('button', { name: 'Move row', exact: true }), row(right, 'flat-b'));
  await expect(page.getByTestId('cross-table-transfer-count')).toHaveText('1'); await expect(dataRows(left)).toHaveCount(1); await expect(dataRows(right)).toHaveCount(22);
  await expect(right.locator('tbody')).toContainText('Shared from left'); await expect(right.locator('tbody')).not.toContainText('Shared from right');
  const after = JSON.parse((await models.textContent())!);
  expect(after['flat-left'].rows.map((value: { id: string }) => value.id)).toEqual(['flat-a']);
  expect(after['flat-right'].rows.filter((value: { id: string }) => value.id === 'shared')).toEqual([{ groupId: '', id: 'shared', name: 'Shared from left', status: 'Review' }]);
  await page.getByRole('button', { name: 'Reset', exact: true }).click(); await expect(models).toHaveText(before!); await expect(page.getByTestId('cross-table-transfer-count')).toHaveText('0');
  await right.screenshot({ path: testInfo.outputPath('vue-transfer-duplicate-dataset.png') }); expect(issues).toEqual([]);
});

test('Vue Transfer moves a last row into an empty group, preserves the source group, cancels and unregisters target tables', async ({ page }) => {
  const issues = collectVueDiagnostics(page); await page.goto('/vue/examples/cross-table-drag');
  const left = page.getByTestId('cross-table-group-left'), right = page.getByTestId('cross-table-group-right'), models = page.getByTestId('cross-table-models');
  await drag(page, row(left, 'group-a').getByRole('button', { name: 'Move row', exact: true }), group(right, 'right-empty'));
  await expect(dataRows(left)).toHaveCount(0); await expect(group(left, 'left-a')).toContainText('0 Rows');
  await expect(group(right, 'right-empty')).toContainText('1 Rows'); await expect(page.getByTestId('cross-table-transfer-count')).toHaveText('1');
  const after = JSON.parse((await models.textContent())!);
  expect(after['group-left'].groups).toEqual(['left-a', 'left-empty']);
  expect(after['group-right'].rows.find((value: { id: string }) => value.id === 'group-a').groupId).toBe('right-empty');
  await drag(page, group(left, 'left-empty').getByRole('button', { name: 'Move group', exact: true }), group(right, 'right-a'));
  await expect(left.locator('.comins-table__group-row')).toHaveCount(1); await expect(right.locator('.comins-table__group-row')).toHaveCount(3);
  await expect(page.getByTestId('cross-table-transfer-count')).toHaveText('2');
  await page.getByRole('button', { name: 'Reset', exact: true }).click(); const before = await models.textContent();
  const handle = row(left, 'group-a').getByRole('button', { name: 'Move row', exact: true }); await handle.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox(), to = await group(right, 'right-a').boundingBox();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2); await page.mouse.down(); await page.mouse.move(to!.x + 20, to!.y + to!.height / 2, { steps: 10 });
  await page.keyboard.press('Escape'); await page.mouse.up(); await expect(models).toHaveText(before!); await expect(page.getByTestId('cross-table-transfer-count')).toHaveText('0');
  await page.getByRole('button', { name: 'Show right tables', exact: true }).click(); await expect(right).toHaveCount(0);
  await page.getByRole('button', { name: 'Show right tables', exact: true }).click(); await expect(right).toBeVisible(); await expect(models).toHaveText(before!);
  await handle.scrollIntoViewIfNeeded(); const start = await handle.boundingBox();
  await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2); await page.mouse.down(); await page.mouse.move(start!.x + 20, start!.y + 20);
  await page.locator('.docs-sidebar__link[href="/vue/docs/getting-started"]').evaluate((element: HTMLElement) => element.click());
  await page.mouse.up(); await page.goto('/vue/examples/cross-table-drag'); await expect(models).toHaveText(before!); expect(issues).toEqual([]);
});

test('Vue ColumnGroups keeps basic row moves independent and normalizes the last child plus second group controls', async ({ page }) => {
  const issues = collectVueDiagnostics(page); await page.goto('/vue/examples/column-groups');
  const basic = page.getByTestId('header-groups-viewport'), dynamic = page.getByTestId('dynamic-group-viewport');
  await expect(dataRows(basic).first()).toHaveAttribute('data-comins-row-key', 'data:string:a');
  await expect(dataRows(dynamic).first()).toHaveAttribute('data-comins-row-key', 'data:string:a');
  const initial = await dataRows(dynamic).evaluateAll(rows => rows.map(row => row.getAttribute('data-comins-row-key')));
  await drag(page, dataRows(basic).first().getByRole('button', { name: 'Move row', exact: true }), dataRows(basic).nth(2));
  await expect(dataRows(basic).first()).toHaveAttribute('data-comins-row-key', 'data:string:b');
  await expect.poll(() => dataRows(basic).first().locator('td[data-comins-column-id="name"]').evaluate(cell => [...cell.childNodes].filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent).join('').trim())).toBe('Data 2');
  expect(await dataRows(dynamic).evaluateAll(rows => rows.map(row => row.getAttribute('data-comins-row-key')))).toEqual(initial);
  await expect(dataRows(dynamic).first().locator('td[data-comins-column-id="name"]')).toHaveText('Data 1');
  await page.getByTestId('column-group-dynamic-columns').scrollIntoViewIfNeeded();
  await page.getByTestId('column-group-column-select-trigger').click();
  for (const id of ['name', 'age']) await page.getByTestId(`column-group-column-select-option-${id}`).click();
  await page.keyboard.press('Escape'); await expect(dynamic.locator('th[data-comins-group-id="profile"]')).toHaveCount(0);
  await expect(dataRows(dynamic).first().locator('td')).toHaveCount(3);
  await page.getByTestId('column-group-column-select-trigger').click(); await page.getByTestId('column-group-column-select-option-age').click(); await page.keyboard.press('Escape');
  await expect(dynamic.locator('th[data-comins-group-id="profile"]')).toHaveAttribute('colspan', '1');
  await expect(dynamic.locator('th[data-comins-column-id="age"]')).toBeVisible();
  const toggle = page.getByTestId('column-group-dynamic-columns').getByRole('button', { name: 'Show Header Group 2', exact: true });
  await toggle.click(); await expect(dynamic.locator('th[data-comins-group-id="status"]')).toHaveCount(0);
  await toggle.click(); await expect(dynamic.locator('th[data-comins-group-id="status"]')).toHaveAttribute('colspan', '2'); expect(issues).toEqual([]);
});

test('Vue Pinning group order drag commits the existing controlled group model', async ({ page }) => {
  const issues = collectVueDiagnostics(page); await page.goto('/vue/examples/column-pinning');
  const table = page.getByTestId('column-pinning-grouped-viewport');
  await drag(page, group(table, 'West').getByRole('button', { name: 'Move group', exact: true }), table.getByRole('button', { name: 'Toggle group East', exact: true }));
  await expect(table.locator('.comins-table__group-row').first()).toContainText('West'); await expect(dataRows(table)).toHaveCount(12); expect(issues).toEqual([]);
});

test('Vue Pinning reaches native scroll ends with a reserved gutter and retains the final row boundary', async ({ page }) => {
  const issues = collectVueDiagnostics(page); await page.setViewportSize({ width: 1440, height: 1000 }); await page.goto('/vue/examples/column-pinning');
  const table = page.getByTestId('column-pinning-viewport'), viewport = bodyViewport(table), bar = table.getByTestId('table-horizontal-scrollbar');
  await viewport.evaluate(element => { element.style.scrollbarGutter = 'stable both-edges'; }); await expect(viewport).toHaveCSS('scrollbar-gutter', 'stable both-edges');
  await expect.poll(() => table.evaluate(element => Math.abs(element.querySelector<HTMLElement>('.comins-table__body-viewport')!.offsetWidth - element.querySelector<HTMLElement>('[data-testid="table-horizontal-scrollbar"]')!.clientWidth))).toBeLessThanOrEqual(1);
  await bar.hover(); await page.mouse.wheel(10_000, 0); await expect.poll(() => bar.evaluate(element => element.scrollLeft)).toBeGreaterThan(500);
  await expect.poll(() => table.evaluate(element => {
    const nodes = ['.comins-table__header', '.comins-table__body-viewport', '.comins-table__summary', '[data-testid="table-horizontal-scrollbar"]'].map(selector => element.querySelector<HTMLElement>(selector)!);
    return Math.max(...nodes.map(node => node.scrollLeft)) - Math.min(...nodes.map(node => node.scrollLeft));
  })).toBeLessThanOrEqual(1);
  for (const surface of [viewport, bar]) {
    const native = await surface.evaluate(element => { const current = element.scrollLeft; element.scrollLeft = Number.MAX_SAFE_INTEGER; const end = element.scrollLeft; element.scrollLeft = current; return { current, end }; });
    expect(Math.abs(native.current - native.end)).toBeLessThanOrEqual(1);
  }
  const grouped = page.getByTestId('column-pinning-grouped-viewport'), body = bodyViewport(grouped), groupedBar = grouped.getByTestId('table-horizontal-scrollbar');
  await body.evaluate(element => { element.scrollTop = element.scrollHeight; });
  const last = dataRows(grouped).last(); await expect(last.locator('td').first()).toHaveCSS('border-bottom-width', '0px'); await expect(groupedBar).toHaveCSS('border-top-width', '1px');
  const bounds = await body.boundingBox(), lastBounds = await last.boundingBox(), barBounds = await groupedBar.boundingBox();
  expect(Math.abs(lastBounds!.y + lastBounds!.height - bounds!.y - bounds!.height)).toBeLessThanOrEqual(1);
  expect(Math.abs(barBounds!.y - bounds!.y - bounds!.height)).toBeLessThanOrEqual(1); expect(issues).toEqual([]);
});
