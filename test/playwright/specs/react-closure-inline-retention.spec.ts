import { expect, test, type Locator, type Page } from "@playwright/test";
import type { RetentionController } from "../../fixtures/react-retention-consumer/main";
import { collectAfterJob, startProductionRetention } from "../helpers/production-retention";

declare global { interface Window { retention: RetentionController; activeGestures: () => number; gestureListeners: () => number } }

// 소비자 압축기는 한 번만 호출되는 함수를 렌더 안으로 합칠 수 있다. 그래도 이전 데이터가 남지 않아야 한다.
type Scenario = {
  name: string;
  query?: string;
  /** 놓지 않은 포인터 제스처를 만든다. */
  hold?: (page: Page) => Promise<void>;
  /** 제스처를 끝낸다. 기본은 마우스 버튼을 놓는 것이다. */
  release?: (page: Page) => Promise<void>;
  /**
   * 놓기 전에도 교체 전 데이터가 남지 않아야 한다. sourceRemoved는 시작 행이 사라진 뒤 제스처가 계속되는지다.
   * autoScrolls는 포인터를 멈춘 채 자동 스크롤이 도는 동안 검사한다.
   */
  beforeRelease?: { sourceRemoved: "continues" | "ends"; autoScrolls?: boolean };
};
const scenarios: Scenario[] = [
  { name: "basic" },
  { name: "paths", query: "paths" },
  { name: "ref-removed", query: "paths&ref-removed" },
  { name: "tree", query: "tree" },
  { name: "public", query: "public" },
  { name: "features", query: "features" },
  { name: "features-drag", query: "features", hold: holdRowDrag, beforeRelease: { sourceRemoved: "ends" } },
  { name: "auto-scroll-drag", query: "auto-scroll", hold: holdAutoScroll, beforeRelease: { sourceRemoved: "ends", autoScrolls: true } },
  { name: "grouped-drag", query: "grouped", hold: holdGroupedRowDrag, beforeRelease: { sourceRemoved: "ends" } },
  { name: "row-group-drag", query: "grouped", hold: holdRowGroupDrag, beforeRelease: { sourceRemoved: "ends" } },
  { name: "tree-drag", query: "tree", hold: holdRowDrag },
  { name: "group-table", query: "group-table" },
  { name: "group-table-edited", query: "group-table-edited" },
  { name: "filter", query: "filter" },
  { name: "lazy-pending", query: "lazy-pending" },
  { name: "column-move" },
  { name: "range-drag", hold: holdCellRange, beforeRelease: { sourceRemoved: "ends" } },
  { name: "column-move-drag", hold: holdColumnMove, beforeRelease: { sourceRemoved: "continues" } },
  { name: "column-move-touch-wait", hold: holdTouchWait, release: releaseTouch, beforeRelease: { sourceRemoved: "continues" } },
  { name: "column-move-escape", hold: cancelColumnMove, beforeRelease: { sourceRemoved: "continues" } },
  { name: "group-move-drag", query: "column-groups", hold: holdGroupMove, beforeRelease: { sourceRemoved: "continues" } },
  { name: "column-resize-drag", hold: page => holdResize(page, "resize-value"), beforeRelease: { sourceRemoved: "continues" } },
  { name: "group-resize-drag", query: "column-groups", hold: page => holdResize(page, "resize-group-pair"), beforeRelease: { sourceRemoved: "continues" } },
];
const cases = [false, true].flatMap(library => scenarios.map(scenario => ({ scenario, library })));

/**
 * window의 pointercancel 리스너 수로 진행 중인 제스처를 확인한다. pointerup은 Playwright도 등록하므로 쓰지 않는다.
 * 언마운트 뒤에는 제스처가 쓰는 다른 리스너도 모두 사라졌는지 본다.
 * 리스너를 보유하지 않도록 WeakSet과 숫자만 쓴다.
 */
function countActiveGestures() {
  const live = new WeakSet<object>();
  const others = new Map(["pointermove", "blur", "keydown"].map(type => [type, new WeakSet<object>()]));
  let count = 0, otherCount = 0;
  const { addEventListener, removeEventListener } = window;
  window.addEventListener = (...args: Parameters<typeof addEventListener>) => {
    if (args[0] === "pointercancel" && args[1] && !live.has(args[1])) { live.add(args[1]); count++; }
    const other = others.get(args[0]);
    if (other && args[1] && !other.has(args[1])) { other.add(args[1]); otherCount++; }
    addEventListener.apply(window, args);
  };
  window.removeEventListener = (...args: Parameters<typeof removeEventListener>) => {
    if (args[0] === "pointercancel" && args[1] && live.delete(args[1])) count--;
    if (args[1] && others.get(args[0])?.delete(args[1])) otherCount--;
    removeEventListener.apply(window, args);
  };
  window.activeGestures = () => count;
  window.gestureListeners = () => count + otherCount;
}

