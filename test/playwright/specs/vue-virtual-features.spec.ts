import { expect, test, type Locator } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';
import { bodyViewport, collectVueDiagnostics, dataRows, numericRow, openVueFeature } from '../helpers/vue-async';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
async function stable(viewport: Locator) {
  await viewport.evaluate(async element => {
    let previous = '', stable = 0;
    for (let frame = 0; frame < 40 && stable < 3; frame++) {
      await new Promise(requestAnimationFrame);
      const row = element.querySelector('tr[data-comins-row-key]');
      const current = `${element.scrollTop}:${row?.getAttribute('data-comins-row-key')}:${row?.getBoundingClientRect().top}:${row?.getBoundingClientRect().height}`;
      stable = current === previous ? stable + 1 : 0; previous = current;
    }
  });
}
async function fraction(viewport: Locator, value: number) {
  await viewport.evaluate((element, fraction) => { element.scrollTop = (element.scrollHeight - element.clientHeight) * fraction; element.dispatchEvent(new Event('scroll')); }, value);
}

test('Vue Body renders actual ten-column formats and seven component columns with immutable offscreen overrides', async ({ page }, testInfo) => {
  const issues = collectVueDiagnostics(page); await openVueFeature(page, 'performance/virtualization', 2);
  const table = page.getByTestId('data-table-viewport'), components = page.getByTestId('data-table-viewport-component-large');
  await expect(table.locator('table.comins-table__body-table')).toHaveAttribute('aria-rowcount', '100000');
  await expect(table.locator('thead th')).toHaveCount(10); await expect(components.locator('thead th')).toHaveCount(7);
  await expect(numericRow(table, 0).locator('td[data-comins-column-id="name"]')).toContainText('Data 1');
  await expect(numericRow(table, 0).locator('td[data-comins-column-id="age"]')).toHaveText('0');
  await expect(numericRow(table, 0).locator('td[data-comins-column-id="active"]')).toHaveText('true');
  expect(await dataRows(table).count()).toBeLessThan(40); expect(await dataRows(components).count()).toBeLessThan(35);
  await components.scrollIntoViewIfNeeded();
  const checkbox = components.getByRole('checkbox', { name: 'Data 1 checkbox', exact: true }); await expect(checkbox).toBeChecked(); await checkbox.click(); await expect(checkbox).not.toBeChecked();
  await components.getByTestId('component-large-button').first().click(); await expect(page.getByTestId('component-large-event')).toHaveText('Button: Data 1');
  const select = components.getByRole('combobox', { name: 'Data 1 select', exact: true }); await select.selectOption('Editor'); await expect(select).toHaveValue('Editor');
  await expect(components.getByRole('progressbar', { name: 'Data 1 progress', exact: true })).toHaveAttribute('aria-valuenow', '0');
  const radio = components.getByRole('radiogroup', { name: 'Data 1 radio', exact: true });
  await expect(radio.getByRole('radio', { name: 'Editor', exact: true })).toBeChecked();
  await radio.getByRole('radio', { name: 'Viewer', exact: true }).check(); await expect(select).toHaveValue('Viewer');
  await select.selectOption('Editor'); await expect(radio.getByRole('radio', { name: 'Editor', exact: true })).toBeChecked();
  const list = components.getByRole('listbox', { name: 'Component large virtual list', exact: true }).first(); await expect(list).toBeVisible();
  expect(await list.getByRole('option').count()).toBeLessThan(15);
  await fraction(bodyViewport(components), .5); await expect(numericRow(components, 0)).toHaveCount(0);
  await fraction(bodyViewport(components), 0); await expect(checkbox).not.toBeChecked(); await expect(select).toHaveValue('Editor');
  await expect(numericRow(components, 0)).toHaveAttribute('aria-selected', 'false');
  await table.screenshot({ path: testInfo.outputPath('vue-body-real-columns.png') }); expect(issues).toEqual([]);
});

