import type { Page } from "@playwright/test";

type WheelRowSnapshot = {
  firstDataIndex: number;
  lastDataIndex: number;
  renderedRows: number;
  scrollTop: number;
  signature: string;
  transform: string;
  coverageReady: boolean;
  identityContentReady: boolean;
};

export type FixedDetailWheelResult = {
  ready: boolean;
  reason: "ready" | "timeout" | "cancelled";
  before: WheelRowSnapshot;
  after: WheelRowSnapshot;
  witness: { rowSignatureChanged: boolean; transformChanged: boolean };
  times: { timeOrigin: number; wheel: number | null; scroll: number | null; mutation: number | null; ready: number | null };
};

type ArmedWheel = { result: Promise<FixedDetailWheelResult>; cancel: () => void };
type WheelWindow = Window & typeof globalThis & { __cominsFixedDetailWheel?: ArmedWheel };

// This witness is specific to the scaled 100000-row fixed-detail fixture and its
// 180px samples. An arbitrary overscan-only scroll need not change a row window.
export async function armFixedDetailWheelReadiness(page: Page, deltaY: number) {
  await page.evaluate((direction) => {
    const scope = window as WheelWindow;
    scope.__cominsFixedDetailWheel?.cancel();
    const viewport = document.querySelector<HTMLElement>('[data-testid="data-table-viewport"]');
    const table = viewport?.querySelector<HTMLElement>('.comins-table__body-table');
    if (!viewport || !table) throw new Error("Fixed-detail wheel viewport is missing");
    const snapshot = (): WheelRowSnapshot => {
      const rows = [...table.querySelectorAll<HTMLElement>('tbody tr[data-comins-row-data-index]')];
      const bounds = viewport.getBoundingClientRect();
      const top = Math.max(0, bounds.top + viewport.clientTop);
      const bottom = Math.min(innerHeight, bounds.top + viewport.clientTop + viewport.clientHeight);
      const visible = rows.map(row => {
        const box = row.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, id: row.dataset.testid,
          index: Number(row.dataset.cominsRowDataIndex), text: row.querySelector('td')?.textContent?.trim() };
      }).filter(row => row.bottom > top && row.top < bottom);
      let coveredTo = top;
      let gap = false;
      for (const row of visible) {
        if (row.top > coveredTo + 1) gap = true;
        coveredTo = Math.max(coveredTo, row.bottom);
      }
      const first = rows[0], last = rows.at(-1);
      return {
        firstDataIndex: Number(first?.dataset.cominsRowDataIndex ?? -1),
        lastDataIndex: Number(last?.dataset.cominsRowDataIndex ?? -1),
        renderedRows: rows.length, scrollTop: viewport.scrollTop,
        signature: [first?.dataset.testid, first?.dataset.cominsRowDataIndex, last?.dataset.testid, last?.dataset.cominsRowDataIndex, rows.length].join('|'),
        transform: table.style.transform,
        coverageReady: visible.length > 0 && bottom > top && !gap && coveredTo >= bottom - 1,
        identityContentReady: visible.length > 0 && visible.every(row => row.id === `row-${row.index}` && row.text === `Data ${row.index + 1}`),
      };
    };
    const before = snapshot();
    const times: FixedDetailWheelResult["times"] = { timeOrigin: performance.timeOrigin, wheel: null, scroll: null, mutation: null, ready: null };
    let settled = false;
    let resolveResult!: (result: FixedDetailWheelResult) => void;
    const result = new Promise<FixedDetailWheelResult>(resolve => { resolveResult = resolve; });
    const finish = (reason: FixedDetailWheelResult["reason"], after = snapshot()) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      observer.disconnect();
      viewport.removeEventListener('wheel', onWheel, true);
      viewport.removeEventListener('scroll', onScroll);
      if (reason === "ready") times.ready = performance.now();
      resolveResult({ ready: reason === "ready", reason, before, after, times,
        witness: { rowSignatureChanged: after.signature !== before.signature, transformChanged: after.transform !== before.transform } });
    };
    const check = () => {
      if (settled || times.wheel === null) return;
      const after = snapshot();
      const moved = direction * (after.scrollTop - before.scrollTop) > 1;
      const committed = after.signature !== before.signature || after.transform !== before.transform;
      if (moved && committed && after.coverageReady && after.identityContentReady) finish("ready", after);
    };
    const onWheel = (event: WheelEvent) => {
      if (Math.sign(event.deltaY) !== direction) return;
      times.wheel ??= performance.now();
      check();
    };
    const onScroll = () => { times.scroll ??= performance.now(); check(); };
    const observer = new MutationObserver(() => { times.mutation ??= performance.now(); check(); });
    const timer = setTimeout(() => finish("timeout"), 1200);
    viewport.addEventListener('wheel', onWheel, { capture: true, passive: true });
    viewport.addEventListener('scroll', onScroll, { passive: true });
    observer.observe(table, { attributes: true, attributeFilter: ['style', 'data-comins-row-data-index', 'data-testid'], childList: true, characterData: true, subtree: true });
    scope.__cominsFixedDetailWheel = { result, cancel: () => finish("cancelled") };
  }, Math.sign(deltaY));
}

export async function waitForFixedDetailWheelReadiness(page: Page) {
  return page.evaluate(async () => {
    const scope = window as WheelWindow;
    const armed = scope.__cominsFixedDetailWheel;
    if (!armed) throw new Error("Fixed-detail wheel readiness was not armed");
    try {
      return await armed.result;
    } finally {
      if (scope.__cominsFixedDetailWheel === armed) delete scope.__cominsFixedDetailWheel;
    }
  });
}
