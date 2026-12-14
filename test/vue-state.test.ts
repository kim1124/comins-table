import { effectScope, shallowReactive } from 'vue';
import { describe, expect, it } from 'vitest';
import { selectRows, setCominsSortModel, updateCominsRows } from '../src/core';
import { createVueStateBridge, useVueStateBridge, type VueStateCallbacks } from '../src/vue/state';
import type { CominsTableColumn, CominsTableProps } from '../src/vue/types';

type Row = { id: string | number; score: number; name: string };
const data: Row[] = [{ id: 'a', score: 3, name: 'Alpha' }, { id: 'b', score: 1, name: 'Beta' }, { id: 'c', score: 2, name: 'Gamma' }];
const columns: CominsTableColumn<Row>[] = [{ field: 'score', label: 'Score', sort: true }, { field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
const input: CominsTableProps<Row> = { data, columns, getRowId };
const callbacks = (events: string[]): VueStateCallbacks<Row> => ({
  onChangeData: () => { events.push('data'); }, onChangeSelection: () => { events.push('selection'); },
  onChangeColumnLayout: () => { events.push('layout'); }, onChangeSort: () => { events.push('sort'); },
  onChangeSortModel: () => { events.push('sort-model'); },
});

describe('Vue Core state bridge', () => {
  it('implements completed commands and computes consecutive commands before parent reflection', () => {
    const bridge = createVueStateBridge(input);
    expect(Object.keys(bridge.ref).sort()).toEqual([
      'clearSort', 'copySelection', 'expand', 'expandGroups', 'fillSelection', 'fold', 'foldGroups', 'getColumnLayout', 'getSelectedCells', 'getSelectedRows', 'getSelection', 'getSortModel', 'getSortState',
      'setColumnLayout', 'setMoveTargetRow', 'setSelectedRow', 'setSelectedRows', 'setSortModel', 'setSortState',
    ]);
    bridge.ref.setSortState({ columnId: 'score', direction: 'asc' });
    bridge.ref.setSortState({ columnId: 'score', direction: 'desc' });
    bridge.ref.setSelectedRow(0);
    expect(bridge.ref.getSortState()).toEqual({ columnId: 'score', direction: 'desc' });
    expect(bridge.ref.getSelection().rowIds).toEqual(['a']);
    expect(bridge.getRows().map(row => [row.rowId, row.visibleIndex, row.dataIndex])).toEqual([
      ['a', 0, 0], ['c', 1, 2], ['b', 2, 1],
    ]);
    bridge.ref.clearSort();
    expect(bridge.ref.getSortModel()).toEqual([]);
  });

  it('selects sorted visible indexes while returning selected data in original order', () => {
    const typedData: Row[] = [{ id: 1, score: 2, name: 'Number' }, { id: '1', score: 1, name: 'String' }];
    const bridge = createVueStateBridge({ ...input, data: typedData });
    bridge.ref.setSortState({ columnId: 'score', direction: 'asc' });
    expect(bridge.getRows().map(row => row.key)).toEqual(['data:string:1', 'data:number:1']);
    bridge.ref.setSelectedRow(0);
    expect(bridge.ref.getSelection().rowIds).toEqual(['1']);
    bridge.ref.setSelectedRows([0, 1, -1, 99]);
    expect(bridge.ref.getSelection().rowIds).toEqual(['1', 1]);
    expect(bridge.ref.getSelectedRows()).toEqual(typedData);
    expect(bridge.ref.getSelectedRows()).not.toBe(typedData);
  });

  it('returns selection and sort snapshots that cannot mutate internal state', () => {
    const bridge = createVueStateBridge(input);
    bridge.ref.setSelectedRow(0);
    bridge.ref.setSortState({ columnId: 'score', direction: 'asc' });
    bridge.ref.getSelection().rowIds.length = 0;
    bridge.commit(current => ({ ...current, selection: { ...current.selection,
      cell: { rowId: 'a', columnId: 'score' },
      cells: [{ rowId: 'a', columnId: 'score' }],
      range: { anchor: { rowId: 'a', columnId: 'score' }, focus: { rowId: 'b', columnId: 'score' } },
    } }));
    const selection = bridge.ref.getSelection();
    selection.cell!.columnId = 'name';
    selection.cells![0]!.columnId = 'name';
    selection.range!.focus.rowId = 'c';
    const sort = bridge.ref.getSortState()!;
    sort.direction = 'desc';
    const model = bridge.ref.getSortModel();
    model[0]!.direction = 'desc';
    expect(bridge.ref.getSelection().rowIds).toEqual(['a']);
    expect(bridge.ref.getSelection().cell?.columnId).toBe('score');
    expect(bridge.ref.getSelection().cells?.[0]?.columnId).toBe('score');
    expect(bridge.ref.getSelection().range?.focus.rowId).toBe('b');
    expect(bridge.ref.getSortState()?.direction).toBe('asc');
  });

  it('notifies only actual changes in the established order, without a duplicated sort callback', () => {
    const events: string[] = [];
    const bridge = createVueStateBridge(input, callbacks(events));
    bridge.commit(current => {
      const next = setCominsSortModel(selectRows(updateCominsRows(current,
        [{ id: 'a', patch: { score: 9 } }]), ['a']), [{ columnId: 'score', direction: 'asc' }]);
      return { ...next, columnState: { ...next.columnState, score: { width: 100 } } };
    }, { columnLayoutChanged: true });
    expect(events).toEqual(['data', 'selection', 'layout', 'sort', 'sort-model']);
    events.length = 0;
    bridge.ref.setSortModel([{ columnId: 'score', direction: 'asc' }]);
    expect(events).toEqual([]);
  });

  it('preserves pending local data for unchanged parent references and accepts a new parent reference authoritatively', () => {
    const events: string[] = [];
    const bridge = createVueStateBridge(input, callbacks(events));
    bridge.commit(current => updateCominsRows(current, [{ id: 'a', patch: { score: 9 } }]));
    const pendingRows = bridge.state.value.rows;
    events.length = 0;
    bridge.syncInput({ ...input }); // Parent delay/rejection: the old reference is still present.
    expect(bridge.state.value.rows).toBe(pendingRows);
    expect(events).toEqual([]);
    const replacement = data.map(row => ({ ...row, score: 5 }));
    bridge.syncInput({ ...input, data: replacement });
    expect(bridge.state.value.rows).toBe(replacement);
    expect(events).toEqual([]); // Props do not echo data or layout.
  });

  it('preserves selection on same-ID replacement, then clears removed selection and obsolete sorts', () => {
    const events: string[] = [];
    const bridge = createVueStateBridge(input, callbacks(events));
    bridge.ref.setSelectedRow(0);
    bridge.ref.setSortState({ columnId: 'score', direction: 'asc' });
    const selection = bridge.state.value.selection;
    const replacement = data.map(row => ({ ...row, name: 'Updated' }));
    bridge.syncInput({ ...input, data: replacement });
    expect(bridge.state.value.selection).toBe(selection);
    events.length = 0;
    bridge.syncInput({ ...input, data: replacement.slice(1), columns: [columns[1]!] });
    expect(bridge.ref.getSelection().rowIds).toEqual([]);
    expect(bridge.ref.getSortModel()).toEqual([]);
    expect(events).toEqual(['selection', 'sort', 'sort-model']);
  });

  it('remembers column identity/order and replaces UI callbacks without restoring old external data', () => {
    const bridge = createVueStateBridge(input);
    bridge.commit(current => ({ ...current, columnOrder: ['name', 'score'] }));
    bridge.syncInput({ ...input, columns: [columns[1]!] });
    bridge.syncInput({ ...input, columns: [{ field: 'score', label: 'New score', sort: true,
      cell: { format: payload => payload.value.toFixed(1) } }, columns[1]!] });
    expect(bridge.state.value.columnOrder).toEqual(['name', 'score']);
    expect(bridge.columns.value[0]!.label).toBe('New score');
    expect(bridge.state.value.rows).toBe(data);
  });

  it('reconciles getRowId replacement and never echoes data/layout during input sync', () => {
    const events: string[] = [];
    const bridge = createVueStateBridge(input, callbacks(events));
    bridge.ref.setSelectedRow(0);
    events.length = 0;
    bridge.syncInput({ ...input, getRowId: row => `new:${row.id}`, showHeader: false });
    expect(bridge.state.value.rowIds).toEqual(['new:a', 'new:b', 'new:c']);
    expect(bridge.state.value.showHeader).toBe(false);
    expect(events).toEqual(['selection']);
  });

  it('handles synchronous parent data reflection without duplicate notifications', () => {
    const events: string[] = [];
    const bridge = createVueStateBridge(input, {
      ...callbacks(events),
      onChangeData: nextData => { events.push('data'); bridge.syncInput({ ...input, data: nextData }); },
    });
    bridge.commit(current => updateCominsRows(current, [{ id: 'a', patch: { score: 9 } }]));
    expect(events).toEqual(['data']);
    expect(bridge.state.value.rows[0]!.score).toBe(9);
  });

  it('watches replacement references synchronously and releases watcher/data references on scope disposal', () => {
    const externalRows = [...data];
    const props = shallowReactive<CominsTableProps<Row>>({ ...input, data: externalRows });
    const events: string[] = [];
    const scope = effectScope();
    const bridge = scope.run(() => useVueStateBridge(() => props, callbacks(events)))!;
    expect(bridge.state.value.rows).toBe(externalRows);
    bridge.ref.setSelectedRow(0);
    externalRows.push({ id: 'd', score: 4, name: 'Delta' });
    expect(bridge.state.value.rowIds).toEqual(['a', 'b', 'c']); // No deep observer.
    props.data = [...externalRows];
    expect(bridge.state.value.rowIds).toEqual(['a', 'b', 'c', 'd']);
    expect(bridge.ref.getSelection().rowIds).toEqual([]);
    scope.stop();
    events.length = 0;
    props.data = [...data];
    expect(bridge.state.value.rows).toEqual([]);
    expect(bridge.columns.value).toEqual([]);
    expect(() => bridge.ref.setSelectedRow(0)).toThrow('disposed');
    expect(events).toEqual([]);
  });
  it('restores Core order/width/visibility, emits layout and returns isolated snapshots', () => {
    const events: string[] = [];
    const bridge = createVueStateBridge(input, callbacks(events));
    bridge.ref.setColumnLayout({ order: ['name', 'score'], columns: { score: { width: 240, hidden: true } } });
    expect(bridge.state.value.columnOrder).toEqual(['name', 'score']);
    expect(bridge.state.value.columnState.score).toMatchObject({ width: 240, hidden: true });
    expect(events).toEqual(['layout']);
    const snapshot = bridge.ref.getColumnLayout();
    snapshot.columns.score!.width = 999;
    snapshot.order.reverse();
    expect(bridge.ref.getColumnLayout().columns.score!.width).toBe(240);
    expect(bridge.ref.getColumnLayout().order).toEqual(['name', 'score']);
    bridge.syncInput({ ...input, data: [...data] });
    expect(bridge.ref.getColumnLayout().columns.score!.width).toBe(240);
    expect(events).toEqual(['layout']);
    expect(() => bridge.ref.setColumnLayout({ order: [], columns: { score: { pinned: 'invalid' as never } } })).toThrow('Invalid Vue column pin');
    expect(() => bridge.ref.setColumnLayout({ order: [], columns: {}, groups: { group: { pinned: 'invalid' as never } } })).toThrow('Invalid Vue column pin');
    expect(events).toEqual(['layout']);
    bridge.dispose();
    expect(() => bridge.ref.setColumnLayout({ order: [], columns: {} })).toThrow('disposed');
  });

  it('does not let layout listeners mutate retained Core column state', () => {
    const bridge = createVueStateBridge(input, { onChangeColumnLayout: layout => { layout.columns.score!.width = 999; layout.order.reverse(); } });
    bridge.ref.setColumnLayout({ order: ['name', 'score'], columns: { score: { width: 200 } } });
    expect(bridge.ref.getColumnLayout().columns.score!.width).toBe(200);
    expect(bridge.ref.getColumnLayout().order).toEqual(['name', 'score']);
  });

  it('projects groups without UI metadata, restores group visibility and isolates group snapshots', () => {
    const groups = [{ id: 'pair', label: 'Pair', children: ['score', 'name'] }];
    const events: string[] = [];
    const bridge = createVueStateBridge({ ...input, columnGroups: groups }, callbacks(events));
    expect(bridge.state.value.columnGroups[0]!.children).not.toBe(groups[0]!.children);
    bridge.ref.setColumnLayout({ order: ['name', 'score'], columns: {}, groups: { pair: { hidden: true } } });
    const layout = bridge.ref.getColumnLayout();
    layout.groups!.pair!.hidden = false;
    expect(bridge.ref.getColumnLayout().groups!.pair!.hidden).toBe(true);
    bridge.syncInput({ ...input, columnGroups: [{ ...groups[0]!, label: 'Updated' }] });
    expect(bridge.state.value.columnGroups[0]!.label).toBe('Updated');
    expect(bridge.ref.getColumnLayout().groups!.pair!.hidden).toBe(true);
    expect(events).toEqual(['layout']);
    bridge.syncInput(input);
    expect(bridge.state.value.columnGroups).toEqual([]);
  });

});

it('projects filters and clamped pagination while keeping raw coordinates and move/fill Core semantics', () => {
  const changed: Row[][] = [];
  const bridge = createVueStateBridge({ ...input, columns: [{ field: 'score', label: 'Score', sort: true, filter: { kind: 'number' } }, columns[1]!], columnFiltering: { model: [{ columnId: 'score', operator: 'greaterThan', value: 1 }] }, pagination: { pageSize: 1, pageIndex: 1 } }, { onChangeData: rows => changed.push(rows) });
  expect(bridge.getRows().map(row => [row.rowId, row.dataIndex])).toEqual([['c', 2]]);
  bridge.ref.setSelectedRow(0); expect(bridge.ref.getSelection().rowIds).toEqual(['c']);
  bridge.syncInput(input);
  bridge.ref.setMoveTargetRow(2, 0); expect(bridge.state.value.rowIds).toEqual(['b', 'c', 'a']);
  bridge.commit(current => ({ ...current, selection: { ...current.selection, range: { anchor: { rowId: 'b', columnId: 'score' }, focus: { rowId: 'a', columnId: 'score' } } } }));
  expect(bridge.ref.fillSelection('down')).toBe(true); expect(bridge.state.value.rows.map(row => row.score)).toEqual([1, 1, 1]);
  expect(data.map(row => row.score)).toEqual([3, 1, 2]); expect(changed).toHaveLength(2);
});

it('keeps disabled rows protected during imperative selection and atomic Fill',()=>{
  const changed:Row[][]=[];
  const bridge=createVueStateBridge({...input,rowProps:{disabled:row=>row.id==='b'}},{onChangeData:rows=>changed.push(rows)});
  bridge.ref.setSelectedRows([0,1,2]);expect(bridge.ref.getSelection().rowIds).toEqual(['a','c']);
  bridge.commit(current=>({...current,selection:{...current.selection,range:{anchor:{rowId:'a',columnId:'score'},focus:{rowId:'c',columnId:'score'}}}}));
  expect(bridge.ref.fillSelection('down')).toBe(true);expect(changed[0]!.map(row=>row.score)).toEqual([3,1,3]);expect(data.map(row=>row.score)).toEqual([3,1,2]);
});

it('rejects Fill across a gap in loaded Viewport indexes without a partial write',async()=>{
  const {createCominsViewportData}=await import('../src/core/viewport/data');
  const errors:Error[]=[],changed:unknown[]=[];
  const snapshot=createCominsViewportData<Row>({rowCount:3,revision:1,blockSize:1});
  const bridge=createVueStateBridge({...input,data:data.slice(0,2),viewportDatasource:{data:snapshot,indices:[0,2],onRequest:()=>{},onChangeData:value=>changed.push(value)}},{onChangeData:()=>{},onClipboardError:error=>errors.push(error)});
  bridge.commit(current=>({...current,selection:{...current.selection,range:{anchor:{rowId:'a',columnId:'score'},focus:{rowId:'b',columnId:'score'}}}}));
  expect(bridge.ref.fillSelection('down')).toBe(false);expect(errors[0]!.message).toContain('contiguous loaded');expect(changed).toEqual([]);expect(bridge.state.value.rows[1]!.score).toBe(1);
});
