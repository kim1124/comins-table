// @vitest-environment jsdom
import { createApp, h, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import SelectionClipboard from '../example/vue/SelectionClipboard.vue';
import type { CominsSelectionState } from '../src/model';

const cleanups: Array<() => void> = [];
const teleportedMenu = () => document.body.querySelector('[role="menu"][aria-label="Selection copy menu"]');
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  expect(teleportedMenu()).toBeNull();
  vi.restoreAllMocks();
});

async function settle() {
  // Real browser/adapter/example promises each retain their own continuation.
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
}

function deferred() {
  let resolve!: () => void, reject!: (error: Error) => void;
  const promise = new Promise<void>((success, failure) => { resolve = success; reject = failure; });
  return { promise, resolve, reject };
}

function mount(writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined)) {
  const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  cleanups.push(() => {
    if (original) Object.defineProperty(navigator, 'clipboard', original);
    else Reflect.deleteProperty(navigator, 'clipboard');
  });
  const host = document.createElement('div');
  document.body.append(host);
  const errors: unknown[] = [];
  const app = createApp({ render: () => h(SelectionClipboard, { locale: 'en' }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  cleanups.push(() => { app.unmount(); host.remove(); });
  const button = (name: string) => {
    const value = [...host.querySelectorAll<HTMLButtonElement>('button')].find(element => element.textContent?.trim() === name);
    expect(value, `example button: ${name}`).toBeDefined();
    return value!;
  };
  const output = (name: 'copy' | 'read') => host.querySelector(`[data-testid="selection-${name}-result"]`)!.textContent;
  const selection = () => JSON.parse(host.querySelector('[data-testid="selection-state"]')!.textContent!) as CominsSelectionState;
  const cell = (row = 0, column = 'name') => host.querySelectorAll('tr[data-comins-row-data-index]')[row]!
    .querySelector<HTMLElement>(`td[data-comins-column-id="${column}"]`)!;
  return { host, errors, writeText, button, output, selection, cell };
}

function expectReset(view: ReturnType<typeof mount>) {
  expect(view.output('copy')).toBe('');
  expect(view.output('read')).toBe('');
  expect(view.host.querySelector('[role="alert"]')).toBeNull();
  expect(teleportedMenu()).toBeNull();
  expect(view.selection()).toEqual({ cell: null, cells: [], range: null, rowIds: [] });
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(30);
  expect(view.cell().textContent).toBe('Data 1');
  expect(view.errors).toEqual([]);
}

describe('Vue Selection example resets the lifetime of an in-flight public clipboard operation', () => {
  it('does not publish an old successful copy after Reset remounts the real table', async () => {
    const pending = deferred();
    const view = mount(vi.fn<(text: string) => Promise<void>>(() => pending.promise));
    view.cell().click(); await nextTick();
    const previousTable = view.host.querySelector('[data-testid="selection-clipboard-viewport"]');
    view.button('Copy selection').click();
    expect(view.writeText).toHaveBeenCalledExactlyOnceWith('Data 1');
    view.button('Reset example').click(); await nextTick();
    expect(view.host.querySelector('[data-testid="selection-clipboard-viewport"]')).not.toBe(previousTable);
    expectReset(view);
    pending.resolve(); await settle();
    expectReset(view);
  });

  it('does not publish an old rejected copy after Reset remounts the real table', async () => {
    const pending = deferred();
    const view = mount(vi.fn<(text: string) => Promise<void>>(() => pending.promise));
    view.cell().click(); await nextTick();
    view.button('Copy selection').click();
    expect(view.writeText).toHaveBeenCalledExactlyOnceWith('Data 1');
    view.button('Reset example').click(); await nextTick();
    expectReset(view);
    pending.reject(new Error('Clipboard permission denied')); await settle();
    expectReset(view);
  });

  it('copies the current selected cell through the public API and preserves selection and data', async () => {
    const view = mount();
    view.cell().click(); await nextTick();
    const before = view.selection();
    view.button('Copy selection').click(); await settle();
    expect(view.writeText).toHaveBeenCalledExactlyOnceWith('Data 1');
    expect(view.output('copy')).toBe('Data 1');
    expect(view.selection()).toEqual(before);
    expect(view.cell().textContent).toBe('Data 1');
    expect(view.host.querySelector('[role="alert"]')).toBeNull();
    expect(view.errors).toEqual([]);
  });

  it('resets copied and inspected output, selected rows/cells and an open context menu', async () => {
    const view = mount();
    view.button('Select 5 Rows').click(); await nextTick();
    view.cell().click(); await nextTick();
    view.button('Read selected data').click(); await nextTick();
    expect(JSON.parse(view.output('read')!).rows).toHaveLength(5);
    view.button('Copy selection').click(); await settle();
    expect(view.output('copy')).not.toBe('');
    view.cell().dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: 20, clientY: 20 }));
    await nextTick();
    const menu = teleportedMenu();
    expect(menu).not.toBeNull();
    expect(menu!.parentElement).toBe(document.body);
    view.button('Reset example').click(); await nextTick();
    expectReset(view);
    expect(menu!.isConnected).toBe(false);
  });
});
