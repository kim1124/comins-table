import type { CominsTableState } from '../core/model';
import { getCominsSortedRowIndexes } from '../core/state/table';
import { getCominsFilteredRowIndexes } from '../core/rows/filtering';
import type { CominsTableProps } from './types';
import { getCorePageProjection, projectCoreRows } from '../core/rows/projection';

/** Flat row projection; the Vue layout layer windows the result. Core supplies stable typed-ID keys and source coordinates. */
export function projectVueRows<TData extends object>(state: CominsTableState<TData>, options?: Pick<CominsTableProps<TData>, 'pagination' | 'columnFiltering' | 'virtualized'>) {
  const filtered = new Set(getCominsFilteredRowIndexes({ columns: state.columns, model: options?.columnFiltering?.model, rows: state.rows.map((data, dataIndex) => ({ data, dataIndex, id: state.rowIds[dataIndex]! })) }));
  let indexes = getCominsSortedRowIndexes(state).filter(index => filtered.has(index));
  if (options?.pagination && !options.virtualized) { const page = getCorePageProjection(indexes.length, { pageIndex: options.pagination.pageIndex ?? 0, pageSize: options.pagination.pageSize ?? 30 }); indexes = indexes.slice(page.pageStartIndex, page.pageStartIndex + page.pageSize); }
  const projection = projectCoreRows({
    mode: 'flat', rows: state.rows, rowIds: state.rowIds,
    dataIndexes: indexes, virtualized: false,
  });
  return projection.entries.flatMap(entry => entry.kind === 'data'
    ? [{ ...entry, visibleIndex: entry.visibleLeafIndex }]
    : []);
}
