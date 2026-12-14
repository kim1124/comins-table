// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BuiltInControl from '../src/vue/BuiltInControl.vue';
import { createRadioScope } from '../src/vue/radio-identity';
import { validateComponents } from '../src/vue/component-validation';
import type { CominsCellComponent, CominsCellRenderPayload } from '../src/vue';

type Row = { id: string; score: number };
type Component = CominsCellComponent<Row, number>;
const payload: CominsCellRenderPayload<Row, number> = {
  row: { id: 'a', data: { id: 'a', score: 2 }, dataIndex: 0, index: 0, selected: true, disabled: false },
  column: { id: 'score', field: 'score', index: 0, label: 'Score', definition: { id: 'score', field: 'score', label: 'Score' } },
  selection: { selectedRowCount: 1 }, value: 2,
};
const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

async function mount(component: Component) {
  const input = shallowRef(component), errors: unknown[] = [];
  const radioScope = createRadioScope();
  const outerClick = vi.fn(), outerKey = vi.fn();
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h('div', { onClick: outerClick, onKeydown: outerKey }, [
    h(BuiltInControl, { component: input.value, payload, radioScope, radioIdentity: ['cell', 'string:a', 'score', 'index', 0] }),
  ]) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host); await nextTick();
  cleanups.push(() => { app.unmount(); radioScope.dispose(); host.remove(); });
  return { input, errors, host, outerClick, outerKey };
}
function inputEvent(element: HTMLInputElement, value: string) {
  element.value = value; element.dispatchEvent(new Event('input', { bubbles: true }));
}