async function dragBetween(page: Page, source: Locator, target: Locator) {
  const from = (await source.boundingBox({ timeout: 5000 }))!, to = (await target.boundingBox({ timeout: 5000 }))!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
}

async function holdRowDrag(page: Page) {
  const handles = page.locator("[data-testid^='row-drag-handle-'], [data-comins-tree-drag-handle]");
  await dragBetween(page, handles.nth(1), handles.nth(3));
  await expect(page.locator("[data-comins-row-drop-valid], [data-comins-tree-drop], .comins-row-move-placeholder").first()).toBeAttached();
}

const getScrollTop = (page: Page) => page.evaluate(() => document.querySelector(".comins-table__body-viewport")!.scrollTop);

async function holdAutoScroll(page: Page) {
  await page.evaluate(() => { document.querySelector(".comins-table__body-viewport")!.scrollTop = 0; });
  const handle = page.locator("[data-testid^='row-drag-handle-'][data-testid$='-1']");
  await expect(handle).toBeInViewport();
  const from = (await handle.boundingBox({ timeout: 5000 }))!;
  const viewport = (await page.locator(".comins-table__body-viewport").boundingBox({ timeout: 5000 }))!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(viewport.x + viewport.width / 4, viewport.y + viewport.height - 8, { steps: 8 });
  // 시작 행이 화면 밖으로 나가도 드래그는 계속된다.
  await expect.poll(() => getScrollTop(page)).toBeGreaterThan(400);
  await expect(handle).toHaveCount(0);
}

async function holdGroupedRowDrag(page: Page) {
  const handles = page.locator("[data-testid^='row-drag-handle-']");
  await dragBetween(page, handles.nth(0), handles.nth(1));
  await expect(page.locator(".comins-row-move-placeholder")).toBeAttached();
}

async function holdRowGroupDrag(page: Page) {
  const handles = page.locator("[data-testid^='group-drag-handle-']");
  await dragBetween(page, handles.nth(0), handles.nth(1));
  await expect(page.locator("[data-comins-group-drop-position]")).toBeAttached();
}

async function holdCellRange(page: Page) {
  await dragBetween(page, page.locator("[data-comins-cell-column-id='id']").nth(1), page.locator("[data-comins-cell-column-id='value']").nth(3));
}

async function holdColumnMove(page: Page) {
  await dragBetween(page, page.getByTestId("column-move-handle-value"), page.getByTestId("header-id"));
  await expect(page.getByTestId("header-id")).toHaveAttribute("data-column-drop-valid", "true");
}

async function cancelColumnMove(page: Page) {
  await holdColumnMove(page);
  // 포인터를 놓을 때까지 정렬 클릭을 막는 리스너가 남는다.
  await page.keyboard.press("Escape");
  await expect(page.locator("[data-column-placeholder]")).toHaveCount(0);
}

/** 길게 누르기 타이머가 울리지 않게 늦춰, 열 이동을 시작하기 전 상태로 검사한다. */
async function holdTouchWait(page: Page) {
  const waiting = await page.getByTestId("header-value").evaluate(header => {
    const { setTimeout } = window;
    let delayed = 0;
    window.setTimeout = ((handler: () => void, delay?: number) => {
      delayed++;
      return setTimeout(handler, (delay ?? 0) + 600_000);
    }) as typeof window.setTimeout;
    const { left, top } = header.getBoundingClientRect();
    header.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true, cancelable: true, button: 0, buttons: 1, pointerId: 77, pointerType: "touch", clientX: left + 8, clientY: top + 8 }));
    window.setTimeout = setTimeout;
    return delayed;
  });
  expect(waiting).toBe(1);
  await expect(page.locator("[data-column-placeholder]")).toHaveCount(0);
}

/** 시작한 포인터로 끝내야 대기 중이던 제스처가 정리된다. */
async function releaseTouch(page: Page) {
  await page.evaluate(() => { window.dispatchEvent(new PointerEvent("pointerup", { button: 0, buttons: 0, pointerId: 77, pointerType: "touch" })); });
}

