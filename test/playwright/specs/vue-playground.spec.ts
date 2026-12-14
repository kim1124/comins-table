import { expect, test, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';
import { mockRemotePeople } from '../helpers/vue-async';
test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));

async function expectHeaderControlsUnclipped(page: Page) {
  const layout = await page.locator('.docs-top-nav').evaluate(header => {
    const rect = header.getBoundingClientRect();
    return {
      header: { top: rect.top, bottom: rect.bottom }, width: window.innerWidth,
      controls: [...header.querySelectorAll('[role="tab"], .playground-locale-toggle button, input[type="search"]')]
        .map(node => {
          const box = node.getBoundingClientRect();
          return { left: box.left, right: box.right, top: box.top, bottom: box.bottom, width: box.width, height: box.height };
        }),
    };
  });
  expect(layout.controls).toHaveLength(5);
  for (const control of layout.controls) {
    expect(control.width).toBeGreaterThan(0); expect(control.height).toBeGreaterThan(0);
    expect(control.left).toBeGreaterThanOrEqual(0); expect(control.right).toBeLessThanOrEqual(layout.width);
    expect(control.top).toBeGreaterThanOrEqual(layout.header.top);
    expect(control.bottom).toBeLessThanOrEqual(layout.header.bottom);
  }
  for (let first = 0; first < layout.controls.length; first++) {
    for (let second = first + 1; second < layout.controls.length; second++) {
      const a = layout.controls[first]!, b = layout.controls[second]!;
      const overlapWidth = Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left));
      const overlapHeight = Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top));
      expect(overlapWidth * overlapHeight).toBeLessThanOrEqual(1);
    }
  }
}

test('React and Vue share navigation, search, articles, API layout and matching framework routes', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/vue/#/toString');
  await expect(page).toHaveURL(/\/vue\/docs\/getting-started$/);
  await page.goto('/docs/getting-started');
  const baseline = await page.locator('.docs-sidebar__link').evaluateAll(nodes => nodes.map(node => ({ label: node.textContent, href: node.getAttribute('href') })));
  await page.getByRole('tablist', { name: 'Framework', exact: true }).getByRole('tab', { name: 'Vue 3' }).click();
  await expect(page).toHaveURL(/\/vue\/docs\/getting-started$/);
  await expect(page.locator('.docs-article h1')).toHaveText('Getting Started');
  const actual = await page.locator('.docs-sidebar__link').evaluateAll(nodes => nodes.map(node => ({ label: node.textContent, href: node.getAttribute('href')?.replace(/^\/vue/, '') })));
  expect(actual).toEqual(baseline);
  await expect(page.getByTestId('vue-feature-host')).toBeVisible();
  await expect(page.getByTestId('vue-parity-incomplete')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('vue-shared-shell.png'), fullPage: true });
  await page.locator('.docs-sidebar__link[href="/vue/examples/header"]').click();
  const table = page.getByTestId('vue-playground-table');
  const age = table.locator('th[data-comins-column-id="age"]');
  await age.click(); await age.click();
  await expect(age).toHaveAttribute('aria-sort', 'descending');
  await expect(table.locator('tbody tr').first()).toHaveAttribute('data-comins-row-data-index', '1');
  await table.locator('tbody tr').first().locator('td').first().click();
  await expect(table.locator('tbody tr').first()).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByTestId('vue-selection')).toHaveText('Selected IDs: ["b"]');
  await page.getByRole('button', { name: '한', exact: true }).click();
  await expect(page.getByTestId('vue-selection')).toHaveText('선택 ID: ["b"]');
  await page.getByRole('tablist', { name: '프레임워크', exact: true }).getByRole('tab', { name: 'React', exact: true }).click();
  await expect(page).toHaveURL(/\/examples\/header$/);
  expect(errors).toEqual([]);
});

