import { useEffect, useRef } from "react";
import { onRetire } from "./inject";
import { observeTables, registerMount } from "./probe";
import { holdRequests } from "./server";

/** 페이지 한 세대의 등록, 관찰, 퇴역을 한곳에서 처리한다. leak은 주입 모드에서 보유할 객체다. */
export function useBench(owned: () => Record<string, readonly object[]>, leak: () => object) {
  const container = useRef<HTMLElement>(null);
  const latest = useRef(leak);
  useEffect(() => { latest.current = leak; });
  useEffect(() => {
    const root = container.current!;
    const retire = registerMount(root, owned());
    return () => { holdRequests(false); onRetire(root, latest.current()); retire(); };
    // 마운트 한 세대에 한 번만 등록한다.
  }, []);
  useEffect(() => observeTables(container.current!));
  return container;
}
