import { expect, test, type Page } from "@playwright/test";
import type { RetentionController } from "../../fixtures/react-retention-consumer/main";
import { collectAfterJob, startProductionRetention } from "../helpers/production-retention";

declare global { interface Window { retention: RetentionController } }

// 소비자 압축기는 한 번만 호출되는 함수를 렌더 안으로 합칠 수 있다. 그래도 이전 데이터가 남지 않아야 한다.
const cases = [false, true].flatMap(library => (["basic", "paths", "tree", "public", "features", "features-drag", "tree-drag", "filter", "lazy-pending", "column-move", "grouped", "grouped-edited"] as const).map(scenario => ({ scenario, library })));

async function holdRowDrag(page: Page) {
  const handles = page.locator("[data-testid^='row-drag-handle-'], [data-comins-tree-drag-handle]");
  const from = (await handles.nth(1).boundingBox())!, to = (await handles.nth(3).boundingBox())!;
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 8 });
  await expect(page.locator("[data-comins-row-drop-valid], [data-comins-tree-drop], .comins-row-move-placeholder").first()).toBeAttached();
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
  test(`${library ? "built package" : "force-inlined production bundle"} releases replaced and unmounted data: ${scenario} @perf @memory-lifetime`, async ({ page }, testInfo) => {
    const site = await startProductionRetention({ forceInline: !library, library });
    const dragging = scenario.endsWith("-drag"), grouped = scenario.startsWith("grouped"), edited = scenario === "grouped-edited";
    const session = await page.context().newCDPSession(page);
    try {
      if (!library) {
        const { inlined, skipped } = site.provenance;
        expect(inlined.length, "Forced inlining must change the bundle").toBeGreaterThan(0);
        expect(skipped, "Every single-use function must be inlined").toEqual([]);
      }
      await page.goto(`${site.url}?profile=basic${scenario === "basic" || scenario === "column-move" ? "" : `&${scenario.replace(/-(drag|edited)$/, "")}`}`);
      await expect.poll(() => page.evaluate(() => window.retention?.status().commit ?? 0)).toBe(1);
      await page.evaluate(() => window.retention.releaseControl());
      if (scenario.startsWith("features")) {
        await expect(page.getByTestId("strict-detail")).toBeVisible();
        await expect(page.getByTestId("custom-cell").first()).toBeVisible();
      }
      if (scenario === "filter") await expect(page.getByRole("searchbox")).toBeVisible();
      if (scenario === "lazy-pending") await expect(page.locator("body")).toHaveAttribute("data-lazy-pending", "true");
      if (scenario === "column-move") {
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
      // 드래그를 놓지 않은 채 데이터를 교체한다.
      if (dragging) await holdRowDrag(page);
      if (edited) await editFirstRow(page, "A", "9001");
      for (const label of ["A2", "B1", "B2", "settle1", "settle2"]) {
        const before = await page.evaluate(() => window.retention.status().commit);
        await page.evaluate(label => {
          if (label.startsWith("settle")) window.retention.fresh(label, label === "settle1");
          else window.retention.replace(label[0]!, label);
        }, label);
        await expect.poll(() => page.evaluate(() => window.retention.status().commit)).toBe(before + 1);
        await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 50)));
        // 교체마다 고친 행은 버려진다. 마지막 두 교체는 고친 행 없이 지나 직전 세대까지 비운다.
        if (edited && !label.startsWith("settle")) {
          await expect(page.getByTestId(`cell-${label[0]}-0-value`)).toHaveText("0");
          await editFirstRow(page, label[0]!, label === "A2" ? "9002" : label === "B1" ? "9003" : "9004");
        }
      }
      // 진행 중인 드래그는 시작 시점의 데이터를 쓴다. 끝난 뒤에는 남지 않아야 한다.
      if (dragging) await page.mouse.up();
      await collectAfterJob(page, session);
      const snapshot = await page.evaluate(() => window.retention.inspect());
      await testInfo.attach("force-inline-retention", { body: JSON.stringify({ snapshot, provenance: site.provenance }), contentType: "application/json" });
      expect(snapshot.controlAlive).toBe(false);
      expect(snapshot.currentArrayAlive).toBe(true);
      expect(snapshot.cohorts.length).toBeGreaterThan(0);
      for (const cohort of snapshot.cohorts) expect(cohort, cohort.label).toMatchObject({ obsoleteArray: false, obsoleteRows: 0 });
      if (grouped) {
        const groups = await page.evaluate(() => window.retention.inspectGroups());
        expect(groups).toMatchObject({ retired: 8, groups: 0, arrays: 0, edits: edited ? 4 : 0, editedRows: 0, editedArrays: 0 });
        // 고친 행이 표에 있는 채로 언마운트한다.
        if (edited) await editFirstRow(page, "B", "9005");
      }
      // paths는 소비자가 imperative handle을 계속 보유한 채 언마운트한다.
      expect(await page.evaluate(() => window.retention.handleHeld())).toBe(scenario === "paths");
      if (dragging) {
        // 놓지 않은 드래그가 있는 채로 언마운트한다.
        await holdRowDrag(page);
      }
      await page.evaluate(() => window.retention.unmount());
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await collectAfterJob(page, session);
      const released = await page.evaluate(() => window.retention.inspect());
      expect(released.cohorts.length).toBeGreaterThan(0);
      for (const cohort of released.cohorts) expect(cohort, cohort.label).toMatchObject({ obsoleteArray: false, obsoleteRows: 0, previousArray: false });
      if (grouped) expect(await page.evaluate(() => window.retention.inspectGroups())).toMatchObject({ retired: 10, groups: 0, arrays: 0, previousArray: false, edits: edited ? 5 : 0, editedRows: 0, editedArrays: 0 });
    } finally {
      await session.detach();
      await page.goto("about:blank");
      await site.close();
    }
  });
}
