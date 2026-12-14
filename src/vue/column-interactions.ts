import { isVNode, onBeforeUnmount, ref, watch, type Ref, type VNodeChild } from 'vue';
import { captureCominsPointer, registerCominsPointerListeners } from '../browser/pointer';
import { getCominsColumnMouseIntent } from '../column-pointer';
import { clampColumnWidth, getEffectiveColumnMaxWidth, getEffectiveColumnMinWidth, setColumnWidthInsideParentGroup } from '../column-layout';
import { moveCominsColumn, moveCominsColumnGroup, setCominsColumnGroupWidth, setCominsColumnWidth } from '../core/layout/columns';
import type { createVueStateBridge } from './state';
import type { VueRuntimeColumn } from './model';
import { createVueColumnMoveAnimation } from './column-move-visuals';

type MoveHeader = { id: string; group: boolean; parent?: string };
type MoveTarget = { id: string; group: boolean; status: 'neutral' | 'valid' | 'invalid' };

// The active handle may be inside an inert placeholder. Observe gesture events
// before its content boundary stops propagation, as the React adapter does.
function registerColumnMovePointerListeners(input: Parameters<typeof registerCominsPointerListeners>[0]) {
  const pointers = [['pointermove', input.move], ['pointerup', input.up], ['pointercancel', input.cancel]] as const;
  pointers.forEach(([name, callback]) => window.addEventListener(name, callback, true));
  window.addEventListener('blur', input.blur); window.addEventListener('keydown', input.key);
  return () => {
    pointers.forEach(([name, callback]) => window.removeEventListener(name, callback, true));
    window.removeEventListener('blur', input.blur); window.removeEventListener('keydown', input.key);
  };
}

