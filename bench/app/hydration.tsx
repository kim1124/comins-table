import { StrictMode, useEffect, useRef, useState } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { CominsTable, type CominsTableColumn } from "../../src";
import { getRowId, Page, useRows, type Row } from "./common";

const height = { height: 480 };
const plainColumns: CominsTableColumn<Row>[] = ["name", "age", "role"].map(field => ({ field, label: field, width: 180, sort: true }));
function Hydrated({ rows }: { rows: Row[] }) {
  return <StrictMode><CominsTable columns={plainColumns} data={rows} getRowId={getRowId} style={height} /></StrictMode>;
}
/** 서버 HTML을 만들어 별도 root로 hydrate하고 이탈 때 root를 unmount한다. */
export function HydrationPage() {
  const own = useRows(30);
  const host = useRef<HTMLDivElement>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const element = document.createElement("div");
    element.innerHTML = renderToString(<Hydrated rows={own.rows} />, { identifierPrefix: "bench-" });
    host.current!.append(element);
    const errors: unknown[] = [];
    const root = hydrateRoot(element, <Hydrated rows={own.rows} />, { identifierPrefix: "bench-", onRecoverableError: error => { errors.push(error); console.error("hydration mismatch", error); } });
    const timer = setTimeout(() => setReady(true), 50);
    return () => { clearTimeout(timer); queueMicrotask(() => root.unmount()); element.remove(); };
  }, []);
  return <Page own={own} state={{ ready }}><div ref={host} /></Page>;
}
