import { fileURLToPath } from 'node:url';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

async function start(page: Page) {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await initializePlaygroundLocale(page, 'en'); await page.goto('/vue/examples/basic');
  await expect(page.getByTestId('data-table-viewport')).toBeVisible();
  const entry = fileURLToPath(new URL('../../fixtures/vue-filter-popup-browser.ts', import.meta.url));
  await page.evaluate(async path => { const root = document.createElement('div'); root.id = 'filter-popup-root'; document.body.append(root); await import(path); }, `/@fs${entry}`);
  const host = page.getByTestId('filter-popup-fixture'), first = host.getByTestId('filter-first'), second = host.getByTestId('filter-second');
  const control = (label: string) => host.getByRole('button', { name: label, exact: true }).evaluate((node: HTMLButtonElement) => node.click());
  const state = () => host.getByTestId('filter-popup-state').textContent().then(value => JSON.parse(value!));
  return { host, first, second, control, state, errors };
}
async function ownedPopup(page: Page, trigger: Locator) {
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  return page.locator(`[id="${await trigger.getAttribute('aria-controls')}"]`);
}
async function expectAnchored(trigger: Locator, popup: Locator) {
  await expect.poll(async () => {
    const anchor = await trigger.boundingBox(), box = await popup.boundingBox();
    if (!anchor || !box) return false;
    const viewport = await popup.page().evaluate(() => ({ width: innerWidth, height: innerHeight }));
    const expectedLeft = Math.min(Math.max(8, anchor.x), Math.max(8, viewport.width - box.width - 8));
    const below = anchor.y + anchor.height + 6;
    const expectedTop = below + box.height <= viewport.height - 8 ? below : Math.max(8, anchor.y - box.height - 6);
    return Math.abs(box.x - expectedLeft) < 1 && Math.abs(box.y - expectedTop) < 1;
  }).toBe(true);
}

