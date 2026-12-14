import { computed, onBeforeUnmount, onMounted, onUpdated, shallowRef, type CSSProperties, type Ref } from 'vue';
import { getCominsElementRect } from '../browser/measurements';
import { getColumnGroupIdMap } from '../core/layout/columns';
import { getCominsColumnPinningSpanFragments, getCominsPinnedBlockResizeMaxWidth, resolveCominsColumnPinning, type CominsColumnPinningBlock } from '../column-pinning';
import type { CominsTableState } from '../core/model';
import type { VueRuntimeColumn } from './model';

/** Vue owns rendered-width measurement; shared policy owns budgets, offsets and demotion. */
export function useVueColumnPinning<TData extends object>(input: {
  state: Ref<CominsTableState<TData>>; columns: Ref<VueRuntimeColumn<TData>[]>;
  widths: Ref<number[]>; containerWidth: Ref<number>; viewport: Ref<HTMLElement | undefined>;
}) {
  const { state, columns, widths, containerWidth, viewport } = input;
  const groupByColumn = computed(() => getColumnGroupIdMap(state.value.columnGroups));
  const layoutKey = computed(() => JSON.stringify([containerWidth.value, columns.value.map((column, index) => [column.id, widths.value[index]])]));
  const stretched = computed(() => widths.value.reduce((sum, width) => sum + width, 0) < containerWidth.value);
  const measured = shallowRef<{ key: string; widths: number[] }>();
  const enabled = computed(() => columns.value.some(column => {
    const groupId = groupByColumn.value.get(column.id);
    return groupId ? state.value.columnGroupState[groupId]?.pinned : state.value.columnState[column.id]?.pinned;
  }));
  const blocks = computed(() => {
    const emitted = new Set<string>();
    const widthById = new Map(columns.value.map((column, index) => [column.id,
      stretched.value && measured.value?.key === layoutKey.value ? measured.value.widths[index]! : widths.value[index]!]));
    return columns.value.flatMap<CominsColumnPinningBlock>(column => {
      const groupId = groupByColumn.value.get(column.id);
      if (!groupId) return [{ id: `column:${column.id}`, columnIds: [column.id], columnWidths: [widthById.get(column.id)!], pinned: state.value.columnState[column.id]?.pinned }];
      if (emitted.has(groupId)) return [];
      emitted.add(groupId);
      const children = columns.value.filter(child => groupByColumn.value.get(child.id) === groupId);
      return [{ id: `group:${groupId}`, columnIds: children.map(child => child.id), columnWidths: children.map(child => widthById.get(child.id)!), pinned: state.value.columnGroupState[groupId]?.pinned }];
    });
  });
  const resolved = computed(() => resolveCominsColumnPinning(blocks.value, containerWidth.value));
  function pin(id: string, group = false) {
    if (!group) return resolved.value.columns.get(id) ?? {};
    const block = blocks.value.find(block => block.id === `group:${id}`);
    const pins = block?.columnIds.map(id => resolved.value.columns.get(id));
    const side = pins?.[0]?.pinned;
    if (!side || !pins?.every(pin => pin?.pinned === side)) return {};
    return { pinned: side, offset: side === 'left' ? pins[0]!.offset : pins.at(-1)!.offset,
      boundary: pins.some(pin => pin?.boundary) };
  }
  function style(id: string, group = false): CSSProperties | undefined {
    const value = pin(id, group);
    return value.pinned ? { position: 'sticky', [value.pinned]: `${value.offset ?? 0}px` } : undefined;
  }
  function locked(id: string, group = false) {
    if (group) return state.value.columnGroups.find(item => item.id === id)?.lockPosition === true || state.value.columnGroupState[id]?.pinned !== undefined;
    return columns.value.find(column => column.id === id)?.lockPosition === true
      || (!groupByColumn.value.has(id) && state.value.columnState[id]?.pinned !== undefined);
  }
  const resizeMax = (id: string, group: boolean) => getCominsPinnedBlockResizeMaxWidth(blocks.value, resolved.value, `${group ? 'group' : 'column'}:${id}`, containerWidth.value);
  let frame: number | undefined;
  const nativeFrame = typeof window.requestAnimationFrame === 'function';
  function measure() {
    frame = undefined;
    if (!enabled.value || !stretched.value) return;
    const cells = Array.from(viewport.value?.querySelectorAll('colgroup col') ?? []);
    const next = columns.value.map((_column, index) => getCominsElementRect(cells[index])?.width || widths.value[index]!);
    if (measured.value?.key === layoutKey.value && next.every((width, index) => Math.abs(width - measured.value!.widths[index]!) < .1)) return;
    measured.value = { key: layoutKey.value, widths: next };
  }
  function schedule() {
    if (!enabled.value || !stretched.value || frame !== undefined) return;
    frame = nativeFrame ? window.requestAnimationFrame(measure) : window.setTimeout(measure, 0);
  }
  onMounted(schedule); onUpdated(schedule);
  onBeforeUnmount(() => {
    if (frame !== undefined) { if (nativeFrame) window.cancelAnimationFrame(frame); else window.clearTimeout(frame); }
    measured.value = undefined;
  });
  return { pin, style, locked, resizeMax, fragments: (startIndex: number, colSpan: number) => getCominsColumnPinningSpanFragments(resolved.value, startIndex, colSpan) };
}
