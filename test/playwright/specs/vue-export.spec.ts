import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
const cardIds = ['export', 'csv-files', 'structured-export'];
const card = (page: Page, id: string) => page.locator(`[data-feature-option="${id}"]`);
const records = (text: string | null) => JSON.parse(text!) as Array<Record<string, unknown>>;
function diagnostics(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(message.text());
  });
  return errors;
}

test('Vue Export preserves all three React cards and exact source-order value getters', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/examples/export');
  await expect(page.getByTestId('export-output')).toBeVisible();
  expect(await page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-feature-option'))))
    .toEqual(cardIds);
  await page.goto('/vue/examples/export');
  await expect.poll(() => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-feature-option'))))
    .toEqual(cardIds);
  const area = card(page, 'export');
  const output = area.getByTestId('export-output');
  await expect(output).toContainText('name,age,role\nData 1,Data 1,Owner');
  await expect(area.getByTestId('export-viewport').locator('tr[data-comins-row-data-index]')).toHaveCount(30);
  await expect(area.locator('tbody tr').first().locator('[data-comins-column-id="age"]')).toHaveText('31');
  await area.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect(area.getByTestId('export-mode')).toHaveText('JSON');
  await expect.poll(() => output.textContent().then(records)).toHaveLength(30);
  expect(records(await output.textContent())[0]).toEqual({ name: 'Data 1', age: 'Data 1', role: 'Owner' });
  await area.getByTestId('export-viewport').getByRole('button', { name: /Sort age/ }).click();
  expect(records(await output.textContent())[0]).toEqual({ name: 'Data 1', age: 'Data 1', role: 'Owner' });
  await area.getByRole('button', { name: 'CSV', exact: true }).click();
  await expect(output).toContainText('name,age,role\nData 1,Data 1,Owner');
  await area.screenshot({ path: testInfo.outputPath('vue-export-helper.png') });
  expect(errors).toEqual([]);
});

test('Vue CSV files read locally, preserve IDs and quotes, download safe text and reimport the actual file', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/export');
  const area = card(page, 'csv-files');
  const input = area.getByLabel('Import CSV file', { exact: true });
  const output = area.getByTestId('csv-file-output');
  const uploads: string[] = [];
  page.on('request', request => { if (request.method() !== 'GET') uploads.push(request.url()); });
  await input.setInputFiles({ name: 'valid.csv', mimeType: 'text/csv', buffer: Buffer.from(
    'id,name,score\n001,"한글, 이름",42\n002,"two\nlines",75\n=1,@formula,-3',
  ) });
  await expect(area.getByRole('status')).toHaveText('Imported 3 rows.');
  await expect(area.getByRole('alert')).toHaveCount(0);
  const rows = area.getByTestId('csv-file-viewport').locator('tr[data-comins-row-data-index]');
  await expect(rows.first().locator('[data-comins-column-id="id"]')).toHaveText('001');
  await expect(rows.first().locator('[data-comins-column-id="name"]')).toHaveText('한글, 이름');
  await expect(rows.last().locator('[data-comins-column-id="name"]')).toHaveText('@formula');
  await expect(output).toContainText("'=1,'@formula,-3");
  expect(await input.inputValue()).toBe('');
  const saved = page.waitForEvent('download');
  await area.getByRole('button', { name: 'Download CSV', exact: true }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe('comins-rows.csv');
  const path = await download.path();
  expect(path).not.toBeNull();
  const downloaded = await readFile(path!, 'utf8');
  expect(downloaded).toBe(await output.textContent());
  await input.setInputFiles({ name: 'downloaded.csv', mimeType: 'text/csv', buffer: Buffer.from(downloaded) });
  await expect(rows.last().locator('[data-comins-column-id="id"]')).toHaveText("'=1");
  await expect(rows.last().locator('[data-comins-column-id="name"]')).toHaveText("'@formula");
  expect(uploads).toEqual([]);
  await area.screenshot({ path: testInfo.outputPath('vue-csv-file-import.png') });
  expect(errors).toEqual([]);
});

test('Vue CSV file rejects encoding, size, syntax, schema and row errors atomically and can reset after failure', async ({ page }) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/export');
  const area = card(page, 'csv-files');
  const input = area.getByLabel('Import CSV file', { exact: true });
  const output = area.getByTestId('csv-file-output');
  await input.setInputFiles({ name: 'original.csv', mimeType: 'text/csv', buffer: Buffer.from('id,name,score\n009,Preserved,12') });
  await expect(area.getByRole('status')).toHaveText('Imported 1 rows.');
  const original = await output.textContent();
  const invalid = [
    Buffer.from([0xc3, 0x28]), Buffer.alloc(1_000_001, 65),
    Buffer.from('id,name,score\n'), Buffer.from('name,id,score\nChanged,010,1'),
    Buffer.from('id,name,score\n010,Changed,1\n010,Duplicate,2'),
    Buffer.from('id,name,score\n010,Changed,1\n011,Invalid,Infinity'),
    Buffer.from('id,name,score\n010,,1'), Buffer.from('id,name,score\n010,Changed, '),
    Buffer.from('id,name,score\n010,"unclosed,1'),
  ];
  for (const [index, buffer] of invalid.entries()) {
    await input.setInputFiles({ name: `invalid-${index}.csv`, mimeType: 'text/csv', buffer });
    await expect(area.getByRole('alert')).toContainText('Existing data is unchanged.');
    await expect(output).toHaveText(original!);
    await expect(area.getByTestId('csv-file-viewport').locator('tr[data-comins-row-data-index]')).toHaveCount(1);
    await expect(area.getByRole('button', { name: 'Reset sample', exact: true })).toBeEnabled();
  }
  await area.getByRole('button', { name: 'Reset sample', exact: true }).click();
  await expect(area.getByRole('alert')).toHaveCount(0);
  await expect(area.getByRole('status')).toHaveText('3 rows');
  await expect(output).toHaveText('id,name,score\n001,Alpha,42\n002,Beta,75\n003,Gamma,90');
  expect(errors).toEqual([]);
});

