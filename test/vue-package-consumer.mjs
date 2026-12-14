// Network installation and production-browser proof for one immutable trusted local artifact.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inspectVueGraph } from '../scripts/check-vue-boundary.mjs';

const repository = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const vueVersions = ['3.5.0', '3.5.43'];
const absent = ['react', 'react-dom', '@types/react', '@types/react-dom', '@radix-ui/react-icons', 'typescript-vue'];
export function assertVueInstallation(packages, require) {
  for (const name of absent) {
    assert(!packages.some(({ path }) => path.endsWith(`node_modules/${name}`)), `Unexpected Vue consumer dependency: ${name}`);
    assert.throws(() => require.resolve(`${name}/package.json`), { code: 'MODULE_NOT_FOUND' });
  }
}
export function assertVueBundle(modules) {
  assert(modules.length > 0, 'Missing bundle module inventory');
  assert(modules.some(path => path.includes('/node_modules/comins-table/dist/vue.js')), 'Bundle must use packed Vue entry');
  assert(modules.some(path => path.endsWith('/App.vue')), 'Real SFC must be compiled');
  assert(!modules.some(path => /\/node_modules\/(?:react(?:-dom)?|@types\/react(?:-dom)?|@radix-ui\/react-icons)(?:\/|$)/u.test(path)), 'React in Vue bundle');
  assert(!modules.some(path => path.includes('<repository>/src/')), 'Repository source alias in consumer');
}
export function extractVueExamples(source) {
  const examples = [...source.matchAll(/```vue\r?\n([\s\S]*?)\r?\n```/gu)].map(match => match[1]);
  assert.equal(examples.length, 1, 'Each Vue guide must supply one complete SFC example');
  assert(!examples.some(code => /(?:(?:from\s*|import\s*)['"](?:\.\.|\/)|@\/src|\.\.\.placeholder)/u.test(code)), 'Guide must use public packed imports');
  return examples;
}

async function browserProof(consumer, evidence) {
  const { chromium, expect } = await import('@playwright/test');
  const root = resolve(consumer, 'dist');
  const server = createServer((request, response) => {
    try {
      const path = resolve(root, `.${decodeURIComponent(new URL(request.url, 'http://localhost').pathname === '/' ? '/index.html' : new URL(request.url, 'http://localhost').pathname)}`);
      const name = relative(root, path);
      if (name === '..' || name.startsWith(`..${sep}`) || !existsSync(path)) { response.writeHead(404).end(); return; }
      response.setHeader('Content-Type', ({ '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json' })[extname(path)] ?? 'application/octet-stream');
      response.end(readFileSync(path));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((ready, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', ready); });
  const origin = `http://127.0.0.1:${server.address().port}`;
  let browser;
  let context;
  let page;
  let complete = false;
  const problems = [];
  const checkpoints = [];
  const artifactRoot = resolve(repository, 'output/playwright'); mkdirSync(artifactRoot, { recursive: true });
  const artifacts = mkdtempSync(resolve(artifactRoot, 'vue3-t5-'));
  try {
    browser = await chromium.launch();
    context = await browser.newContext();
    await context.tracing.start({ screenshots: true, snapshots: true });
    page = await context.newPage();
    page.on('console', message => { if (['warning', 'error'].includes(message.type())) problems.push(`console ${message.type()}: ${message.text()}`); });
    page.on('pageerror', error => problems.push(`page error: ${error.message}`));
    page.on('request', request => { if (new URL(request.url()).origin !== origin) problems.push(`external request: ${request.url()}`); });
    page.on('response', response => { if (response.status() >= 400) problems.push(`http ${response.status()}: ${response.url()}`); });
    page.on('requestfailed', request => problems.push(`failed request: ${request.url()}`));
    await page.goto(origin);
    const first = page.getByTestId('vue-first');
    const second = page.getByTestId('vue-second');
    await expect(first.locator('tbody > tr')).toHaveCount(3);
    await expect(second.locator('tbody > tr')).toHaveCount(3);
    assert(await page.evaluate(() => [...document.styleSheets].some(sheet => sheet.cssRules.length > 0)), 'Production CSS must load');
    const grouped = page.getByTestId('packed-groups');
    await expect(grouped.locator('thead tr')).toHaveCount(2);
    await expect(grouped.locator('th[data-comins-group-id="pair"]')).toHaveAttribute('colspan', '2');
    await expect(grouped.locator('th[data-comins-column-id="id"]')).toHaveAttribute('rowspan', '2');
    await grouped.getByRole('button', { name: 'Group action', exact: true }).click();
    await expect(page.getByTestId('packed-group-actions')).toHaveText('1');
    await page.getByTestId('packed-group-toggle').click(); await expect(grouped.locator('tbody td')).toHaveCount(2);
    await page.getByTestId('packed-group-toggle').click(); await expect(grouped.locator('tbody td')).toHaveCount(4);
    await expect(grouped.locator('th[data-comins-group-id="pair"]')).toHaveAttribute('data-comins-pinned', 'left');
    await expect(grouped.locator('th[data-comins-column-id="id"]')).toHaveAttribute('data-comins-pinned', 'right');
    await expect.poll(async () => grouped.evaluate(root => {
      const name = root.querySelector('th[data-comins-column-id="name"]');
      const score = root.querySelector('th[data-comins-column-id="score"]');
      return Math.abs(Number.parseFloat(score.style.left) - name.getBoundingClientRect().width);
    })).toBeLessThan(1);

    await grouped.locator('tbody td[data-comins-column-id="name"]').click();
    await grouped.locator('tbody td[data-comins-column-id="score"]').click({ modifiers: ['Shift'] });
    await expect(grouped.locator('td[data-range-selected="true"]')).toHaveCount(2);
    await page.getByTestId('packed-selection-read').click();
    await expect.poll(async () => JSON.parse(await page.getByTestId('packed-selected-cells').textContent())).toEqual([
      { rowId: 1, columnId: 'name', value: 'Alpha' }, { rowId: 1, columnId: 'score', value: 3 },
    ]);
    await grouped.locator('tbody td[data-comins-column-id="score"]').click();
    await grouped.locator('tbody td[data-comins-column-id="score"]').evaluate(node => { const transfer = new DataTransfer(); transfer.setData('text/plain', '42'); node.dispatchEvent(new ClipboardEvent('paste', { bubbles: true, cancelable: true, clipboardData: transfer })); });
    await expect(grouped.locator('tbody td[data-comins-column-id="score"]')).toHaveText('42');
    const packedCopy = await grouped.locator('tbody td[data-comins-column-id="score"]').evaluate(node => { const transfer = new DataTransfer(); node.dispatchEvent(new ClipboardEvent('copy', { bubbles: true, cancelable: true, clipboardData: transfer })); return transfer.getData('text/plain'); });
    assert(packedCopy.includes('42'), 'Packed Vue native copy must include parsed numeric paste result');
    await grouped.locator('tbody td[data-comins-column-id="score"]').click({ button: 'right' });
    await expect.poll(async () => JSON.parse(await page.getByTestId('packed-context-payload').textContent())).toEqual({ id: 1, dataIndex: 0, index: 0, column: 'score', value: 42 });
    await grouped.locator('tbody td[data-comins-column-id="score"]').press('Shift+F10');
    await expect(page.getByTestId('packed-context-payload')).toContainText('"column":"score"');
    checkpoints.push('packed Vue context event and keyboard request preserve raw typed payloads');
    checkpoints.push('packed Vue native copy/paste and application change-data parser flow');
    checkpoints.push('packed Vue cell and range selection with raw values and typed IDs');
    checkpoints.push('packed grouped header spans, Vue label ownership and Core group visibility restoration');
    const components = page.getByTestId('packed-components');
    await components.getByRole('button', { name: 'Packed header action', exact: true }).click();
    await expect(page.getByTestId('packed-component-actions')).toHaveText('1');
    await page.getByTestId('packed-components-select').click();
    const builtInInput = components.getByRole('textbox', { name: 'Packed name' });
    await builtInInput.fill('Packed edit');
    await expect(page.getByTestId('packed-component-data')).toContainText('Alpha');
    await builtInInput.press('Enter');
    await components.getByRole('checkbox', { name: 'Packed enabled' }).first().check();
    await expect.poll(async () => JSON.parse(await page.getByTestId('packed-component-data').textContent())).toEqual([
      { id: 1, name: 'Packed edit', enabled: true, score: 30 },
      { id: '1', name: 'Beta', enabled: true, score: 70 },
    ]);
    await expect(components.getByRole('progressbar').first()).toHaveAttribute('aria-valuenow', '30');
    const menuTrigger = components.getByRole('button', { name: 'Packed menu', exact: true });
    await menuTrigger.click(); await expect(menuTrigger).toHaveAttribute('aria-expanded', 'false');
    await page.getByTestId('packed-menu-allow').check(); await menuTrigger.click();
    const headerMenu = components.getByRole('menu', { name: 'Header menu', exact: true });
    await expect(headerMenu).toBeVisible(); await expect(headerMenu.getByRole('menuitem', { name: 'Disabled', exact: true })).toBeDisabled();
    await headerMenu.getByRole('menuitem', { name: 'Numeric action', exact: true }).click();
    await expect(headerMenu).toHaveCount(0); await expect(menuTrigger).toBeFocused();
    await expect(page.getByTestId('packed-menu-result')).toHaveText('{"value":7,"type":"number"}');
    await menuTrigger.press('ArrowDown'); await expect(headerMenu).toBeVisible();
    await expect(headerMenu.getByRole('menuitem', { name: 'Numeric action', exact: true })).toBeFocused();
    await page.keyboard.press('Escape'); await expect(headerMenu).toHaveCount(0); await expect(menuTrigger).toBeFocused();
    checkpoints.push('packed Header-only menu veto, native keyboard/focus, disabled item and primitive typed selection');
    checkpoints.push('packed built-in Header action, Enter commit, typed row IDs, checkbox and progress with application-owned updates');
    const batch=page.getByTestId('packed-batch');
    await expect(batch.locator('tbody tr[data-comins-row-data-index]')).toHaveCount(1);
    await page.getByTestId('packed-page-next').click();await expect(batch.locator('tbody')).toContainText('Beta');
    await batch.getByRole('button',{name:'Toggle row detail',exact:true}).click();await expect(batch.locator('.comins-table__row-detail')).toContainText('Detail Beta');
    await page.getByTestId('packed-mode-tree').click();await expect(batch.locator('tr[data-comins-row-data-index]')).toHaveCount(1);
    await page.getByTestId('packed-tree-expand').click();await expect(batch.locator('tr[data-comins-row-data-index]')).toHaveCount(3);
    await page.getByTestId('packed-mode-group').click();await expect(batch.locator('.comins-table__group-row')).toHaveCount(2);
    await expect(page.getByTestId('packed-viewport').locator('tbody')).toContainText('Row 0');
    checkpoints.push('packed pagination, Summary, controlled details, Tree/Group and sparse million-row Viewport requests');
    const sorter = first.getByRole('button', { name: 'Sort Score', exact: true });
    await expect(sorter).toBeVisible();
    assert.equal(await sorter.evaluate(node => getComputedStyle(node).opacity), '1', 'Sort control must be visible before hover');
    await sorter.focus(); await sorter.press('Enter');
    const glyph = sorter.locator('svg');
    const rotation = () => glyph.evaluate(node => {
      const matrix = new DOMMatrixReadOnly(getComputedStyle(node).transform);
      return [matrix.a, matrix.b, matrix.c, matrix.d].map(Math.round);
    });
    await expect(glyph).toHaveAttribute('data-comins-icon', 'sortAscending');
    await expect.poll(rotation).toEqual([0, -1, 1, 0]);
    await expect(first.locator('tbody > tr').first()).toHaveAttribute('data-comins-row-data-index', '1');
    await expect(second.locator('tbody > tr').first()).toHaveAttribute('data-comins-row-data-index', '0');
    const score = first.locator('tbody > tr').first().locator('td[data-comins-column-id="score"]');
    await score.click();
    await expect(page.getByTestId('first-selection')).toHaveText('["1"]');
    await expect(page.getByTestId('second-selection')).toHaveText('[]');
    await expect(page.getByTestId('cell-coordinates')).toHaveText('string:1:0:1:score');
    const gamma = first.locator('tbody > tr').nth(1).locator('td[data-comins-column-id="score"]');
    await gamma.focus(); await gamma.press('Enter');
    await expect(page.getByTestId('first-selection')).toHaveText('["c"]');
    checkpoints.push('initial-visible-keyboard-sort; isolated-sort-selection; visible/data coordinates; keyboard-row-selection');
    const editor = first.getByTestId('editor-number-1').locator('input');
    await editor.fill('retained draft'); await editor.focus();
    const input = await editor.elementHandle();
    await input.evaluate(node => node.setSelectionRange(2, 6));
    const preservedInput = async label => {
      await expect(editor).toHaveValue('retained draft');
      assert.deepEqual(await input.evaluate(node => ({ connected: node.isConnected, focused: document.activeElement === node, start: node.selectionStart, end: node.selectionEnd })),
        { connected: true, focused: true, start: 2, end: 6 }, `${label}: surviving input/focus/caret lost`);
    };
    // A real sort changes the focused row from last to first; column-definition
    // reversal below intentionally does not claim a column-reordering API.
    await sorter.evaluate(node => node.click());
    await expect(first.locator('tbody > tr').first()).toHaveAttribute('data-comins-row-data-index', '0');
    await expect(glyph).toHaveAttribute('data-comins-icon', 'sortDescending');
    await expect.poll(rotation).toEqual([0, 1, -1, 0]);
    await preservedInput('actual sort row movement');
    checkpoints.push('computed SVG rotation asc -90deg/desc +90deg; actual sorted row move preserves same input/draft/focus/caret');
    // Trigger external controls without changing focus, so DOM/state preservation is observable.
    const control = async id => { await page.getByTestId(id).evaluate(node => node.click()); };
    for (const id of ['replace-data', 'replace-format', 'change-format-state', 'change-slot', 'reorder-columns']) {
      await control(id);
      await preservedInput(id);
    }
    await expect(first.getByTestId('editor-number-1').locator('.consumer-editor__label')).toHaveText('format-reactive:Updated Alpha');
    await expect(first.locator('[data-slot-row="number:1"]')).toContainText('slot-b');
    await control('check-ref'); await expect(page.getByTestId('ref-identity')).toHaveText('true');
    checkpoints.push('external data/callback/reactive format/slot updates; input draft/focus; stable public ref/methods');
    await control('apply-layout');
    await expect(first.locator('th')).toHaveCount(1);
    await expect(first.locator('th')).toHaveAttribute('data-comins-column-id', 'name');
    assert.equal(await first.locator('th').evaluate(node => node.style.width), '280px');
    await expect(second.locator('th')).toHaveCount(2);
    await preservedInput('imperative column layout');
    await control('restore-layout');
    await expect(first.locator('th')).toHaveCount(2);
    await preservedInput('restored column layout');
    await control('check-ref'); await expect(page.getByTestId('ref-identity')).toHaveText('true');
    checkpoints.push('packed Vue layout API restores Core width/order/visibility, isolates instances, preserves editor and nineteen method identities');
    await control('toggle-loading'); await expect(first.getByRole('status')).toContainText('Loading rows');
    await control('toggle-loading'); await expect(first.getByRole('status')).toHaveCount(0);
    await control('empty-data'); await expect(first.getByTestId('data-table-empty-state')).toHaveText('Nothing to display');
    await expect(second.getByTestId('data-table-empty-state')).toHaveText('No rows');
    await control('restore-data'); await expect(first.locator('tbody > tr')).toHaveCount(3);
    await control('toggle-first'); await expect(first).toHaveCount(0); await expect(second).toBeVisible();
    await control('toggle-first'); await expect(first.locator('tbody > tr')).toHaveCount(3);
    await expect(first.locator('tbody > tr').first()).toHaveAttribute('data-comins-row-data-index', '0');
    checkpoints.push('loading/empty defaults and custom slots; first-table unmount/remount; second-table survives');
    await control('enable-virtual');
    const virtual = page.getByTestId('packed-virtual');
    const virtualRows = virtual.locator('tbody tr[data-comins-row-data-index]');
    const viewport = virtual.locator('.comins-table__body-viewport');
    await expect(virtualRows.first()).toHaveAttribute('data-comins-row-data-index', '0');
    assert(await virtualRows.count() < 35, '100000-row DOM must be bounded');
    await viewport.evaluate(node => { node.scrollTop = node.scrollHeight; });
    await expect(virtual.locator('[data-comins-row-data-index="99999"]')).toBeAttached();
    await expect(virtual.locator('th[data-comins-column-id="id"]')).toHaveAttribute('data-comins-pinned', 'left');
    assert(await viewport.evaluate(node => node.scrollHeight) <= 1_500_001, 'Physical height must be bounded');
    await control('auto-virtual');
    await expect(virtualRows.first()).toHaveAttribute('data-comins-row-auto-height', 'true');
    await expect.poll(() => virtualRows.evaluateAll(nodes => Math.max(...nodes.map(node => node.getBoundingClientRect().height)))).toBeGreaterThan(36);
    await control('enable-virtual'); await expect(virtual).toHaveCount(0);
    checkpoints.push('packed 100000-row scaled virtualization; bounded DOM; auto height; unmount');
    await page.screenshot({ path: resolve(artifacts, 'production-consumer.png'), fullPage: true });
    assert.deepEqual(problems, [], 'Browser console/page/network problems');
    complete = true;
    return { checkpoints, problems, pass: true };
  } finally {
    if (page && !complete) { try { await page.screenshot({ path: resolve(artifacts, 'failure.png'), fullPage: true }); } catch { /* A crashed page may not be capturable. */ } }
    if (context) { try { await context.tracing.stop({ path: resolve(artifacts, 'trace.zip') }); } catch { /* Preserve the primary browser failure. */ } }
    writeFileSync(resolve(evidence, 'browser.json'), JSON.stringify({ pass: complete, checkpoints, problems, artifacts: relative(repository, artifacts) }, null, 2));
    if (browser) await browser.close();
    await new Promise(ready => server.close(ready));
  }
}

export async function verifyVueConsumers(artifact) {
  artifact = resolve(artifact);
  assert(artifact.endsWith('.tgz'), 'Trusted .tgz required');
  const digest = () => createHash('sha256').update(readFileSync(artifact)).digest('hex');
  const sha256 = digest();
  const temporary = mkdtempSync(resolve(tmpdir(), 'comins-vue-consumers-'));
  const evidence = resolve(repository, '.local/vue3-evidence/t5-vue');
  mkdirSync(evidence, { recursive: true });
  const results = [];
  const tools = Object.fromEntries(['typescript', 'typescript-vue', 'vue-tsc', '@vitejs/plugin-vue', 'vite', '@playwright/test'].map(name => [name, JSON.parse(readFileSync(resolve(repository, 'node_modules', name, 'package.json'), 'utf8')).version]));
  for (const [name, version] of Object.entries({ typescript: '7.0.2', 'typescript-vue': '6.0.3-bridge.18.tsgo.7.0.2', 'vue-tsc': '3.3.13', '@vitejs/plugin-vue': '6.0.10', vite: '8.3.2' })) assert.equal(tools[name], version, 'Consumer tool version drift');
  const env = { ...process.env, npm_config_cache: resolve(temporary, 'cache'), npm_config_logs_dir: resolve(temporary, 'logs'), COMINS_VUE_TOOL_ROOT: repository };
  delete env.NODE_PATH; delete env.NODE_OPTIONS;
  const sanitize = output => String(output).replaceAll(repository, '<repository>').replaceAll(temporary, '<consumer>');
  let failure;
  try {
    for (const version of vueVersions) {
      const consumer = resolve(temporary, `vue-${version}`);
      const output = resolve(evidence, version); mkdirSync(output, { recursive: true }); mkdirSync(consumer);
      const checks = [];
      function run(label, executable, args, diagnostic) {
        const result = spawnSync(executable, args, { cwd: consumer, env, encoding: 'utf8', timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
        const log = sanitize(`${result.stdout ?? ''}${result.stderr ?? ''}`);
        writeFileSync(resolve(output, `${label}.log`), log);
        const pass = !result.error && !result.signal && (diagnostic ? result.status > 0 && diagnostic.test(log) : result.status === 0);
        checks.push({ label, exitCode: result.status, pass }); assert(pass, `${label} failed`);
      }
      writeFileSync(resolve(consumer, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
      run('normal-install', 'npm', ['install', '--ignore-scripts', '--no-audit', '--no-fund', artifact, `vue@${version}`]);
      const packages = Object.entries(JSON.parse(readFileSync(resolve(consumer, 'package-lock.json'), 'utf8')).packages)
        .filter(([path]) => path.startsWith('node_modules/')).map(([path, entry]) => ({ path, version: entry.version }));
      const require = createRequire(resolve(consumer, 'package.json'));
      assertVueInstallation(packages, require);
      assert.equal(JSON.parse(readFileSync(require.resolve('vue/package.json'), 'utf8')).version, version);
      assert.equal(JSON.parse(readFileSync(require.resolve('@vue/compiler-sfc/package.json'), 'utf8')).version, version);
      writeFileSync(resolve(output, 'initial-install.json'), JSON.stringify({ artifact: basename(artifact), sha256, version, compilerSfc: version, packages }, null, 2));
      cpSync(resolve(repository, 'test/fixtures/vue-public-consumer'), consumer, { recursive: true });
      const installed = resolve(consumer, 'node_modules/comins-table');
      for (const [mode, entry] of [['runtime', 'dist/vue.js'], ['declaration', 'dist/vue.d.ts']]) assert(inspectVueGraph({ root: installed, entries: [entry], mode }).ok, `Packed Vue ${mode} graph`);
      const config = JSON.parse(readFileSync(resolve(consumer, 'tsconfig.json'), 'utf8'));
      const manifest = JSON.parse(readFileSync(resolve(repository, 'docs/feature-manifest.json'), 'utf8'));
      const publicEntries = Object.entries(manifest.publicApi.entrypoints);
      for (const [, entry] of publicEntries) assert(['react', 'vue', 'neutral'].includes(entry.framework), 'Public entry framework classification required');
      writeFileSync(resolve(consumer, 'inventory.ts'), publicEntries.filter(([, entry]) => ['vue', 'neutral'].includes(entry.framework))
        .map(([specifier, entry], index) => `import type { ${entry.exports.map(name => `${name} as entry${index}_${name}`).join(', ')} } from ${JSON.stringify(specifier)};`).join('\n'));
      config.include.push('inventory.ts');
      for (const language of ['user', 'ko']) {
        const guide = readFileSync(resolve(repository, `docs/${language}/28-vue-preview.md`), 'utf8');
        const [example] = extractVueExamples(guide);
        const name = `guide-${language}.vue`; writeFileSync(resolve(consumer, name), example); config.include.push(name);
      }
      config.include = [...new Set([...config.include, 'RenderFixture.vue', 'TreeFixture.vue', 'LoadingFixture.vue', 'CellClassFixture.vue', 'NestedFieldFixture.vue', 'ModeFixture.vue', 'DetailFixture.vue', 'NativePropsFixture.vue', 'ComponentNativeFixture.vue', 'FilterPopupFixture.vue', 'TransferPayloadFixture.vue', 'GroupGenericsFixture.vue'])];
      writeFileSync(resolve(consumer, 'tsconfig.json'), JSON.stringify(config));
      const checker = resolve(repository, 'scripts/vue-typecheck.cjs');
      run('strict-types', process.execPath, [checker, '-p', 'tsconfig.json']);
      const vite = resolve(repository, 'node_modules/vite/bin/vite.js');
      run('production-build', process.execPath, [vite, 'build', '--config', 'vite.config.mjs']);
      const modules = JSON.parse(readFileSync(resolve(consumer, 'dist/bundle-modules.json'), 'utf8'));
      assertVueBundle(modules);
      assert(readdirSync(resolve(consumer, 'dist/assets')).some(name => name.endsWith('.css')), 'Production stylesheet required');
      writeFileSync(resolve(output, 'bundle-modules.json'), JSON.stringify(modules, null, 2));
      await browserProof(consumer, output);
      function missing(path, label, executable, args, diagnostic) {
        const held = `${path}.negative-control`; renameSync(path, held);
        try { run(label, executable, args, diagnostic); } finally { renameSync(held, path); }
      }
      missing(resolve(installed, 'dist/vue.d.ts'), 'negative-missing-declaration', process.execPath, [checker, '-p', 'tsconfig.json'], /comins-table\/vue/u);
      missing(resolve(installed, 'styles.css'), 'negative-missing-css', process.execPath, [vite, 'build', '--config', 'vite.config.mjs'], /styles\.css/u);
      const vueDeclaration = resolve(installed, 'dist/vue.d.ts');
      const original = readFileSync(vueDeclaration, 'utf8');
      const leak = resolve(installed, 'dist/consumer-react-leak.d.ts');
      writeFileSync(leak, "export type LeakedReactNode = import('react').ReactNode;\n");
      writeFileSync(vueDeclaration, `${original}\nexport type { LeakedReactNode } from './consumer-react-leak';\n`);
      try {
        const graph = inspectVueGraph({ root: installed, entries: ['dist/vue.d.ts'], mode: 'declaration' });
        assert(!graph.ok && graph.violations.some(value => value.includes('react')), 'Indirect React type reference must fail closure');
        run('negative-transitive-react-type', process.execPath, [checker, '-p', 'tsconfig.json'], /consumer-react-leak\.d\.ts[\s\S]*react/u);
      } finally { writeFileSync(vueDeclaration, original); }
      // A non-exported leftover control is ignored by the declaration closure; remove only the file authored above.
      const { unlinkSync } = await import('node:fs'); unlinkSync(leak);
      for (const [file, diagnostic] of [
        ['BadField.vue', /BadField\.vue.*error TS2339[\s\S]*missing/u],
        ['BadColumn.vue', /BadColumn\.vue.*error TS2322[\s\S]*missing/u],
        ['BadTreeItem.vue', /BadTreeItem\.vue.*error TS2339[\s\S]*missing/u],
        ['BadTreeSlot.vue', /BadTreeSlot\.vue.*error TS(?:2339|2353)[\s\S]*tree-footer/u],
        ['BadTreeProp.vue', /BadTreeProp\.vue.*error TS2353[\s\S]*(?:treeSlots|tree-slots)/u],
        ['BadLoadingHeader.vue', /BadLoadingHeader\.vue.*error TS2322[\s\S]*boolean/u],
        ['BadSkeletonCount.vue', /BadSkeletonCount\.vue.*error TS2322[\s\S]*number/u],
        ['BadCellClassValue.vue', /BadCellClassValue\.vue.*error TS2339[\s\S]*toUpperCase/u],
        ['BadCellClassRow.vue', /BadCellClassRow\.vue.*error TS2339[\s\S]*missing/u],
        ['BadNestedField.vue', /BadNestedField\.vue.*error TS2322[\s\S]*profile\.missing/u],
        ['BadNestedValue.vue', /BadNestedValue\.vue.*error TS2339[\s\S]*toUpperCase/u],
        ['BadModeTreeAppend.vue', /BadModeTreeAppend\.vue.*error TS(?:2322|2345|2353)/u],
        ['BadModeGroupedAppend.vue', /BadModeGroupedAppend\.vue.*error TS(?:2322|2345|2353)/u],
        ['BadModeFilteredDrag.vue', /BadModeFilteredDrag\.vue.*error TS(?:2322|2345|2353)/u],
        ['BadModeTransferAppend.vue', /BadModeTransferAppend\.vue.*error TS(?:2322|2345|2353)/u],
        ['BadModeViewportPagination.vue', /BadModeViewportPagination\.vue.*error TS(?:2322|2345|2353)/u],
        ['BadModeTreeDetail.vue', /BadModeTreeDetail\.vue.*error TS(?:2322|2345|2353)/u],
        ['BadDetailEstimate.vue', /BadDetailEstimate\.vue.*error TS2322[\s\S]*number/u],
        ['BadDetailTreeEstimate.vue', /BadDetailTreeEstimate\.vue.*error TS(?:2322|2345)/u],
        ['BadDetailViewportEstimate.vue', /BadDetailViewportEstimate\.vue.*error TS(?:2322|2345)/u],
        ['BadDetailRowValue.vue', /BadDetailRowValue\.vue.*error TS2339[\s\S]*missing/u],
        ['BadCellPropsValue.vue', /BadCellPropsValue\.vue.*error TS2339[\s\S]*toUpperCase/u],
        ['BadCellPropsGuard.vue', /BadCellPropsGuard\.vue.*error TS2322[\s\S]*disabled/u],
        ['BadCellStyleValue.vue', /BadCellStyleValue\.vue.*error TS(?:2339|2551): Property 'toFixed' does not exist on type 'string'/u],
        ['BadHeaderNativeOverwrite.vue', /BadHeaderNativeOverwrite\.vue.*error TS(?:2322|2353)[\s\S]*innerHTML/u],
        ['BadHeaderNativeEvent.vue', /BadHeaderNativeEvent\.vue.*error TS2322[\s\S]*(?:onClick|string)/u],
        ['BadHeaderNativeStyle.vue', /BadHeaderNativeStyle\.vue.*error TS(?:2322|2559)/u],
        ['BadComponentNativeControl.vue', /BadComponentNativeControl\.vue.*error TS(?:2322|2353)[\s\S]*checked/u],
        ['BadComponentNativeEvent.vue', /BadComponentNativeEvent\.vue.*error TS2322[\s\S]*(?:onFocus|string)/u],
        ['BadComponentNativeOverwrite.vue', /BadComponentNativeOverwrite\.vue.*error TS(?:2322|2353)[\s\S]*innerHTML/u],
        ['BadComponentNativeValue.vue', /BadComponentNativeValue\.vue.*error TS(?:2339|2551): Property 'toFixed' does not exist on type 'string'/u],
        ['BadFilterPopupId.vue', /BadFilterPopupId\.vue.*error TS2322[\s\S]*number/u],
        ['BadFilterPopupCallback.vue', /BadFilterPopupCallback\.vue.*error TS2322[\s\S]*number/u],
        ['BadTransferPayloadKind.vue', /BadTransferPayloadKind\.vue.*error TS2322[\s\S]*row[\s\S]*group/u],
        ['BadTransferPayloadRow.vue', /BadTransferPayloadRow\.vue.*error TS2339[\s\S]*missing/u],
      ['BadGroupProperty.vue', /BadGroupProperty\.vue.*error TS2339[\s\S]*missing/u],
      ['BadGroupNarrowCallback.vue', /BadGroupNarrowCallback\.vue.*error TS2322[\s\S]*secret/u],
      ['BadGroupRows.vue', /BadGroupRows\.vue.*error TS2322: Type 'Row\[\]' is not assignable to type 'readonly Group\[\]'\./u],
      ['BadGroupMembership.vue', /BadGroupMembership\.vue.*error TS2322:\s*Type '\(group:\s*Group\)\s*=>\s*string' is not assignable to type '\(row:\s*Row,\s*index:\s*number\)\s*=>\s*CominsRowId'\./u],
      ['BadGroupCoordinator.vue', /BadGroupCoordinator\.vue.*error TS2322[\s\S]*(?:OtherGroup|unrelated|groupTitle|budget)/u],
      ]) {
        const name = `tsconfig.${file}.json`; writeFileSync(resolve(consumer, name), JSON.stringify({ extends: './tsconfig.json', include: [file] }));
        run(`negative-${file}`, process.execPath, [checker, '-p', name], diagnostic);
      }
      run('restored-strict-types', process.execPath, [checker, '-p', 'tsconfig.json']);
      assert.equal(digest(), sha256, 'Artifact changed between consumers');
      results.push({ version, sha256, pass: true, checks });
      console.log(`PASS Vue ${version}: normal install, packed strict SFC, production JS/CSS, browser, negative controls`);
    }
  } catch (error) { failure = sanitize(error.message); throw error; }
  finally { writeFileSync(resolve(evidence, 'results.json'), JSON.stringify({ artifact: basename(artifact), sha256, pass: !failure, failure, node: process.version, tools, results }, null, 2)); }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await verifyVueConsumers(process.argv[2] ?? ''); }
  catch { process.stderr.write('vue-package-consumer-check: failed; see .local/vue3-evidence/t5-vue/\n'); process.exitCode = 1; }
}
