// @vitest-environment jsdom
import { createApp, h, nextTick, ref, shallowRef, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import type { CominsTableColumn, CominsTableRef } from '../src/vue/types';
import type { CominsTreeNode } from '../src/tree';

type Row = { id: string; name: string };
const columns: CominsTableColumn<Row>[] = [{ field: 'name', label: 'Name' }];
const getRowId = (row: Row) => row.id;
function initial(): CominsTreeNode<Row>[] { return [
  { item: { id: 'parent', name: 'Parent' }, children: [{ item: { id: 'team', name: 'Team' }, children: [{ item: { id: 'leaf', name: 'Leaf' } }] }] },
  { item: { id: 'outside', name: 'Outside' } },
]; }
const cleanups: Array<() => void> = [];
async function mount(defaultExpandAll = false) {
  const original = initial(), tree = shallowRef({ nodes: original, defaultExpandAll }), api = ref<CominsTableRef<Row>>();
  const host = document.createElement('div'), errors: unknown[] = []; document.body.append(host);
  const changed = vi.fn((nodes: CominsTreeNode<Row>[]) => { tree.value = { ...tree.value, nodes }; });
  const app: App = createApp({ render: () => h(CominsTable<Row>, { data: [], columns, getRowId, tree: tree.value, ref: api, onChangeTreeData: changed }) });
  app.config.errorHandler = error => errors.push(error); app.mount(host); await nextTick();
  cleanups.push(() => { app.unmount(); host.remove(); });
  const count = () => host.querySelectorAll('tr[data-comins-row-data-index]').length;
  return { original, tree, api, errors, changed, count };
}
afterEach(() => { cleanups.splice(0).forEach(close => close()); vi.restoreAllMocks(); });

describe('Vue imperative Tree expansion matches the real React branch policy', () => {
  it('retains the input reference and writer silence for already-folded branches, empty sets, leaves and unknown IDs', async () => {
    const view = await mount(); expect(view.count()).toBe(2);
    view.api.value!.fold(['parent']); view.api.value!.expand([]); view.api.value!.fold([]);
    view.api.value!.expand(['leaf', 'outside', 'missing']); await nextTick();
    expect(view.changed).not.toHaveBeenCalled(); expect(view.tree.value.nodes).toBe(view.original);
    expect(view.count()).toBe(2); expect(view.original[0]!.expand).toBeUndefined(); expect(view.errors).toEqual([]);
  });

  it('does not expand a hidden descendant under a folded ancestor unless that ancestor is also requested', async () => {
    const view = await mount(); view.api.value!.expand(['team']); await nextTick();
    expect(view.changed).not.toHaveBeenCalled(); expect(view.count()).toBe(2);
    view.api.value!.expand(['parent']); await nextTick(); expect(view.count()).toBe(3);
    expect(view.tree.value.nodes[0]!.children![0]!.expand).toBeUndefined();
    view.api.value!.expand(['team']); await nextTick(); expect(view.count()).toBe(4);
    expect(view.changed).toHaveBeenCalledTimes(2); expect(view.errors).toEqual([]);
  });

  it('accepts a parent and its hidden descendant in one request and clones only changed branch paths', async () => {
    const view = await mount(), parent = view.original[0]!, team = parent.children![0]!, leaf = team.children![0]!;
    view.api.value!.expand(['team', 'parent']); await nextTick();
    expect(view.changed).toHaveBeenCalledTimes(1); expect(view.count()).toBe(4);
    const result = view.tree.value.nodes;
    expect(result[0]).not.toBe(parent); expect(result[0]!.children![0]).not.toBe(team);
    expect(result[0]!.children![0]!.children![0]).toBe(leaf); expect(result[1]).toBe(view.original[1]);
    expect(result[0]!.expand).toBe(true); expect(result[0]!.children![0]!.expand).toBe(true);
    expect(leaf.expand).toBeUndefined(); expect(parent.expand).toBeUndefined(); expect(team.expand).toBeUndefined();
    view.api.value!.expand(['parent', 'team']); await nextTick(); expect(view.changed).toHaveBeenCalledTimes(1);
  });

  it.each([false, true])('uses effective defaultExpandAll=%s for no-op detection and expand/fold all without adding leaf flags', async defaultExpandAll => {
    const view = await mount(defaultExpandAll), leaf = view.original[0]!.children![0]!.children![0]!;
    expect(view.count()).toBe(defaultExpandAll ? 4 : 2);
    if (defaultExpandAll) view.api.value!.expand(); else view.api.value!.fold(); await nextTick();
    expect(view.changed).not.toHaveBeenCalled(); expect(view.tree.value.nodes).toBe(view.original);
    if (defaultExpandAll) view.api.value!.fold(); else view.api.value!.expand(); await nextTick();
    expect(view.changed).toHaveBeenCalledTimes(1); expect(view.count()).toBe(defaultExpandAll ? 2 : 4);
    expect(view.tree.value.nodes[0]!.children![0]!.children![0]).toBe(leaf); expect(leaf.expand).toBeUndefined();
    if (defaultExpandAll) view.api.value!.expand(); else view.api.value!.fold(); await nextTick();
    expect(view.changed).toHaveBeenCalledTimes(2); expect(view.count()).toBe(defaultExpandAll ? 4 : 2);
    expect(view.errors).toEqual([]);
  });
});
