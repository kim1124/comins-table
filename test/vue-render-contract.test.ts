// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Comment, createApp, defineComponent, h, nextTick, ref, shallowRef, type App, type VNode, type VNodeChild } from 'vue';
import { createRenderArea } from '../src/vue/render-content';
import type { CominsContentSlotPayload } from '../src/vue/types';

type Payload = { value: string };
type AreaOptions = {
  payload: Payload;
  render?: (payload: Payload) => VNodeChild;
  slot?: (payload: Payload & CominsContentSlotPayload) => VNodeChild;
  defaultRender: () => VNodeChild;
};
const mounted: Array<{ app: App; host: HTMLDivElement }> = [];
afterEach(() => {
  for (const { app, host } of mounted.splice(0)) { app.unmount(); host.remove(); }
});
function mountArea(options: AreaOptions) {
  const current = shallowRef(options);
  const Area = createRenderArea<Payload>();
  const parentRender = vi.fn(() => h(Area, current.value));
  const app = createApp({ setup: () => parentRender });
  const errors: unknown[] = [];
  app.config.errorHandler = (error) => { errors.push(error); };
  const host = document.createElement('div');
  document.body.append(host);
  app.mount(host);
  mounted.push({ app, host });
  return {
    host, errors, parentRender,
    async update(patch: Partial<AreaOptions>) { current.value = { ...current.value, ...patch }; await nextTick(); },
  };
}

