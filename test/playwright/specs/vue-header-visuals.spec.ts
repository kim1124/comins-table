import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
function diagnostics(page: Page) {
  const messages: string[] = [];
  page.on('pageerror', error => messages.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) messages.push(message.text()); });
  page.on('request', request => {
    const url = new URL(request.url());
    if (['http:', 'https:'].includes(url.protocol) && !['127.0.0.1', 'localhost'].includes(url.hostname)) messages.push(`External request: ${url.origin}`);
  });
  return messages;
}
const leaf = (table: Locator, id: string) => table.locator(`th[data-comins-column-id="${id}"]`);
const group = (table: Locator, id: string) => table.locator(`th[data-comins-group-id="${id}"]`);
const order = (table: Locator) => table.locator('tbody tr[data-comins-row-data-index]').first().locator('td[data-comins-column-id]')
  .evaluateAll(nodes => nodes.map(node => (node as HTMLElement).dataset.cominsColumnId));
async function settled(table: Locator) { await expect(table.locator('[data-column-move-animating]')).toHaveCount(0); }
async function point(locator: Locator) {
  await locator.scrollIntoViewIfNeeded();
  const box = await locator.boundingBox(); expect(box).not.toBeNull();
  return { x: box!.x + box!.width / 2, y: box!.y + box!.height / 2 };
}
async function begin(page: Page, source: Locator, pixels = 6) {
  const start = await point(source);
  await page.mouse.move(start.x, start.y); await page.mouse.down();
  await page.mouse.move(start.x + pixels, start.y);
  return start;
}
async function moveTo(page: Page, target: Locator) {
  const end = await point(target); await page.mouse.move(end.x, end.y); return end;
}
async function clean(table: Locator) {
  await expect(table.locator('[data-column-placeholder], [data-column-drop-target], [data-testid="column-move-ghost"]')).toHaveCount(0);
}
async function choose(page: Page, id: string, value: string) {
  await page.getByTestId(`${id}-trigger`).click(); await page.getByTestId(`${id}-option-${value}`).click();
  await page.keyboard.press('Escape'); await expect(page.getByTestId(`${id}-content`)).toHaveCount(0);
}
async function observeAnimation(table: Locator) {
  // Observe the real transient DOM/CSS contract, not a timing-sensitive screenshot
  // after the 220ms lifecycle has already completed.
  await table.evaluate(root => {
    root.setAttribute('data-test-animation-evidence', '[]');
    const evidence: Array<{ tag: string; state: string; translate: string; transition: string }> = [];
    const observer = new MutationObserver(records => {
      for (const record of records) {
        const element = record.target as HTMLElement, state = element.dataset.columnMoveAnimating;
        if (!state) continue;
        const style = getComputedStyle(element);
        evidence.push({ tag: element.tagName, state, translate: style.translate, transition: style.transitionDuration });
      }
      root.setAttribute('data-test-animation-evidence', JSON.stringify(evidence));
    });
    observer.observe(root, { subtree: true, attributes: true, attributeFilter: ['data-column-move-animating'] });
    root.addEventListener('stop-header-animation-probe', () => observer.disconnect(), { once: true });
  });
}

