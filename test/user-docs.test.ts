import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { getDataTableOptionGuide } from "../example/src/docs/dataTableOptionGuide";
import { playgroundFeatureRouteManifest } from "../example/src/docs/featureRouteManifest";
import { checkDocumentationContract } from "../scripts/check-documentation-contract.mjs";

const englishDataTableOptionGuide = getDataTableOptionGuide("en");

const userDocs = [
  "01-quick-start.md",
  "02-data-and-crud.md",
  "03-core-state.md",
  "04-styling.md",
  "05-pagination.md",
  "06-header.md",
  "07-row.md",
  "08-cell.md",
  "09-clipboard.md",
  "10-selection.md",
  "11-virtualization.md",
  "12-playground.md",
  "13-loading-empty.md",
  "14-export.md",
  "15-infinite-scroll.md",
  "16-lazy-load.md",
  "17-tree-grid.md",
  "18-summary-row.md",
  "19-row-expand.md",
  "20-row-grouping.md",
  "21-column-filtering.md",
  "22-column-pinning.md",
  "23-cross-table-drag.md",
];

const implementedTerms = [
  "CominsTable",
  "data",
  "onChangeData",
  "onChangeSelection",
  "onChangeColumnLayout",
  "onChangeSort",
  "onChangeSortModel",
  "onClickCell",
  "onClickRow",
  "onBeforeRowDrag",
  "onRowDrag",
  "onAfterDragRow",
  "createCominsTableState",
  "addCominsRows",
  "updateCominsRows",
  "deleteCominsRows",
  "queryCominsRows",
  "setCominsPagination",
  "setCominsSortModel",
  "serializeCominsColumnLayout",
  "applyCominsColumnLayout",
  "selectRow",
  "selectCell",
  "selectCellRange",
  "getCominsSelectedCellRange",
  "copyCominsRow",
  "copyCominsCell",
  "copyCominsCellRange",
  "pasteCominsRow",
  "pasteCominsCell",
  "pasteCominsCellRange",
  "fillCominsCellRange",
  "props.copyable",
  "props.pasteable",
  "virtualized",
  "setSelectedRow",
  "setSelectedRows",
  "setMoveTargetRow",
  "rowProps.draggable",
  "loading",
  "emptyComponent",
  "skeletonRowCount",
  "exportCominsRowsToCsv",
  "exportCominsRowsToJson",
  "infiniteScroll",
  "infiniteScrollThreshold",
  "hasMoreRows",
  "loadingMore",
  "onLoadMore",
  "lazyLoad",
  "lazyLoadBatchSize",
  "lazyLoadMode",
  "lazyLoadThreshold",
  "onLazyLoad",
  "CominsTreeNode",
  "CominsSortModel",
  "multiSort",
  "getSortModel",
  "setSortModel",
  "summary",
  "tree",
  "expandedRowIds",
  "onChangeExpandedRowIds",
  "getRowDetailHeight",
  "estimatedRowDetailHeight",
  "renderRowDetail",
  "rowGrouping",
  "CominsRowGroupingConfig",
  "CominsRowGroupRenderParams",
  "CominsRowGroupMoveOptions",
  "moveCominsRowGroup",
  "moveCominsRowToGroup",
  "expandGroups",
  "foldGroups",
  "expandedGroupIds",
  "onChangeExpandedGroupIds",
  "columnFiltering",
  "CominsColumnFilterConfig",
  "CominsColumnFilterKind",
  "CominsColumnFilterModel",
  "CominsColumnFilterOperator",
  "CominsColumnFilterRule",
  "CominsColumnFilteringConfig",
  "CominsColumnPinned",
  "tableTransfer",
  "createCominsTableTransferCoordinator",
  "transferCominsRowBetweenTables",
  "transferCominsGroupBetweenTables",
];

function readWorkspaceFile(path: string) {
  return readFileSync(join(process.cwd(), path), "utf8");
}

type DataTableOptionGuide = ReadonlyArray<{
  items: ReadonlyArray<{ description: string; name: string }>;
  title: string;
}>;

const rowExpandHeightOptionDescriptions = {
  estimatedRowDetailHeight:
    "Estimate for an automatic Detail before matching-width measurement: a valid finite positive value wins; otherwise the resolved rowHeight is used.",
  getRowDetailHeight:
    'Returns a finite positive fixed Detail height. Missing, invalid, and "auto" values use measured automatic height without inline height.',
} as const;

