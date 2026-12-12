// P0 밖의 전체 기능 시나리오. 가능한 것은 메뉴·드래그·팝업이 열린 채로 이탈한다(leaveByKey).
const id = value => `[data-testid="${value}"]`;
const row = index => `tr[data-comins-row-data-index="${index}"]`;
const cell = (index, column) => `${row(index)} td[data-comins-cell-column-id="${column}"]`;
const body = ".comins-table__body-viewport";
const SHIFT = 8, META = 4;
const enterKey = key => key("Enter", "Enter", 13, "\r");
const escape = key => key("Escape", "Escape", 27);

export const extraScenarios = {
  async sort({ enter, until, click, act, leave }) {
    await enter(); await until(row(29));
    await click(id("header-name")); await until('[data-sort="name:asc"]');
    await click(id("header-name")); await until('[data-sort="name:desc"]');
    await click(id("header-age"), { modifiers: SHIFT }); await until('[data-sort="name:desc,age:asc"]');
    await act("clear"); await until('[data-sort=""]');
    await act("one"); await until('[data-sort="age:desc"]');
    await act("model"); await until('[data-sort="role:desc,age:asc"]');
    await leave();
  },
  // 열 너비, 열 이동, 그룹 너비를 확정한 뒤 세 종류를 번갈아 드래그 도중 이탈한다.
  async "column-resize-move"({ enter, until, press, dragBy, dragTo, drop, leaveByKey, settled }, index) {
    await enter(); await until(row(29));
    await press(id("resize-name")); await dragBy(60, 0); await drop(); await until('[data-width]:not([data-width=""])');
    await press(id("column-move-handle-name")); await dragTo(id("header-age")); await until(id("column-move-ghost")); await drop();
    await until('[data-order^="age,name"]');
    await press(id("resize-group-status")); await dragBy(60, 0); await drop(); await until('[data-group]:not([data-group=""])');
    if (index % 3 === 0) { await press(id("resize-age")); await dragBy(40, 0); }
    if (index % 3 === 1) { await press(id("column-move-handle-name")); await dragTo(id("header-age")); await until(id("column-move-ghost")); }
    if (index % 3 === 2) { await press(id("column-group-move-handle-profile")); await dragTo(id("header-group-status")); await until(id("column-move-ghost")); }
    await leaveByKey(); await drop(); await settled();
  },
  async "column-pinning"({ enter, until, act, wheel, leave }) {
    await enter(); await until(row(5));
    await act("left"); await until('[data-pinned="left"]');
    await wheel(body, 0, 400); await wheel(body, 2000); await until(row(60));
    await act("swap"); await until('[data-pinned="right"]');
    await act("hide"); await until('[data-hidden="true"]'); await act("show"); await until('[data-hidden="false"]');
    await leave();
  },
  async "header-components"({ enter, until, click, type, key, leaveByKey, settled }) {
    const menu = ".comins-table__component-menu-trigger";
    await enter(); await until(row(29));
    await click(menu); await click('[role="menu"] button:not([disabled])'); await until('[data-log="select:pick"]');
    await click(".h-button"); await until('[data-log="button"]');
    await click("input.h-check, .h-check input"); await until('[data-checked="true"]');
    await click(".h-toggle"); await until('[data-toggle="true"]');
    await click("input.h-input, .h-input input"); await type("z"); await enterKey(key); await until('[data-text]:not([data-text="t"])');
    await click(menu); await until('[role="menu"]');
    await leaveByKey(); await until('[role="menu"]', false); await settled();
  },
  async "column-schema"({ enter, until, act, leave }) {
    await enter(); await until(row(29));
    // 12개씩 14번 교체하면 이력 상한 128개를 넘는다.
    for (let generation = 1; generation <= 14; generation += 1) { await act("next"); await until(id(`header-extra-${generation}-11`)); }
    await until(id("header-extra-13-11"), false);
    await leave();
  },
  async "cell-components"({ enter, until, click, leave }) {
    await enter(); await until(row(29));
    await click(cell(0, "progress"));
    await click(`${cell(0, "button")} button`); await until('[data-log="button:r0"]');
    await click(`${cell(0, "check")} input`); await until('[data-active="false"]');
    await click(`${cell(0, "toggle")} button`); await until('[data-active="true"]');
    await click(`${cell(0, "radio")} input[value="viewer"], ${cell(0, "radio")} [role="radio"]:last-of-type`); await until('[data-role="viewer"]');
    await click(cell(1, "progress"));
    await leave();
  },
  async "virtual-list"({ enter, until, click, wheel, type, leaveByKey, settled }) {
    const list = '[data-comins-virtual-list-expanded="true"] .comins-table__component-virtual-list-items';
    await enter(); await until(row(1));
    await click(`${cell(0, "more")} .comins-table__component-virtual-list-more`); await until(list);
    // 스크롤 뒤에는 항목 위치가 실행마다 달라지므로 맨 위에서 항목을 고른 다음 스크롤한다.
    await click(`${cell(0, "more")} [data-comins-virtual-list-item]:nth-of-type(3)`); await until('[data-log="item-2"]');
    await wheel(`${cell(0, "more")} ${list}`, 2800); await until(`${cell(0, "more")} .comins-table__component-virtual-list-spacer:first-child`);
    await click(`${cell(0, "search")} .comins-table__component-virtual-list-search`); await type("item");
    await leaveByKey(); await settled();
  },
  async "cell-renderers"({ enter, until, click, act, leave }) {
    await enter(); await until(row(29));
    await click('[data-render="n0"]'); await until('[data-render="n0"][data-count="1"]');
    await act("version"); await until('[data-version="1"]');
    await click(cell(1, "age")); await until(`${cell(1, "age")}.on`);
    await leave();
  },
  // hover, 다른 셀로 이동, 포커스, 열린 채 이탈.
  async "cell-tooltip"({ enter, until, hover, click, key, leaveByKey, settled }) {
    await enter(); await until(row(29));
    await hover(cell(0, "name")); await until('[role="tooltip"] [data-tip="n0"]');
    await hover(cell(1, "role")); await until('[role="tooltip"]'); await until('[data-tip="n0"]', false);
    await escape(key); await until('[role="tooltip"]', false);
    await click(cell(2, "name")); await until('[role="tooltip"] [data-tip="n2"]');
    await leaveByKey(); await until('[role="tooltip"]', false); await settled();
  },
  async "context-menu"({ enter, until, click, key, leaveByKey, settled }) {
    await enter(); await until(row(29));
    await click(cell(0, "name")); await until('[data-log="click:r0"]');
    await key("ArrowDown", "ArrowDown", 40); await until('[data-log="key:ArrowDown"]');
    await click(cell(1, "age"), { clicks: 2 }); await until('[data-log="double:r1"]');
    await click(cell(2, "name"), { button: "right" }); await until('[data-menu="r2"]');
    await click("[data-menu-close]"); await until("[data-popup]", false);
    await click(cell(3, "role"), { button: "right" }); await until("[data-popup]");
    await leaveByKey(); await settled();
  },
  async selection({ enter, until, click, press, dragTo, drop, act, leaveByKey, settled }) {
    await enter(); await until(row(11));
    await click(cell(0, "name")); await until('[data-rows="1"]');
    await click(cell(3, "name"), { modifiers: SHIFT }); await until('[data-rows="4"]');
    await click(cell(6, "age"), { modifiers: META }); await until('[data-rows="5"]');
    await act("read"); await until('[data-read^="5/"]');
    await act("one"); await until('[data-rows="1"]');
    await act("set"); await until('[data-rows="5"]');
    await press(cell(1, "name")); await dragTo(cell(5, "role")); await until(`${cell(5, "role")}[data-range-selected="true"]`);
    await leaveByKey(); await drop(); await settled();
  },
  async "condition-filter"({ enter, until, click, type, key, leaveByKey, settled }) {
    const open = async column => { await click(id(`column-filter-trigger-${column}`)); await until(id(`column-filter-popover-${column}`)); };
    await enter(); await until(row(5));
    await open("name"); await click(id("column-filter-value-name")); await type("n"); await until('[data-rules="1"]');
    await open("age"); await click(id("column-filter-value-age")); await key("3", "Digit3", 51, "3"); await key("0", "Digit0", 48, "0"); await until('[data-rules="2"]');
    await click(id("column-filter-clear-age")); await until('[data-rules="1"]');
    await escape(key); await until(id("column-filter-popover-age"), false);
    await open("joined"); await open("active"); await until(id("column-filter-popover-joined"), false);
    await leaveByKey(); await until(id("column-filter-popover-active"), false); await settled();
  },
  async "value-filter"({ enter, until, click, type, leaveByKey, settled }) {
    await enter(); await until(row(5));
    await click(id("column-filter-trigger-name")); await until(".comins-column-filter__options label");
    await click(".comins-column-filter__options label:nth-of-type(2) input"); await until('[data-rules="1"]');
    await click('[aria-label="Filter option pages"] button:last-of-type');
    await click(".comins-column-filter__search"); await type("n"); await until(".comins-column-filter__options label");
    await click('[aria-label="Clear filter"]'); await until('[data-rules="0"]');
    await click('[aria-label="Close filter"]'); await until(".comins-column-filter__options", false);
    await click("[data-custom-trigger]"); await until('[data-custom-panel] [data-option="admin"]');
    await click("[data-custom-panel] label input"); await until('[data-rules="1"]');
    await leaveByKey(); await until("[data-custom-panel]", false); await settled();
  },
  async "row-grouping"({ enter, until, click, act, press, dragTo, drop, leaveByKey, settled }, index) {
    await enter(); await until(id("group-row-west"));
    await click(id("group-toggle-east")); await until('[data-expanded="1"]');
    await act("expand"); await until('[data-expanded="3"]');
    await press(id("row-drag-handle-r0")); await dragTo(id("group-row-west")); await drop(); await until('[data-east="3"]');
    await press(id("group-drag-handle-empty")); await dragTo(id("group-row-east"), 0.2); await drop(); await until('[data-groups^="empty,east"]');
    await act("fold"); await until('[data-expanded="2"]');
    await press(id(index % 2 ? "group-drag-handle-west" : "row-drag-handle-r2")); await dragTo(id("group-row-empty"));
    await leaveByKey(); await drop(); await settled();
  },
  async "grouping-virtual"({ enter, until, click, act, wheel, leave }) {
    await enter(); await until(`${id("row-detail-toggle-r0")}`);
    await click(id("row-detail-toggle-r0")); await until('[data-details="1"]');
    await wheel(body, 36 * 300); await until(id("row-detail-toggle-r0"), false);
    await act("rule"); await until('[data-rules="1"]');
    await wheel(body, -36 * 2000); await until(id("group-row-east"));
    await click(id("group-toggle-east")); await until('[data-expanded="0"]');
    await act("all"); await until('[data-rules="0"]');
    await leave();
  },
  // 상세 안의 중첩 표, 자동·고정 높이, 확장한 채 스크롤로 제거·복귀, 확장한 채 이탈.
  async "row-expand"({ enter, until, click, wheel, leave }) {
    await enter(); await until(row(5));
    await click(id("row-detail-toggle-r0")); await until('[data-detail="r0"] tr[data-comins-row-data-index="2"]');
    await click("[data-tall]"); await until('[data-tall="true"]');
    await click(id("row-detail-toggle-r1")); await until('[data-detail="r1"]');
    await wheel(body, 4000); await until('[data-detail="r0"]', false);
    await wheel(body, -6000); await until('[data-detail="r0"]');
    await click(id("row-detail-toggle-r1")); await until('[data-details="1"]');
    await leave();
  },
  async "tree-grid"({ enter, until, click, act, wheel, leave }) {
    await enter(); await until(id("tree-expander-p0"));
    await click(id("tree-expander-p0")); await until('[data-open="0"]');
    await act("some"); await until('[data-open="2"]');
    await act("expand"); await until('[data-open="40"]');
    await wheel(body, 36 * 500); await until(id("tree-expander-p0"), false);
    await wheel(body, -36 * 3000); await until(id("tree-expander-p0"));
    await click('[data-slot="p0"]'); await until('[data-log="p0"]');
    await click(id("header-age")); await until(id("sort-indicator-age"));
    await act("fold"); await until('[data-open="0"]');
    await act("some"); await until('[data-open="2"]');
    await leave();
  },
  async "auto-row-height"({ enter, until, click, act, wheel, leave }) {
    await enter(); await until(row(2));
    await click("[data-grow]"); await until('[data-grow="true"]');
    await click(id("row-detail-toggle-r0")); await until('[data-details="1"]');
    await wheel(body, 20000); await until(row(0), false);
    await act("narrow"); await until('[data-narrow="true"]');
    await wheel(body, -40000); await until(row(0));
    await leave();
  },
  async "viewport-auto"({ enter, until, click, act, wheel, leave }) {
    const idle = '[data-comins-viewport-requests="0"]';
    await enter(); await until('[data-cell="v0"]'); await until(idle);
    await click('[data-cell="v1"]');
    for (let step = 0; step < 6; step += 1) { await wheel(body, 4000); await until(idle); }
    await until('[data-cell="v0"]', false);
    await act("fail"); await until('[data-fail="true"]');
    await wheel(body, 30000); await until(id("viewport-retry"));
    await act("fail"); await until('[data-fail="false"]');
    await click(`tbody tr:nth-of-type(14) ${id("viewport-retry")}`); await until("[data-cell]");
    await leave();
  },
  async pagination({ enter, until, act, wheel, leave }) {
    await enter(); await until(row(29));
    for (const index of [1, 2, 3]) { await act("next"); await until(`[data-index="${index}"]`); await until(`${id(`row-r${index * 30}`)}`); }
    await act("size"); await until(id("row-r100")); await wheel(body, 1500);
    await leave();
  },
  async summary({ enter, until, act, leave }) {
    await enter(); await until("[data-summary-sum]");
    await act("data"); await act("custom"); await until("[data-summary-custom]");
    await act("custom"); await until("[data-summary-sum]");
    await leave();
  },
  // 네 상태를 거친 뒤 로딩 오버레이와 스켈레톤이 뜬 채로 번갈아 이탈한다.
  async "loading-empty"({ enter, until, act, leave }, index) {
    await enter(); await until(id("loading-skeleton-row"));
    await act("empty"); await until("[data-empty]");
    await act("ready"); await until(row(5));
    await act("refetch"); await until("[data-loading]");
    if (index % 2) { await act("initial"); await until(id("loading-skeleton-row")); }
    await leave();
  },
  async crud({ enter, until, act, wheel, leave }) {
    await enter(); await until(row(5));
    for (const [step, [name, count]] of [["add", 250], ["update", 250], ["remove", 125], ["replace", 300]].entries()) { await act(name); await until(`[data-step="${step + 1}"][data-count="${count}"]`); }
    await until(id("row-x0")); await wheel(body, 3000);
    await leave();
  },
  async "ref-api"({ enter, until, act, press, dragTo, drop, click, leave }) {
    await enter(); await until(row(11));
    await act("select"); await until('[data-log="select"]');
    await act("copy"); await until('[data-log="copy:ok"]');
    await press(cell(0, "name")); await dragTo(cell(2, "name")); await until(`${cell(2, "name")}[data-range-selected="true"]`); await drop();
    await act("fill"); await until('[data-filled="n0"]');
    await act("move"); await until('[data-first="r1"]');
    await act("layout"); await act("sort"); await until('[data-log^="sort:"]'); await act("clear"); await until('[data-log="clear"]');
    await click(cell(1, "age")); await act("blur"); await until('[data-log^="blur:"]');
    await leave();
  },
  async "theme-size"({ enter, until, act, leave }) {
    await enter(); await until(row(5));
    for (const theme of [1, 2, 0]) { await act("theme"); await until(`[data-theme="${theme}"] .c-${theme}, [data-theme="${theme}"]`); }
    await act("size"); await until('[data-size="300"]'); await act("size"); await until('[data-size="480"]');
    await act("header"); await until('[data-header="false"]'); await act("header"); await until(id("header-name"));
    await leave();
  },
  // 이동 확정, Escape 취소, 가장자리 자동 스크롤 도중 이탈.
  async "row-drag-scroll"({ enter, until, press, dragTo, dragBy, drop, key, sleep, leaveByKey, settled }) {
    await enter(); await until(row(5));
    await press(id("row-drag-handle-r0")); await dragTo(row(3), 0.8); await drop(); await until('[data-log^="moved"]');
    await press(id("row-drag-handle-r2")); await dragTo(row(5)); await escape(key); await drop(); await until('[data-log^="cancelled"]');
    await press(id("row-drag-handle-r3")); await dragTo(row(8)); await dragTo(".comins-table__body-viewport", 0.98); await dragBy(2, 0);
    await until(row(20)); await sleep(30);
    await leaveByKey(); await drop(); await settled();
  },
  // 앱 전역 coordinator 하나를 모든 세대가 공유한다. 행·그룹 이동, 중복 거부 안내가 뜬 채 이탈.
  async "shared-transfer"({ enter, until, press, dragTo, drop, leaveByKey, settled }) {
    const left = '[data-table="left"]', right = '[data-table="right"]';
    await enter(); await until(`${right} ${id("row-drag-handle-b5")}`);
    await press(`${left} ${id("row-drag-handle-a1")}`); await dragTo(`${right} ${id("row-b1")}`); await drop(); await until('[data-left="5"][data-right="8"]');
    await press(`${right} ${id("group-drag-handle-extra")}`); await dragTo(`${left} ${id("group-row-west")}`, 0.2); await drop(); await until('[data-groups="3"]');
    await press(`${left} ${id("row-drag-handle-a0")}`); await dragTo(`${right} ${id("row-b1")}`); await drop(); await until("[data-rejected] [data-rejected], .comins-tooltip-surface__warning");
    await leaveByKey(); await until(".comins-tooltip-surface__warning", false); await settled();
  },
  async "ssr-hydration"({ enter, until, click, leave }) {
    await enter(); await until('[data-ready="true"]'); await until(row(5));
    await click(id("header-name")); await until(`${id("header-name")}[aria-sort="ascending"]`);
    await leave();
  },
  // 표를 한 번만 마운트하고 데이터·열 세대만 바꾼다. 이탈하지 않는다.
  async persistent({ enter, until, click, act, wheel }, index) {
    if (index === 1) await enter();
    const prefix = `g${index - 1}-`;
    await until(id(`row-${prefix}0`));
    await click(id(`row-detail-toggle-${prefix}0`)); await until('[data-details="1"]');
    await click(cell(1, "name")); await click(id("header-age")); await until(`${id("header-age")}[aria-sort="ascending"]`);
    await wheel(body, 6000); await until(id(`row-${prefix}0`), false);
    await act("next"); await until(`[data-generation="${index}"]`);
    await wheel(body, -30000); await until(id(`row-g${index}-0`));
    // React가 보관하는 직전 트리를 밀어내도록 페이지와 표를 새 세대에서 두 번 더 commit한다.
    await act("touch"); await act("touch"); await click(cell(2, "name")); await click(cell(3, "name")); await click(cell(4, "name"));
  },
  async "export-core"({ enter, until, act, leave }) {
    await enter(); await until(row(5));
    await act("csv"); await until('[data-log="csv:1000"]');
    await act("structured"); await until('[data-log="structured:true"]');
    await act("core"); await until('[data-log^="core:"]');
    await leave();
  },
  // 왕복, 잘못된 파일, 내보내기가 진행 중인 채 이탈.
  async xlsx({ enter, until, act, sleep, leave }) {
    await enter(); await until(row(5));
    await act("trip"); await until('[data-log="xlsx:1000"]');
    await act("broken"); await until('[data-log^="error:"]');
    await act("start"); await leave(); await sleep(150);
  },
};