test('framework tabs preserve route query hash and the chosen language in both directions', async ({ context }, testInfo) => {
  // The legacy suite initializes English on every document. This separate page
  // seeds it once so full adapter navigations actually test persisted locale.
  const page = await context.newPage();
  await page.addInitScript(() => {
    const key = 'comins-table-playground-locale';
    if (window.localStorage.getItem(key) === null) window.localStorage.setItem(key, 'en');
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  try {
    await page.goto('/examples/header?rows=30&filter=a%2Fb#column-width');
    const react = page.getByRole('tab', { name: 'React', exact: true });
    const vue = page.getByRole('tab', { name: 'Vue 3', exact: true });
    await expect(react).toHaveAttribute('aria-selected', 'true');
    await expect(vue).toHaveAttribute('aria-selected', 'false');
    await expect(vue).toHaveAttribute('href', '/vue/examples/header?rows=30&filter=a%2Fb#column-width');
    await page.getByRole('button', { name: '한', exact: true }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await vue.click();
    await expect(page).toHaveURL(/\/vue\/examples\/header\?rows=30&filter=a%2Fb#column-width$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await expect(vue).toHaveAttribute('aria-selected', 'true');
    await expect(react).toHaveAttribute('aria-selected', 'false');
    await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'playground-framework-tab-vue');
    await expect(page.getByTestId('vue-feature-host')).toBeVisible();
    await expect(page.getByTestId('vue-parity-incomplete')).toBeVisible();
    await expect(page.locator('[data-vue-status]')).toHaveAttribute('data-vue-status', 'partial');
    await page.screenshot({ path: testInfo.outputPath('vue-framework-tabs-desktop.png'), fullPage: true });
    await react.click();
    await expect(page).toHaveURL(/\/examples\/header\?rows=30&filter=a%2Fb#column-width$/);
    await expect(page.locator('html')).toHaveAttribute('lang', 'ko');
    await expect(react).toHaveAttribute('aria-selected', 'true');
    await expect(page.getByTestId('vue-feature-host')).toHaveCount(0);
    await expect(page.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', 'playground-framework-tab-react');
    expect(errors).toEqual([]);
  } finally { await page.close(); }
});

test('framework tabs use manual keyboard activation and remain reachable on mobile', async ({ page }, testInfo) => {
  await page.goto('/docs/getting-started?example=keyboard#preview');
  const tabs = page.getByRole('tablist', { name: 'Framework', exact: true });
  const react = tabs.getByRole('tab', { name: 'React', exact: true });
  const vue = tabs.getByRole('tab', { name: 'Vue 3', exact: true });
  await expect(react).toHaveAttribute('tabindex', '0');
  await expect(vue).toHaveAttribute('tabindex', '-1');
  await expect(react).toHaveCSS('background-color', 'rgb(8, 121, 95)');
  await expectHeaderControlsUnclipped(page);
  await react.focus();
  await react.press('ArrowLeft'); await expect(vue).toBeFocused();
  await expect(react).toHaveAttribute('aria-selected', 'true');
  await expect(page).toHaveURL(/\/docs\/getting-started\?example=keyboard#preview$/);
  await vue.press('Home'); await expect(react).toBeFocused();
  await react.press('End'); await expect(vue).toBeFocused();
  await vue.press('ArrowRight'); await expect(react).toBeFocused();
  await react.press('ArrowRight'); await expect(vue).toBeFocused();
  await vue.press('Enter');
  await expect(page).toHaveURL(/\/vue\/docs\/getting-started\?example=keyboard#preview$/);
  await expect(vue).toHaveAttribute('aria-selected', 'true');
  await expect(vue).toHaveCSS('background-color', 'rgb(8, 121, 95)');
  await expectHeaderControlsUnclipped(page);
  await expect(vue).toHaveAttribute('tabindex', '0');
  await expect(vue).toHaveAttribute('aria-controls', 'playground-framework-panel');
  await expect(page.getByRole('tabpanel')).toHaveAttribute('id', 'playground-framework-panel');
  await vue.focus();
  await expect(vue).toHaveCSS('outline-style', 'solid');
  await vue.press('ArrowLeft'); await expect(react).toBeFocused();
  await react.press('Space');
  await expect(page).toHaveURL(new URL('/docs/getting-started?example=keyboard#preview', page.url()).href);
  await page.setViewportSize({ width: 375, height: 844 });
  await expect(react).toBeVisible(); await expect(vue).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await expectHeaderControlsUnclipped(page);
  await page.screenshot({ path: testInfo.outputPath('framework-tabs-mobile.png'), fullPage: true });
  await vue.click();
  await expect(page.getByTestId('vue-feature-host')).toBeVisible();
  await expect(page.getByTestId('vue-parity-incomplete')).toBeVisible();
  await expect(vue).toHaveAttribute('aria-selected', 'true');
  await expectHeaderControlsUnclipped(page);
});

test('all Vue menu routes resolve without substituting React tables and expose pending behavior honestly', async ({ page }) => {
  await mockRemotePeople(page);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/vue/docs/getting-started');
  const routes = await page.locator('.docs-sidebar__link').evaluateAll(nodes => nodes.map(node => node.getAttribute('href')!));
  for (const route of routes) {
    await page.goto(route);
    await expect(page.locator('.docs-article h1')).toBeVisible();
    await expect(page.getByTestId('vue-parity-incomplete')).toBeVisible();
    const feature = page.getByTestId('feature-content');
    if (await feature.count()) {
      await expect(feature.locator('[data-framework="vue"]')).toBeVisible();
      const status = feature.locator('[data-vue-status]');
      await expect(status).toHaveAttribute('data-vue-status', /partial|pending/);
      if (await status.getAttribute('data-vue-status') === 'pending') await expect(page.getByTestId('vue-playground-table')).toHaveCount(0);
      else if (await status.getAttribute('data-vue-feature') === 'tree-grid') {
        await expect(page.getByTestId('vue-tree-showcase')).toBeVisible();
        await expect(page.getByTestId('vue-tree-grid-basic')).toBeVisible();
      }
      else if (['loading', 'infinite-scroll', 'lazy-load', 'viewport-datasource', 'body', 'auto-row-height'].includes((await status.getAttribute('data-vue-feature'))!)) {
        const markers: Record<string, string> = { loading: 'loading-state-viewport', 'infinite-scroll': 'infinite-scroll-viewport',
          'lazy-load': 'lazy-load-viewport', 'viewport-datasource': 'viewport-datasource-viewport', body: 'data-table-viewport', 'auto-row-height': 'auto-height-viewport' };
        await expect(page.getByTestId(markers[(await status.getAttribute('data-vue-feature'))!]!)).toBeVisible();
      }
      else await expect(page.getByTestId('vue-playground-table')).toBeVisible();
    }
  }
  const search = page.getByRole('searchbox');
  await search.fill('Tree');
  const searchResults = page.locator('.global-search-popup[role="listbox"]');
  await expect(searchResults).toBeVisible();
  await searchResults.getByRole('option').filter({ hasText: 'Tree Grid' }).first().click();
  await expect(page).toHaveURL(/\/vue\/examples\/tree-grid$/);
  await expect(page.getByTestId('vue-tree-grid-basic')).toBeVisible();
  expect(errors).toEqual([]);
});

test('every displayed Vue CRUD, theme, loading and header control changes its actual result', async ({ page }) => {
  const remote = await mockRemotePeople(page, { hold: true });
  await page.goto('/vue/examples/crud');
  const rows = page.getByTestId('vue-playground-table').locator('tbody tr[data-comins-row-data-index]');
  await expect(rows).toHaveCount(30);
  await page.getByRole('button', { name: 'Add', exact: true }).click(); await expect(rows).toHaveCount(31);
  await rows.first().locator('td').first().click();
  // The real CRUD detail editor replaces the temporary name-suffix button.
  const editor = page.getByRole('textbox', { name: 'Selected row JSON', exact: true });
  const updated = JSON.parse(await editor.inputValue()); updated.column1 = 'Data 1 updated';
  await editor.fill(JSON.stringify(updated));
  await page.getByRole('button', { name: 'Update', exact: true }).click(); await expect(rows.first()).toContainText('updated');
  await page.getByRole('button', { name: 'Delete', exact: true }).click(); await expect(rows).toHaveCount(30);
  await page.getByRole('button', { name: 'Reset', exact: true }).click(); await expect(rows.first()).toContainText('Data 1');
  await page.goto('/vue/examples/theme');
  const colors: string[] = [];
  for (const theme of ['basic', 'dark', 'skyblue', 'mint', 'gray', 'orange']) {
    await page.getByRole('combobox').selectOption(theme);
    await expect(page.getByTestId('vue-theme-viewport')).toHaveClass(new RegExp(`comins-table-theme--${theme}`));
    colors.push(await page.getByTestId('vue-theme-viewport').locator('th').first().evaluate(node => getComputedStyle(node).backgroundColor));
  }
  expect(new Set(colors).size).toBeGreaterThanOrEqual(4);
  await page.goto('/vue/examples/loading');
  const loadingTable = page.getByTestId('loading-state-viewport');
  await expect.poll(() => remote.records.length).toBe(1); remote.records[0]!.release();
  await expect(loadingTable.locator('tr[data-comins-row-data-index]')).toHaveCount(30);
  await page.getByRole('button', { name: 'Refetch loading', exact: true }).click();
  await expect(loadingTable.getByTestId('data-table-loading-overlay')).toBeVisible();
  await expect.poll(() => remote.records.length).toBe(2); remote.records[1]!.release();
  await expect(loadingTable.getByTestId('data-table-loading-overlay')).toHaveCount(0);
  await page.getByRole('button', { name: 'Empty data', exact: true }).click();
  await expect.poll(() => remote.records.length).toBe(3); remote.records[2]!.release();
  await expect(loadingTable.getByTestId('data-table-empty-state')).toBeVisible();
  await page.getByRole('button', { name: 'Show data', exact: true }).click();
  await expect.poll(() => remote.records.length).toBe(4); remote.records[3]!.release();
  await expect(loadingTable.locator('tr[data-comins-row-data-index]')).toHaveCount(30);
  // Row/Ref real commands live in vue-row-ref-size.spec.ts. Header's real four
  // cards replace temporary controls in vue-header-visuals.spec.ts: its first
  // case preserves show/hide/layout, third preserves move, fourth cleanup.
  // Real six-column Cell styling/renderer/native events are verified in
  // vue-basic-crud-theme-cell.spec.ts. Sorting/selection/ref inspection remain
  // covered through their actual Ref card controls, not fake Cell buttons.
  await page.goto('/vue/examples/cell');
  await rows.first().locator('td[data-comins-column-id="event"]').click();
  await expect(page.getByTestId('cell-event-alert')).toContainText('Cell click');
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
  await page.goto('/vue/performance/auto-row-height');
  const viewport = page.getByTestId('auto-height-viewport').locator('.comins-table__body-viewport');
  const wide = await viewport.evaluate(node => node.clientWidth);
  await page.getByTestId('auto-height-width').click();
  await expect(page.getByTestId('auto-height-width')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => viewport.evaluate(node => node.clientWidth)).toBeLessThan(wide);
  await page.getByTestId('auto-height-width').click();
  await expect.poll(() => viewport.evaluate(node => node.clientWidth)).toBe(wide);
});

test('Vue flat virtualization bounds DOM across scaled 100000-row scrolling @perf', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/vue/#/virtualization');
  const table = page.getByTestId('data-table-viewport');
  const viewport = table.locator('.comins-table__body-viewport');
  const rows = table.locator('tbody tr[data-comins-row-data-index]');
  await expect(rows.first()).toHaveAttribute('data-comins-row-data-index', '0');
  const height = await table.locator('.comins-table__body-virtual-sizer').evaluate(node => node.getBoundingClientRect().height);
  expect(height).toBe(1_500_000);
  for (const fraction of [.25, .5, .75, 1, 0]) {
    await viewport.evaluate((node, fraction) => { node.scrollTop = (node.scrollHeight - node.clientHeight) * fraction; }, fraction);
    const target = fraction === 1 ? 99999 : fraction === 0 ? 0 : Math.floor(99990 * fraction);
    await expect.poll(async () => {
      const indexes = await rows.evaluateAll(nodes => nodes.map(node => Number(node.getAttribute('data-comins-row-data-index'))));
      return indexes.some(index => Math.abs(index - target) < 16);
    }).toBe(true);
    expect(await rows.count()).toBeLessThan(35);
    expect(await viewport.evaluate(node => node.scrollHeight)).toBeLessThanOrEqual(1_500_001);
  }
  await viewport.evaluate(node => { node.scrollLeft = 450; });
  await expect.poll(() => table.locator('div.comins-table__header').evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  const headerLeft = await table.locator('th').nth(1).evaluate(node => node.getBoundingClientRect().left);
  const cellLeft = await rows.first().locator('td').nth(1).evaluate(node => node.getBoundingClientRect().left);
  expect(Math.abs(headerLeft - cellLeft)).toBeLessThan(2);
  await viewport.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await expect(table.locator('[data-comins-row-data-index="99999"]')).toBeAttached();
  // The real Body card has no synthetic shrink control. Data-replacement
  // shrink remains in vue-virtualization.test.ts; the actual Lazy 1000→100
  // refresh UI lives in vue-async-features.spec.ts.
  expect(errors).toEqual([]);
});

test('Vue auto heights measure changed content and release observers on repeated route changes @perf', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    const Base = window.ResizeObserver;
    const targets = new Set<Element>();
    Object.assign(window, { vueObservedTargets: targets });
    window.ResizeObserver = class extends Base {
      owned = new Set<Element>();
      observe(target: Element, options?: ResizeObserverOptions) { this.owned.add(target); targets.add(target); super.observe(target, options); }
      unobserve(target: Element) { this.owned.delete(target); targets.delete(target); super.unobserve(target); }
      disconnect() { for (const target of this.owned) targets.delete(target); this.owned.clear(); super.disconnect(); }
    };
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/vue/#/auto-row-height');
  const table = page.getByTestId('auto-height-viewport');
  const row = table.locator('tbody tr[data-comins-row-data-index="0"]');
  await expect(row).toHaveAttribute('data-comins-row-auto-height', 'true');
  const before = await row.evaluate(node => node.getBoundingClientRect().height);
  await page.getByRole('button', { name: 'Long content', exact: true }).click();
  await expect.poll(() => row.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(before + 20);
  await page.getByRole('button', { name: 'Long content', exact: true }).click();
  const viewport = table.locator('.comins-table__body-viewport');
  await viewport.evaluate(node => { node.scrollTop = 12000; });
  await expect.poll(() => table.locator('tbody tr').first().getAttribute('data-comins-row-data-index')).not.toBe('0');
  await viewport.evaluate(async node => {
    let stable = 0; let previous = '';
    for (let frame = 0; frame < 40 && stable < 3; frame++) {
      await new Promise(requestAnimationFrame);
      const value = `${node.scrollTop}:${node.querySelector('tr')?.getBoundingClientRect().top}`;
      stable = value === previous ? stable + 1 : 0; previous = value;
    }
  });
  const anchor = await viewport.evaluate(node => {
    const top = node.getBoundingClientRect().top;
    const rows = [...node.querySelectorAll<HTMLElement>('tr[data-comins-row-key]')];
    const row = rows.find(row => row.getBoundingClientRect().bottom > top)!;
    return { key: row.dataset.cominsRowKey!, offset: row.getBoundingClientRect().top - top };
  });
  await page.getByRole('button', { name: 'Long content', exact: true }).click();
  await expect.poll(async () => {
    return viewport.evaluate((node, anchor) => {
      const row = [...node.querySelectorAll<HTMLElement>('tr[data-comins-row-key]')].find(row => row.dataset.cominsRowKey === anchor.key);
      return row ? Math.abs(row.getBoundingClientRect().top - node.getBoundingClientRect().top - anchor.offset) : Infinity;
    }, anchor);
  }).toBeLessThan(2);
  for (let round = 0; round < 5; round++) {
    await page.locator('.docs-sidebar__link[href="/vue/docs/getting-started"]').click();
    await expect.poll(() => page.evaluate(() => (Reflect.get(window, 'vueObservedTargets') as Set<Element>).size)).toBe(1);
    await page.locator('.docs-sidebar__link[href="/vue/performance/auto-row-height"]').click();
    await expect(table.locator('tbody tr[data-comins-row-auto-height="true"]').first()).toBeVisible();
    expect(await page.evaluate(() => (Reflect.get(window, 'vueObservedTargets') as Set<Element>).size)).toBeLessThan(40);
  }
  await page.screenshot({ path: testInfo.outputPath('vue-auto-desktop.png'), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.screenshot({ path: testInfo.outputPath('vue-auto-mobile.png'), fullPage: true });
  expect(errors).toEqual([]);
});

// Move/visibility/persistence/cancellation coverage from the old temporary card
// is now exercised by the real four-card cases in vue-header-visuals.spec.ts.
test('Vue Header real basic card keeps resize alignment and releases an active resize on route unmount', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/vue/examples/header');
  const table = page.getByTestId('vue-playground-table');
  const name = table.locator('th[data-comins-column-id="name"]');
  await table.scrollIntoViewIfNeeded();
  const initialWidth = await name.evaluate(node => node.getBoundingClientRect().width);
  const handle = table.getByTestId('resize-name');
  const bounds = await handle.boundingBox();
  expect(bounds).not.toBeNull();
  await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds!.x + bounds!.width / 2 + 60, bounds!.y + bounds!.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => name.evaluate(node => node.getBoundingClientRect().width)).toBeGreaterThan(initialWidth + 50);
  const headerWidths = await table.locator('th').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width));
  const bodyWidths = await table.locator('tbody tr').first().locator('td').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().width));
  headerWidths.forEach((width, index) => expect(Math.abs(width - bodyWidths[index]!)).toBeLessThan(1));
  // Preserve the old resize-unmount regression independently of move cleanup.
  const cancelBounds = await handle.boundingBox();
  expect(cancelBounds).not.toBeNull();
  await page.mouse.move(cancelBounds!.x + cancelBounds!.width / 2, cancelBounds!.y + cancelBounds!.height / 2);
  await page.mouse.down();
  await page.locator('.docs-sidebar__link[href="/vue/docs/getting-started"]').evaluate((node: HTMLElement) => node.click());
  await expect(page).toHaveURL(/\/vue\/docs\/getting-started$/);
  await page.mouse.move(800, 500); await page.mouse.up();
  await page.goto('/vue/examples/header');
  await expect(table.locator('th')).toHaveCount(3);
  await expect(table.locator('[data-column-resizing]')).toHaveCount(0);
  await table.screenshot({ path: testInfo.outputPath('vue-column-layout.png') });
  expect(errors).toEqual([]);
});

test('Vue column resizing invalidates measured automatic row heights @perf', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/vue/performance/auto-row-height');
  const table = page.getByTestId('auto-height-viewport');
  await table.scrollIntoViewIfNeeded();
  const row = table.locator('tr[data-comins-row-data-index="4"]');
  const text = table.locator('th[data-comins-column-id="text"]');
  await expect(row).toBeVisible();
  const initialWidth = await text.evaluate(node => node.getBoundingClientRect().width);
  const initialHeight = await row.evaluate(node => node.getBoundingClientRect().height);
  const bounds = await table.getByTestId('resize-text').boundingBox();
  await page.mouse.move(bounds!.x + 2, bounds!.y + bounds!.height / 2); await page.mouse.down();
  await page.mouse.move(bounds!.x - initialWidth + 120, bounds!.y + bounds!.height / 2, { steps: 8 }); await page.mouse.up();
  await expect.poll(() => text.evaluate(node => node.getBoundingClientRect().width)).toBeLessThan(initialWidth - 50);
  await expect.poll(() => row.evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(initialHeight + 10);
  const viewport = table.locator('.comins-table__body-viewport');
  await viewport.evaluate(node => { node.scrollTop = 12000; });
  await expect.poll(() => table.locator('tbody tr').first().getAttribute('data-comins-row-data-index')).not.toBe('0');
  await viewport.evaluate(node => { node.scrollTop = 0; });
  await expect.poll(() => table.locator('tr[data-comins-row-data-index="4"]').evaluate(node => node.getBoundingClientRect().height)).toBeGreaterThan(initialHeight + 10);
  expect(errors).toEqual([]);
});

test('Vue grouped headers match React sample cards and execute group/dynamic controls', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/examples/column-groups');
  const cardInventory = await page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })));
  await page.goto('/vue/examples/column-groups');
  await expect.poll(() => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })))).toEqual(cardInventory);
  const basic = page.getByTestId('header-example-groups');
  const table = page.getByTestId('header-groups-viewport');
  await table.scrollIntoViewIfNeeded();
  await expect(table.locator('thead tr')).toHaveCount(2);
  await expect(table.locator('th[data-comins-group-id="profile"]')).toHaveAttribute('colspan', '2');
  await expect(table.locator('th[data-comins-column-id="role"]')).toHaveAttribute('rowspan', '2');
  const toggle = basic.getByRole('button', { name: 'Show Header group 1', exact: true });
  await toggle.click(); await expect(toggle).toHaveAttribute('aria-pressed', 'false');
  await expect(table.locator('tbody tr').first().locator('td')).toHaveCount(3);
  await toggle.click(); await expect(table.locator('tbody tr').first().locator('td')).toHaveCount(5);
  const before = await table.locator('th[data-comins-group-id="profile"]').evaluate(node => node.getBoundingClientRect().width);
  const resize = await table.getByTestId('resize-group-profile').boundingBox();
  await page.mouse.move(resize!.x + 2, resize!.y + resize!.height / 2); await page.mouse.down();
  await page.mouse.move(resize!.x + 82, resize!.y + resize!.height / 2, { steps: 8 }); await page.mouse.up();
  await expect.poll(() => table.locator('th[data-comins-group-id="profile"]').evaluate(node => node.getBoundingClientRect().width)).toBeGreaterThan(before + 50);
  const source = await table.getByTestId('group-move-handle-profile').boundingBox();
  const destination = await table.locator('th[data-comins-column-id="role"]').boundingBox();
  await page.mouse.move(source!.x + 10, source!.y + 10); await page.mouse.down();
  await page.mouse.move(destination!.x + destination!.width / 2, destination!.y + 10, { steps: 8 }); await page.mouse.up();
  const order = () => table.locator('tbody tr').first().locator('td').evaluateAll(nodes => nodes.map(node => (node as HTMLElement).dataset.cominsColumnId));
  await expect.poll(order).toEqual(['active', 'locked', 'role', 'name', 'age']);
  await basic.getByRole('button', { name: 'Reset', exact: true }).click(); await expect.poll(order).toEqual(['name', 'age', 'active', 'locked', 'role']);
  // Child resizing preserves its parent width; child moves stay inside the parent block.
  const parentWidth = await table.locator('th[data-comins-group-id="profile"]').evaluate(node => node.getBoundingClientRect().width);
  const childResize = await table.getByTestId('resize-name').boundingBox();
  await page.mouse.move(childResize!.x + 2, childResize!.y + childResize!.height / 2); await page.mouse.down();
  await page.mouse.move(childResize!.x + 32, childResize!.y + childResize!.height / 2, { steps: 6 }); await page.mouse.up();
  expect(Math.abs(await table.locator('th[data-comins-group-id="profile"]').evaluate(node => node.getBoundingClientRect().width) - parentWidth)).toBeLessThan(1);
  const childMove = await table.getByTestId('column-move-handle-name').boundingBox();
  const age = await table.locator('th[data-comins-column-id="age"]').boundingBox();
  await page.mouse.move(childMove!.x + 10, childMove!.y + 10); await page.mouse.down();
  await page.mouse.move(age!.x + age!.width / 2, age!.y + age!.height / 2, { steps: 6 }); await page.mouse.up();
  await expect.poll(order).toEqual(['age', 'name', 'active', 'locked', 'role']);
  const nameHandle = await table.getByTestId('column-move-handle-name').boundingBox();
  const role = await table.locator('th[data-comins-column-id="role"]').boundingBox();
  await page.mouse.move(nameHandle!.x + 10, nameHandle!.y + 10); await page.mouse.down();
  await page.mouse.move(role!.x + role!.width / 2, role!.y + 10, { steps: 6 }); await page.mouse.up();
  await expect.poll(order).toEqual(['age', 'name', 'active', 'locked', 'role']);
  const dynamic = page.getByTestId('column-group-dynamic-columns');
  const dynamicTable = page.getByTestId('dynamic-group-viewport');
  await dynamic.scrollIntoViewIfNeeded();
  await dynamic.getByTestId('column-group-column-select-trigger').click();
  await page.getByTestId('column-group-column-select-option-age').click();
  await expect(page.getByRole('checkbox', { name: 'age', exact: true })).not.toBeChecked();
  await page.getByTestId('column-group-column-select-option-active').click();
  await expect(page.getByRole('checkbox', { name: 'active', exact: true })).not.toBeChecked();
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('column-group-column-select-content')).toHaveCount(0);
  await expect(dynamicTable.locator('tbody tr').first().locator('td')).toHaveCount(3);
  await expect(dynamicTable.locator('th[data-comins-group-id="profile"]')).toHaveAttribute('colspan', '1');
  await dynamic.getByRole('button', { name: 'Show Header Group 1', exact: true }).click();
  await expect(dynamicTable.locator('th[data-comins-group-id="profile"]')).toHaveCount(0);
  await dynamic.getByRole('button', { name: 'Show Header Group 1', exact: true }).click();
  await expect(dynamicTable.locator('th[data-comins-group-id="profile"]')).toHaveCount(1);
  await table.screenshot({ path: testInfo.outputPath('vue-column-groups.png') });
  expect(errors).toEqual([]);
});

