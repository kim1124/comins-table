import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../styles.css";
import "./bench.css";
import { CellEditPage } from "./cell-edit";
import { ClipboardPage } from "./clipboard";
import { ColumnGroupsPage } from "./column-groups";
import { DragPage } from "./drag";
import { HydrationPage } from "./hydration";
import { LazyLoadPage } from "./lazy-load";
import { CellComponentsPage, ContextMenuPage, RenderersPage, SelectionPage, TooltipPage, VirtualListPage } from "./cells";
import { ExportPage, XlsxPage } from "./files";
import { ColumnSchemaPage, HeaderComponentsPage, PinningPage, ResizeMovePage, SortPage } from "./header";
import { CrudPage, LoadingPage, PersistentPage, RefApiPage, RowDragPage, SharedTransferPage, ThemePage } from "./lifecycle";
import { AutoHeightPage, ConditionFilterPage, GroupingPage, GroupingVirtualPage, PaginationPage, RowExpandPage, SummaryPage, TreePage, ValueFilterPage, ViewportAutoPage } from "./projection";
import { installProbe } from "./probe";
import { settleHeld } from "./server";
import { ViewportPage } from "./viewport";
import { VirtualizationPage } from "./virtualization";

// 기능은 빌드 상수다. 선택하지 않은 페이지는 번들에서 빠진다.
const Page = __BENCH_FEATURE__ === "virtualization" ? VirtualizationPage
  : __BENCH_FEATURE__ === "viewport" ? ViewportPage
  : __BENCH_FEATURE__ === "lazy-load" ? LazyLoadPage
  : __BENCH_FEATURE__ === "cell-edit" ? CellEditPage
  : __BENCH_FEATURE__ === "clipboard" ? ClipboardPage
  : __BENCH_FEATURE__ === "drag" ? DragPage
  : __BENCH_FEATURE__ === "sort" ? SortPage
  : __BENCH_FEATURE__ === "column-resize-move" ? ResizeMovePage
  : __BENCH_FEATURE__ === "column-pinning" ? PinningPage
  : __BENCH_FEATURE__ === "header-components" ? HeaderComponentsPage
  : __BENCH_FEATURE__ === "column-schema" ? ColumnSchemaPage
  : __BENCH_FEATURE__ === "cell-components" ? CellComponentsPage
  : __BENCH_FEATURE__ === "virtual-list" ? VirtualListPage
  : __BENCH_FEATURE__ === "cell-renderers" ? RenderersPage
  : __BENCH_FEATURE__ === "cell-tooltip" ? TooltipPage
  : __BENCH_FEATURE__ === "context-menu" ? ContextMenuPage
  : __BENCH_FEATURE__ === "selection" ? SelectionPage
  : __BENCH_FEATURE__ === "condition-filter" ? ConditionFilterPage
  : __BENCH_FEATURE__ === "value-filter" ? ValueFilterPage
  : __BENCH_FEATURE__ === "row-grouping" ? GroupingPage
  : __BENCH_FEATURE__ === "grouping-virtual" ? GroupingVirtualPage
  : __BENCH_FEATURE__ === "row-expand" ? RowExpandPage
  : __BENCH_FEATURE__ === "tree-grid" ? TreePage
  : __BENCH_FEATURE__ === "auto-row-height" ? AutoHeightPage
  : __BENCH_FEATURE__ === "viewport-auto" ? ViewportAutoPage
  : __BENCH_FEATURE__ === "pagination" ? PaginationPage
  : __BENCH_FEATURE__ === "summary" ? SummaryPage
  : __BENCH_FEATURE__ === "loading-empty" ? LoadingPage
  : __BENCH_FEATURE__ === "crud" ? CrudPage
  : __BENCH_FEATURE__ === "ref-api" ? RefApiPage
  : __BENCH_FEATURE__ === "theme-size" ? ThemePage
  : __BENCH_FEATURE__ === "row-drag-scroll" ? RowDragPage
  : __BENCH_FEATURE__ === "shared-transfer" ? SharedTransferPage
  : __BENCH_FEATURE__ === "ssr-hydration" ? HydrationPage
  : __BENCH_FEATURE__ === "persistent" ? PersistentPage
  : __BENCH_FEATURE__ === "export-core" ? ExportPage
  : __BENCH_FEATURE__ === "xlsx" ? XlsxPage
  : ColumnGroupsPage;

// 한 문서 안에서 history로만 이동한다. 전체 새로고침은 없다.
function App() {
  const [path, setPath] = useState(location.pathname);
  const [tick, setTick] = useState(0);
  const go = (next: string) => { history.replaceState(null, "", next); setPath(next); };
  useEffect(() => {
    // 편집 중이거나 마우스를 누른 채로 이탈하기 위한 키. 버튼 클릭은 blur와 pointerup을 먼저 일으킨다.
    const key = (event: KeyboardEvent) => { if (event.key === "F9") go("/empty"); };
    window.addEventListener("keydown", key, true);
    return () => window.removeEventListener("keydown", key, true);
  }, []);
  return (
    <>
      <nav>
        <button data-nav="empty" onClick={() => go("/empty")} type="button">empty</button>
        <button data-nav="feature" onClick={() => go("/feature")} type="button">feature</button>
        {/* React는 직전 트리를 alternate로 한 세대 보관하므로, 빈 화면에서 한 번 더 commit한다. */}
        <button data-nav="tick" data-tick={tick} onClick={() => setTick(value => (value + 1) % 10)} type="button">tick</button>
        {/* react-dom은 마지막으로 포커스된 텍스트 입력을 모듈 변수로 잡는다. 다른 입력에 포커스해 놓게 한다. */}
        <input aria-label="focus reset" data-nav="focus" />
        <button data-nav="settle" onClick={() => settleHeld()} type="button">settle</button>
      </nav>
      {path === "/feature" ? <Page /> : <main data-page="empty">No table</main>}
    </>
  );
}

installProbe();
createRoot(document.getElementById("root")!).render(<App />);
