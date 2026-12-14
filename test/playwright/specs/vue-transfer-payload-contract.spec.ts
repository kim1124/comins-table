import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';
async function start(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message)); page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await initializePlaygroundLocale(page, 'en'); await page.goto('/vue/examples/basic'); await expect(page.getByTestId('data-table-viewport')).toBeVisible();
  const entry = fileURLToPath(new URL('../../fixtures/vue-transfer-payload-browser.ts', import.meta.url));
  await page.evaluate(async path => { const root = document.createElement('div'); root.id = 'transfer-payload-root'; document.body.append(root); await import(path); }, `/@fs${entry}`);
  const host = page.getByTestId('transfer-payload-fixture'); await host.scrollIntoViewIfNeeded();
  return { host, source: host.getByTestId('payload-source'), target: host.getByTestId('payload-target'), errors,
    state: () => host.getByTestId('transfer-payload-state').textContent().then(value => JSON.parse(value!)) };
}
async function drag(page: Page, handle: Locator, destination: Locator, cancel = false) {
  await handle.scrollIntoViewIfNeeded(); const from = await handle.boundingBox(), to = await destination.boundingBox();
  expect(from).not.toBeNull(); expect(to).not.toBeNull();
  await page.mouse.move(from!.x + from!.width / 2, from!.y + from!.height / 2); await page.mouse.down();
  await page.mouse.move(to!.x + to!.width / 2, to!.y + to!.height / 2, { steps: 8 });
  if (cancel) await page.keyboard.press('Escape'); await page.mouse.up();
}
test('Vue row transfers expose typed conflicts, source coordinates and one atomic application result', async ({ page }) => {
  const view = await start(page);
  await view.source.getByRole('button', { name: 'Sort Name', exact: true }).click();
  const source = view.source.locator('tr[data-comins-row-data-index="1"]');
  const destination = view.target.locator('tr[data-comins-row-data-index="1"] td').first();
  const handle = source.getByRole('button', { name: 'Move row', exact: true });
  await drag(page, handle, destination);
  await expect.poll(async () => (await view.state()).after.length).toBe(1);
  let state = await view.state();
  expect(state.before).toEqual([{ row: { id: 0, dataIndex: 1, index: 0 }, sourceGroupId: null, sourceTableId: '__proto__' }]);
  expect(state.progress.length).toBeGreaterThan(0); expect(state.progress.every((event: { row: { id: string | number; dataIndex: number; index: number }; sourceTableId: string }) => event.row.id === 0 && event.row.dataIndex === 1 && event.row.index === 0 && event.sourceTableId === '__proto__')).toBe(true);
  expect(state.rejected).toHaveLength(1); expect(state.rejected[0]).toMatchObject({ kind: 'row', reason: 'rejected', sourceTableId: '__proto__', targetTableId: 'constructor',
    rejection: { kind: 'row', reason: 'duplicate-id', conflict: { kind: 'row', rowId: 0,
      source: { rowId: 0, dataIndex: 1, row: { name: 'Alpha source' } }, target: { rowId: 0, dataIndex: 0, row: { name: 'Target duplicate' } } } } });
  expect(state.after[0]).toMatchObject({ result: 'rejected', reason: 'duplicate-id', sourceTableId: '__proto__', target: { rowId: '0', dataIndex: 1, tableId: 'constructor', valid: false } });
  expect(state.results).toEqual([]); expect(state.source.map((row: { id: string | number }) => row.id)).toEqual(['keep', 0]); expect(state.target.map((row: { id: string | number }) => row.id)).toEqual([0, '0']);
  await view.host.getByRole('button', { name: 'Veto transfer', exact: true }).click(); await drag(page, handle, destination);
  await expect.poll(async () => (await view.state()).after.length).toBe(2); state = await view.state();
  expect(state.rejected).toHaveLength(1); expect(state.after[1]).toMatchObject({ result: 'rejected', reason: 'invalid-target' });
  await view.host.getByRole('button', { name: 'Allow transfer', exact: true }).click(); await drag(page, handle, destination, true);
  await expect.poll(async () => (await view.state()).after.length).toBe(3); state = await view.state();
  expect(state.rejected).toHaveLength(1); expect(state.results).toEqual([]); expect(state.after[2]).toMatchObject({ result: 'cancelled', reason: 'escape' });
  await view.host.getByRole('button', { name: 'Overwrite duplicate', exact: true }).click(); await drag(page, handle, destination);
  await expect.poll(async () => (await view.state()).results.length).toBe(1); state = await view.state();
  expect(state.before).toHaveLength(4); expect(state.after).toHaveLength(4); expect(state.rejected).toHaveLength(1);
  expect(state.after[3]).toMatchObject({ result: 'moved', reason: 'drop' });
  expect(state.results[0]).toMatchObject({ kind: 'row', source: { tableId: '__proto__', data: [{ id: 'keep' }] }, target: { tableId: 'constructor', data: [{ id: 0, name: 'Alpha source' }, { id: '0' }] },
    details: { kind: 'row', sourceRowId: 0, targetRowId: '0', conflicts: [{ policy: 'overwrite', conflict: { kind: 'row', rowId: 0 } }] } });
  expect(state.source.map((row: { id: string | number }) => row.id)).toEqual(['keep']); expect(state.target.map((row: { id: string | number }) => row.id)).toEqual([0, '0']);
  await expect(view.source.locator('tbody')).not.toContainText('Alpha source'); await expect(view.target.locator('tbody')).toContainText('Alpha source');
  expect(view.errors).toEqual([]);
});
test('Vue group transfers retain operation kind, typed group conflict and legacy callback counts', async ({ page }) => {
  const view = await start(page); await view.host.getByRole('button', { name: 'Use grouped transfer', exact: true }).click();
  await drag(page, view.source.getByRole('button', { name: 'Move group', exact: true }), view.target.locator('tr[data-comins-group-index="0"] td'));
  await expect.poll(async () => (await view.state()).rejected.length).toBe(1); const state = await view.state();
  expect(state.rejected[0]).toMatchObject({ kind: 'group', reason: 'rejected', rejection: { kind: 'group', reason: 'duplicate-id', conflict: { kind: 'group', groupId: 0,
    source: { groupId: 0, groupIndex: 0, tableId: '__proto__', rows: [{ rowId: 'keep', dataIndex: 0 }, { rowId: 0, dataIndex: 1 }] },
    target: { groupId: 0, groupIndex: 0, tableId: 'constructor', rows: [{ rowId: 0 }, { rowId: '0' }] } } } });
  expect(state.before).toEqual([]); expect(state.progress).toEqual([]); expect(state.after).toEqual([]); expect(state.results).toEqual([]);
  expect(state.source).toHaveLength(2); expect(state.target).toHaveLength(2); expect(view.errors).toEqual([]);
});