test('Vue rich group labels retain native button ownership', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/vue/examples/column-groups?fixture=rich-header-label');
  const table = page.getByTestId('header-groups-viewport');
  await table.getByRole('button', { name: 'Rich group label action', exact: true }).click();
  await table.getByRole('button', { name: 'Rich column label action', exact: true }).click();
  await expect(page.getByLabel('Rich header label actions')).toHaveText('group:1,column:1');
  await expect(table.locator('th[data-comins-column-id="name"]')).toHaveAttribute('aria-sort', 'none');
  await expect(page.getByLabel('Rich header layout order')).toHaveText('name,age,active,locked,role');
  expect(errors).toEqual([]);
});

test('Vue pinning matches React cards and keeps both edges aligned through scroll resize and restoration', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/examples/column-pinning');
  const inventory = await page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })));
  await page.goto('/vue/examples/column-pinning');
  await expect.poll(() => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })))).toEqual(inventory);
  const table = page.getByTestId('column-pinning-viewport');
  const viewport = table.locator('.comins-table__body-viewport');
  await table.scrollIntoViewIfNeeded();
  const pinned = table.locator('th[data-comins-pinned]');
  await expect(page.getByRole('button', { name: 'Restore layout', exact: true })).toBeDisabled();
  await expect(pinned).toHaveCount(3);
  await expect(table.getByTestId('column-move-handle-name')).toHaveCount(0);
  const positions = () => table.locator('th[data-comins-pinned]').evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect().left));
  const before = await positions();
  await viewport.evaluate(node => { node.scrollLeft = 500; });
  await expect.poll(() => table.locator('div.comins-table__header').evaluate(node => node.scrollLeft)).toBeGreaterThan(400);
  const after = await positions(); before.forEach((left, index) => expect(Math.abs(left - after[index]!)).toBeLessThan(1));
  for (const id of ['name', 'status', 'id']) {
    const header = await table.locator(`th[data-comins-column-id="${id}"]`).boundingBox();
    const body = await table.locator(`tbody tr:first-child td[data-comins-column-id="${id}"]`).boundingBox();
    expect(Math.abs(header!.x - body!.x)).toBeLessThan(1);
  }
  await table.getByRole('button', { name: 'Sort name', exact: true }).click();
  await table.getByRole('button', { name: 'Sort name', exact: true }).click();
  await expect(table.locator('tbody tr').first()).toContainText('Pinned row 9');
  await page.getByRole('button', { name: 'Save layout', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Restore layout', exact: true })).toBeEnabled();
  await table.scrollIntoViewIfNeeded();
  const resize = await table.getByTestId('resize-name').boundingBox();
  await page.mouse.move(resize!.x + 2, resize!.y + resize!.height / 2); await page.mouse.down();
  await page.mouse.move(resize!.x + 850, resize!.y + resize!.height / 2, { steps: 10 }); await page.mouse.up();
  const center = () => table.evaluate(root => {
    const viewport = root.querySelector<HTMLElement>('.comins-table__body-viewport')!;
    const pinned = [...root.querySelectorAll('th[data-comins-pinned]')].reduce((sum, node) => sum + node.getBoundingClientRect().width, 0);
    return viewport.clientWidth - pinned;
  });
  const expectedCap = await viewport.evaluate(node => node.clientWidth) - 310 - 48;
  await expect.poll(() => table.locator('th[data-comins-column-id="name"]').evaluate((node, cap) => Math.abs(node.getBoundingClientRect().width - cap), expectedCap)).toBeLessThan(1);
  await expect(pinned).toHaveCount(3); expect(await center()).toBeGreaterThanOrEqual(47);
  await page.getByRole('button', { name: 'Restore layout', exact: true }).click();
  await expect(table.locator('th[data-comins-column-id="name"]')).toHaveCSS('width', '180px');
  await page.getByRole('button', { name: 'Use narrow container', exact: true }).click();
  await expect(pinned).toHaveCount(1);
  await expect(page.getByTestId('column-pinning-layout')).toContainText('"pinned": "left"');
  await page.getByRole('button', { name: 'Use wide container', exact: true }).click(); await expect(pinned).toHaveCount(3);
  await table.screenshot({ path: testInfo.outputPath('vue-column-pinning.png') });
  const grouped = page.getByTestId('column-pinning-grouped-viewport');
  await grouped.scrollIntoViewIfNeeded();
  await expect(grouped.locator('th[data-comins-group-id="identity"]')).toHaveAttribute('data-comins-pinned', 'left');
  await expect(grouped.getByTestId('group-move-handle-identity')).toHaveCount(0);
  await grouped.locator('.comins-table__body-viewport').evaluate(node => { node.scrollLeft = 600; });
  const groupX = await grouped.locator('th[data-comins-group-id="identity"]').evaluate(node => node.getBoundingClientRect().left);
  const childX = await grouped.locator('tbody tr[data-comins-row-data-index] td[data-comins-column-id="name"]').first().evaluate(node => node.getBoundingClientRect().left);
  expect(Math.abs(groupX - childX)).toBeLessThan(1);
  const groupResize = await grouped.getByTestId('resize-group-identity').boundingBox();
  const groupCap = await grouped.locator('.comins-table__body-viewport').evaluate(node => node.clientWidth) - 310 - 48;
  await page.mouse.move(groupResize!.x + 2, groupResize!.y + groupResize!.height / 2); await page.mouse.down();
  await page.mouse.move(groupResize!.x + 800, groupResize!.y + groupResize!.height / 2, { steps: 8 }); await page.mouse.up();
  await expect.poll(() => grouped.locator('th[data-comins-group-id="identity"]').evaluate((node, cap) => Math.abs(node.getBoundingClientRect().width - cap), groupCap)).toBeLessThan(1);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(grouped.locator('th[data-comins-group-id="identity"]')).not.toHaveAttribute('data-comins-pinned');
  await expect(grouped.locator('tbody tr[data-comins-row-data-index]').first().locator('td[data-comins-pinned="left"]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await page.setViewportSize({ width: 1280, height: 720 });
  await expect(grouped.locator('th[data-comins-group-id="identity"]')).toHaveAttribute('data-comins-pinned', 'left');
  expect(errors).toEqual([]);
});

test('Vue pinned edges survive 100000-row virtual scrolling @perf', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/vue/examples/column-pinning?fixture=pinned-virtual');
  const table = page.getByTestId('column-pinning-viewport');
  const viewport = table.locator('.comins-table__body-viewport');
  await table.scrollIntoViewIfNeeded();
  await expect(table.locator('th[data-comins-pinned]')).toHaveCount(3);
  expect(await table.locator('tbody tr').count()).toBeLessThan(50);
  await viewport.evaluate(node => { node.scrollLeft = 700; node.scrollTop = node.scrollHeight; });
  await expect(table.locator('tr[data-comins-row-data-index="99999"]')).toBeAttached();
  for (const id of ['name', 'status', 'id']) {
    const headerX = await table.locator(`th[data-comins-column-id="${id}"]`).evaluate(node => node.getBoundingClientRect().left);
    const cellX = await table.locator(`tbody tr:first-child td[data-comins-column-id="${id}"]`).evaluate(node => node.getBoundingClientRect().left);
    expect(Math.abs(headerX - cellX)).toBeLessThan(1);
  }
  await page.getByRole('button', { name: 'Use narrow container', exact: true }).click();
  await expect(table.locator('th[data-comins-pinned]')).toHaveCount(1);
  await page.getByRole('button', { name: 'Use wide container', exact: true }).click();
  await expect(table.locator('th[data-comins-pinned]')).toHaveCount(3);
  expect(errors).toEqual([]);
});

test('Vue selection uses the React card structure and supports native controls, modifiers, drag and keyboard', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/examples/selection-clipboard');
  const inventory = await page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })));
  await page.goto('/vue/examples/selection-clipboard');
  await expect.poll(() => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })))).toEqual(inventory);
  const table = page.getByTestId('selection-clipboard-viewport');
  const rows = table.locator('tbody tr');
  const cell = (row: number, column: string) => rows.nth(row).locator(`td[data-comins-column-id="${column}"]`);
  await page.getByRole('button', { name: 'Select 5 Rows', exact: true }).click();
  await expect(table.locator('tr[data-selected-row="true"]')).toHaveCount(5);
  await table.getByRole('checkbox').first().uncheck();
  await expect(table.locator('tr[data-selected-row="true"]')).toHaveCount(4);
  await cell(0, 'name').click(); await cell(1, 'age').click({ modifiers: ['ControlOrMeta'] });
  await expect(table.locator('td[data-selected="true"]')).toHaveCount(2);
  await cell(1, 'age').click({ modifiers: ['Meta'] }); await expect(table.locator('td[data-selected="true"]')).toHaveCount(1);
  await cell(1, 'age').click({ modifiers: ['Shift'] }); await expect(table.locator('td[data-range-selected="true"]')).toHaveCount(4);
  await page.getByRole('button', { name: 'Read selected data', exact: true }).click();
  await expect(page.getByTestId('selection-read-result')).toContainText('"columnId": "age"');
  await cell(0, 'name').scrollIntoViewIfNeeded();
  const start = await cell(0, 'name').boundingBox(), end = await cell(2, 'role').boundingBox();
  await page.mouse.move(start!.x + 30, start!.y + start!.height / 2); await page.mouse.down();
  await page.mouse.move(end!.x + 30, end!.y + end!.height / 2, { steps: 8 }); await page.mouse.up();
  await expect(table.locator('td[data-range-selected="true"]')).toHaveCount(9);
  await cell(2, 'role').focus(); await page.keyboard.press('Enter');
  await expect(table.locator('td[data-range-selected="true"]')).toHaveCount(0);
  await page.keyboard.press('Tab'); await expect(cell(2, 'locked')).toBeFocused();
  await page.keyboard.press('Space'); await expect(cell(2, 'locked')).toHaveAttribute('data-selected', 'true');
  await table.screenshot({ path: testInfo.outputPath('vue-selection.png') });
  await page.getByRole('button', { name: 'Reset example', exact: true }).click();
  await expect(table.locator('td[data-selected="true"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Vue ranges stay bounded across 100000 virtual rows and pinned columns @perf', async ({ page }) => {
  await page.goto('/vue/examples/column-pinning?fixture=pinned-virtual');
  const table = page.getByTestId('column-pinning-viewport');
  const viewport = table.locator('.comins-table__body-viewport');
  await table.scrollIntoViewIfNeeded();
  await table.locator('tbody tr').first().locator('td[data-comins-column-id="name"]').click();
  await viewport.evaluate(node => { node.scrollTop = node.scrollHeight; });
  const last = table.locator('tr[data-comins-row-data-index="99999"]');
  await expect(last).toBeAttached();
  await last.locator('td[data-comins-column-id="name"]').click({ modifiers: ['Shift'] });
  expect(await table.locator('tbody tr').count()).toBeLessThan(50);
  await expect(last.locator('td[data-comins-column-id="name"]')).toHaveAttribute('data-range-selected', 'true');
  await viewport.evaluate(node => { node.scrollTop = node.scrollHeight / 2; });
  await expect.poll(() => table.locator('tbody td[data-range-selected="true"]').count()).toBeGreaterThan(5);
  expect(await table.locator('tbody td[data-range-selected="true"]').count()).toBeLessThan(50);
});

test('Vue clipboard copies by keyboard and ref, pastes controlled data and preserves locked cells', async ({ page, context }, testInfo) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/vue/examples/selection-clipboard');
  const table = page.getByTestId('selection-clipboard-viewport');
  const cell = (row: number, column: string) => table.locator('tbody tr').nth(row).locator(`td[data-comins-column-id="${column}"]`);
  await cell(0, 'name').click(); await cell(2, 'name').click({ modifiers: ['Shift'] });
  await page.keyboard.press('ControlOrMeta+C');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Data 1\nData 2\nData 3');
  await page.getByRole('button', { name: 'Copy selection', exact: true }).click();
  await expect(page.getByTestId('selection-copy-result')).toHaveText('Data 1\nData 2\nData 3');
  await cell(3, 'name').click(); await page.keyboard.press('ControlOrMeta+V');
  await expect(cell(3, 'name')).toHaveText('Data 1'); await expect(cell(5, 'name')).toHaveText('Data 3');
  await page.evaluate(() => navigator.clipboard.writeText('bad\n50'));
  await cell(0, 'age').click(); await page.keyboard.press('ControlOrMeta+V');
  await expect(page.getByRole('alert')).toHaveText('Age requires a number');
  await expect(cell(0, 'age')).toHaveText('31');
  await page.evaluate(() => navigator.clipboard.writeText('99\tEditor\tchanged'));
  await cell(0, 'age').click(); await page.keyboard.press('ControlOrMeta+V');
  await expect(cell(0, 'age')).toHaveText('99'); await expect(cell(0, 'role')).toHaveText('Editor');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await expect(cell(0, 'locked')).toHaveText('Data 1');
  await page.getByRole('button', { name: 'Read selected data', exact: true }).click();
  await expect(page.getByTestId('selection-read-result')).toContainText('"value": 99');
  await page.getByRole('button', { name: 'Reset example', exact: true }).click();
  await expect(cell(0, 'age')).toHaveText('31'); await expect(page.getByRole('alert')).toHaveCount(0);
  await table.screenshot({ path: testInfo.outputPath('vue-clipboard.png') });
  expect(errors).toEqual([]);
});

