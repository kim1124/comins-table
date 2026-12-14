import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

async function start(page: Page, mode: 'flat' | 'grouped' | 'viewport') {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await initializePlaygroundLocale(page, 'en'); await page.goto('/vue/examples/basic');
  await expect(page.getByTestId('data-table-viewport')).toBeVisible();
  const entry = fileURLToPath(new URL('../../fixtures/vue-v01-combinations.ts', import.meta.url));
  // Preserve the real Vite HTML bootstrap before mounting the dedicated combination fixture.
  await page.evaluate(async path => { const root = document.createElement('div'); root.id = 'v01-root';
    document.body.append(root); await import(path); }, `/@fs${entry}`);
  return { host: page.getByTestId(`v01-${mode}`), errors };
}
const leaves = (host: Locator) => host.locator('tbody tr[data-comins-row-data-index]');
const cell = (host: Locator, sourceIndex: number) => host.locator(`tr[data-comins-row-data-index="${sourceIndex}"] td[data-comins-column-id="score"]`);
async function state(host: Locator) {
  await host.getByRole('button', { name: 'Read state', exact: true }).click();
  return JSON.parse((await host.getByTestId('v01-state').textContent())!);
}
async function copy(node: Locator) {
  return node.evaluate(element => { const data = new DataTransfer();
    element.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: data }));
    return { text: data.getData('text/plain'), types: [...data.types] }; });
}
async function paste(node: Locator, text: string) {
  await node.evaluate((element, value) => { const data = new DataTransfer(); data.setData('text/plain', value);
    element.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: data })); }, text);
}

