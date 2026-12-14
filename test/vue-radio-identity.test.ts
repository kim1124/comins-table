// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { createRadioScope, releaseRadioAfterDOM, type RadioIdentity } from '../src/vue/radio-identity';
const identity: RadioIdentity = ['cell', 'string:row', 'column', 'index', 0];
describe('internal radio leases', () => {
  it('bounds generated names by reserved slots while visiting fresh logical identities', () => {
    const scope = createRadioScope(), observed = new Set<string>();
    let live = Array.from({ length: 3 }, (_, index) => scope.acquire(['cell', `initial:${index}`, 'column', 'index', 0]));
    live.forEach(lease => observed.add(lease.name));
    try {
      for (let visit = 0; visit < 1000; visit++) {
        // Reserve the replacement before retiring old DOM, as BuiltInControl does.
        const next = Array.from({ length: 3 }, (_, index) => scope.acquire(['cell', `fresh:${visit}:${index}`, `column:${visit}`, 'id', `component:${visit}`]));
        next.forEach(lease => observed.add(lease.name));
        live.forEach(lease => lease.release()); live = next;
        expect(scope.activeCount).toBe(3);
      }
      expect(observed.size).toBe(6);
    } finally { live.forEach(lease => lease.release()); scope.dispose(); }
  });
  it('separates all live controls without placing logical identities in native names', () => {
    const scope = createRadioScope();
    const keys: RadioIdentity[] = [identity, ['header', null, 'column', 'index', 0],
      ['cell', 'number:1', 'column', 'index', 0], ['cell', 'string:1', 'column', 'index', 0],
      ['cell', 'string:row', 'column', 'id', '0'], ['cell', 'string:row', 'column:|雪"', 'id', '']];
    const leases = keys.map(key => scope.acquire(key));
    expect(new Set(leases.map(lease => lease.name)).size).toBe(keys.length);
    expect(JSON.parse(leases[0]!.name.slice('comins-radio-'.length))).toHaveLength(2);
    expect(leases.every(lease => !lease.name.includes('column') && !lease.name.includes('row'))).toBe(true);
    leases.forEach(lease => lease.release()); scope.dispose();
  });
  it('reuses the smallest free slot and retains no visited-row history', () => {
    const scope = createRadioScope(), first = scope.acquire(identity), duplicate = scope.acquire(identity);
    expect(duplicate.name).not.toBe(first.name); first.release(); first.release();
    const reused = scope.acquire(identity); expect(reused.name).toBe(first.name);
    reused.release(); duplicate.release();
    for (let index = 0; index < 1000; index++) scope.acquire(['cell', `row:${index}`, 'column', 'index', 0]).release();
    expect(scope.activeCount).toBe(0); scope.dispose();
  });
  it('keeps a namespace until every live lease has returned after scope disposal', () => {
    const first = createRadioScope(), lease = first.acquire(identity); first.dispose();
    const second = createRadioScope(), other = second.acquire(identity); expect(other.name).not.toBe(lease.name);
    lease.release(); const third = createRadioScope(), reused = third.acquire(identity); expect(reused.name).toBe(lease.name);
    other.release(); second.dispose(); reused.release(); third.dispose();
    expect(() => first.acquire(identity)).toThrow('disposed');
  });
  it.each(['remove', 'rename'] as const)('defers a return while the original radio is connected until %s', async action => {
    const scope = createRadioScope(), lease = scope.acquire(identity), input = document.createElement('input');
    input.type = 'radio'; input.name = lease.name; document.body.append(input);
    releaseRadioAfterDOM(lease, new Set([input])); expect(scope.activeCount).toBe(1);
    const replacement = scope.acquire(['cell', 'fresh', 'other', 'id', 'fresh']);
    expect(replacement.name).not.toBe(lease.name);
    if (action === 'remove') input.remove(); else input.name = 'user-owned';
    await Promise.resolve(); expect(scope.activeCount).toBe(1); input.remove();
    const reused = scope.acquire(['header', null, 'fresh', 'index', 0]);
    expect(reused.name).toBe(lease.name);
    reused.release(); replacement.release(); scope.dispose(); expect(scope.activeCount).toBe(0);
  });
  it('returns a delayed lease when an ancestor shadow host is removed', async () => {
    const host = document.createElement('div'), inner = document.createElement('section');
    document.body.append(host); host.attachShadow({ mode: 'open' }).append(inner);
    const root = inner.attachShadow({ mode: 'open' }), input = document.createElement('input');
    const scope = createRadioScope(), lease = scope.acquire(identity);
    input.type = 'radio'; input.name = lease.name; root.append(input);
    scope.dispose(); releaseRadioAfterDOM(lease, new Set([input])); expect(scope.activeCount).toBe(1);
    host.remove(); await Promise.resolve(); expect(input.isConnected).toBe(false); expect(scope.activeCount).toBe(0);
    const next = createRadioScope(), reused = next.acquire(identity); expect(reused.name).toBe(lease.name);
    reused.release(); next.dispose();
  });

});