test('Vue Body heavy-renderer fixture windows both ends of 100000 rows and preserves horizontal header/body alignment @perf', async ({ page }, testInfo) => {
  const issues = collectVueDiagnostics(page); await openVueFeature(page, 'performance/virtualization?fixture=heavy-renderer', 2);
  const table = page.getByTestId('data-table-viewport'), viewport = bodyViewport(table);
  await expect(table.getByTestId('virtual-heavy-cell').first()).toContainText('Data 1');
  const original = await table.getByTestId('virtual-heavy-cell').first().elementHandle(); expect(original).not.toBeNull();
  for (const position of [.25, .5, .75, 1]) {
    await fraction(viewport, position); await expect(numericRow(table, 0)).toHaveCount(0);
    expect(await dataRows(table).count()).toBeLessThan(40); expect(await table.getByTestId('virtual-heavy-cell').count()).toBeLessThan(400);
  }
  await expect(numericRow(table, 99999)).toContainText('Data 100000'); expect(await original!.evaluate(element => element.isConnected)).toBe(false);
  await viewport.evaluate(element => { element.scrollLeft = 450; element.dispatchEvent(new Event('scroll')); });
  await expect.poll(() => table.locator('div.comins-table__header').evaluate(element => element.scrollLeft)).toBeGreaterThan(0);
  const left = await table.locator('th[data-comins-column-id="age"]').evaluate(element => element.getBoundingClientRect().left);
  expect(Math.abs(await dataRows(table).first().locator('td[data-comins-column-id="age"]').evaluate(element => element.getBoundingClientRect().left) - left)).toBeLessThanOrEqual(1);
  expect(await viewport.evaluate(element => element.scrollHeight)).toBeLessThanOrEqual(1_500_001);
  await fraction(viewport, 0); await expect(numericRow(table, 0)).toBeVisible();
  await table.screenshot({ path: testInfo.outputPath('vue-body-heavy.png') }); expect(issues).toEqual([]);
});