test('Vue Header exposes the four real React cards and real visibility/layout persistence controls', async ({ page }, testInfo) => {
  const errors = diagnostics(page);
  await page.goto('/examples/header');
  const inventory = await page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })));
  await page.goto('/vue/examples/header');
  await expect.poll(() => page.getByTestId('feature-sample-card').evaluateAll(nodes => nodes.map(node => ({ id: node.getAttribute('data-feature-option'), title: node.querySelector('h2')?.textContent })))).toEqual(inventory);
  await expect(page.getByRole('button', { name: 'Select first row', exact: true })).toHaveCount(0);
  const visibility = page.getByTestId('header-example-visibility'), visibleTable = page.getByTestId('header-visibility-viewport');
  await visibility.getByRole('button', { name: 'Show Header', exact: true }).click(); await expect(visibleTable.locator('thead')).toHaveCount(0);
  await expect(visibleTable.locator('tbody tr').first().locator('td')).toHaveCount(5);
  await visibility.getByRole('button', { name: 'Show Header', exact: true }).click(); await expect(visibleTable.locator('thead')).toBeVisible();
  await choose(page, 'header-visibility-column-select', 'age'); await expect(leaf(visibleTable, 'age')).toHaveCount(0);
  await expect.poll(() => order(visibleTable)).toEqual(['name', 'active', 'locked', 'role']);

  const card = page.getByTestId('header-example-layout'), table = page.getByTestId('header-layout-viewport');
  const restore = card.getByRole('button', { name: 'Restore', exact: true }); await expect(restore).toBeEnabled();
  await begin(page, leaf(table, 'name')); await moveTo(page, leaf(table, 'role')); await page.mouse.up();
  await expect.poll(() => order(table)).toEqual(['age', 'active', 'locked', 'role', 'name']); await settled(table);
  const resize = table.getByTestId('resize-age'), start = await point(resize);
  const before = await leaf(table, 'age').evaluate(node => node.getBoundingClientRect().width);
  await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(start.x + 60, start.y); await page.mouse.up();
  await expect.poll(() => leaf(table, 'age').evaluate(node => node.getBoundingClientRect().width)).toBeGreaterThan(before + 50);
  await choose(page, 'header-layout-column-select', 'active');
  await card.getByRole('button', { name: 'Save', exact: true }).click(); await expect(restore).toBeEnabled();
  const snapshot = JSON.parse((await page.getByTestId('saved-layout-json').textContent())!);
  expect(snapshot.columnIds).toEqual(['name', 'age', 'locked', 'role']); expect(snapshot.layout.columns.age.width).toBeGreaterThan(before + 50);
  await choose(page, 'header-layout-column-select', 'name'); await expect(leaf(table, 'name')).toHaveCount(0);
  await restore.click(); await expect(leaf(table, 'name')).toHaveCount(1);
  await expect.poll(() => order(table)).toEqual(['age', 'locked', 'role', 'name']);
  await expect.poll(() => leaf(table, 'age').evaluate(node => node.style.width)).toBe(`${snapshot.layout.columns.age.width}px`);
  await card.getByRole('button', { name: 'Reset', exact: true }).click();
  await expect.poll(() => order(table)).toEqual(['name', 'age', 'active', 'locked', 'role']); await expect(restore).toBeEnabled();
  await page.getByRole('button', { name: '한', exact: true }).click();
  await expect(page.locator('[data-feature-option="header-basic"] h2')).toHaveText('Header 기본 기능');
  await page.screenshot({ path: testInfo.outputPath('vue-header-four-cards.png'), fullPage: true }); expect(errors).toEqual([]);
});