test('Vue context menu matches React card and supports selection actions, keyboard focus and viewport bounds', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/examples/context-menu');
  const inventory = await page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent, description: node.querySelector('[data-testid="feature-option-description"]')?.textContent })));
  await page.goto('/vue/examples/context-menu');
  await expect.poll(() => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent, description: node.querySelector('[data-testid="feature-option-description"]')?.textContent })))).toEqual(inventory);
  const table = page.getByTestId('data-table-viewport');
  const rows = table.locator('tbody tr');
  const cell = (row: number) => rows.nth(row).locator('td').first();
  const opener = page.getByRole('button', { name: 'Open menu', exact: true });
  const menu = page.getByRole('menu', { name: 'Data table context menu', exact: true });
  await opener.click();
  await expect(menu.getByRole('menuitem', { name: 'View', exact: true })).toBeFocused();
  await expect(menu.getByRole('menuitem', { name: 'Update', exact: true })).toBeDisabled();
  await expect(menu.getByRole('menuitem', { name: 'Delete', exact: true })).toBeDisabled();
  await page.keyboard.press('End'); await expect(menu.getByRole('menuitem', { name: 'Create', exact: true })).toBeFocused();
  await page.keyboard.press('ArrowDown'); await expect(menu.getByRole('menuitem', { name: 'View', exact: true })).toBeFocused();
  await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0); await expect(opener).toBeFocused();
  await cell(0).click({ button: 'right' }); await expect(page.getByTestId('context-data-preview')).toContainText('"kind": "cell"');
  await expect(menu.getByRole('menuitem', { name: 'Update', exact: true })).toBeEnabled();
  await page.keyboard.press('Escape');
  await cell(1).click({ modifiers: ['ControlOrMeta'] }); await cell(1).click({ button: 'right' });
  await expect(table.locator('tr[data-selected-row="true"]')).toHaveCount(2);
  await expect(menu.getByRole('menuitem', { name: 'Update', exact: true })).toBeDisabled();
  await menu.getByRole('menuitem', { name: 'Delete', exact: true }).click();
  await expect(rows).toHaveCount(28); await expect(page.getByTestId('context-row-count')).toHaveText('28 Rows');
  await opener.click(); await menu.getByRole('menuitem', { name: 'Create', exact: true }).click();
  await expect(rows.first()).toContainText('New row 1'); await expect(rows).toHaveCount(29);
  await cell(0).focus(); await page.keyboard.press('Shift+F10'); await expect(menu).toBeVisible();
  await page.keyboard.press('Home'); await page.keyboard.press('Enter'); await expect(menu).toHaveCount(0);
  await expect(cell(0)).toBeFocused(); await expect(page.getByTestId('context-menu-alert')).toContainText('View selected.');
  await opener.click(); await page.keyboard.press('Tab'); await expect(menu).toHaveCount(0);
  await opener.click(); await page.locator('.docs-article h1').click(); await expect(menu).toHaveCount(0);
  await page.getByRole('button', { name: 'Clear selection', exact: true }).click();
  await expect(table.locator('tr[data-selected-row="true"]')).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await opener.evaluate(node => node.scrollIntoView({ block: 'end' })); await opener.click();
  await expect(menu).toBeInViewport({ ratio: 1 });
  await menu.screenshot({ path: testInfo.outputPath('vue-context-menu-mobile.png') });
  await page.goto('/vue/examples/header'); await expect(page.getByRole('menu')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('Vue context copy preserves selected ranges and uses explicit cell or row targets', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await page.goto('/vue/examples/selection-clipboard');
  const table = page.getByTestId('selection-clipboard-viewport');
  const cell = (row: number) => table.locator('tbody tr').nth(row).locator('td[data-comins-column-id="name"]');
  const menu = page.getByRole('menu', { name: 'Selection copy menu', exact: true });
  await page.getByRole('button', { name: 'Select 5 Rows', exact: true }).click();
  await cell(0).click(); await cell(2).click({ modifiers: ['Shift'] });
  await cell(1).click({ button: 'right' });
  await expect(table.locator('td[data-range-selected="true"]')).toHaveCount(3);
  await menu.getByRole('menuitem', { name: 'Copy selected Cells', exact: true }).click();
  await expect(page.getByTestId('selection-copy-result')).toHaveText('Data 1\nData 2\nData 3');
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('Data 1\nData 2\nData 3');
  await expect(cell(1)).toBeFocused();
  await cell(1).press('Shift+F10');
  await menu.getByRole('menuitem', { name: 'Copy selected Rows', exact: true }).click();
  expect((await page.evaluate(() => navigator.clipboard.readText())).split('\n')).toHaveLength(5);
  await cell(1).click({ button: 'right' }); await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0);
  await page.goto('/vue/examples/context-menu'); await expect(menu).toHaveCount(0);
});

