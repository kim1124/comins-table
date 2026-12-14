import { describe, expect, it, vi } from 'vitest';
import { createVueStateBridge } from '../src/vue/state';
import type { CominsTableProps } from '../src/vue/types';

type Row = { id: string | number; name: string };
function setup() {
  const input: CominsTableProps<Row> = { data: [], columns: [{ field: 'name', label: 'Name' }], getRowId: row => row.id,
    tree: { nodes: [{ item: { id: 'parent', name: 'Parent' }, expand: true, children: [{ item: { id: 1, name: 'Numeric child' } }] },
      { item: { id: '1', name: 'String sibling' } }] } };
  const selection = vi.fn(), tree = vi.fn();
  const bridge = createVueStateBridge(input, { onChangeSelection: selection, onChangeTreeData: tree });
  return { bridge, input, selection, tree };
}

function selectChild(view: ReturnType<typeof setup>) {
  view.bridge.ref.setSelectedRow(1);
  view.bridge.commit(current => ({ ...current, selection: { ...current.selection,
    cell: { rowId: 1, columnId: 'name' }, cells: [{ rowId: 1, columnId: 'name' }],
    range: { anchor: { rowId: 1, columnId: 'name' }, focus: { rowId: 1, columnId: 'name' } },
  } }));
  expect(view.bridge.ref.getSelection().rowIds).toEqual([1]);
  expect(view.bridge.ref.getSelectedRows()).toEqual([{ id: 1, name: 'Numeric child' }]);
  expect(view.bridge.ref.getSelectedCells()).toEqual([{ rowId: 1, columnId: 'name', value: 'Numeric child' }]);
  view.selection.mockClear();
}

function expectEmpty(view: ReturnType<typeof setup>) {
  expect(view.bridge.ref.getSelection()).toEqual({ rowIds: [], cell: null, cells: [], range: null });
  expect(view.bridge.ref.getSelectedRows()).toEqual([]);
  expect(view.bridge.ref.getSelectedCells()).toEqual([]);
}

describe('Vue Tree visible-selection reconciliation matches the React visible-row boundary', () => {
  it.each(['toggle', 'fold'] as const)('clears hidden typed-ID row/cell selection once on %s and never restores it on expansion or parent echo', mode => {
    const view = setup(); selectChild(view);
    if (mode === 'toggle') view.bridge.toggleTree('parent'); else view.bridge.ref.fold(['parent']);
    expect(view.bridge.getRows().map(row => row.rowId)).toEqual(['parent', '1']);
    expectEmpty(view); expect(view.selection).toHaveBeenCalledTimes(1);
    expect(view.selection).toHaveBeenLastCalledWith({ rowIds: [], cell: null, cells: [], range: null });
    const cleared = view.bridge.state.value.selection;
    view.bridge.syncInput({ ...view.input, tree: { ...view.input.tree!, nodes: view.bridge.getTreeNodes()! } });
    expect(view.bridge.state.value.selection).toBe(cleared); expect(view.selection).toHaveBeenCalledTimes(1);
    view.bridge.ref.expand(['parent']); expectEmpty(view);
    expect(view.bridge.state.value.selection).toBe(cleared); expect(view.selection).toHaveBeenCalledTimes(1);
    expect(view.bridge.getRows().map(row => row.rowId)).toEqual(['parent', 1, '1']);
    view.bridge.dispose();
  });

  it('reconciles externally folded nodes even when all underlying item IDs still exist', () => {
    const view = setup(); selectChild(view);
    const nodes = view.input.tree!.nodes.map(node => node.item.id === 'parent' ? { ...node, expand: false } : node);
    view.bridge.syncInput({ ...view.input, tree: { ...view.input.tree!, nodes } });
    expect(view.bridge.state.value.rowIds).toEqual(['parent', 1, '1']);
    expectEmpty(view); expect(view.selection).toHaveBeenCalledTimes(1);
    view.bridge.dispose();
  });

  it('preserves selection identity and callback silence for no-op expansion and already-empty visibility changes', () => {
    const view = setup(), empty = view.bridge.state.value.selection;
    view.bridge.ref.expand(['parent']); view.bridge.ref.fold([]);
    expect(view.bridge.state.value.selection).toBe(empty); expect(view.selection).not.toHaveBeenCalled(); expect(view.tree).not.toHaveBeenCalled();
    view.bridge.ref.fold(['parent']); expect(view.bridge.state.value.selection).toBe(empty);
    view.bridge.ref.expand(['parent']); expect(view.bridge.state.value.selection).toBe(empty); expect(view.selection).not.toHaveBeenCalled();
    view.bridge.ref.setSelectedRow(2); const selected = view.bridge.state.value.selection; view.selection.mockClear(); view.tree.mockClear();
    view.bridge.ref.expand(['parent']); view.bridge.ref.expand([]);
    expect(view.bridge.state.value.selection).toBe(selected); expect(view.selection).not.toHaveBeenCalled(); expect(view.tree).not.toHaveBeenCalled();
    view.bridge.dispose();
  });
});