test('Vue Header real th and nested sort controls preserve keyboard single-sort and Shift multi-sort priority', async ({ page }) => {
  const errors = diagnostics(page); await page.goto('/vue/examples/header');
  const table = page.getByTestId('vue-playground-table'), age = leaf(table, 'age'), role = leaf(table, 'role');
  const indicator = age.getByRole('button', { name: 'Sort age', exact: true });
  await expect(indicator).toBeVisible(); await expect(indicator).toHaveCSS('opacity', '1');
  await age.focus(); await page.keyboard.press('Enter'); await expect(age).toHaveAttribute('aria-sort', 'ascending');
  await expect(indicator.locator('svg')).toHaveCSS('transform', 'matrix(0, -1, 1, 0, 0, 0)');
  await page.keyboard.press('Space'); await expect(age).toHaveAttribute('aria-sort', 'descending');
  await expect(indicator.locator('svg')).toHaveCSS('transform', 'matrix(0, 1, -1, 0, 0, 0)');
  await indicator.focus(); await page.keyboard.press('Enter'); await expect(age).toHaveAttribute('aria-sort', 'none');
  await expect(role).toHaveAttribute('data-sortable', 'false'); await expect(role.getByRole('button', { name: 'Sort role' })).toHaveCount(0);
  const multi = page.getByTestId('header-multi-sort-viewport'), model = page.getByTestId('multi-sort-model-json');
  await leaf(multi, 'role').click(); await leaf(multi, 'age').click({ modifiers: ['Shift'] });
  await leaf(multi, 'name').focus(); await page.keyboard.press('Shift+Enter');
  await expect.poll(() => model.textContent().then(value => JSON.parse(value!))).toEqual([
    { columnId: 'role', direction: 'asc' }, { columnId: 'age', direction: 'asc' }, { columnId: 'name', direction: 'asc' },
  ]);
  for (const [id, priority] of [['role', '1'], ['age', '2'], ['name', '3']]) {
    await expect(leaf(multi, id!).locator('.comins-sort-priority')).toHaveText(priority!);
  }
  await expect(multi.locator('tbody tr').first()).toContainText('Charlie');
  await page.keyboard.press('Shift+Space');
  await expect.poll(() => model.textContent().then(value => JSON.parse(value!)[2].direction)).toBe('desc');
  await expect(multi.locator('tbody tr').first()).toContainText('Delta');
  await page.getByTestId('header-example-multi-sort').getByRole('button', { name: 'Reset sort', exact: true }).click();
  await expect(model).toHaveText('No active sort'); await expect(multi.locator('tbody tr').first()).toContainText('Beta'); expect(errors).toEqual([]);
});

test('Vue Header shows immediate 6px ghost/placeholder/drop CSS and animates real keyed header and body moves', async ({ page }, testInfo) => {
  const errors = diagnostics(page); await page.goto('/vue/examples/header');
  const table = page.getByTestId('vue-playground-table'), age = leaf(table, 'age'), name = leaf(table, 'name');
  const sourceContent = await age.locator('.comins-table__header-content').elementHandle();
  const start = await begin(page, age, 5); await expect(table.getByTestId('column-move-ghost')).toHaveCount(0);
  await page.mouse.move(start.x + 6, start.y); await expect(age).toHaveAttribute('data-column-placeholder', 'true');
  await expect(age).toHaveCSS('cursor', 'grabbing'); await expect(age.locator('.comins-table__header-content')).toHaveAttribute('inert', '');
  await expect(age.locator('.comins-table__header-content')).toHaveCSS('opacity', '0');
  await expect(age.locator('.comins-column-placeholder-label')).toHaveText('age');
  const ghost = table.getByTestId('column-move-ghost'); await expect(ghost).toBeVisible();
  await expect(ghost).toHaveCSS('position', 'fixed'); await expect(ghost).toHaveCSS('pointer-events', 'none'); await expect(ghost).toHaveAttribute('aria-hidden', 'true');
  await expect(ghost.locator('svg')).toHaveAttribute('data-comins-icon', 'columnMove'); await expect(ghost.locator('svg')).toHaveCSS('width', '15px');
  await expect(ghost.locator('svg')).toHaveCSS('height', '15px'); await expect(ghost.locator('svg')).toHaveAttribute('focusable', 'false');
  await moveTo(page, name); await expect(name).toHaveAttribute('data-column-drop-valid', 'true');
  await expect(name.locator('.comins-column-drop-marker')).toHaveCSS('display', 'block'); await expect(name).toHaveCSS('outline-width', '2px');
  // Element screenshots scroll their subject into view. A viewport screenshot
  // must not change the header rects beneath the held physical pointer.
  await page.screenshot({ path: testInfo.outputPath('vue-header-active-move.png') });
  await moveTo(page, name); await expect(name).toHaveAttribute('data-column-drop-valid', 'true');
  await observeAnimation(table); await page.mouse.up();
  await expect.poll(() => order(table)).toEqual(['age', 'name', 'role']);
  await expect.poll(() => table.getAttribute('data-test-animation-evidence').then(value => {
    const samples: Array<{ tag: string; state: string; translate: string; transition: string }> = JSON.parse(value!);
    return ['TH', 'TD'].every(tag => samples.some(item => item.tag === tag && item.state === 'true' && item.transition === '0.18s')
      && samples.some(item => item.tag === tag && item.state === 'prepare' && Number.parseFloat(item.translate) !== 0 && Number.isFinite(Number.parseFloat(item.translate))));
  })).toBe(true);
  await settled(table); await clean(table);
  expect(await age.locator('.comins-table__header-content').evaluate((node, original) => node === original, sourceContent)).toBe(true);
  await table.dispatchEvent('stop-header-animation-probe');
  await expect(age).toHaveAttribute('aria-sort', 'none'); await age.click(); await expect(age).toHaveAttribute('aria-sort', 'ascending');
  expect(errors).toEqual([]);
});

