// Experimental consumer fixture, not a published Comins Vue Table adapter.
import { computed, createApp, defineComponent, h, onUnmounted, shallowRef } from "vue";
import {
  createCominsTableState, getCominsSortedRowIndexes, setCominsSortModel,
  selectRow, pasteCominsText, fillCominsCellRange, replaceCominsRows,
  importCominsRowsFromCsv, exportCominsRowsToCsv,
  createCominsTreeExportOptions, createCominsGroupedExportOptions,
  type CominsTableState,
} from "comins-table/core";
import "comins-table/styles.css";

type Row = { id: string; score: number };
const original: Row[] = [{ id: "a", score: 20 }, { id: "b", score: 10 }];
const columns = [{ field: "score", label: "Score", sort: true, cell: {
  pasteable: true,
  parseClipboard: ({ text }: { text: string }) => {
    const score = Number(text);
    if (!Number.isFinite(score)) throw new Error("Invalid score");
    return score;
  },
} }];

const Probe = defineComponent({
  setup() {
    const state = shallowRef<CominsTableState<Row>>(createCominsTableState({
      rows: original, columns, getRowId: row => row.id,
    }));
    const output = shallowRef("");
    const error = shallowRef("");
    const rows = computed(() => getCominsSortedRowIndexes(state.value).map(index => state.value.rows[index]!));
    const target = { rowId: "a", columnId: "score" };
    const actions = {
      "Sort ascending": () => { state.value = setCominsSortModel(state.value, [{ columnId: "score", direction: "asc" }]); },
      "Select a": () => { state.value = selectRow(state.value, "a"); },
      "Edit a": () => { state.value = pasteCominsText(state.value, target, "30"); },
      "Reject invalid edit": () => {
        try { state.value = pasteCominsText(state.value, target, "40\ninvalid"); }
        catch { error.value = "Invalid score"; }
      },
      "Fill scores": () => { state.value = fillCominsCellRange(state.value, {
        source: target, target: { anchor: target, focus: { rowId: "b", columnId: "score" } },
      }); },
      "Replace from CSV": () => {
        const imported = importCominsRowsFromCsv<Row>({ text: "id,score\nc,7", mapRow: ({ cells }) => ({ id: cells[0]!, score: Number(cells[1]) }) });
        state.value = replaceCominsRows(state.value, imported);
      },
      "Export rows": () => { output.value = exportCominsRowsToCsv({ rows: state.value.rows, columns: [{ id: "score", value: row => row.score }] }); },
      "Export collapsed tree": () => { output.value = exportCominsRowsToCsv(createCominsTreeExportOptions({
        columns: [{ id: "score", value: (row: Row) => row.score }], getRowId: row => row.id,
        nodes: [{ item: original[0]!, expand: false, children: [{ item: original[1]! }] }],
      })); },
      "Export groups": () => { output.value = exportCominsRowsToCsv(createCominsGroupedExportOptions({
        columns: [{ id: "score", value: (row: Row) => row.score }], rows: original,
        groups: [{ id: "second" }, { id: "first" }], getGroupId: group => group.id,
        getRowGroupId: row => row.id === "a" ? "first" : "second", getRowId: row => row.id,
      })); },
    };
    onUnmounted(() => { document.body.dataset.probeDisposed = "true"; });
    return () => h("section", [
      h("h1", "Vue and Comins Core probe"),
      ...Object.entries(actions).map(([label, action]) => h("button", { onClick: action }, label)),
      h("table", [h("tbody", rows.value.map(row => h("tr", { "data-row-id": row.id }, [h("td", row.id), h("td", String(row.score))])))]),
      h("output", { id: "selection" }, state.value.selection.rowIds.join(",")),
      h("pre", { id: "export" }, output.value),
      h("pre", { id: "original" }, JSON.stringify(original)),
      h("p", { role: "alert" }, error.value),
    ]);
  },
});

const app = createApp(Probe);
app.mount("#app");
document.getElementById("unmount")!.addEventListener("click", () => app.unmount(), { once: true });