test('Vue standard components mirror React cards and execute Header and Cell controls', async ({ page }, testInfo) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/examples/component');
  const inventory = await page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })));
  await page.goto('/vue/examples/component');
  await expect.poll(() => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })))).toEqual(inventory);
  await expect(page.getByTestId('vue-component-pending')).toHaveCount(0);
  const table = (kind: string) => page.getByTestId(`component-table-viewport-${kind}`);
  await table('button').getByRole('button', { name: 'Header Button', exact: true }).click();
  await expect(page.getByTestId('component-event-log')).toContainText('Header Button');
  await expect(table('button').locator('th[data-comins-column-id="button-component"]')).toHaveAttribute('aria-sort', 'none');
  await table('button').getByRole('button', { name: 'Data 1 Button', exact: true }).click();
  await expect(page.getByTestId('component-event-log')).toContainText('button-a');
  await expect(table('button').locator('tr[data-selected-row="true"]')).toHaveCount(0);
  const headerInput = table('input').getByLabel('Component Header input', { exact: true });
  await headerInput.fill('Header draft'); await headerInput.press('Enter');
  await expect(page.getByTestId('component-event-log')).toHaveText('Header Input:Header draft');
  await table('input').locator('tbody tr').first().locator('td').first().click();
  const input = table('input').getByLabel('Cell name input', { exact: true });
  await expect(input).toHaveValue('Data 1');
  await input.fill('Cell committed');
  await expect(page.getByTestId('component-event-log')).toHaveText('Header Input:Header draft');
  await input.press('Enter'); await expect(input).toHaveValue('Cell committed');
  await expect(page.getByTestId('component-event-log')).toHaveText('Cell Input:Cell committed');
  await table('input').getByRole('button', { name: 'Sort name', exact: true }).click();
  await expect(input).toHaveValue('Cell committed');
  const checkbox = table('checkbox').getByLabel('Cell active checkbox', { exact: true }).first();
  await checkbox.scrollIntoViewIfNeeded(); const checked = await checkbox.isChecked(); await checkbox.click();
  if (checked) await expect(checkbox).not.toBeChecked(); else await expect(checkbox).toBeChecked();
  await expect(table('checkbox').locator('tr[data-selected-row="true"]')).toHaveCount(0);
  await table('radio').locator('tbody tr').first().getByRole('radio', { name: 'Editor', exact: true }).check();
  await expect(page.getByTestId('component-event-log')).toHaveText('Cell Radio:Editor');
  await table('select').locator('tbody tr').first().locator('td').first().click();
  await table('select').getByLabel('Cell role select', { exact: true }).selectOption('Viewer');
  await expect(page.getByTestId('component-event-log')).toHaveText('Cell Select:Viewer');
  const toggle = table('toggle').getByRole('button', { name: 'Cell active toggle', exact: true }).first();
  const pressed = await toggle.getAttribute('aria-pressed'); await toggle.click();
  await expect(toggle).toHaveAttribute('aria-pressed', pressed === 'true' ? 'false' : 'true');
  await expect(table('progress').getByRole('progressbar', { name: 'Header progress', exact: true })).toHaveAttribute('aria-valuenow', '65');
  await expect(table('progress').getByRole('progressbar', { name: 'Cell progress', exact: true }).first()).toHaveAttribute('aria-valuenow', '31');
  await expect(table('renderer').locator('tbody tr').first()).toContainText('Custom renderer:Data 1');
  await table('input').screenshot({ path: testInfo.outputPath('vue-built-in-input.png') });
  await page.goto('/vue/examples/header');
  await expect(page.getByTestId('component-event-log')).toHaveCount(0);
  expect(errors).toEqual([]);
});