/** Vue owns gesture lifetime; ordering and width policies remain shared Core operations. */
export function useVueColumnInteractions<TData extends object, TGroup = unknown>(input: {
  bridge: ReturnType<typeof createVueStateBridge<TData, TGroup>>;
  header: Ref<HTMLElement | undefined>;
  columns: Ref<VueRuntimeColumn<TData>[]>;
  locked?: (id: string, group: boolean) => boolean;
  resizeMax?: (id: string, group: boolean) => number | undefined;
  groupLabel?: (id: string) => VNodeChild;
}) {
  const { bridge, header, columns } = input;
  const resizing = ref<string>();
  const moving = ref<string>();
  const ghost = ref<{ x: number; y: number; label: string }>();
  const moveTarget = ref<MoveTarget>();
  let moveSource: MoveHeader | undefined;
  const animation = createVueColumnMoveAnimation(() => header.value?.closest<HTMLElement>('.comins-table') ?? header.value);
  let resizeGroup = false;
  let cleanup: (() => void) | undefined;
  let suppressed: string | undefined;
  let stopSuppression: (() => void) | undefined;
  let clearClick: ReturnType<typeof setTimeout> | undefined;
  function stop() {
    cleanup?.(); cleanup = undefined; resizing.value = undefined; resizeGroup = false;
    moving.value = undefined; ghost.value = undefined; moveTarget.value = undefined; moveSource = undefined; animation.cancel();
  }
  function placeholderText(id: string, group = false) {
    const label = group ? input.groupLabel?.(id) ?? bridge.state.value.columnGroups.find(item => item.id === id)?.label : columns.value.find(item => item.id === id)?.label;
    function text(value: VNodeChild): string {
      if (typeof value === 'string' || typeof value === 'number') return String(value);
      if (Array.isArray(value)) return value.map(text).join('');
      if (isVNode(value) && typeof value.type === 'string' && (typeof value.children === 'string' || Array.isArray(value.children))) return text(value.children);
      return '';
    }
    return text(label).trim() || id;
  }
  function isPlaceholder(id: string, group = false) {
    if (!moveSource) return false;
    return group ? moveSource.group && moveSource.id === id : !moveSource.group ? moveSource.id === id
      : bridge.state.value.columnGroups.find(item => item.id === moveSource!.id)?.children.includes(id) === true;
  }
  function headerAttrs(id: string, group = false): Record<string, string | undefined> {
    const target = moveTarget.value;
    const match = target?.id === id && target.group === group;
    return { 'data-column-moving': moveSource?.id === id && moveSource.group === group ? 'true' : undefined,
      'data-column-placeholder': isPlaceholder(id, group) ? 'true' : undefined,
      'data-column-drop-target': match ? 'true' : undefined,
      'data-column-drop-valid': match && target.status !== 'neutral' ? String(target.status === 'valid') : undefined };
  }
  function suppressClick(id: string) {
    stopSuppression?.(); stopSuppression = undefined;
    clearTimeout(clearClick);
    suppressed = id;
    clearClick = setTimeout(() => { suppressed = undefined; }, 0);
  }
  function suppressUntilPointerEnd(id: string, pointerId: number) {
    stopSuppression?.();
    clearTimeout(clearClick);
    suppressed = id;
    const release = () => { stopSuppression?.(); stopSuppression = undefined; suppressed = undefined; };
    stopSuppression = registerCominsPointerListeners({
      move: () => {}, key: () => {}, blur: release,
      up: up => { if (up.pointerId === pointerId) suppressClick(id); },
      cancel: cancel => { if (cancel.pointerId === pointerId) release(); },
    });
  }
  function consumeSortClick(id: string) {
    if (suppressed !== id) return false;
    suppressed = undefined;
    return true;
  }
  function cells() { return Array.from(header.value?.querySelectorAll<HTMLElement>('th[data-comins-column-id]') ?? []); }
  function beginResize(event: PointerEvent, column: Pick<VueRuntimeColumn<TData>, 'id' | 'width' | 'minWidth' | 'maxWidth'>, group = false) {
    if (event.button !== 0) return;
    stop();
    event.preventDefault();
    const startX = event.clientX;
    const resizeMax = input.resizeMax?.(column.id, group);
    const widths = new Map(cells().map(cell => [cell.dataset.cominsColumnId!, cell.getBoundingClientRect().width]));
    const groupWidth = group ? (event.currentTarget as Element).closest('th')?.getBoundingClientRect().width : undefined;
    const startWidth = groupWidth || widths.get(column.id) || bridge.state.value.columnState[column.id]?.width || column.width || 160;
    const release = captureCominsPointer(event.currentTarget as Element, event.pointerId);
    resizeGroup = group;
    resizing.value = column.id;
    const remove = registerCominsPointerListeners({
      move: move => {
        if (move.pointerId !== event.pointerId) return;
        move.preventDefault();
        bridge.commit(current => {
          let next = current;
          // Freeze rendered widths before resizing so table stretching cannot move unrelated columns.
          for (const [id, width] of widths) if (width > 0) next = setCominsColumnWidth(next, id, width);
          if (group) return setCominsColumnGroupWidth(next, column.id, Math.min(resizeMax ?? Infinity, startWidth + move.clientX - startX));
          return setColumnWidthInsideParentGroup(next, column.id, clampColumnWidth(Math.min(resizeMax ?? Infinity, startWidth + move.clientX - startX),
            getEffectiveColumnMinWidth(column), getEffectiveColumnMaxWidth(column)));
        }, { columnLayoutChanged: true });
      },
      up: up => { if (up.pointerId === event.pointerId) { suppressClick(column.id); stop(); } },
      cancel: cancel => { if (cancel.pointerId === event.pointerId) stop(); },
      blur: stop, key: key => { if (key.key === 'Escape') { key.preventDefault(); stop(); } },
    });
    cleanup = () => { remove(); release(); };
  }
  function beginMove(event: PointerEvent, column: Pick<VueRuntimeColumn<TData>, 'id' | 'lockPosition'>, immediate = false, group = false) {
    if (event.button !== 0 || column.lockPosition || input.locked?.(column.id, group)) return;
    stop();
    const isMouse = !event.pointerType || event.pointerType === 'mouse';
    let active = false;
    let blocked = false;
    const source: MoveHeader = { id: column.id, group, parent: group ? undefined : bridge.state.value.columnGroups.find(item => item.children.includes(column.id))?.id };
    function activate(x: number, y: number) {
      if (active || blocked) return;
      active = true; moving.value = column.id; moveSource = source;
      ghost.value = { x, y, label: placeholderText(column.id, group) };
      moveTarget.value = { id: column.id, group, status: 'neutral' };
    }
    function targetAt(x: number, y: number): MoveHeader | undefined {
      const targets = Array.from(header.value?.querySelectorAll<HTMLElement>('th[data-comins-group-id],th[data-comins-column-group-id],th[data-comins-column-id]') ?? []);
      const target = targets.find(cell => { const rect = cell.getBoundingClientRect(); return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom; });
      const groupId = target?.dataset.cominsGroupId ?? target?.dataset.cominsColumnGroupId;
      const id = groupId ?? target?.dataset.cominsColumnId;
      return id ? { id, group: Boolean(groupId), parent: groupId ? undefined : bridge.state.value.columnGroups.find(item => item.children.includes(id))?.id } : undefined;
    }
    function resolveTarget(target: MoveHeader) {
      const current = bridge.state.value;
      const pin = (item: MoveHeader) => item.group ? current.columnGroupState[item.id]?.pinned : item.parent ? current.columnGroupState[item.parent]?.pinned : current.columnState[item.id]?.pinned;
      const targetId = target.group ? current.columnOrder.find(id => current.columnGroups.find(item => item.id === target.id)?.children.includes(id) && columns.value.some(column => column.id === id)) : target.id;
      const index = current.columnOrder.indexOf(targetId ?? '');
      if (pin(source) !== pin(target) || Boolean(source.parent) !== Boolean(target.parent) || source.parent !== target.parent || index < 0) return { status: 'invalid' as const, next: current };
      if (source.id === target.id && source.group === target.group) return { status: 'neutral' as const, next: current };
      const next = group ? moveCominsColumnGroup(current, column.id, index) : moveCominsColumn(current, column.id, index);
      return { status: next.columnOrder.some((id, index) => id !== current.columnOrder[index]) ? 'valid' as const : 'invalid' as const, next };
    }
    const timer = !isMouse && !immediate ? setTimeout(() => activate(event.clientX, event.clientY), 1000) : undefined;
    const release = captureCominsPointer(event.currentTarget as Element, event.pointerId);
    const remove = registerColumnMovePointerListeners({
      move: move => {
        if (move.pointerId !== event.pointerId) return;
        if (!active && !blocked) {
          const intent = isMouse ? getCominsColumnMouseIntent({ clientX: move.clientX, clientY: move.clientY,
            startX: event.clientX, startY: event.clientY })
            : Math.hypot(move.clientX - event.clientX, move.clientY - event.clientY) > 4 ? 'cancel' : 'pending';
          if (intent === 'activate') activate(move.clientX, move.clientY);
          if (intent === 'cancel') { blocked = true; clearTimeout(timer); }
        }
        if (active) {
          move.preventDefault();
          ghost.value = { x: move.clientX, y: move.clientY, label: placeholderText(column.id, group) };
          const target = targetAt(move.clientX, move.clientY);
          moveTarget.value = target ? { id: target.id, group: target.group, status: resolveTarget(target).status } : undefined;
        }
      },
      up: up => {
        if (up.pointerId !== event.pointerId) return;
        const target = active ? targetAt(up.clientX, up.clientY) : undefined;
        const resolved = target ? resolveTarget(target) : undefined;
        if (active || blocked) suppressClick(column.id);
        stop();
        if (resolved?.status === 'valid') {
          animation.capture();
          bridge.commit(() => resolved.next, { columnLayoutChanged: true });
          animation.play();
        }
      },
      cancel: cancel => { if (cancel.pointerId === event.pointerId) stop(); },
      blur: stop, key: key => { if (key.key === 'Escape') { key.preventDefault(); stop(); suppressUntilPointerEnd(column.id, event.pointerId); } },
    });
    cleanup = () => { clearTimeout(timer); remove(); release(); };
    if (immediate) activate(event.clientX, event.clientY);
  }
  // Replacement declarations invalidate closures captured by an in-flight gesture.
  watch([() => bridge.columns.value, () => bridge.state.value.columnGroups], stop, { flush: 'sync' });
  watch(columns, () => {
    if (!resizing.value) return;
    const present = resizeGroup
      ? bridge.state.value.columnGroups.some(group => group.id === resizing.value && group.children.some(id => columns.value.some(column => column.id === id)))
      : columns.value.some(column => column.id === resizing.value);
    if (!present) stop();
  });
  onBeforeUnmount(() => { stop(); stopSuppression?.(); clearTimeout(clearClick); });
  return { resizing, moving, ghost, moveTarget, headerAttrs, isPlaceholder, placeholderText, beginResize, beginMove, consumeSortClick };
}
