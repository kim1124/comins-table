import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

type Locale = 'en' | 'ko';
const scenarios = [
  { locale: 'en' as const, name: 'desktop', viewport: { width: 1280, height: 900 } },
  { locale: 'ko' as const, name: 'desktop', viewport: { width: 1280, height: 900 } },
  { locale: 'en' as const, name: 'mobile', viewport: { width: 390, height: 844 } },
  { locale: 'ko' as const, name: 'mobile', viewport: { width: 390, height: 844 } },
];
function label(locale: Locale, ko: string, en: string) { return locale === 'ko' ? ko : en; }
function diagnostics(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  return errors;
}
async function formAround(owner: Locator) {
  // Exercise the actual native default action without modifying Vue/React event handlers.
  await owner.evaluate(element => {
    const form = document.createElement('form'); form.dataset.testid = 'example-control-form'; form.dataset.submissions = '0';
    form.addEventListener('submit', event => { event.preventDefault(); form.dataset.submissions = String(Number(form.dataset.submissions) + 1); });
    element.before(form); form.append(element);
  });
}
async function openVue(page: Page, feature: string) {
  await page.goto(`/vue/examples/${feature}`);
  const host = page.getByTestId('vue-feature-host'); await expect(host).toBeVisible(); await formAround(host); return host;
}
async function initialHeaderState(page: Page) {
  return {
    saved: await page.getByTestId('saved-layout-json').textContent(),
    layout: await page.getByTestId('vue-column-layout').textContent(),
    columns: await page.getByTestId('header-layout-viewport').locator('th[data-comins-column-id]').evaluateAll(nodes => nodes.map(node => ({
      id: node.getAttribute('data-comins-column-id'), width: node.getBoundingClientRect().width, sort: node.getAttribute('aria-sort'),
    }))),
    rows: await page.getByTestId('header-layout-viewport').locator('tr[data-comins-row-data-index]').evaluateAll(nodes => nodes.map(node => ({
      index: node.getAttribute('data-comins-row-data-index'), selection: node.getAttribute('aria-selected'), text: node.textContent,
    }))),
  };
}
async function expectManySiblings(page: Page, framework: 'react' | 'vue') {
  const table = page.getByTestId('tree-drag-viewport');
  const viewport = framework === 'react' ? table : table.locator('.comins-table__body-viewport');
  await expect(table.locator('tr[data-comins-row-data-index="0"]')).toContainText('root-a');
  await viewport.evaluate(element => { element.scrollTop = element.scrollHeight; element.dispatchEvent(new Event('scroll')); });
  await expect(table.locator('tr[data-comins-row-data-index="200"]')).toContainText('child-199');
  await expect(table.locator('tr[data-comins-row-data-index="201"]')).toHaveCount(0);
  await viewport.evaluate(element => { element.scrollTop = 0; element.dispatchEvent(new Event('scroll')); });
  await expect(table.locator('tr[data-comins-row-data-index="1"]')).toContainText('child-0');
}