test('Vue Header cancels Escape, pointercancel, blur, vertical intent, replacement and unmount without stale sort suppression', async ({ page }) => {
  const errors = diagnostics(page); await page.goto('/vue/examples/header');
  const table = page.getByTestId('vue-playground-table'), age = leaf(table, 'age');
  for (const termination of ['Escape', 'pointercancel', 'blur'] as const) {
    if (termination === 'Escape') {
      await begin(page, age); await expect(age).toHaveAttribute('data-column-placeholder', 'true');
      await page.keyboard.press('Escape'); await page.mouse.up();
    } else {
      // A synthetic pointercancel does not cancel Playwright's held physical
      // mouse. Do not manufacture a trusted click by releasing that mouse after
      // a synthetic cancellation. Match React's coherent native-event fixture.
      const start = await point(age);
      await age.dispatchEvent('pointerdown', { pointerId: 91, pointerType: 'mouse', button: 0, clientX: start.x, clientY: start.y });
      await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 91, pointerType: 'mouse', bubbles: true, clientX: x + 6, clientY: y })), start);
      await expect(age).toHaveAttribute('data-column-placeholder', 'true');
      await page.evaluate(type => window.dispatchEvent(type === 'blur' ? new Event(type) : new PointerEvent(type, { pointerId: 91, pointerType: 'mouse', bubbles: true })), termination);
    }
    await clean(table); await expect.poll(() => order(table)).toEqual(['name', 'age', 'role']);
    await expect(age).toHaveAttribute('aria-sort', 'none');
    await age.click(); await expect(age).toHaveAttribute('aria-sort', 'ascending');
    await age.click(); await age.click(); await expect(age).toHaveAttribute('aria-sort', 'none');
  }
  const start = await point(age); await page.mouse.move(start.x, start.y); await page.mouse.down();
  await page.mouse.move(start.x, start.y + 8); await page.mouse.up(); await clean(table); await expect(age).toHaveAttribute('aria-sort', 'none');
  await age.click(); await expect(age).toHaveAttribute('aria-sort', 'ascending');
  const visibility = page.getByTestId('header-visibility-viewport'); await begin(page, leaf(visibility, 'age'));
  // Replace props without ending the active pointer gesture as a real mouse
  // click on the option would. Exercise the actual control's change callback.
  await page.getByTestId('header-visibility-column-select-trigger').dispatchEvent('click');
  await page.getByTestId('header-visibility-column-select-option-age').locator('input').evaluate(node => node.click());
  await expect(leaf(visibility, 'age')).toHaveCount(0); await clean(visibility);
  await page.keyboard.press('Escape'); await page.mouse.up();
  await begin(page, leaf(visibility, 'name')); await page.goto('/vue/examples/cell');
  await expect(page.getByTestId('column-move-ghost')).toHaveCount(0); await page.mouse.up(); expect(errors).toEqual([]);
});

