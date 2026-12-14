import { h } from 'vue';
import { describe, expect, it, vi } from 'vitest';
import { createCominsTableState, getCominsSortedRowIndexes } from '../src/core';
import { createVueCellPayload, formatVueCell, normalizeVueColumns, projectVueColumn, projectVueColumnGroups, validateVueTableInput } from '../src/vue/model';
import type { CominsTableColumn, CominsTableProps } from '../src/vue/types';

type Row = { id: string | number; score: number; name: string };
const data: Row[] = [{ id: 'a', score: 4, name: 'Alpha' }, { id: 'b', score: 2, name: 'Beta' }];
const getRowId = (row: Row) => row.id;
const baseInput: CominsTableProps<Row> = { data, getRowId, columns: [{ field: 'score', label: 'Score', sort: true }] };

describe('minimum Vue model boundary', () => {
  it('keeps VNodes and callbacks in Vue metadata and only projects data options', () => {
    const label = h('strong', 'Score');
    const render = vi.fn(() => h('span', 'Custom'));
    const columns: CominsTableColumn<Row>[] = [{ field: 'score', label, sort: true,
      width: 120, minWidth: 90, maxWidth: 180, cell: { render } }];
    const [column] = normalizeVueColumns(columns);
    expect(column!.label).toBe(label);
    expect(column!.cell?.render).toBe(render);
    const projected = projectVueColumn(column!);
    expect(projected).toEqual({ id: 'score', field: 'score', label: 'score',
      width: 120, minWidth: 90, maxWidth: 180, sort: true });
    expect(projected).not.toHaveProperty('cell');
    expect(projected).not.toHaveProperty('header');
    expect(render).not.toHaveBeenCalled();
  });

  it('wraps the original typed comparator without passing UI values into Core', () => {
    let receiver: unknown;
    const compare = vi.fn(function(this: unknown, left: number, right: number, leftRow: Row, rightRow: Row) {
      receiver = this;
      expect(left).toBe(leftRow.score);
      expect(right).toBe(rightRow.score);
      return left - right;
    });
    const [column] = normalizeVueColumns<Row>([{ field: 'score', label: h('b', 'Score'), sort: compare }]);
    const state = createCominsTableState({ rows: data, getRowId, columns: [projectVueColumn(column!)],
      sortModel: [{ columnId: 'score', direction: 'asc' }] });
    expect(getCominsSortedRowIndexes(state)).toEqual([1, 0]);
    expect(receiver).toBe(column);
    expect(compare).toHaveBeenCalled();
  });

  it('gives cell.format the React component payload semantics and original definition', () => {
    const format = vi.fn(({ row, column, selection, value }) => {
      expect(row.data).toBe(data[0]);
      expect(row).toMatchObject({ id: 'a', dataIndex: 0, index: 1, selected: true });
      expect(column).toMatchObject({ field: 'score', id: 'score', index: 0 });
      expect(selection).toEqual({ selectedRowCount: 2 });
      return h('input', { value: String(value) });
    });
    const [column] = normalizeVueColumns<Row>([{ field: 'score', label: 'Score', cell: { format } }]);
    const payload = createVueCellPayload(column!, 0, { data: data[0]!, dataIndex: 0,
      id: 'a', index: 1, disabled: false, selected: true }, 2);
    expect(payload.column.definition).toBe(column);
    expect(formatVueCell(column!, payload)).toMatchObject({ type: 'input', props: { value: '4' } });
    expect(format).toHaveBeenCalledTimes(1);
  });

  it.each([
    { virtualized: "true" }, { unsupportedMode: true }, { tree: true },
    { rowGrouping: {} }, { viewportDatasource: {} }, { clipboard: "true" },
    { unimplementedOption: true },
  ])('rejects unsupported runtime options %j', extra => {
    expect(() => validateVueTableInput(Object.assign({}, baseInput, extra) as CominsTableProps<Row>)).toThrow();
  });

  it('rejects unsupported nested column UI and slots', () => {
    for (const cell of [{ components: [{ type: 'virtual-list' }] }, { tooltip: 1 }, { renderer: () => null }]) {
      const columns = [{ field: 'score', label: 'Score', cell }];
      expect(() => validateVueTableInput({ ...baseInput, columns } as unknown as CominsTableProps<Row>)).toThrow();
    }
    expect(() => validateVueTableInput(baseInput, ['row-detail'])).toThrow();
    expect(() => validateVueTableInput({ ...baseInput, loadingContent: { render: 'Loading' } } as unknown as CominsTableProps<Row>)).toThrow();
  });

  it('accepts the documented native wrapper attributes and listeners without invoking them', () => {
    const callback = vi.fn();
    const nativeInput = Object.assign({}, baseInput, {
      hidden: true, inert: true, accesskey: 't', draggable: false, spellcheck: false,
      contenteditable: false, 'data-testid': 'vue-table', 'aria-label': 'Results',
      onClick: callback, onKeydownCapture: callback, onChangeSort: callback,
      onChangeSortModelOnce: callback,
    });
    expect(() => validateVueTableInput(nativeInput, ['cell', 'header', 'loading', 'empty'])).not.toThrow();
    expect(callback).not.toHaveBeenCalled();
  });
  it('keeps group VNodes in Vue and rejects unsupported group configuration', () => {
    const label = h('button', 'Group');
    const groups = [{ id: 'pair', label, children: ['score'] }];
    const projected = projectVueColumnGroups(groups)!;
    expect(projected[0]!.label).toBe('pair');
    expect(groups[0]!.label).toBe(label);
    expect(projected[0]!.children).not.toBe(groups[0]!.children);
    expect(() => validateVueTableInput({ ...baseInput, columnGroups: groups })).not.toThrow();
    expect(() => validateVueTableInput({ ...baseInput, columnGroups: [{ ...groups[0]!, pinned: 'invalid' }] } as never)).toThrow('Invalid');
    expect(() => validateVueTableInput({ ...baseInput, columnGroups: [{ ...groups[0]!, children: [123] }] } as never)).toThrow('Invalid');
  });

});