for (const scenario of scenarios) {
  test.describe(`${scenario.locale} ${scenario.name} example control contract`, () => {
    test.use({ viewport: scenario.viewport });
    test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, scenario.locale));

    test('Header Restore before Save is enabled and leaves the actual layout, rows and saved state unchanged', async ({ page }) => {
      const errors = diagnostics(page); await openVue(page, 'header');
      const card = page.getByTestId('header-example-layout'), restore = card.getByRole('button', { name: label(scenario.locale, '불러오기', 'Restore'), exact: true });
      const before = await initialHeaderState(page);
      await expect(restore).toBeEnabled(); await restore.click();
      expect(await initialHeaderState(page)).toEqual(before);
      await expect(page.getByTestId('example-control-form')).toHaveAttribute('data-submissions', '0');
      await card.getByRole('button', { name: label(scenario.locale, '저장', 'Save'), exact: true }).click();
      await expect(page.getByTestId('saved-layout-json')).toContainText('columnIds');
      await card.getByRole('button', { name: label(scenario.locale, '초기화', 'Reset'), exact: true }).click();
      await expect(restore).toBeEnabled(); await restore.click();
      expect(await initialHeaderState(page)).toEqual(before); expect(errors).toEqual([]);
    });

    test('all seven actual Vue example toolbars are safe inside an application form', async ({ page }) => {
      const errors = diagnostics(page);
      for (const feature of ['header', 'column-groups', 'column-pinning', 'row-grouping', 'cross-table-drag', 'tree-grid', 'context-menu']) {
        await test.step(feature, async () => {
          const host = await openVue(page, feature), form = page.getByTestId('example-control-form');
          const buttons = host.locator('.table-toolbar button, .feature-controls button');
          expect(await buttons.count()).toBeGreaterThan(0);
          // Every rendered toolbar action is activated; Escape closes select/menu overlays between actions.
          for (let index = 0; index < await buttons.count(); index++) {
            const button = buttons.nth(index); if (!await button.isEnabled()) continue;
            await button.click(); await page.keyboard.press('Escape');
            await expect(form).toHaveAttribute('data-submissions', '0');
          }
          if (feature === 'context-menu') {
            await expect(host.getByTestId('context-combination-selection')).toHaveText('[1,"1"]');
            const mode = host.getByRole('combobox', { name: label(scenario.locale, '조합 모드', 'Combination mode'), exact: true });
            await mode.selectOption('grouped'); await expect(mode).toHaveValue('grouped');
            await mode.selectOption('tree'); await expect(mode).toHaveValue('tree');
          }
          await expect(form).toHaveAttribute('data-submissions', '0');
        });
      }
      expect(errors).toEqual([]);
    });

    test('additional Reset and Show right controls stay distinct and retain their existing behavior', async ({ page }) => {
      const errors = diagnostics(page), additional = label(scenario.locale, '추가 예제 조작', 'Additional example controls');
      await openVue(page, 'row-grouping');
      const rowCard = page.locator('[data-feature-option="row-grouping-single"]');
      await rowCard.getByRole('button', { name: label(scenario.locale, '빈 Group 추가', 'Add empty group'), exact: true }).click();
      await expect(page.getByTestId('row-grouping-single-groups')).toContainText('archived');
      await rowCard.getByRole('group', { name: additional, exact: true }).getByRole('button', { name: label(scenario.locale, '초기화', 'Reset'), exact: true }).click();
      await expect(page.getByTestId('row-grouping-single-groups')).not.toContainText('archived');
      await openVue(page, 'cross-table-drag');
      const crossCard = page.locator('[data-feature-option="cross-table-flat"]'), extra = crossCard.getByRole('group', { name: additional, exact: true });
      const show = extra.getByRole('button', { name: label(scenario.locale, '오른쪽 Table 표시', 'Show right tables'), exact: true });
      await show.click(); await expect(page.getByTestId('cross-table-flat-right')).toHaveCount(0);
      await show.click(); await expect(page.getByTestId('cross-table-flat-right')).toBeVisible();
      await crossCard.getByRole('button', { name: label(scenario.locale, '중복 ID: 이동 거부', 'Duplicate IDs: Reject'), exact: true }).click();
      await extra.getByRole('button', { name: label(scenario.locale, '초기화', 'Reset'), exact: true }).click();
      await expect(crossCard.getByRole('button', { name: label(scenario.locale, '중복 ID: 이동 거부', 'Duplicate IDs: Reject'), exact: true })).toBeVisible();
      await expect(page.getByTestId('cross-table-transfer-count')).toHaveText('0');
      await openVue(page, 'tree-grid');
      await page.getByTestId('tree-many-rows').click(); await expectManySiblings(page, 'vue');
      await page.getByTestId('tree-many-rows').click(); await expectManySiblings(page, 'vue');
      await page.locator('[data-feature-option="tree-row-drag"]').getByRole('group', { name: additional, exact: true }).getByTestId('tree-reset').click();
      await expect(page.getByTestId('tree-drag-viewport').locator('tr[data-comins-row-data-index]')).toHaveCount(5);
      await expect(page.getByTestId('tree-drag-result')).toHaveText(label(scenario.locale, '이동 대기', 'Ready to move'));
      await expect(page.getByTestId('example-control-form')).toHaveAttribute('data-submissions', '0'); expect(errors).toEqual([]);
    });

    test('the official React Many siblings action also preserves form safety and repeatable 200-sibling data', async ({ page }) => {
      const errors = diagnostics(page); await page.goto('/examples/tree-grid');
      const card = page.locator('[data-feature-option="tree-row-drag"]'); await expect(card).toBeVisible(); await formAround(card);
      const button = card.getByRole('button', { name: label(scenario.locale, '많은 형제 노드', 'Many siblings'), exact: true });
      for (let iteration = 0; iteration < 2; iteration++) {
        await button.click(); await expectManySiblings(page, 'react');
        await expect(page.getByTestId('example-control-form')).toHaveAttribute('data-submissions', '0');
      }
      expect(errors).toEqual([]);
    });
  });
}