test('Vue Body fixed and measured Detail fixtures remain bounded around actual owner 50000', async ({ page }) => {
  test.setTimeout(60_000); const issues = collectVueDiagnostics(page);
  for (const mode of ['fixed', 'auto'] as const) {
    await openVueFeature(page, `performance/virtualization?fixture=row-detail-${mode}`, 2);
    const table = page.getByTestId('data-table-viewport'), viewport = bodyViewport(table);
    await fraction(viewport, 50_000 / 99_999); await expect(numericRow(table, 50000)).toBeAttached();
    const content = table.getByTestId(`row-detail-perf-${mode}`); await expect(content).toBeVisible();
    if (mode === 'fixed') await expect(content.locator('..')).toHaveCSS('height', '360px');
    else {
      const before = await content.evaluate(element => element.getBoundingClientRect().height);
      const grow = content.getByRole('button', { name: 'Grow measured Detail', exact: true });
      for (let count = 1; count <= 4; count++) { await grow.click(); await expect(content.getByTestId('row-detail-perf-grown-block')).toHaveCount(count); }
      await expect(grow).toBeDisabled(); await expect.poll(() => content.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(before + 200);
      expect(await content.evaluate(element => element.getBoundingClientRect().height)).toBeLessThanOrEqual(640);
    }
    expect(await dataRows(table).count()).toBeLessThan(40);
    await numericRow(table, 50000).getByRole('button', { name: 'Toggle row detail', exact: true }).click(); await expect(content).toHaveCount(0);
  }
  expect(issues).toEqual([]);
});

test('Vue Viewport exposes slow/fail/query/retry controls and resets a million-row sparse result without stale rows', async ({ page }) => {
  const issues = collectVueDiagnostics(page); await openVueFeature(page, 'performance/viewport-datasource', 1);
  const table = page.getByTestId('viewport-datasource-viewport'), viewport = bodyViewport(table);
  await expect(numericRow(table, 0)).toContainText('Result 0, row 0.'); await expect(table.locator('.comins-row-drag-handle')).toHaveCount(0);
  await page.getByTestId('viewport-slow').click(); await page.getByTestId('viewport-reset').click(); await page.getByTestId('viewport-reset').click();
  await expect(numericRow(table, 0)).toContainText('Result 2, row 0.'); await expect(table.locator('tbody')).not.toContainText('Result 1,');
  await page.getByTestId('viewport-fail').click(); await page.getByTestId('viewport-reset').click();
  await expect(table.getByRole('button', { name: 'Retry', exact: true }).first()).toBeVisible();
  await page.getByTestId('viewport-fail').click(); await table.getByRole('button', { name: 'Retry', exact: true }).first().click(); await expect(numericRow(table, 0)).toContainText('Result 3,');
  await page.getByTestId('viewport-auto-height').click(); await expect(numericRow(table, 0)).not.toHaveAttribute('data-comins-row-auto-height', 'true');
  await fraction(viewport, 1); await expect(numericRow(table, 999999)).toBeVisible(); expect(await dataRows(table).count()).toBeLessThan(70);
  await page.getByTestId('viewport-reset').click(); await expect(numericRow(table, 0)).toContainText('Result 4,'); await expect(viewport).toHaveJSProperty('scrollTop', 0);
  expect(issues).toEqual([]);
});

test('Vue Autoheight supports renderer-local growth, long/narrow data and independent Detail geometry', async ({ page }, testInfo) => {
  const issues = collectVueDiagnostics(page); await openVueFeature(page, 'performance/auto-row-height', 1);
  const table = page.getByTestId('auto-height-viewport'), row = numericRow(table, 0), button = page.getByTestId('renderer-resize');
  await expect(row).toHaveAttribute('data-comins-row-auto-height', 'true'); await stable(bodyViewport(table));
  const initial = await row.evaluate(element => element.getBoundingClientRect().height), original = await button.elementHandle();
  await button.click(); await expect.poll(() => row.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(initial + 40);
  await button.click(); await expect.poll(() => row.evaluate(element => element.getBoundingClientRect().height)).toBe(initial);
  await page.getByTestId('auto-height-content').click(); await expect.poll(() => row.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(initial + 40);
  await page.getByTestId('auto-height-detail').click(); await expect(page.getByTestId('auto-height-detail-content')).toBeVisible();
  const wide = await row.evaluate(element => element.getBoundingClientRect().height);
  await page.getByTestId('auto-height-width').click(); await expect.poll(() => row.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(wide);
  expect(await button.evaluate((element, original) => element === original, original!)).toBe(true);
  await expect.poll(() => table.evaluate(element => {
    const row = element.querySelector('[data-comins-row-key="data:number:0"]')!.getBoundingClientRect();
    const detail = element.querySelector('[data-comins-detail-owner="data:number:0"]')!.getBoundingClientRect();
    const next = element.querySelector('[data-comins-row-key="data:number:1"]')!.getBoundingClientRect();
    return Math.abs(next.top - row.bottom - detail.height);
  })).toBeLessThanOrEqual(1);
  await page.getByTestId('auto-height-detail').click(); await expect(page.getByTestId('auto-height-detail-content')).toHaveCount(0);
  await table.screenshot({ path: testInfo.outputPath('vue-autoheight-dynamic.png') }); expect(issues).toEqual([]);
});

test('Vue Viewport visits over 64 distant blocks with bounded loaded cache and a contiguous last-row window @perf', async ({ page }, testInfo) => {
  test.setTimeout(90_000); const issues = collectVueDiagnostics(page); await openVueFeature(page, 'performance/viewport-datasource', 1);
  const table = page.getByTestId('viewport-datasource-viewport'), viewport = bodyViewport(table);
  await expect(numericRow(table, 0)).toBeVisible();
  for (let visit = 1; visit <= 75; visit++) {
    await fraction(viewport, visit / 77); await expect(table.locator('[data-comins-viewport-placeholder]')).toHaveCount(0);
    expect(await dataRows(table).count()).toBeLessThan(70);
    const count = Number((await page.getByTestId('viewport-cache-state').textContent())!.match(/Cached:\s*(\d+)/u)![1]); expect(count).toBeLessThanOrEqual(1200);
  }
  await fraction(viewport, 1); await expect(numericRow(table, 999999)).toBeVisible();
  const geometry = await dataRows(table).evaluateAll(rows => rows.map(row => { const rect = row.getBoundingClientRect(); return { top: rect.top, bottom: rect.bottom, height: rect.height }; }));
  expect(new Set(geometry.map(row => row.height)).size).toBeGreaterThan(1);
  for (let index = 1; index < geometry.length; index++) expect(Math.abs(geometry[index]!.top - geometry[index - 1]!.bottom)).toBeLessThanOrEqual(1);
  await fraction(viewport, 0); await expect(numericRow(table, 0)).toBeVisible(); await table.screenshot({ path: testInfo.outputPath('vue-viewport-million.png') }); expect(issues).toEqual([]);
});

test('Vue Viewport preserves the actual visible anchor while renderer content is remeasured @perf', async ({ page }) => {
  const issues = collectVueDiagnostics(page); await openVueFeature(page, 'performance/viewport-datasource', 1);
  const table = page.getByTestId('viewport-datasource-viewport'), viewport = bodyViewport(table);
  await expect(numericRow(table, 0)).toBeVisible(); await fraction(viewport, .51); await expect(table.locator('[data-comins-viewport-placeholder]')).toHaveCount(0); await stable(viewport);
  const anchor = await viewport.evaluate(element => {
    const top = element.getBoundingClientRect().top;
    const row = Array.from(element.querySelectorAll<HTMLElement>('tr[data-comins-row-key]')).find(row => row.getBoundingClientRect().bottom > top)!;
    return { key: row.dataset.cominsRowKey!, offset: row.getBoundingClientRect().top - top, height: row.getBoundingClientRect().height };
  });
  const row = table.locator(`tr[data-comins-row-key="${anchor.key}"]`); await page.getByTestId('viewport-content').click();
  await expect.poll(() => row.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThan(anchor.height + 30);
  await expect.poll(() => row.evaluate((element, offset) => Math.abs(element.getBoundingClientRect().top - element.closest('.comins-table__body-viewport')!.getBoundingClientRect().top - offset), anchor.offset)).toBeLessThanOrEqual(1);
  expect(issues).toEqual([]);
});

test('Vue Autoheight preserves scroll anchors, bounded render frames and observer cleanup across real SPA remounts @perf', async ({ page }, testInfo) => {
  test.setTimeout(60_000);
  await page.addInitScript(() => {
    const Base = window.ResizeObserver, targets = new Set<Element>(); Reflect.set(window, 'vueAsyncObservedTargets', targets);
    window.ResizeObserver = class extends Base {
      owned = new Set<Element>();
      observe(target: Element, options?: ResizeObserverOptions) { this.owned.add(target); targets.add(target); super.observe(target, options); }
      unobserve(target: Element) { this.owned.delete(target); targets.delete(target); super.unobserve(target); }
      disconnect() { for (const target of this.owned) targets.delete(target); this.owned.clear(); super.disconnect(); }
    };
  });
  const issues = collectVueDiagnostics(page); await page.goto('/vue/docs/getting-started');
  await expect(page.getByTestId('data-table-viewport')).toBeVisible();
  await expect(dataRows(page.getByTestId('data-table-viewport'))).toHaveCount(30);
  const baseline = await page.evaluate(() => (Reflect.get(window, 'vueAsyncObservedTargets') as Set<Element>).size);
  await page.locator('.docs-sidebar__link[href="/vue/performance/auto-row-height"]').click();
  const table = page.getByTestId('auto-height-viewport'), viewport = bodyViewport(table); await expect(numericRow(table, 0)).toBeVisible();
  await viewport.evaluate(element => { element.scrollTop = 12000; element.dispatchEvent(new Event('scroll')); }); await stable(viewport);
  const anchor = await viewport.evaluate(element => {
    const top = element.getBoundingClientRect().top, row = Array.from(element.querySelectorAll<HTMLElement>('tr[data-comins-row-key]')).find(row => row.getBoundingClientRect().bottom > top)!;
    return { key: row.dataset.cominsRowKey!, offset: row.getBoundingClientRect().top - top };
  });
  await page.getByTestId('auto-height-content').click();
  await expect.poll(() => viewport.evaluate((element, anchor) => { const row = Array.from(element.querySelectorAll<HTMLElement>('tr[data-comins-row-key]')).find(row => row.dataset.cominsRowKey === anchor.key); return row ? Math.abs(row.getBoundingClientRect().top - element.getBoundingClientRect().top - anchor.offset) : Infinity; }, anchor)).toBeLessThanOrEqual(1);
  const frames = await viewport.evaluate(async element => {
    const frames: number[] = [], tasks: number[] = [], observer = new PerformanceObserver(list => tasks.push(...list.getEntries().map(entry => entry.duration))); observer.observe({ type: 'longtask', buffered: false });
    let previous = performance.now();
    for (let step = 0; step < 40; step++) { element.scrollTop += 60; await new Promise<void>(resolve => requestAnimationFrame(() => resolve())); const now = performance.now(); frames.push(now - previous); previous = now; }
    observer.disconnect(); frames.sort((a, b) => a - b); return { p95: frames[Math.ceil(frames.length * .95) - 1]!, max: Math.max(...frames), tasks, rows: element.querySelectorAll('tr[data-comins-row-data-index]').length };
  });
  console.log('[vue-autoheight-frames]', JSON.stringify(frames)); expect(frames.p95).toBeLessThan(50); expect(frames.max).toBeLessThan(200); expect(Math.max(0, ...frames.tasks)).toBeLessThan(200); expect(frames.rows).toBeLessThan(70);
  for (let round = 0; round < 3; round++) {
    await page.locator('.docs-sidebar__link[href="/vue/docs/getting-started"]').click(); await expect.poll(() => page.evaluate(() => (Reflect.get(window, 'vueAsyncObservedTargets') as Set<Element>).size)).toBe(baseline);
    await page.locator('.docs-sidebar__link[href="/vue/performance/auto-row-height"]').click(); await expect(numericRow(table, 0)).toBeVisible();
  }
  await page.screenshot({ path: testInfo.outputPath('vue-autoheight-observers.png') }); expect(issues).toEqual([]);
});
