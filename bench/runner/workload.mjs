import { extraScenarios } from "./scenarios.mjs";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const dynamicRow = '[data-table="dynamic"] tr[data-comins-row-data-index="29"]';
const lockedCell = `${dynamicRow} td[data-comins-cell-column-id="locked"]`;

/**
 * 페이지 JS를 실행하지 않고 DOM 도메인 조회와 실제 입력만 사용한다.
 * DOM agent의 InspectorRevalidateDOMTask는 style이 바뀐 요소를 강하게 붙잡고 DOM.disable 뒤에도 놓지 않는다.
 * 그래서 조작 전용 세션을 따로 열고, 측정 직전에 release()로 세션째 닫는다.
 */
export function createDriver(open, feature, focusReset = true) {
  let current;
  const session = { send: async (method, params) => (await (current ??= open())).send(method, params) };
  const release = async () => {
    const closing = current;
    current = undefined;
    if (closing) await (await closing).close();
  };
  const find = async selector => {
    const { root } = await session.send("DOM.getDocument", { depth: 0 });
    return (await session.send("DOM.querySelector", { nodeId: root.nodeId, selector })).nodeId;
  };
  let mouse = { x: 1270, y: 710 };
  const until = async (selector, present = true) => {
    const deadline = Date.now() + 5000;
    for (;;) {
      const nodeId = await find(selector).catch(() => undefined);
      if (nodeId !== undefined && Boolean(nodeId) === present) return nodeId;
      if (Date.now() > deadline) throw new Error(`Expected ${present ? "present" : "absent"}: ${selector}`);
      await sleep(4);
    }
  };
  const count = async (selector, expected) => {
    const { root } = await session.send("DOM.getDocument", { depth: 0 });
    const { nodeIds } = await session.send("DOM.querySelectorAll", { nodeId: root.nodeId, selector });
    if (nodeIds.length !== expected) throw new Error(`Expected ${expected} of ${selector}, got ${nodeIds.length}`);
  };
  /** 너비 계산이나 이동 전환이 끝나 좌표가 두 번 연속 같을 때의 중심을 돌려준다. */
  const center = async selector => {
    let previous;
    for (let attempt = 0; attempt < 200; attempt += 1) {
      const { quads } = await session.send("DOM.getContentQuads", { nodeId: await until(selector) }).catch(() => ({ quads: [] }));
      const text = quads.length ? String(quads[0]) : undefined;
      if (text && text === previous) { const [x1, y1, , , x3, y3] = quads[0]; return { x: (x1 + x3) / 2, y: (y1 + y3) / 2, height: y3 - y1 }; }
      previous = text;
      await sleep(12);
    }
    throw new Error(`Not visible or not stable: ${selector}`);
  };
  const click = async (selector, { button = "left", modifiers = 0, clicks = 1 } = {}) => {
    const point = await center(selector);
    mouse = { x: point.x, y: point.y };
    await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...mouse });
    for (let clickCount = 1; clickCount <= clicks; clickCount += 1) {
      await session.send("Input.dispatchMouseEvent", { type: "mousePressed", button, buttons: button === "right" ? 2 : 1, clickCount, modifiers, ...mouse });
      await session.send("Input.dispatchMouseEvent", { type: "mouseReleased", button, buttons: 0, clickCount, modifiers, ...mouse });
    }
  };
  const space = async () => {
    const key = { key: " ", code: "Space", windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 49 };
    await session.send("Input.dispatchKeyEvent", { type: "keyDown", text: " ", ...key });
    await session.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
  };
  const press = async selector => {
    const { x, y } = await center(selector);
    mouse = { x, y };
    await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y });
    await session.send("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", buttons: 1, clickCount: 1, x, y });
  };
  /** 누른 채로 대상의 세로 비율 지점까지 나눠 움직인다. */
  const dragTo = async (selector, ratio = 0.5) => {
    const target = await center(selector), from = mouse;
    const to = { x: target.x, y: target.y + (ratio - 0.5) * target.height };
    for (let step = 1; step <= 6; step += 1) {
      mouse = { x: from.x + (to.x - from.x) * step / 6, y: from.y + (to.y - from.y) * step / 6 };
      await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", button: "left", buttons: 1, ...mouse });
      await sleep(8);
    }
  };
  const dragBy = async (dx, dy) => {
    const from = mouse;
    for (let step = 1; step <= 6; step += 1) {
      mouse = { x: from.x + dx * step / 6, y: from.y + dy * step / 6 };
      await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", button: "left", buttons: 1, ...mouse });
      await sleep(8);
    }
  };
  const hover = async selector => { const { x, y } = await center(selector); mouse = { x, y }; await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", x, y }); };
  const act = async name => click(`[data-act="${name}"]`);
  const drop = () => session.send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", buttons: 0, clickCount: 1, ...mouse });
  const wheel = async (selector, deltaY, deltaX = 0) => {
    const { x, y } = await center(selector);
    await session.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX, deltaY });
  };
  const key = async (name, code = name, keyCode = 0, text = undefined) => {
    const event = { key: name, code, windowsVirtualKeyCode: keyCode };
    await session.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, ...event });
    await session.send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
  };
  const type = async text => { for (const char of text) await key(char, `Key${char.toUpperCase()}`, char.toUpperCase().charCodeAt(0), char); };

  let tick = 0, index = 0;
  const settled = async () => {
    await until('[data-page="empty"]');
    await until("[data-comins-table-instance-id]", false);
    await until("[data-popup]", false);
    if (focusReset) await click('[data-nav="focus"]');
    tick = (tick + 1) % 10;
    await click('[data-nav="tick"]');
    await until(`[data-nav="tick"][data-tick="${tick}"]`);
  };
  const enter = async () => { await click('[data-nav="feature"]'); await until('[data-page]:not([data-page="empty"])'); };
  const leave = async () => { await click('[data-nav="empty"]'); await settled(); };
  /** 포커스나 누른 마우스를 유지한 채 이탈한다. */
  const leaveByKey = async () => { await key("F9", "F9", 120); await until('[data-page="empty"]'); };
  /** 붙잡아 둔 이전 세대의 요청을 늦게 완료시킨다. */
  const settle = async () => { await click('[data-nav="settle"]'); await sleep(20); };
  const tools = { dragBy, hover, act, sleep, until, count, click, space, press, dragTo, drop, wheel, key, type, enter, leave, leaveByKey, settled, settle };
  const scenario = scenarios[feature];
  const cycle = async () => { index += 1; await scenario(tools, index); };
  return { cycle, settle, settled, until, release };
}

