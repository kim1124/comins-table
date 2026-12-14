import { computed, nextTick, onBeforeUnmount, ref, shallowRef, watch, type Ref } from 'vue';
import { applyCominsDragScroll, captureCominsPointer, focusCominsPointerTarget, registerCominsPointerListeners, startCominsPointerFrames } from '../browser/pointer';
import { resolveCoreTreeDropContext, resolveCoreTreePointerPosition } from '../core/selection/navigation';
import { moveCominsTreeNode, type CominsTreeDropContext, type CominsTreeDropPosition } from '../tree';
import type { CominsRowId } from '../model';
import type { CominsTableProps } from './types';
import type { VueAfterRowDragPayload, VueRowDragPayload, VueRowDragTarget } from './feature-types';
import type { createVueStateBridge } from './state';

type TreeBridge<TData extends object, TGroup = unknown> = ReturnType<typeof createVueStateBridge<TData, TGroup>>;
type TreeRow<TData extends object, TGroup = unknown> = ReturnType<TreeBridge<TData, TGroup>['getRows']>[number];

/** Tree gestures share neutral Core destinations, but own their Vue lifetime. */
export function useVueTreeDrag<TData extends object, TGroup = unknown>(input: {
  props: CominsTableProps<TData, TGroup>;
  bridge: TreeBridge<TData, TGroup>;
  root: Ref<HTMLElement | undefined>;
  viewport: Ref<HTMLElement | undefined>;
  hasWriter: () => boolean;
  disabled: (row: TreeRow<TData, TGroup>) => boolean;
  draggable: (row: TreeRow<TData, TGroup>) => boolean | undefined;
  revealRow: (key: string) => void;
  onRowDrag: (payload: VueRowDragPayload<TData>) => void;
  onAfterDragRow: (payload: VueAfterRowDragPayload<TData>) => void;
}) {
  const { props, bridge, root, viewport } = input;
  type Row = ReturnType<typeof bridge.getRows>[number];
  type Preview = { context: CominsTreeDropContext<TData>; valid: boolean };
  type Gesture = { row: Row; keyboard: boolean; preview?: Preview; cleanup: () => void };
  let gesture: Gesture | undefined;
  let disposed = false;
  const source = ref<CominsRowId | null>(null), preview = shallowRef<Preview>();
  const announcement = ref('');
  const entries = () => bridge.getRows().flatMap(row => row.tree ? [row.tree] : []);
  const eventRow = (row: Row) => ({ index: row.visibleIndex, row: { data: row.row, dataIndex: row.dataIndex, id: row.rowId, index: row.visibleIndex } });
  const targetPayload = (value: Preview): VueRowDragTarget => ({ rowId: value.context.target.rowId,
    dataIndex: bridge.getRows().find(row => row.rowId === value.context.target.rowId)?.dataIndex,
    valid: value.valid, tree: { ...value.context.destination, position: value.context.position } });
  function available(row: Row) {
    return !!(props.tree?.rowDrag && input.hasWriter() && !props.loading && !props.loadingMore
      && !bridge.state.value.sortModel.length && !input.disabled(row) && input.draggable(row) !== false);
  }
  function focusRow(id: CominsRowId, scrollTop?: number) {
    const row = bridge.getRows().find(entry => entry.rowId === id);
    if (!row || disposed) return;
    input.revealRow(row.key);
    void nextTick(() => {
      if (disposed) return;
      const handle = Array.from(root.value?.querySelectorAll<HTMLElement>('[data-comins-tree-drag-handle]') ?? [])
        .find(element => element.dataset.cominsTreeDragKey === row.key);
      focusCominsPointerTarget(handle ?? null);
      if (scrollTop !== undefined && viewport.value) { viewport.value.scrollTop = scrollTop; viewport.value.dispatchEvent(new Event('scroll')); }
    });
  }
  function finish(commit: boolean, event: PointerEvent | KeyboardEvent | null, reason: VueAfterRowDragPayload<TData>['reason']) {
    const current = gesture;
    if (!current) return;
    gesture = undefined; current.cleanup(); source.value = null; preview.value = undefined;
    let result: VueAfterRowDragPayload<TData>['result'] = commit ? 'rejected' : 'cancelled';
    const scrollTop = !current.keyboard ? viewport.value?.scrollTop : undefined;
    if (commit && current.preview?.valid && available(current.row)
      && bridge.moveTree(current.row.rowId, current.preview.context.target.rowId, current.preview.context.position)) result = 'moved';
    const focusId = result === 'moved' && current.preview?.context.position === 'inside' ? current.preview.context.target.rowId : current.row.rowId;
    focusRow(focusId, result === 'moved' ? scrollTop : undefined);
    announcement.value = result === 'moved' ? `Moved ${String(current.row.rowId)}` : `Move ${result}`;
    input.onAfterDragRow({ ...eventRow(current.row), event, result, reason: commit && result !== 'moved' ? 'invalid-target' : reason,
      ...(current.preview ? { target: targetPayload(current.preview) } : {}) });
  }
  function choose(id: CominsRowId, position: CominsTreeDropPosition, event: PointerEvent | KeyboardEvent) {
    const current = gesture, nodes = bridge.getTreeNodes();
    if (!current || !nodes) return;
    const context = resolveCoreTreeDropContext({ entries: entries(), sourceId: current.row.rowId, targetId: id, position });
    if (!context) return;
    const valid = available(current.row) && props.tree?.rowDrag?.canDrop?.(context) !== false
      && moveCominsTreeNode(nodes, current.row.rowId, context.destination, props.getRowId, props.tree?.rowDrag) !== nodes;
    const previous = current.preview;
    if (previous?.context.target.rowId === id && previous.context.position === position && previous.valid === valid) return;
    const next = { context, valid }; current.preview = next; preview.value = next;
    announcement.value = `${position} ${String(id)}${valid ? '' : ', unavailable'}`;
    input.onRowDrag({ ...eventRow(current.row), event, target: targetPayload(next) });
  }
  function begin(event: PointerEvent | KeyboardEvent, row: Row, keyboard: boolean) {
    if (event.defaultPrevented || gesture || !row.tree || !available(row)) return false;
    if (props.onBeforeRowDrag?.({ ...eventRow(row), event }) === false || event.defaultPrevented) return false;
    event.preventDefault(); event.stopPropagation();
    gesture = { row, keyboard, cleanup: () => {} }; source.value = row.rowId;
    announcement.value = `Moving ${String(row.rowId)}. Use arrow keys to choose a destination, Enter to drop, Escape to cancel.`;
    return true;
  }
  function moveByKeyboard(event: KeyboardEvent) {
    const current = gesture;
    if (!current?.keyboard || ![' ', 'Enter', 'Escape', 'ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(event.key)) return;
    event.preventDefault(); event.stopPropagation();
    if (event.key === 'Escape') return finish(false, event, 'escape');
    if (event.key === 'Enter') return finish(true, event, 'drop');
    const rows = entries(), index = rows.findIndex(row => row.rowId === (current.preview?.context.target.rowId ?? current.row.rowId));
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const target = rows[Math.max(0, Math.min(rows.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1)))];
      if (target) { choose(target.rowId, event.key === 'ArrowDown' ? 'after' : 'before', event); focusRow(target.rowId); }
    } else if (event.key === 'ArrowRight' && props.tree?.rowDrag?.allowReparent) {
      const target = rows[index]; if (target) choose(target.rowId, 'inside', event);
    } else if (event.key === 'ArrowLeft' && props.tree?.rowDrag?.allowReparent) {
      const row = rows.find(entry => entry.rowId === current.row.rowId), parentPath = row?.path.slice(0, -1);
      const parent = parentPath?.length ? rows.find(entry => entry.path.length === parentPath.length && entry.path.every((part, i) => part === parentPath[i])) : undefined;
      if (parent) { choose(parent.rowId, 'after', event); focusRow(parent.rowId); }
    }
  }
  function keyDown(event: KeyboardEvent, row: Row) {
    if (event.key !== ' ' || !begin(event, row, true)) return;
    const blur = () => finish(false, null, 'blur');
    window.addEventListener('keydown', moveByKeyboard, true); window.addEventListener('blur', blur);
    gesture!.cleanup = () => { window.removeEventListener('keydown', moveByKeyboard, true); window.removeEventListener('blur', blur); };
  }
  function pointerDown(event: PointerEvent, row: Row) {
    if (event.button !== 0 || !begin(event, row, false)) return;
    const owner = event.currentTarget as HTMLElement;
    const release = captureCominsPointer(owner, event.pointerId);
    let last = event, lastTime = 0;
    function update(pointer: PointerEvent) {
      const hit = owner.ownerDocument.elementFromPoint?.(pointer.clientX, pointer.clientY)?.closest<HTMLElement>('tr[data-comins-row-data-index]');
      const entry = hit?.closest('[data-comins-table-instance-id]') === root.value
        ? bridge.getRows().find(candidate => candidate.dataIndex === Number(hit?.dataset.cominsRowDataIndex)) : undefined;
      if (!hit || !entry?.tree) { if (gesture) gesture.preview = undefined; preview.value = undefined; return; }
      const rect = hit.getBoundingClientRect();
      choose(entry.rowId, resolveCoreTreePointerPosition((pointer.clientY - rect.top) / Math.max(1, rect.height), props.tree?.rowDrag?.allowReparent), pointer);
    }
    const remove = registerCominsPointerListeners({
      keyCapture: true,
      move: pointer => { if (pointer.pointerId === event.pointerId) { last = pointer; update(pointer); } },
      up: pointer => { if (pointer.pointerId === event.pointerId) { update(pointer); finish(true, pointer, 'drop'); } },
      cancel: pointer => { if (pointer.pointerId === event.pointerId) finish(false, pointer, 'pointer-cancel'); },
      blur: () => finish(false, null, 'blur'),
      key: key => { if (key.key === 'Escape') { key.preventDefault(); finish(false, key, 'escape'); } },
    });
    const stopFrames = typeof requestAnimationFrame === 'function' ? startCominsPointerFrames(time => {
      if (viewport.value) { const rect = viewport.value.getBoundingClientRect();
        applyCominsDragScroll(viewport.value, { clientY: last.clientY, top: Math.max(0, rect.top), bottom: Math.min(window.innerHeight, rect.bottom),
          deltaMs: lastTime ? time - lastTime : 16, enabled: last.clientX >= rect.left && last.clientX <= rect.right, onlyIfChanged: true }); }
      update(last); lastTime = time;
    }) : () => {};
    gesture!.cleanup = () => { remove(); stopFrames(); release(); };
  }
  watch(() => [props.tree?.nodes, bridge.getTreeNodes(), props.tree?.rowDrag?.allowReparent, props.tree?.rowDrag?.canDrop, Boolean(props.tree?.rowDrag),
    props.rowProps?.disabled, props.rowProps?.draggable, bridge.state.value.sortModel, props.getRowId, input.hasWriter(), props.loading, props.loadingMore],
  () => finish(false, null, 'stale-target'), { flush: 'sync' });
  onBeforeUnmount(() => { disposed = true; finish(false, null, 'pointer-cancel'); });
  return { available, source, preview, announcement, pointerDown, keyDown, target: computed(() => preview.value?.context.target.rowId ?? null) };
}
