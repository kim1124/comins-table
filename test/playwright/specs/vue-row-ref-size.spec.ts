import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
function diagnostics(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text()); });
  return errors;
}
function dataRows(table: Locator) { return table.locator('tbody tr[data-comins-row-data-index]'); }
async function dragRow(page: Page, source: Locator, target: Locator,
  afterDown?: () => Promise<void>, afterMove?: () => Promise<void>) {
  await source.scrollIntoViewIfNeeded();
  const start = await source.boundingBox(); expect(start).not.toBeNull();
  await page.mouse.move(start!.x + start!.width / 2, start!.y + start!.height / 2);
  await page.mouse.down();
  if (afterDown) await afterDown();
  const end = await target.boundingBox(); expect(end).not.toBeNull();
  await page.mouse.move(end!.x + end!.width / 2, end!.y + end!.height / 2, { steps: 8 });
  if (afterMove) await afterMove();
  await page.mouse.up();
}

test('Vue Row matches all four real cards: basic movement, disabled behavior, styling and native event payloads', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/row');
  await expect(page.locator('[data-feature-option]')).toHaveCount(4);
  expect(await page.locator('[data-feature-option]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-feature-option'))))
    .toEqual(['row-basic', 'row-disabled', 'row-styling', 'row-events']);
  await expect(page.getByTestId('vue-parity-incomplete')).toBeVisible();
  await expect(page.locator('[data-vue-status]')).toHaveAttribute('data-vue-status', 'partial');

  const basic = page.getByTestId('data-table-viewport'), basics = dataRows(basic);
  await expect(basics).toHaveCount(30);
  const second = basics.nth(1);
  await expect(second).toHaveAttribute('data-row-draggable', 'false');
  await expect(second.getByRole('button', { name: 'Move row', exact: true })).toHaveCount(0);
  await second.locator('td').first().click();
  await expect(second).toHaveAttribute('aria-selected', 'true');
  await dragRow(page, basics.first().getByRole('button', { name: 'Move row', exact: true }), basics.nth(2));
  await expect(basics.nth(2)).toContainText('Data 1');
  await expect(basics).toHaveCount(30);

  const lockedTable = page.getByTestId('row-disabled-viewport'), lockedRows = dataRows(lockedTable);
  const locked = lockedRows.nth(3);
  await expect(locked).toHaveAttribute('aria-disabled', 'true');
  await expect(locked).toHaveAttribute('tabindex', '-1');
  await expect(locked.locator('[tabindex="0"]')).toHaveCount(0);
  await expect(locked.getByRole('button', { name: 'Move row', exact: true })).toHaveCount(0);
  await locked.locator('td').first().click();
  await expect(locked).toHaveAttribute('aria-selected', 'false');
  await lockedRows.nth(2).locator('td').last().focus();
  await page.keyboard.press('Tab');
  await expect(lockedRows.nth(4)).toBeFocused();
  await lockedRows.first().locator('td').first().click();
  await expect(lockedRows.first()).toHaveAttribute('aria-selected', 'true');

  const styled = page.getByTestId('row-styling-viewport');
  await expect(dataRows(styled).first()).toHaveClass(/row-owner/);
  await expect(dataRows(styled).first()).toHaveCSS('background-color', 'rgb(47, 15, 95)');
  await expect(dataRows(styled).first().locator('td').first()).toHaveCSS('border-left-width', '4px');
  await expect(styled.getByTestId('row-custom-badge-a')).toHaveText('Custom');
  await expect(styled.getByTestId('row-custom-badge-b')).toHaveCount(0);

  const events = page.getByTestId('row-events-viewport'), eventRows = dataRows(events);
  const alert = page.getByTestId('row-event-alert');
  await eventRows.first().locator('td').first().click(); await expect(alert).toContainText('Row click');
  await expect(alert).toContainText('a');
  await eventRows.first().locator('td').nth(1).dblclick(); await expect(alert).toContainText('Row double click');
  await eventRows.first().locator('td').nth(1).click({ button: 'right' }); await expect(alert).toContainText('Row context menu');
  await eventRows.first().focus(); await page.keyboard.press('ArrowDown');
  await expect(alert).toContainText('a / ArrowDown');
  await dragRow(page, eventRows.first().getByRole('button', { name: 'Move row', exact: true }), eventRows.nth(2),
    async () => { await expect(alert).toContainText('Before Row drag'); },
    async () => {
      await expect(alert).toContainText('Row drag target changed');
      await expect(alert).toContainText('a / c / true');
    });
  await expect(alert).toContainText('a / moved / drop');
  await expect(eventRows.nth(2)).toContainText('Data 1');
  await page.getByRole('button', { name: '한', exact: true }).click();
  await expect(page.locator('[data-feature-option="row-disabled"] h2')).toHaveText('Row 잠금');
  await expect(alert).toContainText('Row 드래그 완료');
  await page.screenshot({ path: testInfo.outputPath('vue-row-four-cards.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('Vue Ref real controls replace temporary sort/select/inspect: multi-selection, two sorts, saved layout and sorted move', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/api/ref');
  const table = page.getByTestId('ref-api-viewport'), rows = dataRows(table);
  await expect(rows).toHaveCount(30);
  const selection = page.getByTestId('ref-selection-state'), sort = page.getByTestId('ref-sort-model');
  const restore = page.getByRole('button', { name: 'Restore layout', exact: true });
  await expect(restore).toBeDisabled();
  await page.getByRole('button', { name: 'Select Row 2', exact: true }).click();
  await expect(selection).toContainText('"b"'); await expect(rows.nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Select Rows 1 and 3', exact: true }).click();
  await expect.poll(() => selection.textContent().then(value => JSON.parse(value!).rowIds)).toEqual(['a', 'c']);
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true'); await expect(rows.nth(2)).toHaveAttribute('aria-selected', 'true');
  await page.getByRole('button', { name: 'Apply two sorts', exact: true }).click();
  await expect.poll(() => sort.textContent().then(value => JSON.parse(value!))).toEqual([
    { columnId: 'role', direction: 'asc' }, { columnId: 'age', direction: 'desc' },
  ]);
  await expect(rows.first()).toContainText('Data 2');
  await page.getByRole('button', { name: 'Select Row 2', exact: true }).click();
  await expect(selection).toContainText('"a"'); // Editor sorts first, then Owner rows by descending age.
  await page.getByRole('button', { name: 'Clear sort', exact: true }).click(); await expect(sort).toHaveText('[]');
  const headers = table.locator('thead th[data-comins-column-id]');
  const headerOrder = () => headers.evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-column-id')));
  await page.getByRole('button', { name: 'Save layout', exact: true }).click(); await expect(restore).toBeEnabled();
  const saved = JSON.parse((await page.getByTestId('ref-saved-layout').textContent())!);
  await page.getByRole('button', { name: 'Change layout', exact: true }).click();
  await expect.poll(headerOrder).toEqual(['role', 'name', 'age']);
  // Layout preserves requested widths. Both adapters stretch a fixed-layout
  // table to at least its viewport width, so computed cell pixels may be wider.
  await expect.poll(() => headers.evaluateAll(nodes => nodes.map(node => (node as HTMLElement).style.width)))
    .toEqual(['150px', '180px', '110px']);
  const actualHeaderWidths = await headers.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width));
  const actualBodyWidths = await rows.first().locator('td').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width));
  actualHeaderWidths.forEach((width, index) => {
    expect(width).toBeGreaterThan(0);
    expect(Math.abs(width - actualBodyWidths[index]!)).toBeLessThan(1);
  });
  expect(JSON.parse((await page.getByTestId('ref-saved-layout').textContent())!)).toEqual(saved);
  await restore.click(); await expect.poll(headerOrder).toEqual(['name', 'age', 'role']);
  await page.getByRole('button', { name: 'Move Row 1 to 3', exact: true }).click();
  expect(await rows.evaluateAll(nodes => nodes.slice(0, 3).map(node => node.querySelector('td')!.textContent?.replace('⋮', '').trim())))
    .toEqual(['Data 2', 'Data 3', 'Data 1']);
  await page.getByRole('button', { name: 'Apply two sorts', exact: true }).click();
  const before = await rows.evaluateAll(nodes => nodes.map(node => node.querySelector('td')!.textContent?.replace('⋮', '').trim()));
  await page.getByRole('button', { name: 'Move Row 1 to 3', exact: true }).click();
  await expect(sort).toHaveText('[]');
  expect(await rows.evaluateAll(nodes => nodes.slice(0, 3).map(node => node.querySelector('td')!.textContent?.replace('⋮', '').trim())))
    .toEqual([before[1], before[2], before[0]]);
  await expect(rows).toHaveCount(30);
  await page.screenshot({ path: testInfo.outputPath('vue-ref-real-controls.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('Vue Size uses actual 300px fixed and 500px parent geometry, with contained scrolling at desktop and mobile', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/size');
  await expect(page.locator('[data-feature-option="size-fixed"]')).toBeVisible();
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 844 });
    for (const [frameId, tableId, expected] of [
      ['size-case-manual', 'data-table-size-manual', 300], ['size-case-parent', 'data-table-size-parent', 500],
    ] as const) {
      const frame = page.getByTestId(frameId), table = page.getByTestId(tableId);
      await table.scrollIntoViewIfNeeded();
      const metrics = await frame.evaluate(node => {
        const table = node.querySelector<HTMLElement>('.comins-table')!, body = table.querySelector<HTMLElement>('.comins-table__body-viewport')!;
        const frameRect = node.getBoundingClientRect(), tableRect = table.getBoundingClientRect(), bodyRect = body.getBoundingClientRect();
        return { frame: frameRect.height, table: tableRect.height, tableWidth: tableRect.width, frameWidth: frameRect.width,
          contained: tableRect.top >= frameRect.top && tableRect.bottom <= frameRect.bottom + 1,
          bodyContained: bodyRect.bottom <= tableRect.bottom + 1, viewport: body.clientHeight, scroll: body.scrollHeight,
          forcedHeight: body.style.height };
      });
      expect(Math.abs(metrics.frame - expected)).toBeLessThanOrEqual(1);
      expect(Math.abs(metrics.table - expected)).toBeLessThanOrEqual(2);
      expect(Math.abs(metrics.tableWidth - metrics.frameWidth)).toBeLessThanOrEqual(2);
      expect(metrics.contained).toBe(true); expect(metrics.bodyContained).toBe(true);
      expect(metrics.scroll).toBeGreaterThan(metrics.viewport); expect(metrics.forcedHeight).toBe('');
      const viewport = table.locator('.comins-table__body-viewport');
      await viewport.evaluate(node => { node.scrollTop = node.scrollHeight; });
      await expect.poll(() => viewport.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
      await expect(dataRows(table).last()).toContainText('Data 100');
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
    await page.screenshot({ path: testInfo.outputPath(`vue-size-${width}.png`), fullPage: true });
  }
  expect(errors).toEqual([]);
});
