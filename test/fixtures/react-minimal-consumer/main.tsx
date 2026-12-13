import { useState } from "react";
import { createRoot } from "react-dom/client";
import { CominsTable, type CominsTableColumn, type CominsTreeNode } from "comins-minimal-source";
import "comins-minimal-styles";

type Row = { id: string; name: string; age: number };
const query = new URLSearchParams(location.search);
const automatic = query.has("automatic");
const virtualized = query.has("virtualized");
const tree = query.has("tree");
const tallCell = query.has("tall-cell");
const horizontal = query.has("horizontal");
const columns: CominsTableColumn<Row>[] = [
  { field: "name", label: "Name", width: horizontal ? 240 : undefined, cell: automatic
    ? { renderer: () => <div style={{ height: 72 }}>Expanded content</div> }
    : tallCell ? { renderer: () => <button style={{ height: 42 }} type="button">Cell action</button> } : undefined },
  { field: "age", label: "Age", width: horizontal ? 240 : undefined, sort: true },
];
const initialTree: CominsTreeNode<Row>[] = Array.from({ length: 4 }, (_, index) => ({
  item: { id: `parent-${index}`, name: `Parent ${index}`, age: index + 20 },
  expand: false,
  children: [{ item: { id: `child-${index}`, name: `Child ${index}`, age: index + 10 } }],
}));
const getRowId = (row: Row) => row.id;

function TreeConsumer() {
  const [nodes, setNodes] = useState(initialTree);
  return <CominsTable tree columns={columns} data={nodes} getRowId={getRowId} onChangeData={setNodes}
    rowHeight={32} virtualized={virtualized}
    style={virtualized || query.has("fixed") ? { height: 280, width: horizontal ? 240 : undefined, boxSizing: "border-box" } : undefined} />;
}

function Consumer() {
  const [rows, setRows] = useState(() => Array.from({ length: tallCell ? 4 : query.has("short") ? 3 : 30 }, (_, i) => ({ id: `row-${i}`, name: `Row ${i}`, age: i + 20 })));
  return <CominsTable columns={columns} data={rows} getRowId={row => row.id} onChangeData={setRows}
    rowHeight={tallCell ? 32 : 36} virtualized={virtualized} style={virtualized || query.has("fixed") ? { height: 300 } : undefined}
    getRowHeight={automatic ? () => "auto" : undefined} />;
}
const TableConsumer = tree ? TreeConsumer : Consumer;
const root = createRoot(document.getElementById("root")!);
Object.assign(window, { minimalTable: { mount: () => root.render(<TableConsumer />), unmount: () => root.render(null) } });
root.render(<TableConsumer />);