describe('Vue render-area contract', () => {
  it('refreshes helper-only defaults when an external reactive value changes without parent payload or slot changes', async () => {
    const external = ref('first');
    const defaultRender = vi.fn(() => h('span', { 'data-default': 'external' }, external.value));
    const slot = vi.fn(({ DefaultContent }: Payload & CominsContentSlotPayload) => h(DefaultContent));
    const area = mountArea({ payload: { value: 'stable' }, slot, defaultRender });
    expect(area.host.textContent).toBe('first');
    expect(area.parentRender).toHaveBeenCalledTimes(1);
    expect(slot).toHaveBeenCalledTimes(1);
    external.value = 'second';
    await nextTick();
    expect(area.host.textContent).toBe('second');
    expect(area.parentRender).toHaveBeenCalledTimes(1);
    expect(slot).toHaveBeenCalledTimes(1);
    expect(area.errors).toEqual([]);
  });

  it.each(['cell', 'header', 'loading', 'empty'])('supports render then slot then default precedence for the %s area capability', (region) => {
    const render = vi.fn(() => `${region}-render`);
    const slot = vi.fn(() => `${region}-slot`);
    const defaultRender = vi.fn(() => `${region}-default`);
    const rendered = mountArea({ payload: { value: region }, render, slot, defaultRender });
    expect(rendered.host.textContent).toBe(`${region}-render`);
    expect(render).toHaveBeenCalledTimes(1); expect(slot).not.toHaveBeenCalled(); expect(defaultRender).not.toHaveBeenCalled();
    const slotted = mountArea({ payload: { value: region }, slot, defaultRender });
    expect(slotted.host.textContent).toBe(`${region}-slot`);
    expect(slot).toHaveBeenCalledTimes(1); expect(defaultRender).not.toHaveBeenCalled();
    const fallback = mountArea({ payload: { value: region }, defaultRender });
    expect(fallback.host.textContent).toBe(`${region}-default`);
    expect(defaultRender).toHaveBeenCalledTimes(1);
  });

  it('uses default directly for render undefined and never re-enters the lower-priority slot', () => {
    const render = vi.fn(() => undefined);
    const slot = vi.fn(() => 'unexpected');
    const defaultRender = vi.fn(() => 'default');
    const area = mountArea({ payload: { value: 'value' }, render, slot, defaultRender });
    expect(area.host.textContent).toBe('default');
    expect(render).toHaveBeenCalledTimes(1); expect(slot).not.toHaveBeenCalled(); expect(defaultRender).toHaveBeenCalledTimes(1);
  });

  it.each([null, false, '', []] as VNodeChild[])('preserves intentional empty render value %j without invoking slot/default', (empty) => {
    const slot = vi.fn(() => 'unexpected');
    const defaultRender = vi.fn(() => 'unexpected');
    const area = mountArea({ payload: { value: 'value' }, render: () => empty, slot, defaultRender });
    expect(area.host.textContent).toBe('');
    expect(slot).not.toHaveBeenCalled(); expect(defaultRender).not.toHaveBeenCalled();
  });

  it('preserves numeric zero instead of treating it as empty', () => {
    const area = mountArea({ payload: { value: 'value' }, render: () => 0, defaultRender: () => 'unexpected' });
    expect(area.host.textContent).toBe('0');
  });

  it.each([
    () => [],
    () => [h(Comment)],
    () => false,
    () => null,
    () => undefined,
  ])('keeps an explicitly present empty/comment/conditional slot empty', (slot) => {
    const defaultRender = vi.fn(() => 'unexpected');
    const area = mountArea({ payload: { value: 'value' }, slot, defaultRender });
    expect(area.host.textContent).toBe(''); expect(defaultRender).not.toHaveBeenCalled();
  });

  it('refreshes a conditional slot using the parent reactive scope and does not substitute defaults', async () => {
    const shown = ref(true);
    const defaultRender = vi.fn(() => 'unexpected');
    const area = mountArea({ payload: { value: 'value' }, slot: () => shown.value ? h('b', 'visible') : [h(Comment)], defaultRender });
    expect(area.host.textContent).toBe('visible');
    shown.value = false; await nextTick();
    expect(area.host.textContent).toBe(''); expect(defaultRender).not.toHaveBeenCalled();
  });

  it('retains helper component identity and reads the current payload/default factory after replacement', async () => {
    const helpers: CominsContentSlotPayload['DefaultContent'][] = [];
    const values: string[] = [];
    const slot = ({ value, DefaultContent }: Payload & CominsContentSlotPayload) => {
      helpers.push(DefaultContent); values.push(value); return h(DefaultContent);
    };
    const area = mountArea({ payload: { value: 'first' }, slot, defaultRender: () => 'default-first' });
    expect(area.host.textContent).toBe('default-first');
    await area.update({ payload: { value: 'second' }, defaultRender: () => 'default-second' });
    expect(area.host.textContent).toBe('default-second');
    expect(values).toEqual(['first', 'second']); expect(helpers[1]).toBe(helpers[0]);
    expect(area.errors).toEqual([]);
  });

  it('deeply copies cached default VNodes and supports repeated helper placement without recursive custom render', () => {
    const original = h('section', [h('span', 'nested')]);
    const defaults = vi.fn(() => original);
    const copies: VNode[] = [];
    const slot = vi.fn((payload: Payload & CominsContentSlotPayload) => {
      copies.push(payload.defaultContent as VNode, payload.defaultContent as VNode);
      return h('div', [copies[0], copies[1], h(payload.DefaultContent)]);
    });
    const area = mountArea({ payload: { value: 'value' }, slot, defaultRender: defaults });
    expect(area.host.textContent).toBe('nestednestednested');
    expect(copies[0]).not.toBe(original); expect(copies[1]).not.toBe(copies[0]);
    expect((copies[0]?.children as VNode[])[0]).not.toBe((copies[1]?.children as VNode[])[0]);
    expect(defaults).toHaveBeenCalledTimes(1); expect(slot).toHaveBeenCalledTimes(1);
    expect(area.errors).toEqual([]);
  });

  it('preserves a user component draft and focused input across helper payload changes', async () => {
    let setups = 0;
    const Draft = defineComponent({
      props: { label: { type: String, required: true } },
      setup(props) {
        setups += 1;
        const draft = ref('initial');
        return () => h('input', { value: draft.value, 'aria-label': props.label,
          onInput: (event: Event) => { draft.value = (event.target as HTMLInputElement).value; } });
      },
    });
    const slot = ({ DefaultContent }: Payload & CominsContentSlotPayload) => h(DefaultContent);
    const area = mountArea({ payload: { value: 'first' }, slot, defaultRender: () => h(Draft, { label: 'first' }) });
    const input = area.host.querySelector('input')!;
    input.focus(); input.value = 'user draft'; input.dispatchEvent(new Event('input', { bubbles: true })); await nextTick();
    await area.update({ payload: { value: 'second' }, defaultRender: () => h(Draft, { label: 'second' }) });
    expect(area.host.querySelector('input')).toBe(input);
    expect(input.value).toBe('user draft'); expect(input.getAttribute('aria-label')).toBe('second');
    expect(document.activeElement).toBe(input); expect(setups).toBe(1); expect(area.errors).toEqual([]);
  });

  it('propagates custom callback exceptions to Vue error handling without invoking fallback paths', () => {
    const error = new Error('custom render failed');
    const slot = vi.fn(() => 'unexpected');
    const defaultRender = vi.fn(() => 'unexpected');
    const area = mountArea({ payload: { value: 'value' }, render: () => { throw error; }, slot, defaultRender });
    expect(area.errors).toEqual([error]); expect(slot).not.toHaveBeenCalled(); expect(defaultRender).not.toHaveBeenCalled();
  });

  it('does not swallow a default formatter exception or retry custom content recursively', () => {
    const error = new Error('default formatter failed');
    const render = vi.fn(() => undefined);
    const slot = vi.fn(() => 'unexpected');
    const defaultRender = vi.fn(() => { throw error; });
    const area = mountArea({ payload: { value: 'value' }, render, slot, defaultRender });
    expect(area.errors).toEqual([error]); expect(render).toHaveBeenCalledTimes(1);
    expect(defaultRender).toHaveBeenCalledTimes(1); expect(slot).not.toHaveBeenCalled();
  });
});
