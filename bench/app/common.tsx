import { useRef, useState, type ReactNode, type RefObject } from "react";
import type { CominsTableRef } from "../../src";
import { track } from "./probe";
import { useBench } from "./use-bench";

export type Row = { id: string; name: string; age: number; role: string; active: boolean; joined: string; region: string };
export const makeRows = (count: number, prefix = "r"): Row[] => Array.from({ length: count }, (_, index) => ({
  id: `${prefix}${index}`, name: `n${index}`, age: 20 + index % 50, role: ["admin", "editor", "viewer"][index % 3]!,
  active: index % 2 === 0, joined: `2026-${String(index % 12 + 1).padStart(2, "0")}-01`, region: index % 2 ? "west" : "east",
}));
export const getRowId = (row: Row) => row.id;

/** 한 표의 ref, 행, 변경 추적을 묶는다. */
export function useRows(count = 30, prefix?: string) {
  const ref = useRef<CominsTableRef<Row>>(null);
  const [rows, set] = useState(() => makeRows(count, prefix));
  const setRows = (next: Row[]) => { track("row", ...(next.length > 200 ? next.filter((_, index) => index % 100 === 0) : next)); track("data", next); set(next); };
  return { ref, rows, setRows };
}

/** 공통 페이지 틀. acts는 ref API나 소비자 상태 변경을 실제 버튼 클릭으로 실행하게 한다. */
export function Page({ own, acts = {}, children, state = {} }: {
  own: { ref: RefObject<CominsTableRef<Row> | null>; rows: Row[] };
  acts?: Record<string, () => void>;
  state?: Record<string, string | number | boolean>;
  children: ReactNode;
}) {
  const container = useBench(() => ({
    data: [own.rows], row: own.rows.length > 200 ? own.rows.filter((_, index) => index % 100 === 0) : own.rows, callback: Object.values(acts), ref: own.ref.current ? [own.ref.current] : [],
  }), () => own.rows[0]!);
  return (
    <main data-page="feature" ref={container} {...Object.fromEntries(Object.entries(state).map(([key, value]) => [`data-${key}`, String(value)]))}>
      <div className="bench-acts">{Object.entries(acts).map(([name, run]) => <button data-act={name} key={name} onClick={run} type="button">{name}</button>)}</div>
      {children}
    </main>
  );
}
