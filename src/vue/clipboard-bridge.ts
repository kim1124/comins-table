import { copySelectionData, type CominsCopyTarget } from '../core/selection/copy';
import { parseCominsClipboardText } from '../clipboard-text';
import { pasteCominsText } from '../core/editing/clipboard';
import { getCominsVisibleColumns } from '../core/layout/columns';
import { getCellRangeBounds } from '../core/selection/state';
import { readCominsClipboardEvent, writeCominsClipboardEvent, writeCominsClipboardText } from '../browser/clipboard';
import { isCominsNativeEditor } from '../browser/pointer';
import { createVueCellPayload, type VueRuntimeColumn } from './model';
import { projectVueRows } from './rows';
import type { CominsTableState } from '../core/model';
import type { CominsCellAddress } from '../model';
import { resolveVueCellGuard, resolveVueCellOptions } from './cell-props';

/** Rebuild adapter callback payloads without placing render metadata in Core columns. */
export function projectVueClipboardState<TData extends object>(state: CominsTableState<TData>, metadata: readonly VueRuntimeColumn<TData>[], order?: readonly import('../model').CominsRowId[], rowDisabled?: (row:TData,index:number)=>boolean, absoluteIndex?: (id: import('../model').CominsRowId)=>number|undefined) {
  const definitions = new Map(metadata.map(column => [column.id, column]));
  const visible = new Map((order ?? projectVueRows(state).map(row => row.rowId)).map((id, index) => [id, index]));
  const indexes = new Map(getCominsVisibleColumns(state).map((column, index) => [column.id, index]));
  return { ...state, columns: state.columns.map(column => {
    const definition = definitions.get(column.id)!;
    const config = definition.cell;
    if (!config && !rowDisabled) return column;
    const payload = (value: import('../core/model').CominsCellComponentPayload<TData>) => createVueCellPayload(definition,
      indexes.get(column.id) ?? -1, { ...value.row, disabled: !!rowDisabled?.(value.row.data, value.row.dataIndex), dataIndex: absoluteIndex?.(value.row.id) ?? value.row.dataIndex, index: visible.get(value.row.id) ?? value.row.index }, value.selection.selectedRowCount);
    const guard = (value: import('../core/model').CominsCellComponentPayload<TData>, key: 'disabled' | 'copyable' | 'pasteable') => {
      const resolvedPayload = payload(value);
      const options = resolveVueCellOptions(config?.props, resolvedPayload);
      return key === 'disabled' && resolvedPayload.row.disabled || resolveVueCellGuard(options, resolvedPayload, key);
    };
    return { ...column, cell: {
      disabled: value => guard(value, 'disabled'),
      validateFill: config?.validateFill ? value => config.validateFill!({ ...payload(value), value: value.value }) : undefined,
      copyable: value => guard(value, 'copyable'),
      pasteable: value => guard(value, 'pasteable'),
      parseClipboard: config?.parseClipboard ? value => config.parseClipboard!({ ...payload(value), text: value.text }) : undefined,
    } satisfies NonNullable<typeof column.cell> };
  }) };
}

export function createVueClipboardBridge<TData extends object>(input: {
  getState: () => CominsTableState<TData>; getColumns: () => readonly VueRuntimeColumn<TData>[];
  absoluteIndex?: (id: import('../model').CominsRowId)=>number|undefined;
  isRowDisabled?: (row:TData,index:number)=>boolean;
  getRows?: (state: CominsTableState<TData>) => ReturnType<typeof projectVueRows<TData>>;
  commit: (update: (state: CominsTableState<TData>) => CominsTableState<TData>) => void;
  report: (error: Error) => void;
}) {
  const rows = (state: CominsTableState<TData>) => (input.getRows ?? projectVueRows)(state);
  const prepare = (target: CominsCopyTarget = 'auto') => {
    if (!['auto', 'cells', 'rows'].includes(target)) throw new Error('Invalid Vue copy target');
    const state = input.getState();
    return copySelectionData(projectVueClipboardState(state, input.getColumns(), rows(state).map(row => row.rowId), input.isRowDisabled, input.absoluteIndex), target, rows(state).map(row => row.rowId));
  };
  const report = (error: unknown) => input.report(error instanceof Error ? error : new Error('Clipboard operation failed.'));
  async function copySelection(target: CominsCopyTarget = 'auto') {
    try {
      const result = prepare(target);
      if (!result) return null;
      await writeCominsClipboardText(result.text);
      return result.text;
    } catch (error) { report(error); throw error; }
  }
  function copy(event: ClipboardEvent) {
    if (event.defaultPrevented || isCominsNativeEditor(event.target) || !event.clipboardData) return;
    event.preventDefault(); event.stopPropagation();
    try { writeCominsClipboardEvent(event.clipboardData, prepare()?.text ?? ''); } catch (error) { report(error); }
  }
  function paste(event: ClipboardEvent, address: CominsCellAddress) {
    if (event.defaultPrevented || isCominsNativeEditor(event.target) || !event.clipboardData) return;
    const text = readCominsClipboardEvent(event.clipboardData);
    if (text === null) return;
    event.preventDefault(); event.stopPropagation();
    try {
      input.commit(current => {
        const order = rows(current).map(row => row.rowId);
        const bounds = current.selection.range ? getCellRangeBounds(current, current.selection.range, order) : null;
        const target = bounds ? { rowId: order[bounds.rowStart]!, columnId: bounds.visibleColumns[bounds.columnStart]!.id } : address;
        if(input.absoluteIndex){const start=order.indexOf(target.rowId),height=parseCominsClipboardText(text).length;for(let index=start+1;index<Math.min(order.length,start+height);index++){const previous=input.absoluteIndex(order[index-1]!),next=input.absoluteIndex(order[index]!);if(previous!==undefined&&next!==undefined&&next!==previous+1)throw new Error('Paste requires a contiguous loaded Viewport range');}}
        const clipboard = projectVueClipboardState(current, input.getColumns(), order, input.isRowDisabled, input.absoluteIndex);
        const next = pasteCominsText(clipboard, target, text, order);
        return next === clipboard ? current : { ...next, columns: current.columns };
      });
    } catch (error) { report(error); }
  }
  return { copySelection, copy, paste };
}
