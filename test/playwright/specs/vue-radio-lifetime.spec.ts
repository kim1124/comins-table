import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';
const entry = `/@fs${fileURLToPath(new URL('../../fixtures/vue-radio-lifetime-browser.ts', import.meta.url))}`;
test.beforeEach(async ({ page }) => {
  await initializePlaygroundLocale(page, 'en'); await page.goto('/vue/examples/basic');
  await expect(page.getByTestId('data-table-viewport')).toBeVisible();
  await page.evaluate(async path => {
    const root = document.createElement('div'); root.id = 'radio-lifetime-root'; document.body.prepend(root); await import(path);
  }, entry);
});
test.afterEach(async ({ page }) => { await page.evaluate(async path => { await (await import(path)).shutdown(); }, entry); });

test('Vue radio copies, areas, components and live tables keep native click/Arrow groups independent', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', error => errors.push(error.message));
  const host = page.getByTestId('radio-lifetime-fixture');
  const first = host.getByRole('radiogroup', { name: 'primary left choice row 0', exact: true });
  await expect(first).toHaveCount(3);
  const groupNames = await host.getByRole('radiogroup').evaluateAll(groups => groups.map(group => group.querySelector('input')!.name));
  expect(new Set(groupNames).size).toBe(groupNames.length);
  const independent = [first.nth(0), first.nth(1), first.nth(2),
    host.getByRole('radiogroup', { name: 'primary left other row 0', exact: true }).first(),
    host.getByRole('radiogroup', { name: 'primary right header', exact: true }),
    host.getByRole('radiogroup', { name: 'sibling left choice row 0', exact: true })];
  for (const group of independent) await expect(group.getByRole('radio', { name: 'One', exact: true })).toBeChecked();
  const before = await page.evaluate(async path => (await import(path)).snapshot(), entry);
  await first.nth(0).getByRole('radio', { name: 'Two', exact: true }).check();
  await first.nth(1).getByRole('radio', { name: 'Two', exact: true }).focus();
  await first.nth(1).getByRole('radio', { name: 'Two', exact: true }).press('ArrowRight');
  for (const group of [first.nth(0), first.nth(1), first.nth(2)]) await expect(group.getByRole('radio', { name: 'One', exact: true })).toBeChecked();
  for (const group of independent.slice(3)) await expect(group.getByRole('radio', { name: 'One', exact: true })).toBeChecked();
  const after = await page.evaluate(async path => (await import(path)).snapshot(), entry);
  expect(after.events).toHaveLength(2); expect(after.events.map((event: { value: string }) => event.value)).toEqual(['two', 'one']);
  expect(after.outerClicks).toBe(before.outerClicks); expect(after.outerKeys).toBe(before.outerKeys);
  await host.getByRole('button', { name: 'Replace radio data', exact: true }).click();
  await first.nth(0).getByRole('radio', { name: 'Two', exact: true }).check();
  const latest = await page.evaluate(async path => (await import(path)).snapshot().events.at(-1), entry);
  expect(latest.row).toEqual({ id: 0, value: 'replacement' });
  await expect(first.nth(0).getByRole('radio', { name: 'Disabled', exact: true })).toBeDisabled();
  await host.getByRole('button', { name: 'Toggle disabled radio', exact: true }).click();
  await expect(first.nth(0).getByRole('radio', { name: 'One', exact: true })).toBeDisabled(); expect(errors).toEqual([]);
});

test('Vue radio row revisit stays bounded and thirty screens reuse names while overlap reserves a separate namespace', async ({ page }) => {
  const host = page.getByTestId('primary-radio-table'), viewport = host.locator('.comins-table__body-viewport');
  const initial = await host.getByRole('radiogroup').evaluateAll(groups => groups.map(group => group.querySelector('input')!.name));
  for (let repeat = 0; repeat < 2; repeat++) {
    await viewport.evaluate(element => { element.scrollTop = 3000; element.dispatchEvent(new Event('scroll')); });
    await expect(host.getByRole('radiogroup', { name: 'primary left choice row 0', exact: true })).toHaveCount(0);
    await viewport.evaluate(element => { element.scrollTop = 0; element.dispatchEvent(new Event('scroll')); });
    await expect(host.getByRole('radiogroup', { name: 'primary left choice row 0', exact: true })).toHaveCount(3);
    const current = await host.getByRole('radiogroup').evaluateAll(groups => groups.map(group => group.querySelector('input')!.name));
    expect(new Set(current).size).toBe(current.length);
  }
  for (let repeat = 0; repeat < 30; repeat++) {
    await page.evaluate(async path => { await (await import(path)).remount(); }, entry);
    const current = await host.getByRole('radiogroup').evaluateAll(groups => groups.map(group => group.querySelector('input')!.name));
    expect(current).toEqual(initial);
  }
  await page.getByRole('button', { name: 'Overlap radio table', exact: true }).click();
  await expect(host.locator('.comins-table')).toHaveCount(2);
  const overlapping = await host.getByRole('radiogroup').evaluateAll(groups => groups.map(group => group.querySelector('input')!.name));
  expect(new Set(overlapping).size).toBe(overlapping.length);
  await page.getByRole('button', { name: 'Finish radio leave', exact: true }).click(); await expect(host.locator('.comins-table')).toHaveCount(1);
  await page.evaluate(async path => { await (await import(path)).remount(); }, entry);
  expect(await host.getByRole('radiogroup').evaluateAll(groups => groups.map(group => group.querySelector('input')!.name))).toEqual(initial);
});

