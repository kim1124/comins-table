// @vitest-environment jsdom
import { createApp, defineComponent, h, KeepAlive, nextTick, shallowRef, Teleport, Transition, type App } from 'vue';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CominsTable from '../src/vue/CominsTable.vue';
import BuiltInControl from '../src/vue/BuiltInControl.vue';
import { createRadioScope } from '../src/vue/radio-identity';
import type { CominsTableColumn, CominsCellSlotPayload } from '../src/vue/types';

type Row = { id: string | number; value: string };
const data: Row[] = [{ id: 'a', value: 'one' }];
const getRowId = (row: Row) => row.id;
const options = [{ value: 'one', label: 'One' }, { value: 'two', label: 'Two' }];
const columns: CominsTableColumn<Row>[] = [{ id: 'value', field: 'value', label: 'Value', cell: { components: [{ type: 'radio', id: 'choice', options }] } }];
const mounted: Array<{ app: App; host: HTMLElement }> = [];
afterEach(() => { for (const { app, host } of mounted.splice(0)) { app.unmount(); host.remove(); } });
function mount() {
  const rows = shallowRef(data), visible = shallowRef(true), cols = shallowRef(columns);
  const host = document.createElement('div'); document.body.append(host);
  const app = createApp({ render: () => visible.value ? h(CominsTable<Row>, { data: rows.value, columns: cols.value, getRowId }) : null });
  app.mount(host); mounted.push({ app, host });
  return { app, host, rows, visible, cols };
}
const names = (host: ParentNode) => [...host.querySelectorAll<HTMLInputElement>('input[type=radio]')].map(input => input.name);

