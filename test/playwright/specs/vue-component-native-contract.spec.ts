import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';

test('Vue built-in native props drive browser validity, listeners and controlled state', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (['warning', 'error'].includes(message.type())) errors.push(message.text()); });
  await initializePlaygroundLocale(page, 'en'); await page.goto('/vue/examples/basic');
  await expect(page.getByTestId('data-table-viewport')).toBeVisible();
  const entry = fileURLToPath(new URL('../../fixtures/vue-component-native-browser.ts', import.meta.url));
  await page.evaluate(async path => { const root = document.createElement('div'); root.id = 'component-native-root'; document.body.append(root); await import(path); }, `/@fs${entry}`);
  const host = page.getByTestId('component-native-fixture');
  const input = host.getByRole('spinbutton', { name: 'Native amount', exact: true });
  const snapshot = () => host.getByTestId('native-counters').textContent().then(value => JSON.parse(value!));
  await expect(input).toHaveAttribute('required', ''); await expect(input).toHaveAttribute('min', '1');
  await expect(input).toHaveAttribute('max', '9'); await expect(input).toHaveAttribute('step', '2');
  await expect(input).toHaveAttribute('data-custom', 'number'); await expect(input).toHaveAttribute('aria-invalid', 'false');
  for (const [value, validity] of [['', 'valueMissing'], ['11', 'rangeOverflow'], ['2', 'stepMismatch']] as const) {
    await input.fill(value);
    expect(await input.evaluate((element: HTMLInputElement, key) => { element.checkValidity(); return element.validity[key]; }, validity)).toBe(true);
  }
  await input.fill('7'); expect(await input.evaluate((element: HTMLInputElement) => element.checkValidity())).toBe(true);
  await input.dispatchEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true });
  expect((await snapshot()).commit).toBe(0);
  await input.dispatchEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  expect((await snapshot()).commit).toBe(0); expect((await snapshot()).vetoed).toBe(1);
  await expect(input).toBeFocused();
  await input.click(); await input.press('Enter');
  await expect.poll(async () => (await snapshot()).commit).toBe(1);
  const inputResult = await snapshot();
  expect(inputResult.input).toBe(4); expect(inputResult.invalid).toBe(3); expect(inputResult.pointer).toBe(1);
  type KeyObservation = { id: number; key: string; isComposing: boolean; phase: number; currentTarget: string };
  const capturedKeys = inputResult.capturedKeys as KeyObservation[];
  // Playwright fill('') sends Delete; the remaining keydowns are the three explicit Enter events.
  expect(capturedKeys.map(({ key, isComposing }) => ({ key, isComposing }))).toEqual([
    { key: 'Delete', isComposing: false }, { key: 'Enter', isComposing: true },
    { key: 'Enter', isComposing: false }, { key: 'Enter', isComposing: false },
  ]);
  expect(capturedKeys.every(event => event.phase === 1 && event.currentTarget === 'SECTION')).toBe(true);
  expect(inputResult.keyEvents).toEqual(capturedKeys.map(({ id, key, isComposing }) => ({
    id, key, isComposing, phase: 2, currentTarget: 'INPUT',
  })));
  expect(new Set(capturedKeys.map(event => event.id)).size).toBe(capturedKeys.length);
  expect(inputResult.key).toBe(capturedKeys.length);
  expect(inputResult.targets.every((tag: string) => tag === 'INPUT')).toBe(true);
  const button = host.getByRole('button', { name: 'Native action', exact: true });
  await expect(button).toHaveAttribute('aria-pressed', 'true'); await button.click();
  expect((await snapshot()).button).toBe(1); expect((await snapshot()).nativeButton).toBe(1);
  expect((await snapshot()).commit).toBe(1);
  const checkbox = host.getByRole('checkbox', { name: 'Native checked', exact: true });
  await checkbox.check(); expect((await snapshot()).checkbox).toBe(1);
  await host.getByRole('button', { name: 'Remove native decorations', exact: true }).click();
  await expect(input).not.toHaveAttribute('aria-invalid', /.+/); await expect(input).not.toHaveAttribute('data-custom', /.+/);
  await host.getByRole('button', { name: 'Replace controlled native values', exact: true }).click();
  await expect(input).toHaveValue('9'); await expect(checkbox).toBeChecked();
  await host.getByRole('button', { name: 'Disable native controls', exact: true }).click();
  await expect(input).toBeDisabled(); await expect(checkbox).toBeDisabled();
  const result = await snapshot(); expect(result.rows).toEqual([]); expect(result.sort).toBeNull(); expect(errors).toEqual([]);
});
