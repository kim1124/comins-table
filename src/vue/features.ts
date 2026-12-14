import { computed, h, ref, type Ref } from 'vue';
import type { CominsTableProps } from './types';
import type { createVueStateBridge } from './state';
import { getBuiltinSummaryValue } from '../core/rows/summary';
import { getCominsCellValue } from '../core/state/table';
import { createVueCellPayload, type VueRuntimeColumn } from './model';
import { getCominsTreeLeafItems } from '../tree';
import { resolveVueCellProps } from './cell-props';

export function useVueFeatures<TData extends object, TGroup = unknown>(props: CominsTableProps<TData, TGroup>, bridge: ReturnType<typeof createVueStateBridge<TData, TGroup>>, columns: Ref<VueRuntimeColumn<TData>[]>) {
  type Row = ReturnType<typeof bridge.getRows>[number];
  const tooltip = ref<{ content: unknown; x: number; y: number } | null>(null);
  function rowValue(key: 'class', row: Row): string | undefined;
  function rowValue(key: 'style', row: Row): import('vue').CSSProperties | undefined;
  function rowValue(key: 'disabled' | 'draggable', row: Row): boolean | undefined;
  function rowValue<K extends keyof NonNullable<typeof props.rowProps>>(key: K, row: Row) { const value = props.rowProps?.[key]; return typeof value === 'function' ? value(row.row, row.visibleIndex) : value; }
  function disabled(row: Row) { return rowValue('disabled', row) === true; }
  function payload(row: Row, column: VueRuntimeColumn<TData>, index: number) { return createVueCellPayload(column, index, { data: row.row, dataIndex: row.absoluteIndex ?? row.dataIndex, id: row.rowId, index: row.visibleIndex, disabled: disabled(row), selected: bridge.state.value.selection.rowIds.includes(row.rowId) }, bridge.state.value.selection.rowIds.length); }
  function cellProps(row: Row, column: VueRuntimeColumn<TData>, index: number) {
    return resolveVueCellProps(column.cell?.props, payload(row, column, index));
  }
  const summary = computed(() => {
    const source = props.tree ? getCominsTreeLeafItems(bridge.getTreeNodes() ?? props.tree.nodes) : bridge.getRows().map(row => row.row);
    let skip = 0;
    return columns.value.flatMap(column => {
      if (skip-- > 0) return [];
      const configured = props.summary && Object.hasOwn(props.summary.columns,column.id) ? props.summary.columns[column.id] : undefined, config = typeof configured === 'object' ? configured : undefined;
      const aggregate = config?.aggregate ?? configured;
      const values = source.map(row => getCominsCellValue(bridge.state.value, row, column.id));
      const value = typeof aggregate === 'function' ? aggregate({ rows: source, column, values }) : typeof aggregate === 'string' ? getBuiltinSummaryValue(aggregate, values) : '';
      const content = config?.format ? config.format({ rows: source, column, value, values }) : value === '' && columns.value.indexOf(column) === 0 ? props.summary?.label ?? '' : value;
      skip = Math.max(0, Math.min(columns.value.length - columns.value.indexOf(column), config?.colSpan ?? 1) - 1);
      return [{ id: column.id, startIndex: columns.value.indexOf(column), content, colSpan: skip + 1, class: config?.class, style: config?.style }];
    });
  });
  function showTooltip(event: MouseEvent, row: Row, column: VueRuntimeColumn<TData>, index: number) {
    const configured = column.cell?.tooltip;
    if (configured === undefined) return;
    tooltip.value = { content: typeof configured === 'function' ? configured(payload(row, column, index)) : configured, x: event.clientX + 8, y: event.clientY + 8 };
  }
  function detail(row: Row) { return { row: { data: row.row, dataIndex: row.absoluteIndex ?? row.dataIndex, id: row.rowId, index: row.visibleIndex } }; }
  function expandable(row: Row) { return !!props.renderRowDetail && !disabled(row) && (props.isRowExpandable?.(detail(row)) ?? true); }
  function expanded(row: Row) { return expandable(row) && props.expandedRowIds?.includes(row.rowId); }
  function cells(row: Row) {
    let skip = 0;
    return columns.value.flatMap((column, index) => { if (skip-- > 0) return []; skip = Math.max(0, Math.min(columns.value.length - index, cellProps(row, column, index).colSpan ?? 1) - 1); return [{ column, index }]; });
  }
  const TooltipContent = () => tooltip.value ? h('span', { role: 'tooltip', class: 'comins-table__tooltip', style: { position: 'fixed', left: `${tooltip.value.x}px`, top: `${tooltip.value.y}px`, zIndex: 10000, pointerEvents: 'none', maxWidth: 'calc(100vw - 16px)' } }, [tooltip.value.content as import('vue').VNodeChild]) : null;
  return { cells, rowValue, disabled, payload, cellProps, summary, showTooltip, tooltip, TooltipContent, detail, expandable, expanded };
}
