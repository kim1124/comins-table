import { expect, test } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';
import { bodyViewport, bottom, cardInventory, collectVueDiagnostics, dataRows, mockRemotePeople, openVueFeature } from '../helpers/vue-async';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));

test('Vue Async and large-body pages expose the same six real React card inventories', async ({ page }) => {
  test.setTimeout(60_000); const issues = collectVueDiagnostics(page, true); await mockRemotePeople(page);
  for (const [path, count] of [['examples/loading', 2], ['performance/infinite-scroll', 1], ['performance/lazy-load', 1], ['performance/viewport-datasource', 1], ['performance/virtualization', 2], ['performance/auto-row-height', 1]] as const) {
    await page.goto(`/${path}`); await expect.poll(() => page.getByTestId('feature-sample-card').count()).toBe(count);
    const expected = await cardInventory(page); await openVueFeature(page, path, count); await expect.poll(() => cardInventory(page)).toEqual(expected);
  }
  expect(issues).toEqual([]);
});

test('Vue Loading retains header and keyed rows across actual remote skeleton/refetch/empty/ready and application retry', async ({ page }, testInfo) => {
  const issues = collectVueDiagnostics(page, true), remote = await mockRemotePeople(page, { hold: true });
  try {
    await openVueFeature(page, 'examples/loading', 2); await expect.poll(() => remote.records.length).toBe(1);
    const table = page.getByTestId('loading-state-viewport');
    await expect(table.getByTestId('loading-skeleton-row')).toHaveCount(5); await expect(dataRows(table)).toHaveCount(0);
    await expect(table.getByRole('columnheader', { name: 'name Sort name', exact: true })).toBeVisible();
    await expect(table.locator('.comins-table__skeleton-block').first()).toHaveCSS('animation-name', 'comins-table-skeleton-shimmer');
    remote.records[0]!.release(); await expect(dataRows(table)).toHaveCount(30);
    const original = await dataRows(table).first().elementHandle(); expect(original).not.toBeNull();
    await page.getByRole('button', { name: 'Refetch loading', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(2);
    await expect(table.getByTestId('data-table-loading-overlay')).toContainText('Refreshing rows.'); await expect(dataRows(table)).toHaveCount(30);
    expect(await dataRows(table).first().evaluate((node, original) => node === original, original!)).toBe(true);
    remote.records[1]!.release(); await expect(table.getByTestId('data-table-loading-overlay')).toHaveCount(0);
    await page.getByRole('button', { name: 'Empty data', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(3); remote.records[2]!.release();
    await expect(dataRows(table)).toHaveCount(0); await expect(table.getByTestId('data-table-empty-state')).toHaveText('No rows to display.');
    await expect(table.getByRole('columnheader', { name: 'name Sort name', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Show data', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(4);
    remote.records[3]!.malformed = true; remote.records[3]!.release(); await expect(page.getByTestId('loading-request-error')).toBeVisible();
    await page.getByRole('button', { name: 'Show data', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(5); remote.records[4]!.release();
    await expect(dataRows(table)).toHaveCount(30); await expect(page.getByTestId('loading-request-error')).toHaveCount(0);
    expect(remote.records.map(record => [record.skip, record.limit])).toEqual([[0, 30], [0, 30], [10000, 30], [0, 30], [0, 30]]);
    await table.screenshot({ path: testInfo.outputPath('vue-loading-ready.png') }); expect(issues).toEqual([]);
  } finally { remote.releaseAll(); }
});

test('Vue Loading Lazy integration aborts superseded empty requests and route unmount without accepting stale data', async ({ page }) => {
  const issues = collectVueDiagnostics(page, true), remote = await mockRemotePeople(page, { hold: true });
  try {
    await openVueFeature(page, 'examples/loading', 2); await expect.poll(() => remote.records.length).toBe(1); remote.records[0]!.release();
    const table = page.getByTestId('loading-lazy-viewport');
    await page.getByRole('button', { name: 'Load remote data', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(2);
    await expect(table.getByTestId('loading-skeleton-row')).toHaveCount(5); remote.records[1]!.release(); await expect(dataRows(table)).toHaveCount(5);
    await page.getByRole('button', { name: 'Load empty result', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(3); remote.records[2]!.release();
    await expect(table.getByTestId('data-table-empty-state')).toBeVisible();
    await page.getByRole('button', { name: 'Load empty result', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(4);
    await page.getByRole('button', { name: 'Load remote data', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(5);
    remote.records[4]!.release(); await expect(dataRows(table)).toHaveCount(5); remote.records[3]!.release(); await remote.records[3]!.settled;
    await expect(dataRows(table)).toHaveCount(5); await expect(table.getByTestId('data-table-empty-state')).toHaveCount(0);
    await page.getByRole('button', { name: 'Load empty result', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(6);
    await page.goto('/vue/examples/header'); remote.records[5]!.release(); await remote.records[5]!.settled;
    await expect(page.getByTestId('loading-lazy-viewport')).toHaveCount(0); expect(issues).toEqual([]);
  } finally { remote.releaseAll(); }
});

test('Vue Infinite appends one actual remote batch, renders the shared loading row, stops at end and aborts refresh races', async ({ page }, testInfo) => {
  const issues = collectVueDiagnostics(page, true), remote = await mockRemotePeople(page, { hold: true, total: 80 });
  try {
    await openVueFeature(page, 'performance/infinite-scroll', 1); await expect.poll(() => remote.records.length).toBe(1); remote.records[0]!.release();
    const table = page.getByTestId('infinite-scroll-viewport'), count = page.getByTestId('infinite-load-count');
    await expect(count).toHaveText('Loaded 40 / 80'); await expect(dataRows(table).first()).toContainText('Remote 1');
    for (let index = 0; index < 3; index++) await bottom(table); await expect.poll(() => remote.records.length).toBe(2);
    await expect(table.getByTestId('data-table-infinite-loading-row')).toBeVisible();
    await expect(table.getByTestId('data-table-infinite-loading-spinner')).toHaveCSS('animation-name', 'comins-table-spin');
    await expect(table.getByTestId('data-table-infinite-loading-row')).toHaveCSS('padding-left', '10px');
    remote.records[1]!.release(); await expect(count).toHaveText('Loaded 80 / 80'); await expect(table.getByTestId('data-table-infinite-loading-row')).toHaveCount(0);
    await bottom(table); expect(remote.records.map(record => record.skip)).toEqual([0, 40]);
    await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(3); remote.records[2]!.release(); await expect(count).toHaveText('Loaded 40 / 80');
    await bottom(table); await expect.poll(() => remote.records.length).toBe(4);
    await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(5);
    remote.records[4]!.release(); await expect(count).toHaveText('Loaded 40 / 80'); remote.records[3]!.release(); await remote.records[3]!.settled; await expect(count).toHaveText('Loaded 40 / 80');
    await bottom(table); await expect.poll(() => remote.records.length).toBe(6); remote.records[5]!.malformed = true; remote.records[5]!.release();
    await expect(page.getByTestId('infinite-request-error')).toBeVisible(); await expect(count).toHaveText('Loaded 40 / 80');
    await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await expect.poll(() => remote.records.length).toBe(7); remote.records[6]!.release();
    await expect(page.getByTestId('infinite-request-error')).toHaveCount(0); await expect(count).toHaveText('Loaded 40 / 80');
    expect(remote.records.every(record => record.limit === 40 && new URL(record.url).searchParams.get('select') === 'id,firstName,lastName,age,email,role')).toBe(true);
    await table.screenshot({ path: testInfo.outputPath('vue-infinite-refreshed.png') }); expect(issues).toEqual([]);
  } finally { remote.releaseAll(); }
});

test('Vue Lazy loads all 1000 actual sample rows in 100-row batches and refreshes while an append is pending', async ({ page }) => {
  test.setTimeout(45_000); const issues = collectVueDiagnostics(page); await openVueFeature(page, 'performance/lazy-load', 1);
  const table = page.getByTestId('lazy-load-viewport'), count = page.getByTestId('lazy-load-state');
  await expect(count).toHaveText('Loaded 100 / 1000');
  await bottom(table); await expect(table.getByTestId('data-table-infinite-loading-row')).toBeVisible();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await expect(count).toHaveText('Loaded 100 / 1000');
  await expect(bodyViewport(table)).toHaveJSProperty('scrollTop', 0);
  for (let loaded = 200; loaded <= 1000; loaded += 100) { await bottom(table); await expect(count).toHaveText(`Loaded ${loaded} / 1000`); }
  await bottom(table); await expect(dataRows(table).last()).toContainText('Data 1000'); await expect(count).toHaveText('Loaded 1000 / 1000');
  await expect(table.getByTestId('data-table-infinite-loading-row')).toHaveCount(0); expect(await dataRows(table).count()).toBeLessThan(45);
  await page.getByRole('button', { name: 'Refresh', exact: true }).click(); await expect(count).toHaveText('Loaded 100 / 1000'); await expect(dataRows(table).first()).toContainText('Data 1');
  await bottom(table); await expect(table.getByTestId('data-table-infinite-loading-row')).toBeVisible(); await page.goto('/vue/examples/header');
  await expect(page.getByTestId('lazy-load-viewport')).toHaveCount(0); expect(issues).toEqual([]);
});
