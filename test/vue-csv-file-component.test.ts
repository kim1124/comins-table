// @vitest-environment jsdom
import { createApp, h, nextTick } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CsvFileSample from '../example/vue/export/CsvFileSample.vue';

const cleanups: Array<() => void> = [];
function mount() {
  const host = document.createElement('div');
  document.body.append(host);
  const errors: unknown[] = [];
  const app = createApp({ render: () => h(CsvFileSample, { locale: 'en' }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  let active = true;
  const unmount = () => {
    if (!active) return;
    active = false;
    app.unmount();
    host.remove();
  };
  cleanups.push(unmount);
  const output = () => host.querySelector('[data-testid="csv-file-output"]')!.textContent;
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  function choose(file: Pick<File, 'size' | 'arrayBuffer'>) {
    Object.defineProperty(input, 'files', { configurable: true, value: [file] });
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  return { host, input, output, choose, unmount, errors };
}
function source(text: string) {
  const data = new TextEncoder().encode(text);
  return { size: data.byteLength, arrayBuffer: vi.fn(async () => data.buffer) };
}
async function settle() {
  await Promise.resolve();
  await Promise.resolve();
  await nextTick();
}
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Vue CSV file example owns atomic UI state and cleanup', () => {
  it('disables actions while reading, clears the input and only replaces rows on complete success', async () => {
    const view = mount();
    const original = view.output();
    let resolve!: (data: ArrayBuffer) => void;
    const pending = new Promise<ArrayBuffer>(done => { resolve = done; });
    view.choose({ size: 30, arrayBuffer: () => pending });
    await nextTick();
    expect(view.host.querySelector('[role="status"]')!.textContent).toBe('Reading…');
    expect(view.input.disabled).toBe(true);
    expect([...view.host.querySelectorAll('button')].filter(button => button.textContent?.includes('sample') || button.textContent?.includes('Download'))
      .every(button => button.disabled)).toBe(true);
    expect(view.input.value).toBe('');
    expect(view.output()).toBe(original);
    resolve(new TextEncoder().encode('id,name,score\n009,Replacement,12').buffer);
    await settle();
    expect(view.output()).toBe('id,name,score\n009,Replacement,12');
    expect(view.host.querySelector('[role="status"]')!.textContent).toBe('Imported 1 rows.');
    expect(view.input.disabled).toBe(false);
    expect(view.errors).toEqual([]);
  });

  it('preserves the last accepted rows on a later invalid row, then resets without a stale failure', async () => {
    const view = mount();
    view.choose(source('id,name,score\n009,Accepted,12'));
    await settle();
    const accepted = view.output();
    view.choose(source('id,name,score\n010,Valid,12\n011,Invalid,NaN'));
    await settle();
    expect(view.output()).toBe(accepted);
    expect(view.host.querySelector('[role="alert"]')!.textContent).toContain('Existing data is unchanged.');
    const reset = [...view.host.querySelectorAll('button')].find(button => button.textContent?.includes('Reset sample'))!;
    reset.click();
    await nextTick();
    expect(view.host.querySelector('[role="alert"]')).toBeNull();
    expect(view.output()).toBe('id,name,score\n001,Alpha,42\n002,Beta,75\n003,Gamma,90');
    expect(view.errors).toEqual([]);
  });

  it('ignores a file read completing after unmount', async () => {
    const view = mount();
    let resolve!: (data: ArrayBuffer) => void;
    view.choose({ size: 30, arrayBuffer: () => new Promise(done => { resolve = done; }) });
    await nextTick();
    view.unmount();
    resolve(new TextEncoder().encode('id,name,score\n009,Late,1').buffer);
    await settle();
    expect(view.host.childElementCount).toBe(0);
    expect(view.errors).toEqual([]);
  });

  it('downloads CSV through a temporary anchor and revokes each URL on timeout or unmount', async () => {
    vi.useFakeTimers();
    const createObjectURL = vi.fn().mockReturnValueOnce('blob:first').mockReturnValueOnce('blob:second');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL = createObjectURL;
      static revokeObjectURL = revokeObjectURL;
    });
    const anchors: Array<{ name: string; href: string; attached: boolean }> = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      anchors.push({ name: this.download, href: this.href, attached: document.body.contains(this) });
    });
    const view = mount();
    const button = [...view.host.querySelectorAll('button')].find(item => item.textContent?.includes('Download CSV'))!;
    button.click();
    expect(anchors).toEqual([{ name: 'comins-rows.csv', href: 'blob:first', attached: true }]);
    expect(document.querySelector('a[download="comins-rows.csv"]')).toBeNull();
    expect(createObjectURL.mock.calls[0]![0]).toMatchObject({ type: 'text/csv;charset=utf-8' });
    expect(revokeObjectURL).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledExactlyOnceWith('blob:first');
    button.click();
    view.unmount();
    expect(revokeObjectURL.mock.calls).toEqual([['blob:first'], ['blob:second']]);
    vi.advanceTimersByTime(1000);
    expect(revokeObjectURL).toHaveBeenCalledTimes(2);
    expect(view.errors).toEqual([]);
  });
});
