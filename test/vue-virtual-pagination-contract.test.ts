import { expect, it } from 'vitest';
import { createVueStateBridge } from '../src/vue/state';
import type { CominsTableProps } from '../src/vue/types';
type Row = { id: number; name: string };
const base: CominsTableProps<Row> = { data: Array.from({ length: 400 }, (_, id) => ({ id, name: `Row ${id}` })), columns: [{ field: 'name', label: 'Name' }], getRowId: row => row.id, pagination: { pageIndex: 1, pageSize: 100 } };

it.each(['plain', 'infinite', 'lazy'] as const)('windows the complete controlled dataset rather than a pagination slice in virtual %s mode', mode => {
  const bridge = createVueStateBridge({ ...base, virtualized: true, ...(mode === 'infinite' ? { infiniteScroll: true } : mode === 'lazy' ? { lazyLoad: true } : {}) });
  expect(bridge.getRows()).toHaveLength(400);
  expect(bridge.getRows()[0]!.rowId).toBe(0); expect(bridge.getRows().at(-1)!.rowId).toBe(399);
  bridge.dispose();
});

it('retains the existing non-virtual controlled page projection', () => {
  const bridge = createVueStateBridge(base);
  expect(bridge.getRows()).toHaveLength(100);
  expect(bridge.getRows()[0]!.rowId).toBe(100); expect(bridge.getRows().at(-1)!.rowId).toBe(199);
  bridge.dispose();
});