test('Vue Header Menu opens, selects, navigates and cleans up without sorting the column', async ({ page }, testInfo) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('/vue/examples/component');
  const table = page.getByTestId('component-table-viewport-menu');
  const trigger = table.getByRole('button', { name: 'Header menu', exact: true });
  await trigger.click();
  const menu = table.getByRole('menu', { name: 'Header menu', exact: true });
  await expect(menu).toBeVisible(); await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(page.getByTestId('component-event-log')).toHaveText('Header Menu open:true');
  await expect(menu.getByRole('separator')).toHaveCount(1);
  await expect(menu.getByRole('menuitem', { name: 'Disabled item' })).toBeDisabled();
  const item = menu.getByRole('menuitem', { name: 'Check status', exact: true });
  await expect(item).toBeFocused();
  await page.keyboard.press('ArrowDown'); await expect(item).toBeFocused();
  await item.click(); await expect(menu).toHaveCount(0);
  await expect(page.getByTestId('component-event-log')).toHaveText('Header Menu 선택:status-check');
  await expect(trigger).toBeFocused();
  await expect(table.locator('th[data-comins-column-id="menu-component"]')).toHaveAttribute('aria-sort', 'none');
  await trigger.press('ArrowUp'); await expect(menu).toBeVisible();
  await page.keyboard.press('Escape'); await expect(menu).toHaveCount(0); await expect(trigger).toBeFocused();
  await trigger.click(); await page.getByTestId('component-event-log').click(); await expect(menu).toHaveCount(0);
  await trigger.click();
  await expect.poll(async () => { const rect = await menu.boundingBox(); return Boolean(rect && rect.x >= 7 && rect.y >= 7 && rect.x + rect.width <= (page.viewportSize()?.width ?? 1280) && rect.y + rect.height <= (page.viewportSize()?.height ?? 720)); }).toBe(true);
  await menu.screenshot({ path: testInfo.outputPath('vue-header-menu.png') });
  await page.goto('/vue/examples/header'); await expect(page.getByRole('menu', { name: 'Header menu', exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});


test('Vue Virtual List windows 10000 items and supports selection, more, search and context actions', async ({ page }) => {
  await page.goto('/vue/examples/component');
  const table = (kind: string) => page.getByTestId(`component-table-viewport-${kind}`);
  const list = table('virtual-list').getByRole('listbox').first();
  await expect(list.getByRole('option')).toHaveCount(5);
  await list.getByRole('option').first().click();
  await expect(list).toHaveAttribute('data-comins-virtual-list-expanded', 'true');
  const viewport = list.locator('.comins-table__component-virtual-list-items');
  await viewport.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await viewport.evaluate(node => { node.scrollTop = 28000; node.dispatchEvent(new Event('scroll')); });
  await viewport.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  expect(await viewport.evaluate(node => node.scrollTop)).toBe(28000);
  await expect.poll(() => list.getByRole('option').first().textContent()).toContain('00999');
  expect(await list.getByRole('option').count()).toBeLessThan(16);
  const more = table('virtual-list-more').getByRole('listbox').first();
  await more.getByRole('button', { name: '전체 목록 보기' }).click();
  await expect(more).toHaveAttribute('data-comins-virtual-list-expanded', 'true');
  const search = table('virtual-list-search').getByRole('listbox').first();
  await search.getByRole('option').first().click();
  await search.getByRole('textbox').fill('Item 10000');
  await expect(search.getByRole('option')).toHaveCount(1);
  await search.getByRole('option').click({ button: 'right' });
  await expect(page.getByTestId('component-event-log')).toHaveText('Virtual List 우클릭:Item 10000');
  await search.getByRole('option').press('Enter');
  await expect(page.getByTestId('component-event-log')).toHaveText('Virtual List 클릭:Item 10000');
});

test('Vue batch pages execute pagination filtering summary details grouping tree import and Fill', async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/vue/performance/pagination');
  const paged=page.getByTestId('pagination-viewport');await expect(paged.locator('tbody tr')).toHaveCount(30);
  await page.getByRole('button',{name:'Last page',exact:true}).click();await expect(paged.locator('tbody tr')).toHaveCount(10);await expect(paged.locator('tbody tr').first()).toContainText('Data 91');
  await page.goto('/vue/examples/column-filtering');
  const filtered=page.getByTestId('vue-column-filtering-controlled');const filterTrigger=filtered.getByRole('button',{name:'Filter name',exact:true});await filterTrigger.click();
  await expect(filterTrigger).toHaveAttribute('aria-expanded','true');
  const dialog=page.locator(`[id="${await filterTrigger.getAttribute('aria-controls')}"]`);await dialog.getByLabel('Filter operator').selectOption('contains');await dialog.getByLabel('Filter value',{exact:true}).fill('ta');await dialog.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(filtered.locator('tbody tr[data-comins-row-data-index]')).toHaveCount(3);
  // Exact React fixtures and full operator/detail cases live in
  // vue-summary-filter-detail.spec.ts rather than generic 30-row substitutes.
  await page.goto('/vue/examples/summary-row');await expect(page.getByTestId('vue-summary-basic').getByTestId('summary-cell-quantity')).toHaveText('10');
  await page.goto('/vue/examples/row-expand');const detail=page.getByTestId('vue-row-expand-fixed');await detail.getByRole('button',{name:'Toggle row detail',exact:true}).first().click();await expect(detail.locator('.comins-table__row-detail')).toContainText('Fixed Detail for Alpha');
  await page.goto('/vue/examples/row-grouping');const grouped=page.getByTestId('row-grouping-single-viewport');await expect(grouped.locator('.comins-table__group-row')).toHaveCount(3);await grouped.getByRole('button',{name:'Toggle group east',exact:true}).click();await expect(grouped.locator('tr[data-comins-row-data-index]')).toHaveCount(4);
  // The real 30-node fixture replaces the temporary 6-node sample. The full
  // eight-card controls/slots/drag matrix is in vue-tree-feature.spec.ts.
  await page.goto('/vue/examples/tree-grid');const tree=page.getByTestId('vue-tree-grid-basic');await expect(tree.locator('tr[data-comins-row-data-index]')).toHaveCount(30);await tree.getByTestId('tree-expander-department-1').click();await expect(tree.locator('tr[data-comins-row-data-index]')).toHaveCount(21);
  // The three real Export cards replace the temporary generated-ID textarea.
  // Encoding/schema/atomic failure, download and Tree/Group output are covered
  // exhaustively by vue-export.spec.ts; this batch keeps a real file import.
  await page.goto('/vue/examples/export');
  await page.locator('[data-feature-option="export"]').getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(page.getByTestId('export-output')).toContainText('"name"');
  await page.getByLabel('Import CSV file', { exact: true }).setInputFiles({
    name: 'batch.csv', mimeType: 'text/csv', buffer: Buffer.from('id,name,score\n009,Imported,42'),
  });
  await expect(page.getByTestId('csv-file-viewport').locator('tbody')).toContainText('Imported');
  await expect(page.getByTestId('csv-file-output')).toHaveText('id,name,score\n009,Imported,42');
  await page.goto('/vue/examples/fill-handle');const fill=page.getByTestId('vue-clipboard-edit');const number=fill.locator('tbody td[data-comins-column-id="column2"]');await number.nth(0).click();await number.nth(1).click({modifiers:['Shift']});await page.getByRole('button',{name:'Fill down',exact:true}).click();await expect(number.nth(1)).toHaveText('1');
  expect(errors).toEqual([]);
});

test('Vue batch loading pages append data and Viewport loads sparse regions with retry',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await mockRemotePeople(page);
  for(const name of ['infinite-scroll','lazy-load']){
    await page.goto(`/vue/performance/${name}`);
    const table=page.getByTestId(`${name}-viewport`);
    const count=page.getByTestId(name==='infinite-scroll'?'infinite-load-count':'lazy-load-state');
    await expect(count).toHaveText(name==='infinite-scroll'?'Loaded 40 / 100':'Loaded 100 / 1000');
    await table.locator('.comins-table__body-viewport').evaluate(node=>{node.scrollTop=node.scrollHeight;node.dispatchEvent(new Event('scroll'));});
    await expect(count).toHaveText(name==='infinite-scroll'?'Loaded 80 / 100':'Loaded 200 / 1000');
  }
  await page.goto('/vue/performance/viewport-datasource');const table=page.getByTestId('viewport-datasource-viewport');await expect(table.locator('tbody')).toContainText('Result 0, row 0.');
  await table.locator('.comins-table__body-viewport').evaluate(node=>{node.scrollTop=700000;node.dispatchEvent(new Event('scroll'));});await expect.poll(()=>table.locator('tbody tr[data-comins-row-data-index]').count()).toBeGreaterThan(0);expect(await table.locator('tbody tr').count()).toBeLessThan(50);
  await page.getByRole('button',{name:'Fail requests',exact:true}).click();await page.getByRole('button',{name:'Change query',exact:true}).click();await expect(table.getByRole('button',{name:'Retry',exact:true}).first()).toBeVisible();await page.getByRole('button',{name:'Fail requests',exact:true}).click();await table.getByRole('button',{name:'Retry',exact:true}).first().click();await expect.poll(()=>table.locator('tr[data-comins-row-data-index]').count()).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('Vue batch row and group dragging transfer actual consumer data',async({page})=>{
  await page.goto('/vue/examples/cross-table-drag');
  const left=page.getByTestId('cross-table-flat-left'),right=page.getByTestId('cross-table-flat-right');
  await left.getByRole('button',{name:'Move row',exact:true}).first().scrollIntoViewIfNeeded();
  const source=await left.getByRole('button',{name:'Move row',exact:true}).first().boundingBox();const target=await right.locator('tbody td').first().boundingBox();
  expect(source&&target).toBeTruthy();await page.mouse.move(source!.x+source!.width/2,source!.y+source!.height/2);await page.mouse.down();await page.mouse.move(target!.x+target!.width/2,target!.y+target!.height/2,{steps:12});await page.mouse.up();
  await expect(left.locator('tr[data-comins-row-data-index]')).toHaveCount(1);await expect(right.locator('tr[data-comins-row-data-index]')).toHaveCount(23);
  await expect(page.getByTestId('vue-data-event')).toContainText('Transferred row');
  const groupLeft=page.getByTestId('cross-table-group-left'),groupRight=page.getByTestId('cross-table-group-right');
  await page.getByRole('button',{name:'Duplicate IDs: Reject',exact:true}).click();
  const handle=groupLeft.getByRole('button',{name:'Move group',exact:true}).first();await handle.scrollIntoViewIfNeeded();
  const from=await handle.boundingBox(),to=await groupRight.locator('.comins-table__group-row').first().boundingBox();expect(from&&to).toBeTruthy();
  await page.mouse.move(from!.x+from!.width/2,from!.y+from!.height/2);await page.mouse.down();await page.mouse.move(to!.x+to!.width/2,to!.y+to!.height/2,{steps:12});await page.mouse.up();
  await expect(groupLeft.locator('.comins-table__group-row')).toHaveCount(1);await expect(groupRight.locator('.comins-table__group-row')).toHaveCount(3);await expect(page.getByTestId('vue-data-event')).toContainText('Transferred group');
});

test('Vue batch sparse Viewport and grouped/tree/detail virtual windows stay bounded @perf',async({page})=>{
  await page.goto('/vue/performance/viewport-datasource');const viewport=page.getByTestId('viewport-datasource-viewport');await expect(viewport.locator('tbody')).toContainText('Result 0, row 0.');
  const body=viewport.locator('.comins-table__body-viewport');expect(await body.evaluate(node=>node.scrollHeight)).toBeLessThanOrEqual(1500001);
  for(const top of [100000,700000,1499000]){await body.evaluate((node,top)=>{node.scrollTop=top;node.dispatchEvent(new Event('scroll'));},top);await expect.poll(()=>viewport.locator('tr[data-comins-row-data-index]').count()).toBeGreaterThan(0);expect(await viewport.locator('tbody tr').count()).toBeLessThan(50);}
  await page.goto('/vue/examples/row-grouping');const group=page.getByTestId('row-grouping-virtual-viewport');await group.scrollIntoViewIfNeeded();await group.getByRole('button',{name:'Toggle group all',exact:true}).click();await expect(group.locator('tr[data-comins-row-data-index]').first()).toContainText('Virtual grouped row 1');expect(await group.locator('tbody tr').count()).toBeLessThan(50);await group.locator('.comins-table__body-viewport').evaluate(node=>{node.scrollTop=500000;node.dispatchEvent(new Event('scroll'));});await expect.poll(()=>group.locator('tr[data-comins-row-data-index]').count()).toBeGreaterThan(0);expect(await group.locator('tbody tr').count()).toBeLessThan(50);
  await page.goto('/vue/examples/row-expand');const detail=page.getByTestId('vue-row-expand-auto');await detail.getByRole('button',{name:'Toggle row detail',exact:true}).first().click();await expect(detail.locator('.comins-table__row-detail')).toBeVisible();await detail.getByRole('button',{name:'Grow automatic Detail',exact:true}).click();await expect(detail.getByTestId('auto-detail-grown-content')).toBeVisible();
  await page.goto('/vue/examples/tree-grid');const tree=page.getByTestId('vue-tree-grid-virtual');await tree.scrollIntoViewIfNeeded();await expect(page.getByTestId('tree-virtual-node-count')).toHaveText('10000 nodes');await expect.poll(()=>tree.locator('tr[data-comins-row-data-index]').count()).toBeGreaterThan(0);expect(await tree.locator('tbody tr').count()).toBeLessThan(50);
});

test('Vue sidebar transitions mount fresh feature state and real Lazy Refresh reloads the first hundred rows',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/vue/performance/pagination');await expect(page.getByTestId('pagination-viewport')).toBeVisible();
  await page.locator('.docs-sidebar__link[href="/vue/examples/tree-grid"]').click();await expect(page.getByTestId('vue-tree-grid-basic').locator('tr[data-comins-row-data-index]')).toHaveCount(30);
  await page.locator('.docs-sidebar__link[href="/vue/performance/lazy-load"]').click();const lazy=page.getByTestId('lazy-load-viewport');await expect(page.getByTestId('lazy-load-state')).toHaveText('Loaded 100 / 1000');
  await lazy.locator('.comins-table__body-viewport').evaluate(node=>{node.scrollTop=node.scrollHeight;node.dispatchEvent(new Event('scroll'));});await expect(page.getByTestId('lazy-load-state')).toHaveText('Loaded 200 / 1000');
  await page.getByRole('button',{name:'Refresh',exact:true}).click();await expect(page.getByTestId('lazy-load-state')).toHaveText('Loaded 100 / 1000');
  await page.locator('.docs-sidebar__link[href="/vue/performance/virtualization"]').click();await expect(page.getByTestId('data-table-viewport').locator('table[aria-rowcount]')).toHaveAttribute('aria-rowcount','100000');
  await page.locator('.docs-sidebar__link[href="/vue/examples/header"]').click();await expect(page.getByTestId('vue-playground-table').locator('tbody tr')).toHaveCount(30);
  expect(errors).toEqual([]);
});

test('Vue pinning synchronizes summary and bottom scrollbar and applies grouped drag callbacks', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning','error'].includes(message.type())) errors.push(message.text()); });
  await page.goto('/vue/examples/column-pinning');
  const table = page.getByTestId('column-pinning-viewport');
  const body = table.locator('.comins-table__body-viewport');
  const summary = table.getByLabel('Table summary', { exact:true });
  const bar = table.getByTestId('table-horizontal-scrollbar');
  await expect(summary.getByTestId('summary-cell-name')).toHaveText('12');
  await expect(summary.getByTestId('summary-cell-amount')).toHaveText('9750');
  await expect(summary.locator('td').first()).toHaveAttribute('colspan','1');
  await expect(summary.locator('td').nth(1)).toHaveAttribute('colspan','5');
  await expect(summary.getByTestId('summary-cell-name')).toHaveAttribute('data-comins-pinned','left');
  await table.scrollIntoViewIfNeeded();
  await bar.evaluate(node => { node.scrollLeft=550; node.dispatchEvent(new Event('scroll')); });
  await expect.poll(() => body.evaluate(node=>node.scrollLeft)).toBe(550);
  await expect.poll(() => summary.evaluate(node=>node.scrollLeft)).toBe(550);
  const x = (selector:string) => table.locator(selector).evaluate(node=>node.getBoundingClientRect().left);
  expect(Math.abs(await x('[data-testid="summary-cell-name"]') - await x('th[data-comins-column-id="name"]'))).toBeLessThan(1);
  expect(Math.abs(await x('[data-testid="summary-cell-amount"]') - await x('th[data-comins-column-id="amount"]'))).toBeLessThan(1);
  const placement=await table.evaluate(root=>{
    const footer=root.querySelector('[aria-label="Table summary"]')!.getBoundingClientRect();
    const scrollbar=root.querySelector('[data-testid="table-horizontal-scrollbar"]')!.getBoundingClientRect();
    return {bottom:footer.bottom,top:scrollbar.top};
  });
  expect(Math.abs(placement.bottom-placement.top)).toBeLessThan(1);
  expect(await bar.evaluate(node=>node.getBoundingClientRect().bottom <= node.closest('.comins-table')!.getBoundingClientRect().bottom)).toBe(true);
  await body.dispatchEvent('wheel',{deltaX:120,deltaY:0,deltaMode:0});
  await expect.poll(()=>bar.evaluate(node=>node.scrollLeft)).toBe(670);
  await expect.poll(()=>summary.evaluate(node=>node.scrollLeft)).toBe(670);
  await body.evaluate(node=>{node.scrollLeft=node.scrollWidth;node.dispatchEvent(new Event('scroll'));});
  const offsets=await table.evaluate(root=>Array.from(root.querySelectorAll<HTMLElement>('.comins-table__body-viewport,div.comins-table__header,.comins-table__summary,.comins-table__horizontal-scrollbar')).map(node=>node.scrollLeft));
  expect(Math.max(...offsets)-Math.min(...offsets)).toBeLessThan(1);
  const grouped=page.getByTestId('column-pinning-grouped-viewport');
  await grouped.scrollIntoViewIfNeeded();
  await expect(grouped.locator('.comins-table__group-row')).toHaveCount(2);
  const groupContent=grouped.locator('.comins-row-group-cell-content').first();
  const before=await groupContent.evaluate(node=>node.getBoundingClientRect().left);
  await grouped.getByTestId('table-horizontal-scrollbar').evaluate(node=>{node.scrollLeft=500;node.dispatchEvent(new Event('scroll'));});
  const after=await groupContent.evaluate(node=>node.getBoundingClientRect().left);
  expect(Math.abs(before-after)).toBeLessThan(1);
  const toggle=grouped.getByRole('button',{name:'Toggle group East',exact:true});
  await toggle.click();await expect(grouped.locator('tr[data-comins-row-data-index]')).toHaveCount(8);
  await toggle.click();await expect(grouped.locator('tr[data-comins-row-data-index]')).toHaveCount(12);
  const source=grouped.locator('tr[data-comins-row-data-index="0"]').getByRole('button',{name:'Move row',exact:true});
  const target=grouped.locator('tr[data-comins-row-data-index="1"] td[data-comins-column-id="name"]');
  await source.scrollIntoViewIfNeeded();
  const from=await source.boundingBox(),to=await target.boundingBox();expect(from&&to).toBeTruthy();
  expect(await target.evaluate(node=>{const rect=node.getBoundingClientRect();return node.contains(document.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2));})).toBe(true);
  await page.mouse.move(from!.x+from!.width/2,from!.y+from!.height/2);await page.mouse.down();
  await page.mouse.move(to!.x+to!.width/2,to!.y+to!.height/2,{steps:10});
  await page.mouse.up();
  await expect(grouped.locator('tr[data-comins-row-data-index]').filter({has:page.locator('td[data-comins-column-id="id"]',{hasText:/^pin-1$/})}).locator('td[data-comins-column-id="region"]')).toHaveText('West');
  await expect(table.getByTestId('summary-cell-amount')).toHaveText('9750');
  expect(errors).toEqual([]);
});
