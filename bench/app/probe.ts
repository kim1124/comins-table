import { readInstanceStoreSize, readTableStates, tableRoots } from "./fiber";
import { readInjectedStore, releaseInjected } from "./inject";

type Kind = "state" | "ref" | "row" | "dom" | "callback";
type Entry = { ref: WeakRef<object>; kind: Kind; mount: number };
let entries: Entry[] = [];
let seen = new WeakSet<object>();
let mount = 0, active = 0, registered = 0;
let instance = { stores: 0, size: 0 };

function add(kind: Kind, value: object) {
  if (seen.has(value)) return;
  seen.add(value);
  entries.push({ ref: new WeakRef(value), kind, mount });
  registered += 1;
}

export function registerMount(root: Element, owned: { rows: object[]; callbacks: object[]; refs: object[] }) {
  if (!__BENCH_REGISTRY__) return () => {};
  mount += 1;
  active = mount;
  for (const row of owned.rows) add("row", row);
  for (const callback of owned.callbacks) add("callback", callback);
  for (const ref of owned.refs) add("ref", ref);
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
    add("dom", root);
    for (const state of readTableStates(root)) add("state", state);
    const own = readInstanceStoreSize(root);
    instance.stores += own.stores;
    instance.size += own.size;
  }
}

function read() {
  const retired: Record<Kind, number> = { state: 0, ref: 0, row: 0, dom: 0, callback: 0 };
  entries = entries.filter(entry => entry.ref.deref() !== undefined);
  for (const entry of entries) if (entry.mount !== active) retired[entry.kind] += 1;
  return JSON.stringify({ mount, registered, retired, instance, injected: readInjectedStore() });
}

export function installProbe() {
  if (!__BENCH_REGISTRY__) return;
  Object.assign(window, { __bench: { read, release: releaseInjected } });
}