it('validates enabled clipboard options and rejects unsupported guard/parser shapes', () => {
  expect(() => validateVueTableInput({ ...baseInput, clipboard: true, clipboardPaste: true })).not.toThrow();
  for (const cell of [{ props: { copyable: 'yes' } }, { parseClipboard: 'number' }]) {
    expect(() => validateVueTableInput({ ...baseInput, columns: [{ field: 'score', label: 'Score', cell }] } as never)).toThrow();
  }
});

it('validates standard component options without placing render metadata in Core', () => {
  const supported = { ...baseInput, columns: [{ field: 'score', label: 'Score', cell: { components: [{ type: 'progress', props: { value: 3 } }] } }] };
  expect(() => validateVueTableInput(supported as never)).not.toThrow();
  for (const component of [{ type: '__proto__' }, { type: 'constructor' }, { type: 'button', props: { innerHTML: '<b>unsafe</b>' } }, { type: 'button', props: { onClick: 'code' } }, { type: 'radio', options: null }]) {
    expect(() => validateVueTableInput({ ...baseInput, columns: [{ field: 'score', label: 'Score', cell: { components: [component] } }] } as never)).toThrow();
  }
});
it('accepts Header-only menus and rejects malformed items and callbacks', () => {
  const menu = { type: 'menu', items: [{ type: 'label', label: h('b', 'Actions') }, { label: 'Numeric', value: 1 }, { type: 'divider' }, { label: 'Boolean', value: false, disabled: true }] };
  expect(() => validateVueTableInput({ ...baseInput, columns: [{ field: 'score', label: 'Score', header: { components: [menu] } }] } as never)).not.toThrow();
  expect(() => validateVueTableInput({ ...baseInput, columns: [{ field: 'score', label: 'Score', cell: { components: [menu] } }] } as never)).toThrow('Header-only');
  for (const invalid of [{ ...menu, items: null }, { ...menu, items: [{ label: 'Bad' }] }, { ...menu, items: [{ type: 'unknown', value: 1 }] }, { ...menu, items: [{ type: 'divider', value: 1 }] }, { ...menu, onBeforeChange: true }]) {
    expect(() => validateVueTableInput({ ...baseInput, columns: [{ field: 'score', label: 'Score', header: { components: [invalid] } }] } as never)).toThrow();
  }
});