const left = '[data-table="left"]', right = '[data-table="right"]', tree = '[data-table="tree"]';
// 10만 행(논리 3,600,000px)은 물리 높이 1,500,000px로 압축되므로 한 행은 물리 15px이다.
const PHYSICAL_ROW = 15;
const row = index => `tr[data-comins-row-data-index="${index}"]`;

const scenarios = {
  ...extraScenarios,
  async "column-groups"({ enter, until, count, click, space, leave }) {
    await enter();
    await until('[data-table="dynamic"][data-visible="5"] tr[data-comins-row-data-index="29"]');
    await count("[data-comins-table-instance-id]", 2);
    await count("tr[data-comins-row-data-index]", 60);
    await click("[data-popup-trigger]");
    await until("[data-popup]");
    await click('[data-popup] input[data-column="locked"]');
    await until('[data-popup] input[data-column="locked"][data-checked="false"]:focus');
    await until('[data-table="dynamic"][data-visible="4"]');
    // 표는 columns 변경을 다음 commit에서 반영하므로 마지막 행의 셀이 사라질 때까지 기다린다.
    await until(lockedCell, false);
    await count(`${dynamicRow} td`, 4);
    await space();
    await until('[data-popup] input[data-column="locked"][data-checked="true"]:focus');
    await until(lockedCell);
    await count(`${dynamicRow} td`, 5);
    // 팝업을 연 채로 이탈한다(기존 column-groups-open-ui-unmount 시나리오와 같은 종료 상태).
    await leave();
  },
  // 같은 구간, 새로운 구간, 재방문 구간을 차례로 스크롤한 뒤 중간 위치에서 이탈한다.
  // 물리 높이 압축 때문에 먼 구간일수록 실제 행이 어긋나므로 새 구간은 50개 안에서 돈다.
  async virtualization({ enter, until, wheel, leave }, index) {
    await enter();
    await until(row(0));
    const body = ".comins-table__body-viewport", fresh = 2000 + index % 50 * 1300;
    await wheel(body, PHYSICAL_ROW * 1000);
    await until(row(1003));
    await wheel(body, PHYSICAL_ROW * (fresh - 1000));
    await until(row(fresh + 3));
    await until(row(1003), false);
    await wheel(body, -PHYSICAL_ROW * (fresh - 1000));
    await until(row(1003));
    await leave();
  },
  // queryKey A→B→A 후 먼 구간 요청을 붙잡은 채 이탈한다. 이전 세대의 요청은 다음 사이클 시작 때 늦게 끝난다.
  async viewport({ enter, until, click, wheel, leave, settle }) {
    await settle();
    await enter();
    await until('[data-cell="A-0"]');
    await click('[data-query-button="B"]');
    await until('[data-cell="B-0"]');
    await until('[data-cell="A-0"]', false);
    await click('[data-query-button="A"]');
    await until('[data-cell="A-0"]');
    await wheel(".comins-table__body-viewport", PHYSICAL_ROW * 500);
    await until('[data-cell="A-503"]');
    await until('[data-comins-viewport-requests="0"]');
    await click("[data-hold]");
    await wheel(".comins-table__body-viewport", PHYSICAL_ROW * 1000);
    await until('[data-comins-viewport-requests]:not([data-comins-viewport-requests="0"])');
    await leave();
  },
  async "lazy-load"({ enter, until, click, wheel, leave, settle }) {
    await settle();
    await enter();
    for (const name of ["lazy", "infinite"]) {
      await until(`[data-table="${name}"][data-rows="40"][data-pending="0"]`);
      await wheel(`[data-table="${name}"] .comins-table__body-viewport`, 36 * 40);
      await until(`[data-table="${name}"][data-rows="80"][data-pending="0"]`);
    }
    await click("[data-hold]");
    for (const name of ["lazy", "infinite"]) {
      await wheel(`[data-table="${name}"] .comins-table__body-viewport`, 36 * 80);
      await until(`[data-table="${name}"][data-rows="80"][data-pending="1"]`);
    }
    await leave();
  },
  // Enter 확정, blur 확정, 확정하지 않은 초안을 남긴 채 이탈.
  async "cell-edit"({ enter, until, click, type, key, leaveByKey, settled }) {
    const input = index => `${row(index)} input`;
    await enter();
    await until(row(29));
    const edit = async (index, text) => {
      await click(`${row(index)} td[data-comins-cell-column-id="committed"]`);
      await click(input(index));
      await until(`${input(index)}:focus`);
      await key("End", "End", 35);
      await type(text);
    };
    await edit(0, "x");
    await key("Enter", "Enter", 13, "\r");
    await until(`${row(0)} [data-committed="n0x"]`);
    await edit(1, "y");
    await click(`${row(2)} td[data-comins-cell-column-id="committed"]`);
    await until(`${row(1)} [data-committed="n1y"]`);
    await edit(2, "z");
    await until(`${row(2)} [data-committed="n2"]`);
    await leaveByKey();
    await settled();
  },
  // 범위 선택, 복사, 붙여넣기, 채우기 확정, 채우기 드래그 도중 이탈.
  async clipboard({ enter, until, press, dragTo, drop, click, key, leaveByKey, settled }) {
    const cell = index => `${row(index)} td[data-comins-cell-column-id="first"]`;
    await enter();
    await until(row(11));
    await press(cell(0));
    await dragTo(cell(1));
    await until(`${cell(1)}[data-range-selected="true"]`);
    await drop();
    await key("F7", "F7", 118);
    await until('[data-copied="f0,f1"]');
    await click(cell(4));
    await until(`${cell(4)}:focus`);
    await key("F8", "F8", 119);
    await until(`[data-commits="1"] ${cell(5)} [data-value="f1"]`);
    await click(cell(0));
    await press('[data-testid="fill-handle"]');
    await dragTo(cell(2));
    await until(".comins-cell-fill-preview");
    await drop();
    await until(`[data-commits="2"] ${cell(2)} [data-value="f0"]`);
    await click(cell(5));
    await press('[data-testid="fill-handle"]');
    await dragTo(cell(8));
    await until(".comins-cell-fill-preview");
    await leaveByKey();
    await drop();
    await settled();
  },
  // 행, 표 간, 트리 이동을 확정한 뒤 세 종류를 번갈아 드래그 도중 이탈한다.
  async drag({ enter, until, press, dragTo, drop, leaveByKey, settled }, index) {
    const handle = id => `[data-testid="row-drag-handle-${id}"]`;
    const start = async (scope, id) => { await until(`${scope} ${handle(id)}`); await press(`${scope} ${handle(id)}`); };
    await enter();
    await until(`${tree} ${row(7)}`);
    await start(left, "a0");
    await dragTo(`${left} ${row(2)}`, 0.8);
    await drop();
    await until(`${left}[data-order]:not([data-order^="a0"])`);
    await start(left, "a4");
    await dragTo(`${right} ${row(1)}`);
    await drop();
    await until(`${right}[data-order*="a4"]`);
    await until(`${left}[data-order*="a4"]`, false);
    await start(tree, "p0");
    await dragTo(`${tree} ${row(3)}`, 0.9);
    await until("[data-comins-tree-drop]");
    await drop();
    await until(`${tree}[data-order]:not([data-order^="p,p0"])`);
    const [scope, id, target] = [[left, "a1", `${left} ${row(3)}`], [left, "a2", `${right} ${row(3)}`], [tree, "q0", `${tree} ${row(7)}`]][index % 3];
    await start(scope, id);
    await dragTo(target);
    await leaveByKey();
    await drop();
    await settled();
  },
};