test('Vue native radio names stay bounded across sixty disjoint row sets with constant live geometry', async ({ page }) => {
  const host = page.getByTestId('radio-lifetime-fixture');
  const initial = await host.getByRole('radiogroup').evaluateAll(groups => groups.map(group => group.querySelector('input')!.name));
  const original = host.getByRole('radiogroup', { name: 'primary left choice row 0', exact: true });
  await original.first().getByRole('radio', { name: 'Two', exact: true }).check();
  for (let copy = 0; copy < 3; copy++) await expect(original.nth(copy).getByRole('radio', { name: 'Two', exact: true })).toBeChecked();
  const observed = new Set(initial), visitedRows = new Set<string>();
  const counts: number[] = [];
  for (let visit = 0; visit < 60; visit++) {
    await page.evaluate(async ({ path, visit }) => { await (await import(path)).visitFreshRows(visit); }, { path: entry, visit });
    const current = await host.getByRole('radiogroup').evaluateAll(groups => groups.map(group => ({ name: group.querySelector('input')!.name, header: Boolean(group.closest('thead')),
      checked: group.querySelector<HTMLInputElement>('input:checked')?.value })));
    const rows = await page.getByTestId('primary-radio-table').locator('tbody tr[data-comins-row-key]').evaluateAll(elements => elements.map(row => row.getAttribute('data-comins-row-key')!));
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) { expect(visitedRows.has(row)).toBe(false); visitedRows.add(row); }
    expect(current.length).toBe(initial.length);
    expect(new Set(current.map(group => group.name)).size).toBe(current.length);
    current.forEach(group => { observed.add(group.name); expect(group.checked).toBe(group.header ? 'one' : visit % 2 ? 'two' : 'one'); });
    counts.push(observed.size);
  }
  // Every old group may remain reserved until the replacement DOM patch completes.
  expect(observed.size).toBeLessThanOrEqual(initial.length * 2);
  expect(new Set(counts.slice(1)).size).toBe(1);

  const fresh = host.getByRole('radiogroup', { name: 'primary left choice row 60000', exact: true });
  await expect(fresh).toHaveCount(3);
  const independent = [host.getByRole('radiogroup', { name: 'primary left other row 60000', exact: true }).first(),
    host.getByRole('radiogroup', { name: 'primary right choice row 60000', exact: true }).first(),
    host.getByRole('radiogroup', { name: 'sibling left choice row 60000', exact: true })];
  // Native focus can scroll the original row; restore the viewport before interacting with its replacement.
  await page.getByTestId('primary-radio-table').locator('.comins-table__body-viewport').evaluate(element => element.scrollTo(0, 0));
  await page.evaluate(() => window.scrollTo(0, 0));
  const target = fresh.first().getByRole('radio', { name: 'One', exact: true });
  await expect(target).toBeInViewport();
  expect(await target.evaluate(element => {
    const rect = element.getBoundingClientRect();
    return document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2) === element;
  })).toBe(true);
  const before = await page.evaluate(async path => (await import(path)).snapshot(), entry);
  await target.check();
  for (let copy = 0; copy < 3; copy++) await expect(fresh.nth(copy).getByRole('radio', { name: 'One', exact: true })).toBeChecked();
  for (const group of independent) await expect(group.getByRole('radio', { name: 'Two', exact: true })).toBeChecked();
  await fresh.first().getByRole('radio', { name: 'One', exact: true }).press('ArrowRight');
  for (let copy = 0; copy < 3; copy++) await expect(fresh.nth(copy).getByRole('radio', { name: 'Two', exact: true })).toBeChecked();
  for (const group of independent) await expect(group.getByRole('radio', { name: 'Two', exact: true })).toBeChecked();
  const after = await page.evaluate(async path => (await import(path)).snapshot(), entry);
  expect(after.events.slice(before.events.length)).toEqual(['one', 'two'].map(value => ({ table: 'primary', component: 'left:choice', id: 60000, row: { id: 60000, value: 'two' }, value })));
  expect(after.outerClicks).toBe(before.outerClicks); expect(after.outerKeys).toBe(before.outerKeys);
});