test('Vue Header native group labels stay mounted/inert and physical parent, child and rowSpan targets keep depth policy', async ({ page }, testInfo) => {
  const errors = diagnostics(page); await page.goto('/vue/examples/column-groups?fixture=rich-header-label');
  const table = page.getByTestId('header-groups-viewport'), profile = group(table, 'profile'), status = group(table, 'status');
  const action = table.getByRole('button', { name: 'Rich group label action', exact: true });
  await action.click(); const original = await action.elementHandle();
  const start = await point(profile);
  // Start outside the nested control, on the real parent header surface.
  await profile.dispatchEvent('pointerdown', { button: 0, pointerId: 37, pointerType: 'mouse', clientX: start.x, clientY: start.y });
  await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 37, pointerType: 'mouse', clientX: x + 6, clientY: y })), start);
  await expect(profile).toHaveAttribute('data-column-placeholder', 'true');
  // Inert content intentionally disappears from the accessibility tree. Keep
  // observing the original DOM control rather than querying its removed role.
  await expect(profile.locator('.comins-table__header-label button')).not.toBeFocused();
  await expect(profile.locator('.comins-column-placeholder-label')).toHaveText('Header Group 1action');
  await expect(table.getByTestId('column-move-ghost')).toContainText('Header Group 1action');
  await expect(profile.locator('.comins-column-placeholder-label button')).toHaveCount(0);
  await profile.locator('.comins-table__header-label button').dispatchEvent('click');
  await expect(page.getByLabel('Rich header label actions')).toHaveText('group:1,column:0');
  expect(await profile.locator('.comins-table__header-label button').evaluate((node, previous) => node === previous, original)).toBe(true);
  const target = await point(leaf(table, 'age'));
  await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 37, pointerType: 'mouse', clientX: x, clientY: y })), target);
  await expect(leaf(table, 'age')).toHaveAttribute('data-column-drop-valid', 'false');
  await expect(leaf(table, 'age')).toHaveCSS('cursor', 'not-allowed');
  const ageRect = await leaf(table, 'age').boundingBox(); expect(ageRect).not.toBeNull();
  // The child row directly below its parent is a distinct physical hit area.
  await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 37, pointerType: 'mouse', clientX: x, clientY: y })),
    { x: ageRect!.x + ageRect!.width - 1, y: ageRect!.y + 1 });
  await expect(leaf(table, 'age')).toHaveAttribute('data-column-drop-valid', 'false');
  const invalidColor = await leaf(table, 'age').locator('.comins-column-drop-marker').evaluate(node => getComputedStyle(node).backgroundColor);
  const parentTarget = await point(status);
  await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 37, pointerType: 'mouse', clientX: x, clientY: y })), parentTarget);
  await expect(status).toHaveAttribute('data-column-drop-valid', 'true');
  expect(await status.locator('.comins-column-drop-marker').evaluate(node => getComputedStyle(node).backgroundColor)).not.toBe(invalidColor);
  await page.keyboard.press('Escape'); await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 37, bubbles: true })));
  await clean(table); await action.click(); await expect(page.getByLabel('Rich header label actions')).toHaveText('group:2,column:0');
  // A stand-alone rowspan cell is a top-level target across its full height.
  const role = leaf(table, 'role'); await expect(role).toHaveAttribute('rowspan', '2');
  await begin(page, table.getByTestId('group-move-handle-profile')); const roleBox = await role.boundingBox(); expect(roleBox).not.toBeNull();
  await page.mouse.move(roleBox!.x + roleBox!.width / 2, roleBox!.y + roleBox!.height - 8);
  await expect(role).toHaveAttribute('data-column-drop-valid', 'true'); await page.mouse.up();
  await expect.poll(() => order(table)).toEqual(['active', 'locked', 'role', 'name', 'age']); await settled(table);
  // The rich name header's physical center is its native action button, which
  // intentionally owns pointer input. Use its real move handle for child drag.
  await begin(page, table.getByTestId('column-move-handle-name')); await expect(leaf(table, 'name')).toHaveAttribute('data-column-placeholder', 'true');
  await moveTo(page, leaf(table, 'age')); await expect(leaf(table, 'age')).toHaveAttribute('data-column-drop-valid', 'true');
  await page.mouse.up(); await expect.poll(() => order(table)).toEqual(['active', 'locked', 'role', 'age', 'name']); await settled(table);
  await begin(page, table.getByTestId('column-move-handle-name')); await expect(leaf(table, 'name')).toHaveAttribute('data-column-placeholder', 'true');
  await moveTo(page, role); await expect(role).toHaveAttribute('data-column-drop-valid', 'false');
  await page.mouse.up(); await expect.poll(() => order(table)).toEqual(['active', 'locked', 'role', 'age', 'name']);
  await table.screenshot({ path: testInfo.outputPath('vue-header-group-geometry.png') }); expect(errors).toEqual([]);
});

