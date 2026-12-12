// src를 고치지 않고 내부 상태를 읽기 위한 시험 전용 접근이다. React 19.3 fiber 구조에 의존한다.
type Hook = { memoizedState: unknown; next: Hook | null };
type Fiber = { memoizedState: unknown; return: Fiber | null; alternate: Fiber | null };

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null;
const isState = (value: unknown): value is object => isObject(value) && ["rows", "rowIds", "selection", "columnState"].every(key => key in value);

function visitHooks(root: Element, visit: (value: unknown) => void) {
  const key = Object.keys(root).find(name => name.startsWith("__reactFiber$"));
  if (!key) throw new Error("React fiber not found");
  let fiber: Fiber | null = (root as unknown as Record<string, Fiber>)[key]!;
  for (; fiber; fiber = fiber.return) {
    let found = false;
    for (const version of [fiber, fiber.alternate]) {
      let hook = version?.memoizedState as Hook | null | undefined;
      while (isObject(hook) && "next" in hook) {
        if (isState(hook.memoizedState)) found = true;
        hook = hook.next;
      }
    }
    if (!found) continue;
    for (const version of [fiber, fiber.alternate]) {
      let hook = version?.memoizedState as Hook | null | undefined;
      while (isObject(hook) && "next" in hook) { visit(hook.memoizedState); hook = hook.next; }
    }
    return;
  }
  throw new Error("Comins table state hook not found");
}

export const tableRoots = (container: Element) => [...container.querySelectorAll("[data-comins-table-instance-id]")]
  // hydrate 전의 서버 HTML에는 아직 fiber가 없다.
  .filter(root => Object.keys(root).some(name => name.startsWith("__reactFiber$")));

export function readTableStates(root: Element) {
  const states = new Set<object>();
  visitHooks(root, value => { if (isState(value)) states.add(value); });
  return states;
}

/** 표 인스턴스의 hook에서 얕게 도달하는 Map·Set 항목 수. 배열, DOM, 함수 closure 안의 저장소는 보지 못한다. */
export function readInstanceStoreSize(root: Element) {
  const stores = new Set<Map<unknown, unknown> | Set<unknown>>(), visited = new Set<object>();
  const visit = (value: unknown, depth: number) => {
    if (!isObject(value) || visited.has(value) || value instanceof Node || "$$typeof" in value || "stateNode" in value) return;
    if (value instanceof Map || value instanceof Set) { stores.add(value); return; }
    if (Array.isArray(value) || depth === 0) return;
    visited.add(value);
    for (const child of Object.values(value)) visit(child, depth - 1);
  };
  visitHooks(root, value => visit(Array.isArray(value) ? value[0] : value, 3));
  let size = 0;
  for (const store of stores) size += store.size;
  return { stores: stores.size, size };
}
