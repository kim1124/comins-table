// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { validateVueTableInput } from '../src/vue/model';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: string | number; name: string };
const data: Row[] = [{ id: 1, name: 'Numeric' }, { id: '1', name: 'String' }];
const base: CominsTableProps<Row> = { data, columns: [{ field: 'name', label: 'Name' }], getRowId: row => row.id };
const cleanups: Array<() => void> = [];
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

async function mount(extra: Partial<CominsTableProps<Row>> = {}) {
  const input = shallowRef<CominsTableProps<Row>>({ ...base,
    renderRowDetail: ({ row }) => h('input', { 'data-detail-input': String(row.id), value: row.data.name }), ...extra });
  const errors: unknown[] = [];
  const changed = vi.fn();
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => h(CominsTable<Row>, { ...input.value, onChangeExpandedRowIds: changed }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host); await nextTick();
  let closed = false;
  const close = () => { if (!closed) { closed = true; app.unmount(); host.remove(); } };
  cleanups.push(close);
  const toggle = () => host.querySelector<HTMLButtonElement>('.comins-row-detail-expander')!;
  return { input, errors, host, changed, toggle, close };
}

describe('Vue Detail height normalization (G02)', () => {
  it.each([undefined, 0, -1, NaN, Infinity, -Infinity])('uses automatic content for omitted or invalid numeric height %s', async height => {
    const props = { ...base, rowDetailHeight: height };
    expect(() => validateVueTableInput(props)).not.toThrow();
    const view = await mount({ rowDetailHeight: height, expandedRowIds: [1] });
    expect(view.errors).toEqual([]);
    const detail = view.host.querySelector<HTMLElement>('.comins-table__row-detail')!;
    expect(detail).not.toBeNull(); expect(detail.style.height).toBe('');
    expect(view.host.querySelector('[data-comins-detail-key]')).not.toBeNull();
  });

  it.each([240, 960])('preserves a finite positive fixed height of %spx', async height => {
    const view = await mount({ rowDetailHeight: height, expandedRowIds: [1] });
    expect(view.host.querySelector<HTMLElement>('.comins-table__row-detail')!.style.height).toBe(`${height}px`);
    expect(view.host.querySelector('[data-comins-detail-key]')).toBeNull();
    expect(view.errors).toEqual([]);
  });

  it('does not evaluate a height callback for collapsed or inert Detail content', async () => {
    const height = vi.fn(() => 80);
    const view = await mount({ rowDetailHeight: height, expandedRowIds: [] });
    expect(height).not.toHaveBeenCalled();
    view.input.value = { ...view.input.value, renderRowDetail: undefined, expandedRowIds: [1] };
    await nextTick();
    expect(height).not.toHaveBeenCalled(); expect(view.errors).toEqual([]);
  });
});

describe('Vue Detail disclosure and region relationships (G03)', () => {
  it('links a mounted region in both directions and removes controls on controlled collapse', async () => {
    const view = await mount({ rowDetailHeight: 80 });
    const toggle = view.toggle();
    expect(toggle.id).not.toBe('');
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.hasAttribute('aria-controls')).toBe(false);
    view.input.value = { ...view.input.value, expandedRowIds: [1] }; await nextTick();
    const region = view.host.querySelector<HTMLElement>('[role="region"][aria-labelledby]')!;
    expect(region).not.toBeNull(); expect(region.id).not.toBe('');
    expect(toggle.getAttribute('aria-controls')).toBe(region.id);
    expect(region.getAttribute('aria-labelledby')).toBe(toggle.id);
    const regionId = region.id;
    view.input.value = { ...view.input.value, expandedRowIds: [] }; await nextTick();
    expect(view.host.querySelector('[role="region"][aria-labelledby]')).toBeNull();
    expect(toggle.hasAttribute('aria-controls')).toBe(false);
    expect(document.getElementById(regionId)).toBeNull(); expect(view.errors).toEqual([]);
  });

  it('keeps typed numeric/string owner IDs unique across separate Vue applications', async () => {
    const first = await mount({ rowDetailHeight: 80, expandedRowIds: [1, '1'] });
    const second = await mount({ rowDetailHeight: 80, expandedRowIds: [1, '1'] });
    const ids: string[] = [];
    for (const view of [first, second]) {
      const toggles = [...view.host.querySelectorAll<HTMLButtonElement>('.comins-row-detail-expander')];
      const regions = [...view.host.querySelectorAll<HTMLElement>('[role="region"][aria-labelledby]')];
      expect(toggles).toHaveLength(2); expect(regions).toHaveLength(2);
      for (const toggle of toggles) {
        expect(toggle.id).not.toBe('');
        const region = document.getElementById(toggle.getAttribute('aria-controls')!)!;
        expect(view.host.contains(region)).toBe(true);
        expect(region.getAttribute('aria-labelledby')).toBe(toggle.id);
      }
      ids.push(...toggles.map(node => node.id), ...regions.map(node => node.id));
      expect(view.errors).toEqual([]);
    }
    expect(new Set(ids).size).toBe(8);
  });

  it('returns focused Detail content to its surviving disclosure on collapse', async () => {
    const view = await mount({ rowDetailHeight: 80, expandedRowIds: [1] });
    view.host.querySelector<HTMLInputElement>('[data-detail-input]')!.focus();
    view.input.value = { ...view.input.value, expandedRowIds: [] }; await nextTick();
    expect(document.activeElement).toBe(view.toggle()); expect(view.errors).toEqual([]);
  });

  it('keeps dormant IDs while removing off-page and deleted owner relationships', async () => {
    const view = await mount({ rowDetailHeight: 80, expandedRowIds: [1], pagination: { pageIndex: 0, pageSize: 1 } });
    const id = view.toggle().getAttribute('aria-controls')!;
    expect(document.getElementById(id)).not.toBeNull();
    view.input.value = { ...view.input.value, pagination: { pageIndex: 1, pageSize: 1 } }; await nextTick();
    expect(document.getElementById(id)).toBeNull();
    expect(view.toggle().hasAttribute('aria-controls')).toBe(false);
    expect(view.input.value.expandedRowIds).toEqual([1]);
    view.input.value = { ...view.input.value, pagination: { pageIndex: 0, pageSize: 1 } }; await nextTick();
    expect(view.toggle().getAttribute('aria-controls')).toBe(id);
    view.input.value = { ...view.input.value, data: [] }; await nextTick();
    expect(document.getElementById(id)).toBeNull(); expect(view.errors).toEqual([]);
  });

  it('cancels pending Detail focus restoration on unmount', async () => {
    const frames = new Map<number, FrameRequestCallback>(); let nextFrame = 0;
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation(callback => { frames.set(++nextFrame, callback); return nextFrame; });
    vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(id => { frames.delete(id); });
    const view = await mount({ rowDetailHeight: 80, expandedRowIds: [1] });
    view.host.querySelector<HTMLInputElement>('[data-detail-input]')!.focus();
    view.input.value = { ...view.input.value, expandedRowIds: [] }; await nextTick();
    expect(frames.size).toBeGreaterThan(0);
    view.close(); expect(frames.size).toBe(0);
  });
});