test('V01 sorted filtered pinned nested cells retain typed owners, source indexes, guards and Detail', async ({ page }) => {
  const { host, errors } = await start(page, 'flat');
  await host.getByRole('button', { name: 'Sort Score', exact: true }).click();
  await expect(leaves(host).first()).toHaveAttribute('data-comins-row-data-index', '1');
  expect(await leaves(host).evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-row-data-index')))).toEqual(['1', '3', '2', '0']);
  await host.getByRole('button', { name: 'Toggle active filter', exact: true }).click();
  await expect(leaves(host)).toHaveCount(3);
  expect(await leaves(host).evaluateAll(nodes => nodes.map(node => node.getAttribute('data-comins-row-data-index')))).toEqual(['1', '2', '0']);
  await expect(cell(host, 1)).toHaveCSS('position', 'sticky');
  const detail = host.getByRole('region', { name: 'Toggle row detail', exact: true });
  await expect(detail.getByRole('textbox', { name: 'V01 Detail owner', exact: true })).toHaveValue('number:0');
  await cell(host, 1).click();
  expect((await state(host)).selection.cell.rowId).toBe('0');
  const copied = await copy(cell(host, 1)); expect(copied.text).toBe('10'); expect(copied.types).toContain('text/plain');
  await paste(cell(host, 1), '15');
  // The default numeric content is a direct text node; the sibling disclosure owns '+'.
  await expect.poll(() => cell(host, 1).evaluate(node => [...node.childNodes]
    .filter(child => child.nodeType === Node.TEXT_NODE).map(child => child.textContent).join(''))).toBe('15');
  await expect(cell(host, 1).getByRole('button', { name: 'Toggle row detail', exact: true })).toHaveAttribute('aria-expanded', 'false');
  const numericDisclosure = cell(host, 0).getByRole('button', { name: 'Toggle row detail', exact: true });
  await expect(numericDisclosure).toHaveAttribute('aria-expanded', 'true');
  await expect(numericDisclosure).toHaveAttribute('aria-controls', (await detail.getAttribute('id'))!);
  let current = await state(host);
  expect(current.commits).toBe(1); expect(current.parses).toEqual([{ id: '0', dataIndex: 1, index: 0, text: '15' }]);
  await cell(host, 2).click(); expect((await state(host)).selection.cell.rowId).toBe('');
  expect((await copy(cell(host, 2))).text).toBe('');
  await cell(host, 1).click(); await paste(cell(host, 1), '18\nbad');
  current = await state(host); expect(current.commits).toBe(1);
  expect(current.rows.map((row: { profile: { score: number } }) => row.profile.score)).toEqual([40, 15, 30, 20]);
  expect(current.errors).toEqual(['V01 finite number required']);
  expect(current.parses.slice(-2)).toEqual([{ id: '0', dataIndex: 1, index: 0, text: '18' }, { id: '', dataIndex: 2, index: 1, text: 'bad' }]);
  await cell(host, 1).click(); await cell(host, 0).click({ modifiers: ['Shift'] });
  await host.getByRole('button', { name: 'Fill down', exact: true }).click();
  current = await state(host); expect(current.commits).toBe(2);
  expect(current.rows.map((row: { profile: { score: number } }) => row.profile.score)).toEqual([40, 15, 15, 20]);
  expect(current.fillChecks).toEqual([{ id: '', dataIndex: 2, index: 1, value: 15 }]);
  expect(current.expanded).toEqual([0]); expect(current.originalUnchanged).toBe(true);
  await expect(detail.getByRole('textbox', { name: 'V01 Detail owner', exact: true })).toHaveValue('number:0');
  expect(errors).toEqual([]);
});

test('V01 grouped header gaps and disabled leaves preserve atomic paste and skip-policy Fill', async ({ page }) => {
  const { host, errors } = await start(page, 'grouped');
  await expect(host.locator('.comins-table__group-row')).toHaveCount(3);
  await expect(host.locator('.comins-table__group-row').nth(1)).toContainText('Empty group');
  await expect(leaves(host)).toHaveCount(4); await expect(cell(host, 1)).toHaveAttribute('aria-disabled', 'true');
  await cell(host, 0).click(); await paste(cell(host, 0), '11\nskipped\nbad');
  let current = await state(host); expect(current.commits).toBe(0);
  expect(current.rows.map((row: { profile: { score: number } }) => row.profile.score)).toEqual([5, 6, 8, 9]);
  expect(current.parses.map((value: { id: string }) => value.id)).toEqual(['a1', 'b1']);
  expect(current.errors).toEqual(['V01 finite number required']);
  await cell(host, 0).click(); await cell(host, 3).click({ modifiers: ['Shift'] });
  await host.getByRole('button', { name: 'Fill down', exact: true }).click();
  current = await state(host); expect(current.commits).toBe(0);
  expect(current.rows.map((row: { profile: { score: number } }) => row.profile.score)).toEqual([5, 6, 8, 9]);
  expect(current.errors).toEqual(['V01 finite number required', 'Fill rejected for column "score".']);
  expect(current.fillChecks.map((value: { id: string }) => value.id)).toEqual(['b1', 'b2']);
  await host.getByRole('button', { name: 'Allow Fill validation', exact: true }).click();
  await host.getByRole('button', { name: 'Fill down', exact: true }).click();
  current = await state(host); expect(current.commits).toBe(1);
  expect(current.rows.map((row: { profile: { score: number } }) => row.profile.score)).toEqual([5, 6, 5, 5]);
  expect(current.originalUnchanged).toBe(true); expect(current.groupsUnchanged).toBe(true);
  expect(current.parses.map((value: { id: string }) => value.id)).toEqual(['a1', 'b1']);
  expect(current.fillChecks.map((value: { id: string }) => value.id)).toEqual(['b1', 'b2', 'b1', 'b2']);
  const copied = await copy(cell(host, 3)); expect(copied.text).toBe('5\n\n5\n5'); expect(copied.types).toContain('text/plain');
  await expect(host.locator('.comins-table__group-row').nth(1)).toContainText('Empty group');
  expect(errors).toEqual([]);
});

test('V01 sparse Viewport edits contiguous loaded rows and rejects gap paste and Fill without partial writes', async ({ page }) => {
  const { host, errors } = await start(page, 'viewport');
  const absoluteCell = (index: number) => host.locator(`tr[aria-rowindex="${index + 1}"] td[data-comins-column-id="score"]`);
  await expect(absoluteCell(5)).toBeVisible();
  await expect(host.locator('[data-comins-viewport-placeholder]')).toHaveCount(2);
  expect((await state(host)).loaded).toEqual([0, 1, 4, 5]);
  await absoluteCell(0).click(); await absoluteCell(1).click({ modifiers: ['Shift'] });
  const copied = await copy(absoluteCell(1)); expect(copied.text).toBe('10\n20'); expect(copied.types).toContain('text/plain');
  await host.getByRole('button', { name: 'Fill down', exact: true }).click();
  let current = await state(host); expect(current.edits).toEqual([[{ index: 1, id: '0', score: 10 }]]);
  await absoluteCell(4).click(); await paste(absoluteCell(4), '55');
  current = await state(host); expect(current.edits).toHaveLength(2);
  expect(current.edits[1]).toEqual([{ index: 4, id: '', score: 55 }]);
  // Clipboard index is the loaded-row ordinal; dataIndex and emitted patch index stay absolute.
  await expect(absoluteCell(4).locator('..')).toHaveAttribute('aria-rowindex', '5');
  expect(current.parses).toEqual([{ id: '', dataIndex: 4, index: 2, text: '55' }]);
  await absoluteCell(1).click(); await paste(absoluteCell(1), '70\n80');
  await absoluteCell(1).click(); await absoluteCell(4).click({ modifiers: ['Shift'] });
  await host.getByRole('button', { name: 'Fill down', exact: true }).click();
  current = await state(host); expect(current.edits).toHaveLength(2); expect(current.parses).toHaveLength(1);
  expect(current.errors).toEqual(['Paste requires a contiguous loaded Viewport range', 'Fill requires a contiguous loaded Viewport range']);
  expect(current.values).toEqual([{ id: 0, score: 10 }, { id: '0', score: 10 }, { id: '', score: 55 }, { id: 5, score: 60 }]);
  expect(current.originalUnchanged).toBe(true); expect(errors).toEqual([]);
});
