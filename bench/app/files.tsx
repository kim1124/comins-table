import { useMemo, useState } from "react";
import { CominsTable, type CominsTableColumn } from "../../src";
import * as core from "../../src/core";
import { exportCominsRowsToXlsx, importCominsRowsFromXlsx, inspectCominsXlsx } from "../../src/xlsx";
import { getRowId, makeRows, Page, useRows, type Row } from "./common";
import { track } from "./probe";

const view: CominsTableColumn<Row>[] = ["name", "age", "role"].map(field => ({ field, label: field, width: 180 }));
const columns = [{ id: "id", label: "id", value: (row: Row) => row.id }, { id: "name", label: "name", value: (row: Row) => row.name }, { id: "age", label: "age", value: (row: Row) => row.age }];
const read = (cells: readonly unknown[]): Row => ({ ...makeRows(1)[0]!, id: String(cells[0]), name: String(cells[1]), age: Number(cells[2]) });

/** CSV·JSON 왕복, 트리·그룹 내보내기, 프레임워크 중립 core 상태 전이. */
export function ExportPage() {
  const own = useRows(1000);
  const [log, setLog] = useState("");
  return (
    <Page own={own} state={{ log }} acts={{
      csv: () => { const text = core.exportCominsRowsToCsv({ columns, rows: own.rows }); const next = core.importCominsRowsFromCsv<Row>({ text, mapRow: ({ cells }) => read(cells) }); own.setRows(next); setLog(`csv:${next.length}`); },
      structured: () => {
        const tree = core.createCominsTreeExportOptions({ columns, nodes: [{ item: own.rows[0]!, children: own.rows.slice(1, 100).map(item => ({ item })) }], getRowId });
        const grouped = core.createCominsGroupedExportOptions({ columns, rows: own.rows, groups: [{ id: "east" }, { id: "west" }], getGroupId: group => group.id, getRowGroupId: row => row.region, getRowId });
        setLog(`structured:${core.exportCominsRowsToCsv(tree).length > 0 && core.exportCominsRowsToJson(grouped).length > 0}`);
      },
      core: () => {
        let state = core.createCominsTableState<Row>({ columns: [{ field: "name", label: "name", sort: true }, { field: "age", label: "age", sort: true }], rows: own.rows, getRowId });
        state = core.addCominsRows(state, makeRows(5, "core"));
        state = core.updateCominsRows(state, [{ id: "core0", patch: { name: "x" } }]);
        state = core.deleteCominsRows(state, ["core1"]);
        state = core.setCominsPagination(core.setCominsSortModel(state, [{ columnId: "age", direction: "desc" }]), { pageIndex: 0, pageSize: 50 });
        state = core.applyCominsColumnLayout(state, core.serializeCominsColumnLayout(state));
        track("state", state);
        setLog(`core:${core.queryCominsRows(state).length}`);
      },
    }}>
      <CominsTable columns={view} data={own.rows} getRowId={getRowId} ref={own.ref} style={{ height: 480 }} virtualized />
    </Page>
  );
}

export function XlsxPage() {
  const own = useRows(1000);
  const [log, setLog] = useState("");
  const shown = useMemo(() => view, []);
  const roundTrip = async () => {
    const bytes = await exportCominsRowsToXlsx<Row>({ rows: own.rows, columns, styles: { header: { backgroundColor: "#1D4ED8", textColor: "#FFFFFF" } } });
    track("bytes", bytes, bytes.buffer);
    const book = await inspectCominsXlsx({ bytes });
    const next = await importCominsRowsFromXlsx<Row>({ bytes, sheetName: book.sheets[0]!.name, mapRow: ({ cells }) => read(cells) });
    own.setRows(next);
    setLog(`xlsx:${next.length}`);
  };
  const broken = async () => { try { await inspectCominsXlsx({ bytes: new Uint8Array([1, 2, 3]) }); } catch (error) { setLog(`error:${(error as { code: string }).code}`); } };
  return (
    <Page own={own} state={{ log }} acts={{ trip: () => void roundTrip(), broken: () => void broken(), start: () => void exportCominsRowsToXlsx<Row>({ rows: own.rows, columns }) }}>
      <CominsTable columns={shown} data={own.rows} getRowId={getRowId} ref={own.ref} style={{ height: 480 }} virtualized />
    </Page>
  );
}