test('Vue Filter body portal follows transformed pinned anchors and inherits only its owner theme', async ({ page }) => {
  const view = await start(page), trigger = view.first.getByRole('button', { name: 'Filter name', exact: true });
  const before = await page.evaluate(() => ({ background: getComputedStyle(document.body).backgroundColor, font: getComputedStyle(document.body).fontSize }));
  await trigger.click(); expect((await view.state()).firstRequests).toEqual(['name']); await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await view.control('Set first open'); const popup = await ownedPopup(page, trigger); await expect(popup).toBeVisible();
  await expectAnchored(trigger, popup);
  expect(await popup.evaluate(node => node.parentElement === document.body)).toBe(true);
  await expect(popup).toHaveAttribute('data-density', 'compact'); await expect(popup).toHaveAttribute('dir', 'ltr');
  await expect(popup).toHaveCSS('font-family', 'monospace'); await expect(popup).toHaveCSS('font-size', '17px');
  await expect(popup).toHaveCSS('background-color', 'rgb(12, 34, 56)');
  // Its visible bottom extends beyond the transformed/overflow-hidden owner.
  const bounds = await popup.boundingBox(), owner = await view.first.locator('.comins-table').first().boundingBox();
  expect(bounds).not.toBeNull(); expect(owner).not.toBeNull(); expect(bounds!.y + bounds!.height).toBeGreaterThan(owner!.y + owner!.height);
  expect(await popup.evaluate(node => { const rect = node.getBoundingClientRect(); return node.contains(document.elementFromPoint(rect.left + rect.width / 2, rect.bottom - 4)); })).toBe(true);
  const body = view.first.locator('.comins-table__body-viewport');
  const movingHeader = view.first.locator('th[data-comins-column-id="amount"]');
  const beforeScroll = await movingHeader.boundingBox();
  await body.evaluate(node => { node.scrollLeft = 180; node.scrollTop = 240; });
  await expect.poll(() => body.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  await expect.poll(() => body.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
  await expect.poll(async () => (await movingHeader.boundingBox())!.x).toBeLessThan(beforeScroll!.x);
  await expect(view.first.locator('th[data-comins-column-id="name"]')).toHaveAttribute('data-comins-pinned', 'left');
  await expectAnchored(trigger, popup);
  await view.control('Move filter anchor'); await expectAnchored(trigger, popup);
  await page.setViewportSize({ width: 540, height: 270 }); await expectAnchored(trigger, popup);
  const clamped = await popup.boundingBox(); expect(clamped!.x + clamped!.width).toBeLessThanOrEqual(532);
  expect(clamped!.y + clamped!.height).toBeLessThanOrEqual(262);
  await view.control('Change popup theme');
  await expect(popup).toHaveCSS('background-color', 'rgb(44, 55, 66)'); await expect(popup).toHaveAttribute('dir', 'rtl');
  await expect(popup).toHaveCSS('font-size', '17px');
  expect(await page.evaluate(() => ({ background: getComputedStyle(document.body).backgroundColor, font: getComputedStyle(document.body).fontSize }))).toEqual(before);
  await popup.getByLabel('Filter value', { exact: true }).focus();
  const requests = (await view.state()).firstRequests.length; await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused(); await expect(popup).toBeVisible();
  expect((await view.state()).firstRequests.length).toBe(requests + 1);
  await view.control('Set first closed'); await expect(popup).toHaveCount(0);
  await view.control('Release popup control'); await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  expect(view.errors).toEqual([]);
});

test('Vue Filter isolates same-ID owners and cleans hidden, deleted and unmounted popups', async ({ page }) => {
  const view = await start(page), firstTrigger = view.first.getByRole('button', { name: 'Filter name', exact: true });
  await view.control('Set first open'); const firstPopup = await ownedPopup(page, firstTrigger);
  const secondTrigger = view.second.getByRole('button', { name: 'Filter name', exact: true });
  await secondTrigger.click(); const secondPopup = await ownedPopup(page, secondTrigger);
  expect(await firstTrigger.getAttribute('aria-controls')).not.toBe(await secondTrigger.getAttribute('aria-controls'));
  await expect(firstPopup).toHaveCSS('background-color', 'rgb(12, 34, 56)');
  await expect(secondPopup).toHaveCSS('background-color', 'rgb(90, 80, 70)'); await expect(secondPopup).toHaveCSS('font-size', '19px');
  await expect(secondPopup).toHaveAttribute('data-density', 'spacious');
  const requests = (await view.state()).firstRequests.length;
  await secondPopup.getByLabel('Filter value', { exact: true }).focus(); await page.keyboard.press('Escape');
  await expect(secondPopup).toHaveCount(0); await expect(secondTrigger).toBeFocused(); await expect(firstPopup).toBeVisible();
  expect((await view.state()).firstRequests.length).toBe(requests);
  await view.control('Change filter kind'); await expect(firstPopup.getByRole('combobox', { name: 'Filter value', exact: true })).toHaveValue('true');
  await view.control('Hide first column'); await expect(firstPopup).toHaveCount(0);
  const hiddenRequests = (await view.state()).firstRequests.length; await page.keyboard.press('Escape');
  expect((await view.state()).firstRequests.length).toBe(hiddenRequests);
  await view.control('Show first column'); const restored = await ownedPopup(page, firstTrigger); await expect(restored).toBeVisible();
  await view.control('Delete first column'); await expect(restored).toHaveCount(0);
  const amount = view.first.getByRole('button', { name: 'Filter amount', exact: true });
  await view.control('Echo popup requests'); await amount.click(); const amountPopup = await ownedPopup(page, amount);
  await amountPopup.getByLabel('Filter value', { exact: true }).fill('12'); await amountPopup.getByRole('button', { name: 'Apply', exact: true }).click();
  await expect(amountPopup).toHaveCount(0); expect((await view.state()).model).toEqual([{ columnId: 'amount', operator: 'equals', value: 12 }]);
  await amount.click(); const finalPopup = await ownedPopup(page, amount); await finalPopup.getByLabel('Filter value', { exact: true }).focus();
  await view.control('Unmount first table'); await expect(finalPopup).toHaveCount(0);
  const finalRequests = (await view.state()).firstRequests.length; await page.keyboard.press('Escape'); await page.mouse.click(5, 5);
  expect((await view.state()).firstRequests.length).toBe(finalRequests); expect(view.errors).toEqual([]);
});