test('Vue structured exports include collapsed Tree descendants and explicit Group order without heading or empty rows', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/vue/examples/export');
  const area = card(page, 'structured-export');
  const output = area.getByTestId('structured-export-output');
  await expect(output).toContainText('Name,Score,__rowId,__parentId,__depth');
  const full = await output.textContent();
  const tree = area.getByTestId('structured-tree-viewport');
  await expect(tree.locator('tr[data-comins-row-data-index]')).toHaveCount(3);
  await tree.getByRole('button', { name: 'Toggle tree row', exact: true }).first().click();
  await expect(tree.locator('tr[data-comins-row-data-index]')).toHaveCount(1);
  await expect(output).toHaveText(full!);
  await area.getByRole('button', { name: 'JSON', exact: true }).click();
  await expect.poll(() => output.textContent().then(records)).toEqual([
    { Name: 'Documents', Score: 0, __rowId: 'folder', __parentId: null, __depth: 0 },
    { Name: 'Guide', Score: 42, __rowId: 'guide', __parentId: 'folder', __depth: 1 },
    { Name: 'Logo', Score: 90, __rowId: 'logo', __parentId: 'folder', __depth: 1 },
  ]);
  await area.getByRole('button', { name: 'Group', exact: true }).click();
  const expected = [
    { Name: 'Guide', Score: 42, __rowId: 'guide', __groupId: 'docs' },
    { Name: 'Notes', Score: 75, __rowId: 'notes', __groupId: 'docs' },
    { Name: 'Logo', Score: 90, __rowId: 'logo', __groupId: 'media' },
  ];
  await expect.poll(() => output.textContent().then(records)).toEqual(expected);
  await area.getByTestId('structured-group-viewport').getByRole('button', { name: 'Toggle group docs', exact: true }).click();
  await expect.poll(() => output.textContent().then(records)).toEqual(expected);
  const saved = page.waitForEvent('download');
  await area.getByRole('link', { name: 'Download CSV', exact: true }).click();
  const download = await saved;
  expect(download.suggestedFilename()).toBe('comins-group.csv');
  expect(await readFile((await download.path())!, 'utf8')).toBe(
    'Name,Score,__rowId,__groupId\nGuide,42,guide,docs\nNotes,75,notes,docs\nLogo,90,logo,media',
  );
  await expect(area.getByRole('status')).toHaveText('Exporting 3 rows · independent of expansion · downloads are CSV');
  await area.screenshot({ path: testInfo.outputPath('vue-structured-export.png') });
  expect(errors).toEqual([]);
});