function getRowExpandOptionGuideContractViolations(optionGuide: DataTableOptionGuide) {
  const propsGroups = optionGuide.filter((group) => group.title === "Props");
  const violations: string[] = [];

  if (propsGroups.length !== 1) {
    violations.push(`Props group must appear exactly once; received ${propsGroups.length}.`);
    return violations;
  }

  for (const [name, description] of Object.entries(rowExpandHeightOptionDescriptions)) {
    const options = propsGroups[0]!.items.filter((item) => item.name === name);

    if (options.length !== 1) {
      violations.push(`${name} must appear exactly once in Props; received ${options.length}.`);
    } else if (options[0]!.description !== description) {
      violations.push(`${name} must retain its measured automatic Detail height description.`);
    }
  }

  return violations;
}

function cloneDataTableOptionGuide() {
  return englishDataTableOptionGuide.map((group) => ({
    ...group,
    items: group.items.map((item) => ({ ...item })),
  }));
}

describe("comins-table user documentation contract", () => {
  it("has user docs for every currently implemented core area", () => {
    for (const doc of userDocs) {
      expect(existsSync(join(process.cwd(), "docs/user", doc)), `${doc} should exist`).toBe(true);
    }
  });

  it("documents all implemented public helpers and runtime props", () => {
    const merged = userDocs
      .filter((doc) => existsSync(join(process.cwd(), "docs/user", doc)))
      .map((doc) => readWorkspaceFile(join("docs/user", doc)))
      .join("\n");

    for (const term of implementedTerms) {
      expect(merged, `${term} should be documented`).toContain(term);
    }
  });

  it("matches the canonical feature, evidence, route, and public API inventory", () => {
    expect(checkDocumentationContract(process.cwd()).violations).toEqual([]);
  });

  it("keeps bilingual Vue preview examples complete and distinct from a published or full-parity API", () => {
    for (const [path, unreleased, deferred] of [
      ["docs/user/28-vue-preview.md", "unreleased", "outside this preview"],
      ["docs/ko/28-vue-preview.md", "미출시", "이번 preview 범위가 아닙니다"],
    ]) {
      const guide = readWorkspaceFile(path!);
      expect(guide).toContain(unreleased);
      expect(guide).toContain(deferred);
      expect(guide).toContain("comins-table@0.2.1");
      expect(guide).toContain("minimal-table-preview");
      const examples = [...guide.matchAll(/^```vue\n([\s\S]*?)^```/gm)];
      expect(examples).toHaveLength(1);
      const source = examples[0]![1]!;
      expect(source).toContain('<script setup lang="ts">');
      expect(source).toContain("from 'comins-table/vue'");
      expect(source).toContain("import 'comins-table/styles.css'");
      expect(source).not.toMatch(/from ['"]\.{1,2}\//);
      expect(source).toContain("CominsTableProps<Row>");
      expect(source).toContain("CominsTableRef<Row>");
      expect(source).toContain("const event: MouseEvent");
      for (const slot of ["cell", "header", "loading", "empty"]) {
        expect(source).toContain(`#${slot}=`);
      }
      for (const method of ["copySelection", "clearSort", "getSortModel", "getSortState", "setSortModel", "setSortState",
        "getSelectedRows", "getSelectedCells", "getSelection", "setSelectedRow", "setSelectedRows", "getColumnLayout", "setColumnLayout"]) {
        expect(source).toContain(`.${method}(`);
      }
    }
  });

  it("documents pinned Column Layout persistence consistently", () => {
    for (const path of [
      "docs/user/03-core-state.md",
      "docs/ko/03-core-state.md",
      "docs/user/22-column-pinning.md",
      "docs/ko/22-column-pinning.md",
    ]) {
      expect(readWorkspaceFile(path), path).toContain("`pinned`");
    }
  });

  it("keeps README as an introduction with explicit language guides and the overview GIF", () => {
    const readme = readWorkspaceFile("README.md");
    const introduction = readme.split("![Comins Table")[0];

    expect(introduction).toContain("[한국어 가이드](https://github.com/kim1124/comins-table/blob/main/docs/ko/README.md)");
    expect(introduction).toContain("[English Guide](https://github.com/kim1124/comins-table/blob/main/docs/user/README.md)");
    expect(introduction).toContain("[Comins Brand](https://comins-website.vercel.app/ko/)");
    expect(readme).toContain("npm run dev");
    expect(readme).toContain("docs/user/01-quick-start.md");
    expect(readme).toContain("docs/ko/01-quick-start.md");
    expect(readme).toContain("/docs/getting-started");
    expect(readme).toContain("docs/README.md");
    expect(readme).toContain("docs/user/README.md");
    expect(readme).toContain("docs/ko/README.md");
    expect(readme).toContain("docs/assets/comins-table-overview.gif");
    expect(readme).toContain("CHANGELOG.md");
    expect(readme).toContain("docs/user/26-migration-0.2.0.md");
    expect(readme).toContain("docs/ko/26-migration-0.2.0.md");
    for (const language of ["user", "ko"]) {
      const index = readWorkspaceFile(`docs/${language}/README.md`);
      for (const guide of userDocs) expect(index, `${language}: ${guide}`).toContain(`(${guide})`);
    }
    for (const [guide, asset] of [
      ["09-clipboard.md", "comins-table-clipboard-fill.gif"],
      ["20-row-grouping.md", "comins-table-row-grouping.gif"],
      ["21-column-filtering.md", "comins-table-column-filtering.gif"],
      ["22-column-pinning.md", "comins-table-column-pinning.gif"],
      ["23-cross-table-drag.md", "comins-table-cross-table-drag.gif"],
      ["17-tree-grid.md", "comins-table-tree-row-drag.gif"],
      ["24-auto-row-height.md", "comins-table-auto-row-height.gif"],
      ["25-viewport-datasource.md", "comins-table-viewport-datasource.gif"],
    ]) {
      expect(readWorkspaceFile(`docs/user/${guide}`)).toContain(`../assets/${asset}`);
      expect(readWorkspaceFile(`docs/ko/${guide}`)).toContain(`../assets/${asset}`);
    }
    expect(readme).not.toContain("docs/assets/comins-table-demo.gif");
    expect(readme).not.toContain("does not currently ship a browser example server");
  });

  it("provides category indexes, language counterparts, and every public Playground route", () => {
    const rootIndex = readWorkspaceFile("docs/README.md");
    const englishIndex = readWorkspaceFile("docs/user/README.md");
    const koreanIndex = readWorkspaceFile("docs/ko/README.md");

    expect(rootIndex).toContain("user/README.md");
    expect(rootIndex).toContain("ko/README.md");
    for (const doc of userDocs) {
      const english = readWorkspaceFile(`docs/user/${doc}`);
      const korean = readWorkspaceFile(`docs/ko/${doc}`);

      expect(englishIndex, doc).toContain(`(${doc})`);
      expect(koreanIndex, doc).toContain(`(${doc})`);
      expect(english, doc).toContain(`../ko/${doc}`);
      expect(korean, doc).toContain(`../user/${doc}`);
      expect(english, doc).toContain("../README.md");
      expect(korean, doc).toContain("../README.md");
      expect(english, doc).toContain("http://127.0.0.1:4002/");
      expect(korean, doc).toContain("http://127.0.0.1:4002/");
    }
    for (const { path } of playgroundFeatureRouteManifest) {
      expect(`${englishIndex}\n${koreanIndex}`, path).toContain(path);
    }
    expect(englishIndex).toContain("/api/props");
    expect(koreanIndex).toContain("/api/props");
  });

  it("does not present deferred advanced features as supported user-facing APIs", () => {
    const docsText = userDocs
      .filter((doc) => existsSync(join(process.cwd(), "docs/user", doc)))
      .map((doc) => readWorkspaceFile(join("docs/user", doc)))
      .join("\n");

    expect(docsText).not.toMatch(/external store adapter.*supported/iu);
    expect(docsText).not.toMatch(/visual fill handle.*supported/iu);
  });

  it("keeps residual-risk documentation aligned with the current CSR data-table scope", () => {
    const readme = readWorkspaceFile("README.md");
    const optionGuide = readWorkspaceFile("example/src/docs/dataTableOptionGuide.ts");
    const advancedFeature = readWorkspaceFile("example/src/features/AdvancedFeature.tsx");

    expect(readme).toContain("client-only");
    expect(readWorkspaceFile("docs/user/02-data-and-crud.md")).toContain("controlled CSR data flow");
    expect(readWorkspaceFile("docs/user/09-clipboard.md")).toContain("Automatic numeric/date series and clearing on shrink are not supported.");
    expect(readme).not.toContain("first public release");

    expect(optionGuide).toContain("data + onChangeData");
    expect(optionGuide).toContain("CSR");
    expect(optionGuide).toContain("Visual Fill Handle UI");

    const unavailableList = advancedFeature.match(/const unavailable = \[([\s\S]*?)\];/u)?.[1] ?? "";

    expect(unavailableList).not.toContain("advanced range selection");
    expect(unavailableList).not.toContain("multi-cell clipboard");
    expect(unavailableList).not.toContain("집계");
    expect(unavailableList).not.toContain("트리 데이터");
    expect(unavailableList).not.toContain("Row Grouping");
    expect(unavailableList).not.toContain("시각적 Fill Handle UI");
  });

  it("documents and demonstrates controlled Row Grouping", () => {
    const englishDocs = readWorkspaceFile("docs/user/20-row-grouping.md");
    const koreanDocs = readWorkspaceFile("docs/ko/20-row-grouping.md");
    const playground = readWorkspaceFile("example/src/features/RowGroupingFeature.tsx");

    for (const term of [
      "rowGrouping",
      "groups",
      "getGroupId",
      "getGroupRowProps",
      "getRowGroupId",
      "onChangeGroups",
      "renderGroupContent",
      "groupDraggable",
      "aggregations",
      "expandedGroupIds",
      "onChangeExpandedGroupIds",
      "virtualized",
      "renderRowDetail",
    ]) {
      expect(englishDocs).toContain(term);
      expect(koreanDocs).toContain(term);
      expect(playground).toContain(term);
    }

    expect(englishDocs).toContain("Column Pinning");
    expect(englishDocs).toContain("--comins-table-group-row-background");
    expect(koreanDocs).toContain("--comins-table-group-row-background");
    expect(englishDocs).toContain("Visual Fill Handle UI");
    expect(playground).toContain("100_000");
  });

  it("documents and demonstrates controlled Column Filtering", () => {
    const englishDocs = readWorkspaceFile("docs/user/21-column-filtering.md");
    const koreanDocs = readWorkspaceFile("docs/ko/21-column-filtering.md");
    const playground = readWorkspaceFile("example/src/features/ColumnFilteringFeature.tsx");
    const registry = readWorkspaceFile("example/src/features/featureRegistry.tsx");
    const routes = readWorkspaceFile("example/src/docs/docsRoutes.tsx");
    const optionGuide = readWorkspaceFile("example/src/docs/dataTableOptionGuide.ts");

    for (const term of [
      "columnFiltering",
      "CominsColumnFilterModel",
      "onChangeModel",
      "openColumnId",
      "onChangeOpenColumnId",
      "columns[].filter",
      "caseSensitive",
      "getValue",
      "between",
      "isEmpty",
      "Row Grouping",
      "Row Drag",
    ]) {
      expect(englishDocs).toContain(term);
      expect(koreanDocs).toContain(term);
    }

    expect(playground).toContain('data-testid="column-filtering-viewport"');
    expect(playground).toContain('data-testid="column-filtering-grouped-viewport"');
    expect(playground).toContain("onChangeModel");
    expect(playground).toContain("rowGrouping");
    expect(registry).toContain('id: "column-filtering"');
    expect(routes).toContain('path: "/examples/column-filtering"');
    expect(optionGuide).toContain('name: "columnFiltering"');
  });

  it("documents and demonstrates Column Pinning and Cross-Table Drag", () => {
    const columnDocs = readWorkspaceFile("docs/user/22-column-pinning.md");
    const koreanColumnDocs = readWorkspaceFile("docs/ko/22-column-pinning.md");
    const transferDocs = readWorkspaceFile("docs/user/23-cross-table-drag.md");
    const koreanTransferDocs = readWorkspaceFile("docs/ko/23-cross-table-drag.md");
    const pinningPlayground = readWorkspaceFile("example/src/features/ColumnPinningFeature.tsx");
    const transferPlayground = readWorkspaceFile("example/src/features/CrossTableDragFeature.tsx");
    const registry = readWorkspaceFile("example/src/features/featureRegistry.tsx");
    const routes = readWorkspaceFile("example/src/docs/docsRoutes.tsx");

    for (const document of [columnDocs, koreanColumnDocs]) {
      expect(document).toContain("pinned");
      expect(document).toContain("48");
      expect(document).toContain("getColumnLayout");
      expect(document).toContain("Header Group");
      expect(document).toContain("Summary");
    }

    for (const document of [transferDocs, koreanTransferDocs]) {
      expect(document).toContain("createCominsTableTransferCoordinator");
      expect(document).toContain("tableTransfer");
      expect(document).toContain("canTransfer");
      expect(document).toContain("resolveConflict");
      expect(document).toContain("overwrite");
      expect(document).toContain("empty");
      expect(document).toContain("onTransfer");
      expect(document).toContain("onTransferRejected");
      expect(document).toContain("rejectionFeedback");
      expect(document).toContain("pointer-events: none");
    }

    expect(pinningPlayground).toContain('data-testid="column-pinning-viewport"');
    expect(transferPlayground).toContain('data-testid="cross-table-flat-left"');
    expect(transferPlayground).toContain('data-testid="cross-table-group-right"');
    expect(registry).toContain('id: "column-pinning"');
    expect(registry).toContain('id: "cross-table-drag"');
    expect(routes).toContain('path: "/examples/column-pinning"');
    expect(routes).toContain('path: "/examples/cross-table-drag"');
  });

  it("documents the 100000-row virtualization performance contract", () => {
    const virtualization = readWorkspaceFile("docs/user/11-virtualization.md");

    expect(virtualization).toContain("100000");
    expect(virtualization).toContain("Chrome DevTools Performance Monitor");
    expect(virtualization).toContain("DOM Node");
    expect(virtualization).toContain("JS heap");
    expect(virtualization).toContain('"buffer-size"');
    expect(virtualization).toContain("rowHeight");
    expect(virtualization).toContain("--comins-table-row-height");
  });

  it("documents and demonstrates controlled Infinite Scroll ownership", () => {
    const englishDocs = readWorkspaceFile("docs/user/15-infinite-scroll.md");
    const koreanDocs = readWorkspaceFile("docs/ko/15-infinite-scroll.md");
    const playground = readWorkspaceFile("example/src/features/InfiniteScrollFeature.tsx");

    for (const term of ["infiniteScroll", "hasMoreRows", "loadingMore", "onLoadMore"]) {
      expect(englishDocs).toContain(term);
      expect(koreanDocs).toContain(term);
      expect(playground).toContain(term);
    }

    expect(playground).not.toContain("onLazyLoad=");
  });

  it("documents the controlled Selection and Clipboard React example", () => {
    const docs = [
      readWorkspaceFile("docs/user/09-clipboard.md"),
      readWorkspaceFile("docs/user/10-selection.md"),
      readWorkspaceFile("docs/ko/09-clipboard.md"),
      readWorkspaceFile("docs/ko/10-selection.md"),
    ].join("\n");
    const playground = readWorkspaceFile("example/src/features/SelectionClipboardFeature.tsx");

    for (const term of ["onChangeSelection", "cellSelection", "copyable", "pasteable", "Ctrl", "Shift"]) {
      expect(docs).toContain(term);
      expect(playground).toContain(term);
    }

    expect(docs).toContain("/examples/selection-clipboard");
    expect(playground).toContain("onChangeData={setRows}");
  });

  it("documents the detailed Summary Row and Tree Grid control contracts", () => {
    const summary = readWorkspaceFile("docs/user/18-summary-row.md");
    const tree = readWorkspaceFile("docs/user/17-tree-grid.md");

    expect(summary).toContain("count");
    expect(summary).toContain("sum");
    expect(summary).toContain("avg");
    expect(summary).toContain("colSpan");
    expect(summary).toContain("format");
    expect(summary).toContain("className");
    expect(summary).toContain("style");
    expect(tree).toContain("defaultExpandAll");
    expect(tree).toContain("expand(nodeIds?)");
    expect(tree).toContain("fold(nodeIds?)");
    expect(tree).toContain("cell.components");
    expect(tree).toContain("cell.renderer");
    expect(tree).toContain("10000");
  });

  it("documents and registers controlled Row Expand with matching public examples", () => {
    const englishPath = "docs/user/19-row-expand.md";
    const koreanPath = "docs/ko/19-row-expand.md";
    const englishRowExpand = existsSync(join(process.cwd(), englishPath))
      ? readWorkspaceFile(englishPath)
      : "";
    const koreanRowExpand = existsSync(join(process.cwd(), koreanPath))
      ? readWorkspaceFile(koreanPath)
      : "";
    const playgroundPath = "example/src/features/RowExpandFeature.tsx";
    const playground = existsSync(join(process.cwd(), playgroundPath))
      ? readWorkspaceFile(playgroundPath)
      : "";
    const advanced = readWorkspaceFile("example/src/features/AdvancedFeature.tsx");
    const registry = readWorkspaceFile("example/src/features/featureRegistry.tsx");
    const featureTypes = readWorkspaceFile("example/src/features/types.ts");
    const samples = readWorkspaceFile("example/src/docs/codeSamples.ts");
    const routes = readWorkspaceFile("example/src/docs/docsRoutes.tsx");
    const optionGuide = readWorkspaceFile("example/src/docs/dataTableOptionGuide.ts");

    for (const document of [englishRowExpand, koreanRowExpand]) {
      expect(document).toContain("expandedRowIds");
      expect(document).toContain("onChangeExpandedRowIds");
      expect(document).toContain("getRowDetailHeight");
      expect(document).toContain("estimatedRowDetailHeight");
      expect(document).toContain("renderRowDetail");
      expect(document).toContain("rowHeight");
      expect(document).toContain('"auto"');
      expect(document).toContain("300");
      expect(document).not.toContain("default `300px` fixed");
      expect(document).not.toContain("기본 fixed 높이 `300px`");
      expect(document).toContain("Expand <row-id> details");
      expect(document).toContain("Collapse <row-id> details");
      expect(document).toContain("read-only");
      expect(document).toContain("non-expandable");
      expect(document).toContain("slice(-1)");
    }

    expect(playground).toContain('data-testid="row-expand-example-fixed"');
    expect(playground).toContain('data-testid="row-expand-example-auto"');
    expect(playground).not.toContain('data-testid="row-expand-example-readonly"');
    expect(playground).not.toContain('data-testid="row-expand-example-non-expandable"');
    expect(playground).not.toContain('isRowExpandable={() => false}');
    expect(advanced).not.toContain('"Flat Row Expand"');
    expect(advanced).not.toContain('"master/detail"');
    expect(registry).toContain('id: "row-expand"');
    expect(featureTypes).toContain('| "row-expand"');
    expect(samples).toContain("rowExpandSamples");
    expect(routes).toContain('path: "/examples/row-expand"');
    expect(routes).toContain('featureId: "row-expand"');
    expect(optionGuide).toContain('name: "expandedRowIds"');
    expect(optionGuide).toContain('name: "onChangeExpandedRowIds"');
  });

  it("keeps detailed Row Expand height guidance in the linked feature guide", () => {
    const guide = readWorkspaceFile("docs/user/19-row-expand.md").replace(/\s+/gu, " ");

    expect(guide).toContain("Only a finite positive number is fixed: its Detail keeps that inline height.");
    expect(guide).toContain('Missing values, invalid numeric values, and `"auto"` use automatic measurement, so the rendered Detail has no inline height.');
    expect(guide).toContain("Before an automatic Detail has a matching-width measurement, `estimatedRowDetailHeight` is used when it is a finite positive value; otherwise the current resolved `rowHeight` is the estimate.");
  });

  it("keeps the option guide Row Expand height guidance aligned with measured automatic Details", () => {
    expect(getRowExpandOptionGuideContractViolations(englishDataTableOptionGuide)).toEqual([]);
  });

  it("keeps the Korean Row Expand performance guidance fully translated", () => {
    const koreanDocs = readWorkspaceFile("docs/ko/19-row-expand.md");
    const normalizedKoreanDocs = koreanDocs.replace(/\s+/gu, " ");

    expect(koreanDocs).not.toContain(
      "Data Rows and collapsed Detail owners keep the arithmetic fixed-height path.",
    );
    expect(normalizedKoreanDocs).toContain(
      "같은 고정 높이의 Data Row와 접힌 Detail owner는 산술 경로를 유지한다. Row별 지정 높이, 일반 Row 자동 높이 또는 펼쳐진 Detail은 private height index를 사용한다.",
    );
    expect(normalizedKoreanDocs).toContain("owner 자동 높이는 `getRowHeight`로 지정하며 Detail 높이와 독립적으로 처리한다.");
    expect(normalizedKoreanDocs).not.toContain("경우에만 private height index가 활성화된다");
  });

  it("rejects a duplicate Props group in the exported option guide", () => {
    const optionGuide = cloneDataTableOptionGuide();
    const propsGroup = optionGuide.find((group) => group.title === "Props")!;

    optionGuide.push({ ...propsGroup, items: [...propsGroup.items] });

    expect(getRowExpandOptionGuideContractViolations(optionGuide)).toEqual([
      "Props group must appear exactly once; received 2.",
    ]);
  });

  it("rejects a duplicate Row Expand height option in the exported Props group", () => {
    const optionGuide = cloneDataTableOptionGuide();
    const propsGroup = optionGuide.find((group) => group.title === "Props")!;
    const getRowDetailHeight = propsGroup.items.find((item) => item.name === "getRowDetailHeight")!;

    propsGroup.items.push({ ...getRowDetailHeight });

    expect(getRowExpandOptionGuideContractViolations(optionGuide)).toEqual([
      "getRowDetailHeight must appear exactly once in Props; received 2.",
    ]);
  });

  it("rejects swapped Row Expand height descriptions in the exported Props group", () => {
    const optionGuide = cloneDataTableOptionGuide();
    const propsGroup = optionGuide.find((group) => group.title === "Props")!;
    const getRowDetailHeight = propsGroup.items.find((item) => item.name === "getRowDetailHeight")!;
    const estimatedRowDetailHeight = propsGroup.items.find((item) => item.name === "estimatedRowDetailHeight")!;

    [getRowDetailHeight.description, estimatedRowDetailHeight.description] = [
      estimatedRowDetailHeight.description,
      getRowDetailHeight.description,
    ];

    expect(getRowExpandOptionGuideContractViolations(optionGuide)).toEqual([
      "estimatedRowDetailHeight must retain its measured automatic Detail height description.",
      "getRowDetailHeight must retain its measured automatic Detail height description.",
    ]);
  });

  it("keeps the English Row Expand Playground route aligned with measured automatic Details", () => {
    const routes = readWorkspaceFile("example/src/docs/docsRoutes.tsx");
    const englishRowExpandRoute =
      routes.match(
        /featurePage\(\{\n    body: paragraphs\(\[\n      "The application owns expandedRowIds[\s\S]*?featureId: "row-expand",[\s\S]*?\n  \}\),/u,
      )?.[0] ?? "";

    expect(englishRowExpandRoute).not.toMatch(/\b300px\b/u);
    expect(englishRowExpandRoute).toContain(
      'Only a finite positive height is fixed and retains inline height. Missing, invalid, and "auto" Details use measured automatic height without an inline height. Before matching-width measurement, a valid estimatedRowDetailHeight wins; otherwise the resolved `rowHeight` is the estimate.',
    );
  });

  it("keeps the Korean Row Expand Playground route aligned with measured automatic Details", () => {
    const routes = readWorkspaceFile("example/src/docs/docsRoutes.tsx");
    const koreanRowExpandRoute =
      routes.match(/"\/examples\/row-expand": \{[\s\S]*?\n  \},\n  "\/examples\/selection-clipboard":/u)?.[0] ?? "";

    expect(koreanRowExpandRoute).not.toMatch(/\b300px\b/u);
    expect(koreanRowExpandRoute).toContain(
      "유한한 양수 높이만 fixed이며 inline height를 유지합니다. 값이 없거나 invalid 또는 `auto`인 Detail은 inline height 없이 자동 측정합니다. matching-width 측정 전에는 유효한 finite positive `estimatedRowDetailHeight`를 우선 사용하고, 그 외에는 resolved `rowHeight`를 estimate로 사용합니다.",
    );
  });

  it("documents column drag activation and Virtual List row selection", () => {
    const header = readWorkspaceFile("docs/user/06-header.md");
    const cell = readWorkspaceFile("docs/user/08-cell.md");

    expect(header).toContain("6-pixel");
    expect(header).toContain("source placeholder");
    expect(header).toContain("non-mouse");
    expect(cell).toContain("Ctrl");
    expect(cell).toContain("Shift");
    expect(cell).toContain("More");
    expect(cell).toContain("onClickCell");
    expect(cell).toContain("onClickRow");
  });

  it("documents and demonstrates the opt-in multi-column sort contract", () => {
    const englishHeader = readWorkspaceFile("docs/user/06-header.md");
    const koreanHeader = readWorkspaceFile("docs/ko/06-header.md");
    const playground = readWorkspaceFile("example/src/features/HeaderFeature.tsx");
    const optionGuide = readWorkspaceFile("example/src/docs/dataTableOptionGuide.ts");
    for (const document of [englishHeader, koreanHeader]) {
      expect(document).toContain("multiSort");
      expect(document).toContain("onChangeSortModel");
      expect(document).toContain("getSortModel");
      expect(document).toContain("setSortModel");
    }

    expect(playground).toContain('data-testid="header-example-multi-sort"');
    expect(playground).toContain("multiSort");
    expect(playground).toContain("onChangeSortModel={setSortModel}");
    expect(playground).toContain("Shift+Enter/Space");
    expect(optionGuide).toContain("ordered multi-column sort model");
  });

  it("documents the decorative Radix Header icons without implying a public icon API", () => {
    const englishHeader = readWorkspaceFile("docs/user/06-header.md");
    const koreanHeader = readWorkspaceFile("docs/ko/06-header.md");

    for (const document of [englishHeader, koreanHeader]) {
      expect(document).toContain("Radix SVG");
      expect(document).toContain('aria-hidden="true"');
      expect(document).toContain("aria-sort");
      expect(document).not.toContain("module-owned CSS");
      expect(document).not.toContain("Comins가 소유한 CSS");
    }

    expect(englishHeader).toContain("showColumnMoveHandle");
    expect(englishHeader).toContain("lockPosition");
    expect(englishHeader).toContain("88px");
    expect(koreanHeader).toContain("showColumnMoveHandle");
    expect(koreanHeader).toContain("lockPosition");
    expect(koreanHeader).toContain("88px");
  });

  it("links shipped Column Filter Header guidance to its controlled API", () => {
    const englishHeader = readWorkspaceFile("docs/user/06-header.md");
    const koreanHeader = readWorkspaceFile("docs/ko/06-header.md");

    expect(englishHeader).toContain("## Column Filter");
    expect(englishHeader).toContain("right edge");
    expect(englishHeader).toContain("columnFiltering");
    expect(englishHeader).toContain("docs/user/21-column-filtering.md");
    expect(koreanHeader).toContain("## Column Filter");
    expect(koreanHeader).toContain("우측");
    expect(koreanHeader).toContain("columnFiltering");
  });

  it("links Flat Table Ref methods to the live visible-index example", () => {
    const documents = [
      readWorkspaceFile("docs/user/06-header.md"),
      readWorkspaceFile("docs/user/07-row.md"),
      readWorkspaceFile("docs/user/10-selection.md"),
      readWorkspaceFile("docs/ko/06-header.md"),
      readWorkspaceFile("docs/ko/07-row.md"),
      readWorkspaceFile("docs/ko/10-selection.md"),
    ];

    for (const document of documents) {
      expect(document).toContain("/api/ref");
    }

    const playground = readWorkspaceFile("example/src/features/RefApiFeature.tsx");
    for (const term of [
      "setSelectedRows",
      "setSortModel",
      "clearSort",
      "getColumnLayout",
      "setColumnLayout",
      "setMoveTargetRow",
      "onChangeData",
    ]) {
      expect(playground).toContain(term);
    }
  });

  it("keeps English and Korean Virtual List Search guidance single-selection-only", () => {
    const englishCell = readWorkspaceFile("docs/user/08-cell.md");
    const koreanCell = readWorkspaceFile("docs/ko/08-cell.md");

    expect(englishCell).toContain("Search remains single-selection-only and is available only while exactly one Row is selected.");
    expect(koreanCell).toContain("`searchable: true`인 경우 정확히 하나의 Row가 선택되었을 때만 검색 input을 표시");
    expect(koreanCell).not.toContain("Row/Cell selection 상태에 의존하지 않는다");
  });

  it("documents the Playground locale persistence and route-neutral toggle contract", () => {
    const playgroundDocs = [
      readWorkspaceFile("docs/user/12-playground.md"),
      readWorkspaceFile("docs/ko/12-playground.md"),
    ];

    for (const document of playgroundDocs) {
      expect(document).toContain('"ko"');
      expect(document).toContain('"en"');
      expect(document).toContain("comins-table-playground-locale");
      expect(document).toContain("localStorage");
      expect(document).toContain("<html lang>");
      expect(document).not.toMatch(/`\/(?:ko|en)\//u);
    }
  });

  it("keeps Korean and English guidance aligned with the current Playground interaction contract", () => {
    const englishHeader = readWorkspaceFile("docs/user/06-header.md");
    const koreanHeader = readWorkspaceFile("docs/ko/06-header.md");
    const englishRow = readWorkspaceFile("docs/user/07-row.md");
    const koreanRow = readWorkspaceFile("docs/ko/07-row.md");
    const englishCell = readWorkspaceFile("docs/user/08-cell.md");
    const koreanCell = readWorkspaceFile("docs/ko/08-cell.md");
    const englishPlayground = readWorkspaceFile("docs/user/12-playground.md");
    const koreanPlayground = readWorkspaceFile("docs/ko/12-playground.md");
    const englishTree = readWorkspaceFile("docs/user/17-tree-grid.md");
    const koreanTree = readWorkspaceFile("docs/ko/17-tree-grid.md");

    expect(englishHeader).toContain("darker dashed source placeholder");
    expect(englishHeader).toContain("blue two-pixel border");
    expect(englishHeader).toContain("corresponding red treatment");
    expect(koreanHeader).toContain("더 어두운 점선 source placeholder");
    expect(koreanHeader).toContain("파란색 2px 테두리");
    expect(koreanHeader).toContain("같은 형태의 붉은색 표시");
    expect(koreanHeader).not.toContain("단일 toggle control");

    for (const row of [englishRow, koreanRow]) {
      expect(row).toContain("0/1/N");
      expect(row).toContain("View");
      expect(row).toContain("Create");
      expect(row).toContain("Update");
      expect(row).toContain("Delete");
    }

    expect(englishCell).toContain("Row selection background remains visible");
    expect(koreanCell).toContain("Row selection 배경을 유지");

    for (const playground of [englishPlayground, koreanPlayground]) {
      expect(playground).toContain("30 Row");
      expect(playground).toContain("480px");
      expect(playground).toContain("0 Row");
    }
    expect(koreanPlayground).not.toContain("선택 행 삭제, 필터링");
    expect(englishTree).not.toContain("A future Row Expand feature");
    expect(koreanTree).not.toContain("향후 Row Expand는");
  });
});
