// @vitest-environment jsdom
import { createApp, h, nextTick, shallowRef, type VNodeChild } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import { createCominsTableTransferCoordinator } from '../src/vue/transfer-coordinator';
import type { CominsTableProps } from '../src/vue/types';
import type { CominsTableTransferRejection } from '../src/core/transfer/policy';

type Row = { id: string; name: string; groupId: string };
type Feedback = false | { duration?: number; renderTooltip?: (rejection: CominsTableTransferRejection<Row, unknown>) => VNodeChild };
const cleanups: Array<() => void> = [];
async function mount(props: CominsTableProps<Row>, listeners: Record<string, unknown> = {}) {
  const host = document.createElement('div');
  document.body.append(host);
  const input = shallowRef(props);
  const errors: unknown[] = [];
  const app = createApp({ render: () => h(CominsTable<Row>, { ...input.value, ...listeners }) });
  app.config.errorHandler = error => errors.push(error);
  app.mount(host);
  await nextTick();
  let active = true;
  const close = () => { if (active) { active = false; app.unmount(); host.remove(); } };
  cleanups.push(close);
  return { host, input, errors, close, root: () => host.querySelector<HTMLElement>('.comins-table')! };
}
function pointer(target: EventTarget, type: string, x: number) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, button: 0,
    buttons: type === 'pointerup' ? 0 : 1, clientX: x, clientY: 20 });
  Object.defineProperties(event, { pointerId: { value: 7 }, pointerType: { value: 'mouse' } });
  target.dispatchEvent(event);
}
function hit(element: Element) {
  const previous = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
  Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => element });
  cleanups.push(() => {
    if (previous) Object.defineProperty(document, 'elementFromPoint', previous);
    else Reflect.deleteProperty(document, 'elementFromPoint');
  });
}
async function pair(options: { sourceFeedback?: Feedback; targetFeedback?: Feedback; grouped?: boolean; veto?: boolean } = {}) {
  const transferred = vi.fn(), rejected = vi.fn(), after = vi.fn();
  const coordinator = createCominsTableTransferCoordinator<Row>({ onTransfer: transferred, onTransferRejected: rejected });
  const sourceRows: Row[] = [{ id: options.grouped ? 'source-row' : 'shared', name: 'From source', groupId: 'shared-group' }];
  const targetRows: Row[] = [{ id: options.grouped ? 'target-row' : 'shared', name: 'From target', groupId: 'shared-group' }];
  const grouping = options.grouped ? {
    groups: [{ id: 'shared-group', label: 'Shared group' }],
    getGroupId: (group: unknown) => (group as { id: string }).id,
    getGroupLabel: () => 'Shared group', getRowGroupId: (row: Row) => row.groupId,
    setRowGroupId: ({ row, toGroupId }: { row: Row; toGroupId: string | number }) => ({ ...row, groupId: String(toGroupId) }),
    groupDraggable: true,
  } : undefined;
  const base = { columns: [{ field: 'name' as const, label: 'Name' }], getRowId: (row: Row) => row.id,
    rowProps: { draggable: true }, rowGrouping: grouping };
  const source = await mount({ ...base, data: sourceRows, tableTransfer: { coordinator,
    scope: 'feedback', tableId: 'source', rejectionFeedback: options.sourceFeedback } }, { onAfterDragRow: after });
  const target = await mount({ ...base, data: targetRows, tableTransfer: { coordinator,
    scope: 'feedback', tableId: 'target', rejectionFeedback: options.targetFeedback,
    canTransfer: () => !options.veto } });
  async function drop() {
    const selector = options.grouped ? 'button[aria-label="Move group"]' : 'button[aria-label="Move row"]';
    const destination = target.host.querySelector(options.grouped ? 'tr.comins-table__group-row td' : 'tr[data-comins-row-data-index] td')!;
    hit(destination);
    pointer(source.host.querySelector(selector)!, 'pointerdown', 0);
    pointer(window, 'pointermove', 40);
    pointer(window, 'pointerup', 40);
    await nextTick();
  }
  return { source, target, sourceRows, targetRows, transferred, rejected, after, drop,
    tooltip: () => document.querySelector<HTMLElement>('[data-testid="transfer-rejection-tooltip"]') };
}
afterEach(() => {
  for (const close of cleanups.splice(0).reverse()) close();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Vue Transfer duplicate feedback follows the target React configuration', () => {
  it('renders target VNode feedback with the Core conflict while preserving legacy rejection and drag outcomes', async () => {
    const sourceRenderer = vi.fn(() => 'Wrong source feedback');
    const targetRenderer = vi.fn((rejection: CominsTableTransferRejection<Row, unknown>) => h('strong', `Duplicate ${rejection.conflict.kind}`));
    const view = await pair({ sourceFeedback: { renderTooltip: sourceRenderer }, targetFeedback: { renderTooltip: targetRenderer } });
    await view.drop();
    expect(view.tooltip()?.querySelector('strong')?.textContent).toBe('Duplicate row');
    expect(view.target.root().getAttribute('data-comins-transfer-rejected')).toBe('true');
    expect(sourceRenderer).not.toHaveBeenCalled();
    expect(targetRenderer).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      kind: 'row', reason: 'duplicate-id', sourceTableId: 'source', targetTableId: 'target',
      conflict: expect.objectContaining({ kind: 'row', rowId: 'shared',
        source: expect.objectContaining({ row: view.sourceRows[0], tableId: 'source', dataIndex: 0 }),
        target: expect.objectContaining({ row: view.targetRows[0], tableId: 'target', dataIndex: 0 }),
      }),
    }));
    expect(view.rejected).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ sourceTableId: 'source', targetTableId: 'target', reason: 'rejected' }));
    expect(view.rejected.mock.calls[0]![0].kind).toBe('row');
    expect(view.rejected.mock.calls[0]![0].rejection).toBe(targetRenderer.mock.calls[0]![0]);
    expect(view.after).toHaveBeenCalledWith(expect.objectContaining({ result: 'rejected', reason: 'duplicate-id' }));
    expect(view.transferred).not.toHaveBeenCalled();
    expect(view.sourceRows[0]!.name).toBe('From source'); expect(view.targetRows[0]!.name).toBe('From target');
    expect(view.source.errors).toEqual([]); expect(view.target.errors).toEqual([]);
  });

  it('supports duplicate Group feedback without changing either group or member model', async () => {
    const renderTooltip = vi.fn(() => h('em', 'Duplicate group'));
    const view = await pair({ grouped: true, targetFeedback: { renderTooltip } });
    await view.drop();
    expect(view.tooltip()?.querySelector('em')?.textContent).toBe('Duplicate group');
    expect(renderTooltip).toHaveBeenCalledWith(expect.objectContaining({ kind: 'group', reason: 'duplicate-id',
      conflict: expect.objectContaining({ kind: 'group', groupId: 'shared-group' }),
    }));
    expect(view.transferred).not.toHaveBeenCalled();
    expect(view.sourceRows).toHaveLength(1); expect(view.targetRows).toHaveLength(1);
  });

  it.each([false, undefined] as const)('keeps rejection callbacks compatible when target feedback is %s', async feedback => {
    const view = await pair({ targetFeedback: feedback });
    await view.drop();
    expect(view.rejected).toHaveBeenCalledTimes(1);
    if (feedback === false) {
      expect(view.tooltip()).toBeNull();
      expect(view.target.root().hasAttribute('data-comins-transfer-rejected')).toBe(false);
    } else {
      expect(view.tooltip()?.textContent).toContain('Duplicate ID');
      expect(view.tooltip()?.textContent).toContain('The ID "shared" already exists.');
    }
  });

  it.each([[undefined, 1800], [Number.NaN, 1800], [Number.POSITIVE_INFINITY, 1800], [1, 500], [99_999, 10_000]] as const)
  ('uses duration %s with the exact bounded timeout %s', async (duration, expected) => {
    vi.useFakeTimers();
    const view = await pair({ targetFeedback: { duration } });
    await view.drop();
    expect(view.tooltip()).not.toBeNull();
    vi.advanceTimersByTime(expected - 1); await nextTick();
    expect(view.tooltip()).not.toBeNull();
    vi.advanceTimersByTime(1); await nextTick();
    expect(view.tooltip()).toBeNull();
    expect(view.target.root().hasAttribute('data-comins-transfer-rejected')).toBe(false);
  });

  it('replaces an earlier timeout and renderer, and cleans the target marker on source unmount', async () => {
    vi.useFakeTimers();
    const view = await pair({ targetFeedback: { duration: 1000, renderTooltip: () => 'First feedback' } });
    await view.drop();
    expect(view.tooltip()?.textContent).toContain('First feedback');
    vi.advanceTimersByTime(700);
    view.target.input.value = { ...view.target.input.value, tableTransfer: { ...view.target.input.value.tableTransfer!,
      rejectionFeedback: { duration: 1000, renderTooltip: () => 'Latest feedback' } } };
    await nextTick();
    await view.drop();
    expect(view.tooltip()?.textContent).toContain('Latest feedback');
    vi.advanceTimersByTime(300); await nextTick();
    expect(view.tooltip()?.textContent).toContain('Latest feedback');
    expect(view.target.root().getAttribute('data-comins-transfer-rejected')).toBe('true');
    view.source.close();
    expect(view.tooltip()).toBeNull();
    expect(view.target.root().hasAttribute('data-comins-transfer-rejected')).toBe(false);
    vi.advanceTimersByTime(1000); await nextTick();
    expect(view.tooltip()).toBeNull();
  });

  it('does not show duplicate feedback for a canTransfer veto or successful overwrite', async () => {
    const renderer = vi.fn(() => 'Duplicate');
    const veto = await pair({ veto: true, targetFeedback: { renderTooltip: renderer } });
    await veto.drop();
    expect(renderer).not.toHaveBeenCalled(); expect(veto.tooltip()).toBeNull();
    expect(veto.after).toHaveBeenCalledWith(expect.objectContaining({ reason: 'invalid-target', result: 'rejected' }));
    veto.source.close(); veto.target.close();
    const moved = await pair({ targetFeedback: { renderTooltip: renderer } });
    moved.target.input.value = { ...moved.target.input.value, tableTransfer: { ...moved.target.input.value.tableTransfer!, resolveConflict: () => 'overwrite' } };
    await nextTick();
    await moved.drop();
    expect(moved.transferred).toHaveBeenCalledTimes(1);
    expect(renderer).not.toHaveBeenCalled(); expect(moved.tooltip()).toBeNull();
    expect(moved.after).toHaveBeenCalledWith(expect.objectContaining({ result: 'moved', reason: 'drop' }));
  });
});
