import { readInstanceStoreSize, readTableStates, tableRoots } from "./fiber";
import { readInjectedStore, releaseInjected } from "./inject";
import { heldCount } from "./server";

type Entry = { ref: WeakRef<object>; kind: string; mount: number };
let entries: Entry[] = [];
let seen = new WeakSet<object>();
// 계속 떠 있는 표는 DOM이 세대를 넘어 살아 있는 것이 정상이므로 등록하지 않는다.
let trackDom = true;
let mount = 0, active = 0, registered = 0;
let instance = { stores: 0, size: 0 };

function add(kind: string, value: object) {
  if (seen.has(value)) return;
  seen.add(value);
  entries.push({ ref: new WeakRef(value), kind, mount });
  registered += 1;
}

export function registerMount(root: Element, owned: Record<string, readonly object[]>, dom = true) {
  if (!__BENCH_REGISTRY__) return () => {};
  trackDom = dom;
  mount += 1;
  active = mount;
  for (const [kind, values] of Object.entries(owned)) for (const value of values) add(kind, value);
  observeTables(root);
  return () => {
    // 표가 자체 commit으로 만든 마지막 state는 페이지 effect에서 보이지 않으므로 퇴역 직전에 한 번 더 관찰한다.
    observeTables(root);
    active = 0;
  };
}

export function observeTables(container: Element) {
  if (!__BENCH_REGISTRY__ || !active) return;
  instance = { stores: 0, size: 0 };
  for (const root of tableRoots(container)) {
    if (trackDom) add("dom", root);
    for (const state of readTableStates(root)) add("state", state);
    const own = readInstanceStoreSize(root);
    instance.stores += own.stores;
    instance.size += own.size;
  }
}

/** 마운트 뒤에 생기는 요청, signal, 새 행 등을 현재 세대에 등록한다. */
export function track(kind: string, ...values: object[]) {
  if (!__BENCH_REGISTRY__ || !active) return;
  for (const value of values) add(kind, value);
}

function read() {
  const retired: Record<string, number> = {};
  entries = entries.filter(entry => entry.ref.deref() !== undefined);
  for (const entry of entries) if (entry.mount !== active) retired[entry.kind] = (retired[entry.kind] ?? 0) + 1;
  return JSON.stringify({ mount, registered, retired, instance, injected: readInjectedStore(), held: heldCount() });
}

export function installProbe() {
  if (!__BENCH_REGISTRY__) return;
  Object.assign(window, { __bench: { read, release: releaseInjected } });
}