async function holdGroupMove(page: Page) {
  await dragBetween(page, page.getByTestId("column-group-move-handle-pair"), page.getByTestId("header-group-pair"));
  await expect(page.getByTestId("header-group-pair")).toHaveAttribute("data-column-placeholder", "true");
}

async function holdResize(page: Page, testId: string) {
  const handle = page.getByTestId(testId);
  await dragBetween(page, handle, handle);
  await expect(handle).toHaveAttribute("data-resizing", "true");
}

async function replaceData(page: Page, label: string) {
  const before = await page.evaluate(() => window.retention.status().commit);
  await page.evaluate(label => {
    if (label.startsWith("settle")) window.retention.fresh(label, label.endsWith("1"));
    else window.retention.replace(label[0]!, label);
  }, label);
  await expect.poll(() => page.evaluate(() => window.retention.status().commit)).toBe(before + 1);
  await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 50)));
}

/** React는 마지막 이벤트 대상을 다음 이벤트까지 보유한다. 현재 셀 위로 옮겨 이전 대상을 놓게 한다. */
async function moveToCurrentCell(page: Page) {
  const cell = (await page.locator("[data-comins-cell-column-id='value']").nth(2).boundingBox({ timeout: 5000 }))!;
  await page.mouse.move(cell.x + cell.width / 2, cell.y + cell.height / 2, { steps: 2 });
}

// 소비자가 반영하지 않는 붙여넣기로 표 안에만 고친 행을 만든다.
async function editFirstRow(page: Page, prefix: string, value: string) {
  const cell = page.getByTestId(`cell-${prefix}-0-value`);
  await cell.evaluate((element, text) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", text);
    element.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData }));
  }, value);
  await expect(cell).toHaveText(value);
}

