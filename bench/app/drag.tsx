import { useMemo, useRef, useState } from "react";
import { CominsTable, createCominsTableTransferCoordinator, type CominsTableRef, type CominsTreeNode } from "../../src";
import { track } from "./probe";
import { useBench } from "./use-bench";

type Row = { id: string; name: string };
const createRows = (prefix: string): Row[] => Array.from({ length: 6 }, (_, index) => ({ id: `${prefix}${index}`, name: `${prefix}${index}` }));
const createTree = (): CominsTreeNode<Row>[] => ["p", "q"].map(parent => ({
  item: { id: parent, name: parent }, expand: true, children: [0, 1, 2].map(index => ({ item: { id: `${parent}${index}`, name: `${parent}${index}` } })),
}));
const getRowId = (row: Row) => row.id;
const flatten = (nodes: readonly CominsTreeNode<Row>[]): Row[] => nodes.flatMap(node => [node.item, ...flatten(node.children ?? [])]);

export function DragPage() {
  const leftRef = useRef<CominsTableRef<Row>>(null);
  const rightRef = useRef<CominsTableRef<Row>>(null);
  const [left, setLeft] = useState(() => createRows("a"));
  const [right, setRight] = useState(() => createRows("b"));
  const [tree, setTree] = useState(createTree);
  const columns = useMemo(() => [{ field: "name" as const, label: "name", width: 300 }], []);
  const [coordinator] = useState(() => createCominsTableTransferCoordinator<Row>({
    onTransfer: result => {
      track("transfer", result);
      (result.source.tableId === "left" ? setLeft : setRight)(result.source.data);
      (result.target.tableId === "left" ? setLeft : setRight)(result.target.data);
    },
  }));
  const leftTransfer = useMemo(() => ({ coordinator, scope: "bench", tableId: "left" }), [coordinator]);
  const rightTransfer = useMemo(() => ({ coordinator, scope: "bench", tableId: "right" }), [coordinator]);
  const treeDrag = useMemo(() => ({ allowReparent: true }), []);
  const container = useBench(() => ({ row: [...left, ...right, ...flatten(tree)], coordinator: [coordinator], callback: [setLeft, setRight, setTree], ref: [leftRef.current!, rightRef.current!] }), () => left[0]!);
  return (
    <main data-page="feature" ref={container}>
      <div className="bench-split">
        <section data-order={left.map(row => row.id).join(",")} data-table="left">
          <CominsTable columns={columns} data={left} getRowId={getRowId} onChangeData={setLeft} ref={leftRef} rowProps={{ draggable: true }} tableTransfer={leftTransfer} />
        </section>
        <section data-order={right.map(row => row.id).join(",")} data-table="right">
          <CominsTable columns={columns} data={right} getRowId={getRowId} onChangeData={setRight} ref={rightRef} rowProps={{ draggable: true }} tableTransfer={rightTransfer} />
        </section>
        <section data-order={flatten(tree).map(row => row.id).join(",")} data-table="tree">
          <CominsTable columns={columns} data={tree} getRowId={getRowId} onChangeData={setTree} rowProps={{ draggable: true }} tree treeRowDrag={treeDrag} />
        </section>
      </div>
    </main>
  );
}
