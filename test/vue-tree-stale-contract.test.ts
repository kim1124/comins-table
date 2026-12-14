// @vitest-environment jsdom
import { createApp, h, nextTick, ref, type App } from 'vue';
import { afterEach, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableRef } from '../src/vue/types';
import type { CominsTreeNode } from '../src/tree';

type Row = { id: string; name: string };
const node = (id: string, children?: CominsTreeNode<Row>[], expand = true): CominsTreeNode<Row> => ({ item: { id, name: id }, children, expand });
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const cleanups: Array<() => void> = [];
function key(target: EventTarget, value: string) {
  const event = new KeyboardEvent('keydown', { key: value, bubbles: true, cancelable: true }); target.dispatchEvent(event); return event;
}
async function mount() {
  const nodes = [node('root-a', [node('a-1'), node('a-2', [node('hidden')], false)]), node('root-b', [node('b-1')])];
  const tree = { nodes, rowDrag: { allowReparent: true } };
  const api = ref<CominsTableRef<Row>>(), changed = vi.fn(), after = vi.fn(), errors: unknown[] = [];
  const host = document.createElement('div'); document.body.append(host);
  // Deliberately observe, but do not echo, the imperative update into props.
  // The adapter renders its internal tree snapshot before a delayed parent echo.
  const app: App = createApp({ render: () => h(CominsTable<Row>, { data: [], tree, columns, getRowId: (row: Row) => row.id,
    ref: api, onChangeTreeData: changed, onAfterDragRow: after }) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  const handle = (id: string) => host.querySelector<HTMLButtonElement>(`[data-testid="row-drag-handle-${id}"]`)!;
  return { nodes, tree, api, changed, after, errors, host, handle };
}
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

it('cancels an active Tree keyboard gesture when internal fold removes its rendered source without a parent prop echo', async () => {
  const view = await mount(); expect(view.errors).toEqual([]); expect(view.handle('a-1')).not.toBeNull();
  key(view.handle('a-1'), ' '); key(window, 'ArrowDown'); await nextTick();
  expect(view.host.querySelector('[data-row-drop-target="true"]')).not.toBeNull();
  view.api.value!.fold(['root-a']); await nextTick();
  expect(view.tree.nodes).toBe(view.nodes); expect(view.nodes[0]!.expand).toBe(true);
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(3);
  expect(view.handle('a-1')).toBeNull(); expect(view.changed).toHaveBeenCalledTimes(1);
  expect(view.after).toHaveBeenCalledTimes(1);
  expect(view.after).toHaveBeenLastCalledWith(expect.objectContaining({ event: null, result: 'cancelled', reason: 'stale-target' }));
  key(window, 'Enter'); await nextTick();
  expect(view.changed).toHaveBeenCalledTimes(1); expect(view.after).toHaveBeenCalledTimes(1);
  expect(view.host.querySelector('[data-row-drop-target="true"]')).toBeNull();
});

it('cancels an active Tree keyboard preview when internal expansion changes the rendered navigation context without a parent prop echo', async () => {
  const view = await mount(); key(view.handle('root-b'), ' '); key(window, 'ArrowUp'); await nextTick();
  expect(view.host.querySelector('[data-row-drop-target="true"]')).not.toBeNull();
  view.api.value!.expand(['a-2']); await nextTick();
  expect(view.tree.nodes).toBe(view.nodes); expect(view.nodes[0]!.children![1]!.expand).toBe(false);
  expect(view.host.querySelectorAll('tr[data-comins-row-data-index]')).toHaveLength(6);
  expect(view.handle('hidden')).not.toBeNull(); expect(view.changed).toHaveBeenCalledTimes(1);
  expect(view.after).toHaveBeenCalledTimes(1);
  expect(view.after).toHaveBeenLastCalledWith(expect.objectContaining({ event: null, result: 'cancelled', reason: 'stale-target' }));
  key(window, 'Enter'); await nextTick();
  expect(view.changed).toHaveBeenCalledTimes(1); expect(view.after).toHaveBeenCalledTimes(1);
  expect(view.host.querySelector('[data-row-dragging="true"], [data-row-drop-target="true"]')).toBeNull();
  expect(view.errors).toEqual([]);
});

it('keeps an active Tree keyboard preview through expansion commands that do not change any branch state', async () => {
  const view = await mount(); key(view.handle('a-1'), ' '); key(window, 'ArrowDown'); await nextTick();
  const target = view.host.querySelector('[data-row-drop-target="true"]'); expect(target).not.toBeNull();
  view.api.value!.expand(['root-a']); await nextTick(); // Already expanded.
  view.api.value!.fold(['a-2']); await nextTick(); // Already folded.
  view.api.value!.expand([]); await nextTick(); // Explicitly empty target set.
  expect(view.changed).not.toHaveBeenCalled(); expect(view.after).not.toHaveBeenCalled();
  expect(view.host.querySelector('[data-row-drop-target="true"]')).toBe(target);
  key(window, 'Escape'); await nextTick();
  expect(view.after).toHaveBeenCalledTimes(1);
  expect(view.after).toHaveBeenLastCalledWith(expect.objectContaining({ result: 'cancelled', reason: 'escape' }));
});