describe('Vue built-in native property contracts (G06)', () => {
  it('accepts Input validation and aria/data attributes through static component validation', () => {
    expect(() => validateComponents([{ type: 'input', props: {
      type: 'number', required: true, min: 1, max: 9, step: 2,
      'aria-invalid': false, 'data-custom': 'amount', onFocus: vi.fn(), onInvalid: vi.fn(),
    } }])).not.toThrow();
  });

  it('puts required/min/max/step on the actual Input and preserves native validity', async () => {
    const view = await mount({ type: 'input', props: { type: 'number', value: '3', required: true, min: 1, max: 9, step: 2 } });
    expect(view.errors).toEqual([]);
    const input = view.host.querySelector<HTMLInputElement>('input')!;
    expect(input.required).toBe(true); expect(input.min).toBe('1'); expect(input.max).toBe('9'); expect(input.step).toBe('2');
    input.value = ''; expect(input.validity.valueMissing).toBe(true);
    input.value = '11'; expect(input.validity.rangeOverflow).toBe(true);
    input.value = '2'; expect(input.validity.stepMismatch).toBe(true);
    input.value = '3'; expect(input.validity.valid).toBe(true);
  });

  it('retains max on Input even when no new validation props are present', async () => {
    const view = await mount({ type: 'input', props: { type: 'number', value: 2, max: 9 } });
    expect(view.errors).toEqual([]);
    expect(view.host.querySelector<HTMLInputElement>('input')!.max).toBe('9');
  });

  it('updates and removes aria/data attributes returned by a props resolver', async () => {
    const value = shallowRef<{ 'aria-invalid'?: boolean; 'data-custom'?: string }>({ 'aria-invalid': true, 'data-custom': 'first' });
    const view = await mount({ type: 'button', props: () => ({ children: 'Action', ...value.value }) });
    expect(view.errors).toEqual([]);
    const button = view.host.querySelector('button')!;
    expect(button.getAttribute('aria-invalid')).toBe('true'); expect(button.getAttribute('data-custom')).toBe('first');
    value.value = { 'aria-invalid': false, 'data-custom': 'second' }; await nextTick();
    expect(button.getAttribute('aria-invalid')).toBe('false'); expect(button.getAttribute('data-custom')).toBe('second');
    value.value = {}; await nextTick();
    expect(button.hasAttribute('aria-invalid')).toBe(false); expect(button.hasAttribute('data-custom')).toBe(false);
    expect(view.errors).toEqual([]);
  });

  it('delivers key and pointer callbacks once from the actual native Input while retaining draft/commit ownership', async () => {
    const key = vi.fn((event: KeyboardEvent) => { expect(event.currentTarget).toBe(input); });
    const pointer = vi.fn((event: PointerEvent) => { expect(event.currentTarget).toBe(input); });
    const changed = vi.fn(), typed = vi.fn(), nativeInput = vi.fn();
    const view = await mount({ type: 'input', props: { value: '2', onKeydown: key, onPointerdown: pointer, onInput: nativeInput },
      onChange: changed, onValueChange: typed });
    const input = view.host.querySelector<HTMLInputElement>('input')!;
    input.focus(); inputEvent(input, '7'); await nextTick();
    input.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, cancelable: true }));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await nextTick();
    expect(key).toHaveBeenCalledTimes(1); expect(pointer).toHaveBeenCalledTimes(1); expect(nativeInput).toHaveBeenCalledTimes(1);
    expect(changed).toHaveBeenCalledTimes(1); expect(typed).toHaveBeenCalledTimes(1);
    expect(changed.mock.calls[0]![0]).toMatchObject({ value: '7', row: { id: 'a' } });
    expect(view.outerKey).not.toHaveBeenCalled(); expect(view.errors).toEqual([]);
  });

  it('delivers focus/invalid native listeners on the actual Input', async () => {
    const focused = vi.fn(), invalid = vi.fn();
    const view = await mount({ type: 'input', props: { required: true, value: '', onFocus: focused, onInvalid: invalid } });
    expect(view.errors).toEqual([]);
    const input = view.host.querySelector<HTMLInputElement>('input')!;
    input.focus(); expect(input.checkValidity()).toBe(false);
    expect(focused).toHaveBeenCalledTimes(1); expect(invalid).toHaveBeenCalledTimes(1);
    expect(focused.mock.calls[0]![0].target).toBe(input); expect(invalid.mock.calls[0]![0].target).toBe(input);
  });

  it('preserves IME and readonly commits plus controlled Input and Checkbox replacement', async () => {
    const commit = vi.fn();
    const view = await mount({ type: 'input', props: { value: '2', onKeydown: event => { if (event.key === 'Escape') event.preventDefault(); } }, onValueChange: commit });
    const input = view.host.querySelector<HTMLInputElement>('input')!;
    inputEvent(input, '7'); await nextTick();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', isComposing: true, bubbles: true, cancelable: true }));
    expect(commit).not.toHaveBeenCalled();
    view.input.value = { type: 'input', props: { value: '9', readonly: true }, onValueChange: commit }; await nextTick();
    expect(input.value).toBe('9'); inputEvent(input, '10'); input.dispatchEvent(new FocusEvent('blur')); await nextTick();
    expect(commit).not.toHaveBeenCalled();
    view.input.value = { type: 'checkbox', props: { checked: false }, onCheckedChange: commit }; await nextTick();
    const checkbox = view.host.querySelector<HTMLInputElement>('input')!;
    checkbox.click(); await nextTick(); expect(checkbox.checked).toBe(true);
    view.input.value = { type: 'checkbox', props: { checked: true, disabled: true }, onCheckedChange: commit }; await nextTick();
    expect(checkbox.checked).toBe(true); expect(checkbox.disabled).toBe(true); expect(checkbox.type).toBe('checkbox');
    const count = commit.mock.calls.length; checkbox.click(); expect(commit.mock.calls.length).toBe(count);
    expect(view.errors).toEqual([]);
  });

  it('does not commit a prevented Enter and commits the following normal Enter/blur exactly once', async () => {
    let prevent = true;
    const commit = vi.fn(), key = vi.fn((event: KeyboardEvent) => { if (prevent) event.preventDefault(); });
    const view = await mount({ type: 'input', props: { value: '2', onKeydown: key }, onValueChange: commit });
    const input = view.host.querySelector<HTMLInputElement>('input')!;
    input.focus(); inputEvent(input, '7'); await nextTick();
    const blocked = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    input.dispatchEvent(blocked); await nextTick();
    expect(blocked.defaultPrevented).toBe(true); expect(commit).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(input); expect(input.value).toBe('7');
    prevent = false;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true })); await nextTick();
    expect(commit).toHaveBeenCalledTimes(1); expect(commit.mock.calls[0]![0].value).toBe('7');
    input.dispatchEvent(new FocusEvent('blur')); await nextTick();
    expect(commit).toHaveBeenCalledTimes(1); expect(key).toHaveBeenCalledTimes(2);
    expect(view.errors).toEqual([]);
  });

  it('delivers shared Progress events once from its owned root without overwriting managed semantics', async () => {
    const key = vi.fn((event: KeyboardEvent) => { expect(event.currentTarget).toBe(progress); });
    const pointer = vi.fn((event: PointerEvent) => { expect(event.currentTarget).toBe(progress); });
    const view = await mount({ type: 'progress', props: { value: 2, max: 10, role: 'button',
      'aria-valuenow': 99, onKeydown: key, onPointerdown: pointer } });
    const progress = view.host.querySelector<HTMLElement>('[role="progressbar"]')!;
    expect(progress).not.toBeNull(); expect(progress.getAttribute('aria-valuenow')).toBe('2');
    progress.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    progress.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true }));
    expect(key).toHaveBeenCalledTimes(1); expect(pointer).toHaveBeenCalledTimes(1);
    expect(view.outerKey).not.toHaveBeenCalled(); expect(view.errors).toEqual([]);
  });

  it.each(['innerHTML', 'outerHTML', 'textContent', 'key', 'ref', 'onVnodeMounted', 'onUpdate:modelValue', 'onclick'])
    ('rejects managed DOM overwrite key %s in both static and resolved props', async key => {
      const injected = vi.fn(); const props = { [key]: key.startsWith('on') || key === 'ref' ? injected : 'overwrite' };
      expect(() => validateComponents([{ type: 'input', props }])).toThrow();
      const view = await mount({ type: 'input', props: () => props });
      expect(view.errors.length).toBeGreaterThan(0); expect(injected).not.toHaveBeenCalled();
    });
});
