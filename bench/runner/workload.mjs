const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

const dynamicRow = '[data-table="dynamic"] tr[data-comins-row-data-index="29"]';
const lockedCell = `${dynamicRow} td[data-comins-cell-column-id="locked"]`;

/**
 * 페이지 JS를 실행하지 않고 DOM 도메인 조회와 실제 입력만 사용한다.
 * DOM agent의 InspectorRevalidateDOMTask는 style이 바뀐 요소를 강하게 붙잡고 DOM.disable 뒤에도 놓지 않는다.
 * 그래서 조작 전용 세션을 따로 열고, 측정 직전에 release()로 세션째 닫는다.
 */
export function createDriver(open) {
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
  const click = async selector => {
    const nodeId = await until(selector);
    const { quads } = await session.send("DOM.getContentQuads", { nodeId });
    if (!quads.length) throw new Error(`Not visible: ${selector}`);
    const [x1, y1, , , x3, y3] = quads[0];
    const point = { x: (x1 + x3) / 2, y: (y1 + y3) / 2 };
    await session.send("Input.dispatchMouseEvent", { type: "mouseMoved", ...point });
    await session.send("Input.dispatchMouseEvent", { type: "mousePressed", button: "left", buttons: 1, clickCount: 1, ...point });
    await session.send("Input.dispatchMouseEvent", { type: "mouseReleased", button: "left", buttons: 0, clickCount: 1, ...point });
  };
  const space = async () => {
    const key = { key: " ", code: "Space", windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 49 };
    await session.send("Input.dispatchKeyEvent", { type: "keyDown", text: " ", ...key });
    await session.send("Input.dispatchKeyEvent", { type: "keyUp", ...key });
  };
  let tick = 0;
  const leave = async () => {
    await click('[data-nav="empty"]');
    await until('[data-page="empty"]');
    await until("[data-comins-table-instance-id]", false);
    await until("[data-popup]", false);
    tick = (tick + 1) % 10;
    await click('[data-nav="tick"]');
    await until(`[data-nav="tick"][data-tick="${tick}"]`);
  };
  const cycle = async () => {
    await click('[data-nav="column-groups"]');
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
  };
  return { cycle, leave, until, release };
}