test('Vue Header pinned sources remain immovable and unpinned-to-pinned targets are visibly invalid', async ({ page }) => {
  const errors = diagnostics(page); await page.goto('/vue/examples/column-pinning');
  const table = page.getByTestId('column-pinning-viewport'), pinned = leaf(table, 'name');
  await expect(pinned).toHaveAttribute('data-column-position-locked', 'true');
  await expect(pinned.getByTestId('column-move-handle-name')).toHaveCount(0);
  await begin(page, pinned, 12); await expect(table.getByTestId('column-move-ghost')).toHaveCount(0); await page.mouse.up();
  const before = await order(table); await begin(page, leaf(table, 'region')); await moveTo(page, pinned);
  await expect(pinned).toHaveAttribute('data-column-drop-valid', 'false'); await expect(pinned).toHaveCSS('cursor', 'not-allowed');
  await page.mouse.up(); await expect.poll(() => order(table)).toEqual(before); await clean(table); expect(errors).toEqual([]);
});

test('Vue Header reduced motion preserves commit and native touch hold/movement cancellation preserves cleanup', async ({ page }) => {
  const errors = diagnostics(page); await page.emulateMedia({ reducedMotion: 'reduce' }); await page.goto('/vue/examples/header');
  const table = page.getByTestId('vue-playground-table'); await observeAnimation(table);
  await begin(page, leaf(table, 'age')); await moveTo(page, leaf(table, 'name')); await page.mouse.up();
  await expect.poll(() => order(table)).toEqual(['age', 'name', 'role']); await settled(table);
  await expect(table).toHaveAttribute('data-test-animation-evidence', '[]'); await table.dispatchEvent('stop-header-animation-probe');
  // Browser-native PointerEvents exercise the touch path. Controlled browser
  // time proves the exact threshold; this is not hardware-touch coverage.
  await page.clock.install({ time: '2026-10-16T00:00:00Z' });
  await page.clock.pauseAt('2026-10-16T00:01:00Z');
  const source = leaf(table, 'age'), start = await point(source);
  await source.dispatchEvent('pointerdown', { pointerId: 71, pointerType: 'touch', button: 0, clientX: start.x, clientY: start.y });
  await page.clock.runFor(999); await expect(table.getByTestId('column-move-ghost')).toHaveCount(0);
  await page.clock.runFor(1); await expect(source).toHaveAttribute('data-column-placeholder', 'true');
  await page.keyboard.press('Escape'); await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerup', { pointerId: 71, pointerType: 'touch', bubbles: true })));
  await clean(table);
  await source.dispatchEvent('pointerdown', { pointerId: 72, pointerType: 'touch', button: 0, clientX: start.x, clientY: start.y });
  await page.evaluate(({ x, y }) => window.dispatchEvent(new PointerEvent('pointermove', { pointerId: 72, pointerType: 'touch', bubbles: true, clientX: x + 5, clientY: y })), start);
  await page.clock.runFor(1000); await expect(table.getByTestId('column-move-ghost')).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointercancel', { pointerId: 72, pointerType: 'touch', bubbles: true })));
  await clean(table); expect(errors).toEqual([]);
});