for (const { scenario, library } of cases) {
  test(`${library ? "built package" : "force-inlined production bundle"} releases replaced and unmounted data: ${scenario.name} @perf @memory-lifetime`, async ({ page }, testInfo) => {
    const site = await startProductionRetention({ forceInline: !library, library });
    const { name, query, hold, release = (page: Page) => page.mouse.up(), beforeRelease } = scenario;
    const groupTable = name.startsWith("group-table"), edited = name === "group-table-edited";
    const session = await page.context().newCDPSession(page);
    try {
      if (!library) {
        const { inlined, skipped } = site.provenance;
        expect(inlined.length, "Forced inlining must change the bundle").toBeGreaterThan(0);
        expect(skipped, "Every single-use function must be inlined").toEqual([]);
      }
      if (beforeRelease) await page.addInitScript(countActiveGestures);
      await page.goto(`${site.url}?profile=basic${query ? `&${query}` : ""}`);
      await expect.poll(() => page.evaluate(() => window.retention?.status().commit ?? 0)).toBe(1);
      await page.evaluate(() => window.retention.releaseControl());
      if (query === "features") {
        await expect(page.getByTestId("strict-detail")).toBeVisible();
        await expect(page.getByTestId("custom-cell").first()).toBeVisible();
      }
      if (name === "filter") await expect(page.getByRole("searchbox")).toBeVisible();
      if (name === "lazy-pending") await expect(page.locator("body")).toHaveAttribute("data-lazy-pending", "true");
      if (name === "column-move") {
        // 정리 함수는 다음 이동이나 데이터 교체까지만 남는다. 이동이 다른 보유를 만들지 않는지 본다.
        const header = page.getByTestId("header-value"), target = page.getByTestId("header-id");
        await page.emulateMedia({ reducedMotion: "no-preference" });
        const from = (await page.getByTestId("column-move-handle-value").boundingBox({ timeout: 5000 }))!, to = (await target.boundingBox({ timeout: 5000 }))!;
        await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
        await page.mouse.down();
        await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 10 });
        await expect(target).toHaveAttribute("data-column-drop-valid", "true");
        await page.mouse.up();
        await expect.poll(async () => (await header.boundingBox())!.x < (await target.boundingBox())!.x).toBe(true);
        await expect(page.locator("[data-column-move-animating]")).toHaveCount(0);
      }
      const idleListeners = beforeRelease ? await page.evaluate(() => window.activeGestures()) : 0;
      // 포인터를 놓지 않은 채 데이터를 교체한다.
      await hold?.(page);
      if (beforeRelease) {
        // ID가 같은 새 데이터로 바꿔 제스처가 살아 있는 동안 검사한다.
        for (const label of ["A2", "settleA1", "settleA2"]) await replaceData(page, label);
        if (!beforeRelease.autoScrolls) await moveToCurrentCell(page);
        expect(await page.evaluate(() => window.activeGestures()), "The gesture must still be active").toBe(idleListeners + 1);
        const scrollTop = await getScrollTop(page);
        await collectAfterJob(page, session);
        if (beforeRelease.autoScrolls) await expect.poll(() => getScrollTop(page), "Auto-scroll must still run").toBeGreaterThan(scrollTop);
        const held = await page.evaluate(() => window.retention.inspect({ prune: false }));
        await testInfo.attach("before-release-retention", { body: JSON.stringify({ snapshot: held, provenance: site.provenance }), contentType: "application/json" });
        expect(held.controlAlive).toBe(false);
        expect(held.currentArrayAlive).toBe(true);
        expect(held.cohorts.length).toBeGreaterThan(0);
        for (const cohort of held.cohorts) expect(cohort, `before release: ${cohort.label}`).toMatchObject({ obsoleteArray: false, obsoleteRows: 0, obsoleteGroups: 0 });
      }
      if (edited) await editFirstRow(page, "A", "9001");
      for (const label of [...(beforeRelease ? [] : ["A2"]), "B1", "B2", "settle1", "settle2"]) {
        await replaceData(page, label);
        // 교체마다 고친 행은 버려진다. 마지막 두 교체는 고친 행 없이 지나 직전 세대까지 비운다.
        if (edited && !label.startsWith("settle")) {
          await expect(page.getByTestId(`cell-${label[0]}-0-value`)).toHaveText("0");
          await editFirstRow(page, label[0]!, label === "A2" ? "9002" : label === "B1" ? "9003" : "9004");
        }
      }
      if (beforeRelease) {
        expect(await page.evaluate(() => window.activeGestures())).toBe(idleListeners + Number(beforeRelease.sourceRemoved === "continues"));
      }
      if (hold) await release(page);
      if (beforeRelease) expect(await page.evaluate(() => window.activeGestures()), "Releasing must end the gesture").toBe(idleListeners);
      await collectAfterJob(page, session);
      const snapshot = await page.evaluate(() => window.retention.inspect());
      await testInfo.attach("force-inline-retention", { body: JSON.stringify({ snapshot, provenance: site.provenance }), contentType: "application/json" });
      expect(snapshot.controlAlive).toBe(false);
      expect(snapshot.currentArrayAlive).toBe(true);
      expect(snapshot.cohorts.length).toBeGreaterThan(0);
      for (const cohort of snapshot.cohorts) expect(cohort, cohort.label).toMatchObject({ obsoleteArray: false, obsoleteRows: 0, obsoleteGroups: 0 });
      if (groupTable) {
        const groups = await page.evaluate(() => window.retention.inspectGroups());
        expect(groups).toMatchObject({ retired: 8, groups: 0, arrays: 0, edits: edited ? 4 : 0, editedRows: 0, editedArrays: 0 });
        // 고친 행이 표에 있는 채로 언마운트한다.
        if (edited) await editFirstRow(page, "B", "9005");
      }
      // paths는 소비자가 imperative handle을 계속 보유한 채 언마운트한다.
      expect(await page.evaluate(() => window.retention.handleHeld())).toBe(name === "paths" || name === "ref-removed");
      // 놓지 않은 제스처가 있는 채로 언마운트한다.
      await hold?.(page);
      if (beforeRelease) expect(await page.evaluate(() => window.activeGestures())).toBe(idleListeners + 1);
      await page.evaluate(() => window.retention.unmount());
      if (beforeRelease) expect(await page.evaluate(() => window.gestureListeners()), "Unmount must remove every gesture listener").toBe(0);
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await collectAfterJob(page, session);
      const released = await page.evaluate(() => window.retention.inspect());
      expect(released.cohorts.length).toBeGreaterThan(0);
      for (const cohort of released.cohorts) expect(cohort, cohort.label).toMatchObject({ obsoleteArray: false, obsoleteRows: 0, obsoleteGroups: 0, previousArray: false });
      if (groupTable) expect(await page.evaluate(() => window.retention.inspectGroups())).toMatchObject({ retired: 10, groups: 0, arrays: 0, previousArray: false, edits: edited ? 5 : 0, editedRows: 0, editedArrays: 0 });
    } finally {
      await session.detach();
      await page.goto("about:blank");
      await site.close();
    }
  });
}
