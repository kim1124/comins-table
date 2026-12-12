// 결함 주입은 이 파일에만 둔다. 모드는 빌드 상수이므로 none 빌드에서는 분기가 제거된다.
import type { Row } from "./column-groups";
import { readTableStates, tableRoots } from "./fiber";

export const STORE_GROWTH_ITEMS = 256;
const retained: object[] = [];
const store = new Map<string, number[]>();
let cycle = 0;

export function onRetire(root: Element, rows: Row[]) {
  if (__BENCH_INJECT__ === "none") return;
  cycle += 1;
  if (__BENCH_INJECT__ === "leak-every-cycle") retained.push(rows[0]!);
  if (__BENCH_INJECT__ === "leak-every-other-cycle" && cycle % 2 === 0) retained.push(rows[0]!);
  if (__BENCH_INJECT__ === "leak-once" && cycle === 1) retained.push([...readTableStates(tableRoots(root)[0]!)][0]!);
  if (__BENCH_INJECT__ === "store-growth") {
    const values = store.get("entry") ?? [];
    for (let index = 0; index < STORE_GROWTH_ITEMS; index += 1) values.push(index);
    store.set("entry", values);
  }
}

/** 항목 수와 항목 내부 길이를 함께 센다. Map.size만으로는 store-growth를 볼 수 없다. */
export function readInjectedStore() {
  let items = 0;
  for (const values of store.values()) items += values.length;
  return { entries: store.size, items };
}

/** 양성 대조: 보유를 놓으면 등록부의 생존 수도 0으로 돌아와야 한다. */
export function releaseInjected() { retained.length = 0; store.clear(); }