describe('Vue radio logical and table lifetime', () => {
  it('bounds mounted radio names across sixty entirely new row sets', async () => {
    const view = mount(), observed = new Set(names(view.host));
    for (let visit = 0; visit < 60; visit++) {
      view.rows.value = [{ id: `fresh:${visit}`, value: visit % 2 ? 'one' : 'two' }]; await nextTick();
      names(view.host).forEach(name => observed.add(name));
      expect(new Set(names(view.host)).size).toBe(1);
      expect(view.host.querySelector<HTMLInputElement>('input:checked')!.value).toBe(visit % 2 ? 'one' : 'two');
    }
    expect(observed.size).toBeLessThanOrEqual(2);
  });
  it('reuses the same logical name after row removal and revisit', async () => {
    const view = mount(), initial = names(view.host);
    view.rows.value = []; await nextTick();
    view.rows.value = [{ id: 'a', value: 'two' }]; await nextTick();
    expect(names(view.host)).toEqual(initial);
  });
  it('reuses names across sequential table mounts in the same document', async () => {
    const view = mount(), initial = names(view.host);
    for (let repeat = 0; repeat < 30; repeat++) {
      view.visible.value = false; await nextTick(); view.visible.value = true; await nextTick();
      expect(names(view.host)).toEqual(initial);
    }
  });
  it('keeps live tables independent while another app remounts', async () => {
    const stable = mount(), changing = mount(), initial = names(changing.host);
    expect(names(stable.host)[0]).not.toBe(initial[0]);
    for (let repeat = 0; repeat < 3; repeat++) {
      changing.visible.value = false; await nextTick(); changing.visible.value = true; await nextTick();
      expect(names(changing.host)).toEqual(initial); expect(names(stable.host)[0]).not.toBe(initial[0]);
    }
    stable.host.querySelector<HTMLInputElement>('input')!.click(); changing.host.querySelector<HTMLInputElement>('input')!.click();
    expect(stable.host.querySelector<HTMLInputElement>('input')!.checked).toBe(true);
  });
  it('reads the current row and callback after same-ID data and columns replacement', async () => {
    const view = mount(), initial = names(view.host), callback = vi.fn();
    const replacement: Row = { id: 'a', value: 'two' };
    view.rows.value = [replacement];
    view.cols.value = [{ ...columns[0]!, cell: { components: [{ type: 'radio', id: 'choice', options, onValueChange: callback }] } }];
    await nextTick(); expect(names(view.host)).toEqual(initial);
    expect(view.host.querySelectorAll<HTMLInputElement>('input')[1]!.checked).toBe(true);
    view.host.querySelector<HTMLInputElement>('input')!.click();
    expect(callback).toHaveBeenCalledTimes(1); expect(callback.mock.calls[0]![0].row.data).toBe(replacement);
  });
  it('separates typed IDs, header, columns, components and three simultaneous default copies', async () => {
    const host = document.createElement('div'); document.body.append(host);
    const duplicate = ({ defaultContent, DefaultContent }: CominsCellSlotPayload<Row>) => h('div', [defaultContent, h(DefaultContent), h(DefaultContent)]);
    const radio = { type: 'radio' as const, id: 'same', options };
    const cols: CominsTableColumn<Row>[] = ['first', 'second'].map(id => ({ id, field: 'value', label: id,
      header: { components: [radio] }, cell: { components: [radio, { ...radio, id: 'other' }] } }));
    const app = createApp({ render: () => h(CominsTable<Row>, { data: [{ id: 1, value: 'one' }, { id: '1', value: 'one' }], columns: cols, getRowId }, { cell: duplicate }) });
    app.mount(host); mounted.push({ app, host }); await nextTick();
    const groups = [...host.querySelectorAll('[role=radiogroup]')];
    expect(groups).toHaveLength(26);
    expect(new Set(groups.map(group => group.querySelector('input')!.name)).size).toBe(26);
    for (const group of groups) group.querySelector<HTMLInputElement>('input')!.click();
    expect(host.querySelectorAll('input:checked')).toHaveLength(26);
    expect(host.querySelector('[radio-scope], [radio-identity], [radio-context]')).toBeNull();
  });
  it('releases direct control leases only after type/name DOM patch and supports rapid changes', async () => {
    const scope = createRadioScope(), host = document.createElement('div'); document.body.append(host);
    const type = shallowRef<'radio' | 'input'>('radio'), row = shallowRef('a');
    const app = createApp({ render: () => h(BuiltInControl, { component: type.value === 'radio' ? { type: 'radio', options } : { type: 'input' },
      payload: {}, radioScope: scope, radioIdentity: ['cell', row.value, 'value', 'index', 0] }) });
    app.mount(host); mounted.push({ app, host });
    const initial = names(host); expect(scope.activeCount).toBe(1);
    row.value = 'b'; await nextTick(); expect(scope.activeCount).toBe(1); expect(names(host)).not.toEqual(initial);
    row.value = 'c'; row.value = 'a'; await nextTick(); expect(scope.activeCount).toBe(1); expect(names(host)).toEqual(initial);
    type.value = 'input'; await nextTick(); expect(scope.activeCount).toBe(0);
    type.value = 'radio'; await nextTick(); expect(names(host)).toEqual(initial);
    app.unmount(); mounted.pop(); scope.dispose(); host.remove(); expect(scope.activeCount).toBe(0);
  });
  it('holds the leaving table namespace until its transition actually removes radio DOM', async () => {
    const shown = shallowRef(true), key = shallowRef(0), leaves: Array<() => void> = [];
    const host = document.createElement('div'); document.body.append(host);
    const app = createApp({ render: () => h(Transition, { css: false, onLeave: (_element: Element, done: () => void) => leaves.push(done) },
      () => shown.value ? h(CominsTable<Row>, { key: key.value, data, columns, getRowId }) : null) });
    app.mount(host); mounted.push({ app, host }); const initial = names(host)[0];
    key.value = 1; await nextTick();
    expect(new Set(names(host)).size).toBe(2); expect(leaves).toHaveLength(1);
    leaves.shift()!(); await nextTick(); await Promise.resolve();
    key.value = 2; await nextTick(); expect(names(host)).toContain(initial);
    leaves.shift()!(); await nextTick();
  });
  it('retains cached KeepAlive leases and keeps Teleport copies independent', async () => {
    const cached = shallowRef(true), host = document.createElement('div'), target = document.createElement('aside');
    document.body.append(host, target);
    const app = createApp({ render: () => h('div', [
      h(KeepAlive, null, { default: () => cached.value ? h(CominsTable<Row>, { key: 'cached', data, columns, getRowId }) : null }),
      h(CominsTable<Row>, { data, columns, getRowId }, { cell: ({ DefaultContent }: CominsCellSlotPayload<Row>) => h(Teleport, { to: target }, [h(DefaultContent), h(DefaultContent)]) }),
    ]) });
    app.mount(host); mounted.push({ app, host }); const cachedNames = names(host), teleportedNames = names(target);
    expect(new Set([...cachedNames, ...teleportedNames]).size).toBe(3);
    cached.value = false; await nextTick(); expect(names(host)).toEqual([]);
    const other = mount(); expect(names(other.host)[0]).not.toBe(cachedNames[0]);
    cached.value = true; await nextTick(); expect(names(host)).toEqual(cachedNames);
    app.unmount(); mounted.splice(mounted.findIndex(entry => entry.app === app), 1); host.remove();
    expect(names(target)).toEqual([]); target.remove();
    const reused = mount(); expect(names(reused.host)).toEqual(cachedNames);
  });
  it('reclaims scopes after render failures', async () => {
    const first = mount(), expected = names(first.host); first.app.unmount(); mounted.pop(); first.host.remove();
    const host = document.createElement('div'); document.body.append(host); const errors: unknown[] = [];
    const broken = [{ ...columns[0]!, cell: { components: [{ type: 'radio' as const, options: () => { throw new Error('options failed'); } }] } }];
    const app = createApp({ render: () => h(CominsTable<Row>, { data, columns: broken, getRowId }) });
    app.config.errorHandler = error => errors.push(error); app.mount(host); expect(errors.length).toBeGreaterThan(0);
    app.unmount(); host.remove(); await nextTick();
    const next = mount(); expect(names(next.host)).toEqual(expected);
  });

  it('keeps live keyed controls stable through reorder and independent after row replacement', async () => {
    const view = mount();
    const left = { ...columns[0]!, id: 'left', cell: { components: [
      { type: 'radio' as const, id: 'a', options }, { type: 'radio' as const, id: 'b', options, direction: 'right' as const },
    ] } };
    const right = { ...columns[0]!, id: 'right' };
    view.cols.value = [left, right]; view.rows.value = [{ id: 'a', value: 'one' }, { id: 'b', value: 'two' }]; await nextTick();
    const lookup = () => Object.fromEntries([...view.host.querySelectorAll('tbody tr[data-comins-row-key]')].flatMap(row =>
      [...row.querySelectorAll('td[data-comins-column-id]')].flatMap(cell => [...cell.querySelectorAll('[data-comins-component-id]')].map(component => [
        `${row.getAttribute('data-comins-row-key')}/${cell.getAttribute('data-comins-column-id')}/${component.getAttribute('data-comins-component-id')}`,
        component.querySelector('input')!.name,
      ]))));
    const initial = lookup();
    view.rows.value = [...view.rows.value].reverse();
    view.cols.value = [right, { ...left, cell: { components: [...left.cell.components].reverse() } }]; await nextTick();
    expect(lookup()).toEqual(initial);
    view.rows.value = view.rows.value.slice(0, 1); await nextTick();
    const surviving = lookup();
    view.rows.value = [{ id: 'b', value: 'two' }, { id: 'a', value: 'one' }]; await nextTick();
    expect(lookup()).toMatchObject(surviving);
    expect(new Set(Object.values(lookup())).size).toBe(6);
    view.cols.value = [{ ...columns[0]!, id: 'new' }]; await nextTick();
    expect(new Set(names(view.host)).size).toBe(2);
    expect(view.host.querySelectorAll('input:checked')).toHaveLength(2);
  });
  it('keeps a nested Detail table and custom native name independent and reclaims the nested namespace', async () => {
    const expanded = shallowRef<Array<string | number>>(['a']), host = document.createElement('div'); document.body.append(host);
    const app = createApp({ render: () => h(CominsTable<Row>, { data, columns, getRowId, expandedRowIds: expanded.value,
      renderRowDetail: () => h('div', [h('input', { type: 'radio', name: 'owned-by-application', value: 'native' }),
        h(CominsTable<Row>, { data, columns, getRowId })]) }) });
    app.mount(host); mounted.push({ app, host }); await nextTick();
    const initial = names(host); expect(new Set(initial).size).toBe(3); expect(initial).toContain('owned-by-application');
    expanded.value = []; await nextTick(); expect(new Set(names(host)).size).toBe(1);
    expanded.value = ['a']; await nextTick(); expect(names(host)).toEqual(initial);
  });

  it('keeps cached radio DOM after detached updates and a subsequent ancestor leave', async () => {
    const shown = shallowRef(true), outer = shallowRef(true), value = shallowRef('one'), leaves: Array<() => void> = [];
    const host = document.createElement('div'); document.body.append(host);
    const cols: CominsTableColumn<Row>[] = [{ ...columns[0]!, cell: { components: [{ type: 'radio', options, props: () => ({ value: value.value }) }] } }];
    const app = createApp({ render: () => h(Transition, { css: false, onLeave: (_element: Element, done: () => void) => leaves.push(done) },
      { default: () => outer.value ? h('section', [h(KeepAlive, null, { default: () => shown.value ? h(CominsTable<Row>, { data, columns: cols, getRowId }) : null })]) : null }) });
    app.mount(host); mounted.push({ app, host }); const initial = names(host);
    shown.value = false; await nextTick(); expect(names(host)).toEqual([]);
    for (let update = 0; update < 10; update++) { value.value = update % 2 ? 'two' : 'one'; await nextTick(); }
    shown.value = true; await nextTick(); expect(names(host)).toEqual(initial);
    outer.value = false; await nextTick(); expect(names(host)).toEqual(initial);
    const other = mount(); expect(names(other.host)[0]).not.toBe(initial[0]);
    leaves.splice(0).forEach(done => done()); await nextTick();
  });

});
