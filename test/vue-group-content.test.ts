// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: string; groupId: string; amount: number };
type Group = { id: string; label: string };
const groups: Group[] = [{ id: 'product', label: 'Product' }, { id: 'empty', label: 'Empty' }, { id: 'platform', label: 'Platform' }];
const rows: Row[] = [
  { id: 'a', groupId: 'product', amount: 10 },
  { id: 'b', groupId: 'platform', amount: 20 },
  { id: 'c', groupId: 'product', amount: 30 },
];
const base: CominsTableProps<Row> = {
  data: rows, columns: [{ field: 'amount', label: 'Amount' }], getRowId: row => row.id,
  rowGrouping: {
    groups, getGroupId: group => (group as Group).id, getGroupLabel: group => (group as Group).label,
    getRowGroupId: row => row.groupId, expandedGroupIds: [], aggregations: { amount: 'avg' },
  },
};
const cleanups: Array<() => void> = [];
async function mount(props: CominsTableProps<Row>) {
  const input = shallowRef(props);
  const host = document.createElement('div');
  document.body.append(host);
  const errors: unknown[] = [];
  const app = createApp({ render: () => h(CominsTable<Row>, input.value) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  return { input, host, errors, headings: () => [...host.querySelectorAll<HTMLTableRowElement>('tr.comins-table__group-row')] };
}
afterEach(() => { for (const close of cleanups.splice(0)) close(); vi.restoreAllMocks(); });

describe('Vue Group custom content and finite row style match the React card', () => {
  it('applies class and CSS variables with the actual group index, emptiness and aggregate payload', async () => {
    const getGroupRowProps = vi.fn(({ groupId, isEmpty }: { groupId: string | number; isEmpty: boolean }) => ({
      class: 'row-grouping-custom-group-row',
      style: { '--comins-table-group-row-background': isEmpty ? '#e2e8f0' : groupId === 'product' ? '#cbd5e1' : '#dbeafe',
        '--comins-table-group-row-color': '#0f172a' },
    }));
    const view = await mount({ ...base, rowGrouping: { ...base.rowGrouping!, getGroupRowProps } });
    expect(view.headings()).toHaveLength(3);
    expect(view.headings().every(row => row.classList.contains('row-grouping-custom-group-row'))).toBe(true);
    expect(view.headings().map(row => row.style.getPropertyValue('--comins-table-group-row-background')))
      .toEqual(['#cbd5e1', '#e2e8f0', '#dbeafe']);
    expect(getGroupRowProps).toHaveBeenCalledWith(expect.objectContaining({
      group: groups[0], groupId: 'product', groupIndex: 0, isEmpty: false, rowCount: 2,
      expanded: false, aggregateValues: { amount: 20 },
    }));
    expect(getGroupRowProps).toHaveBeenCalledWith(expect.objectContaining({
      group: groups[1], groupId: 'empty', groupIndex: 1, isEmpty: true, rowCount: 0,
      expanded: false, aggregateValues: { amount: null },
    }));
    expect(view.errors).toEqual([]);
  });

  it('passes index and emptiness to existing VNode content and refreshes after explicit group reorder', async () => {
    const content = vi.fn(({ groupId, groupIndex, isEmpty, rowCount }: {
      groupId: string | number; groupIndex: number; isEmpty: boolean; rowCount: number;
    }) => h('strong', `${groupIndex + 1}. ${groupId} / ${rowCount} / ${isEmpty}`));
    const view = await mount({ ...base, rowGrouping: { ...base.rowGrouping!, renderGroupContent: content } });
    expect(view.headings().map(row => row.querySelector('strong')?.textContent))
      .toEqual(['1. product / 2 / false', '2. empty / 0 / true', '3. platform / 1 / false']);
    view.input.value = { ...view.input.value, rowGrouping: { ...view.input.value.rowGrouping!, groups: [groups[2]!, groups[0]!, groups[1]!] } };
    await nextTick();
    expect(view.headings().map(row => row.querySelector('strong')?.textContent))
      .toEqual(['1. platform / 1 / false', '2. product / 2 / false', '3. empty / 0 / true']);
    expect(groups.map(group => group.id)).toEqual(['product', 'empty', 'platform']);
    expect(view.errors).toEqual([]);
  });

  it('refreshes immutable row counts and replacement style callbacks without removing owned disclosure or native actions', async () => {
    const action = vi.fn();
    const getGroupRowProps = vi.fn(() => ({ class: 'prior-group', style: { color: 'red' } }));
    const view = await mount({ ...base, rowGrouping: { ...base.rowGrouping!, getGroupRowProps,
      onChangeExpandedGroupIds: vi.fn(),
      renderGroupContent: ({ groupId }) => h('button', { type: 'button', onClick: action }, `Rename ${groupId}`),
    } });
    expect(view.headings()[0]!.classList.contains('prior-group')).toBe(true);
    view.headings()[0]!.querySelector<HTMLButtonElement>('.comins-row-group-content button')!.click();
    expect(action).toHaveBeenCalledTimes(1);
    expect(view.host.querySelectorAll('tr[aria-selected="true"]')).toHaveLength(0);
    const latest = vi.fn(({ rowCount }: { rowCount: number }) => rowCount ? { class: 'latest-group', style: { color: 'blue' } } : undefined);
    view.input.value = { ...view.input.value, data: rows.filter(row => row.groupId !== 'product'),
      rowGrouping: { ...view.input.value.rowGrouping!, getGroupRowProps: latest } };
    await nextTick();
    expect(view.headings()[0]!.classList.contains('prior-group')).toBe(false);
    expect(view.headings()[0]!.classList.contains('latest-group')).toBe(false);
    expect(view.headings()[0]!.style.color).toBe('');
    expect(view.headings()[2]!.classList.contains('latest-group')).toBe(true);
    expect(view.headings()[2]!.style.color).toBe('blue');
    expect(view.headings()[0]!.querySelector('button[aria-label="Toggle group product"]')).not.toBeNull();
    expect(latest).toHaveBeenCalledWith(expect.objectContaining({ groupId: 'product', rowCount: 0, isEmpty: true }));
    expect(rows).toHaveLength(3);
    expect(view.errors).toEqual([]);
  });

  it('shows default label, one count and each non-null column-labelled aggregate without a custom renderer', async () => {
    const view = await mount(base);
    const first = view.headings()[0]!;
    expect(first.querySelector('.comins-row-group-label')?.textContent).toBe('Product');
    expect(first.querySelector('.comins-row-group-count')?.textContent).toBe('2 Rows');
    expect([...first.querySelectorAll('.comins-row-group-aggregate')].map(node => node.textContent)).toEqual(['Amount: 20']);
    expect(view.headings()[1]!.querySelectorAll('.comins-row-group-aggregate')).toHaveLength(0);
    expect(view.headings()[1]!.querySelector('.comins-row-group-count')?.textContent).toBe('0 Rows');
    expect(view.errors).toEqual([]);
  });

  it('does not append default label, count or aggregate to custom VNode content', async () => {
    const view = await mount({ ...base, rowGrouping: { ...base.rowGrouping!,
      renderGroupContent: ({ rowCount, aggregateValues }) => h('strong', `${rowCount} Rows · Avg ${aggregateValues.amount ?? '-'}`),
    } });
    const content = view.headings()[0]!.querySelector('.comins-row-group-content')!;
    expect(content.textContent).toBe('2 Rows · Avg 20');
    expect(content.querySelectorAll('.comins-row-group-label, .comins-row-group-count, .comins-row-group-aggregate')).toHaveLength(0);
    expect(view.errors).toEqual([]);
  });

  it.each([undefined, null, false, ''] as const)('keeps the custom renderer branch intentionally empty for %s', async value => {
    const view = await mount({ ...base, rowGrouping: { ...base.rowGrouping!, renderGroupContent: () => value } });
    expect(view.headings().map(row => row.querySelector('.comins-row-group-content')!.textContent)).toEqual(['', '', '']);
    expect(view.host.querySelectorAll('.comins-row-group-count, .comins-row-group-aggregate')).toHaveLength(0);
    expect(view.headings()[0]!.querySelector('button[aria-label="Toggle group product"]')).not.toBeNull();
    expect(view.errors).toEqual([]);
  });

  it('retains an intentional zero from the custom renderer without default decoration', async () => {
    const view = await mount({ ...base, rowGrouping: { ...base.rowGrouping!, renderGroupContent: () => 0 } });
    expect(view.headings().map(row => row.querySelector('.comins-row-group-content')!.textContent)).toEqual(['0', '0', '0']);
    expect(view.errors).toEqual([]);
  });
});
