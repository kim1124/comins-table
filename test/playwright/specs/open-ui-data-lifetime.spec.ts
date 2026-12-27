import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { collectAfterJob, startProductionRetention } from "../helpers/production-retention";
import type { OpenUiDataLifetimeController } from "../../fixtures/react-retention-consumer/open-ui-data-lifetime";

declare global { interface Window { openUiData: OpenUiDataLifetimeController } }

test.use({ channel: "chromium", launchOptions: { chromiumSandbox: true } });

// 열린 UI가 교체 전 행을 붙잡지 않는지 본다. 교체 뒤에도 열린 사용자 정의 패널은 남는다.
// Fill 메뉴는 교체 때 닫히므로, 교체 뒤 행에서 다시 열고 열린 채로 언마운트한다.
// fixture가 B 배열을 들고 있어 B의 생존만으로는 부족하므로, 교체 뒤 B에만 있는 값을 화면에서 확인한다.
const scenarios = [
  { profile: "custom-filter-panel", async open(page: Page) {
    const panel = page.getByTestId("custom-filter-panel");
    await expect(panel).toBeVisible();
    await panel.getByRole("searchbox", { name: "Search filter values" }).fill("Rea");
    await panel.getByRole("checkbox", { name: "Ready", exact: true }).click();
    await panel.getByTestId("custom-select-all").click();
    await expect.poll(() => page.evaluate(() => window.openUiData.inspect().modelChanges)).toBe(2);
  }, async afterReplace(page: Page) {
    // 이미 고른 값은 새 데이터에 없어도 목록에 남으므로, B에만 있는 값이 나타나는지로 판정한다.
    await expect(page.getByTestId("custom-filter-panel").getByRole("checkbox", { name: "Ready B", exact: true })).toBeVisible();
  },
  async beforeUnmount(page: Page) { await expect(page.getByTestId("custom-filter-panel")).toBeVisible(); } },
  { profile: "fill-menu", async open(page: Page) {
    await page.getByTestId("cell-open-ui-0-status").click();
    await page.getByTestId("cell-open-ui-2-status").click({ modifiers: ["Shift"] });
    await page.getByTestId("fill-handle").click();
    const menu = page.getByRole("dialog", { name: "Fill selection" });
    await expect(menu.getByRole("button", { name: "Fill down", exact: true })).toBeFocused();
  }, async afterReplace(page: Page) {
    await expect(page.getByRole("dialog", { name: "Fill selection" })).toHaveCount(0);
    await expect(page.getByTestId("cell-open-ui-0-status")).toHaveText("Ready B");
  },
  async beforeUnmount(page: Page) {
    await page.getByTestId("cell-open-ui-3-status").click();
    await page.getByTestId("cell-open-ui-5-status").click({ modifiers: ["Shift"] });
    await page.getByTestId("fill-handle").click();
    await expect(page.getByRole("dialog", { name: "Fill selection" }).getByRole("button", { name: "Fill down", exact: true })).toBeFocused();
  } },
] as const;
const builds = [{ name: "production bundle", options: {} }, { name: "force-inlined production bundle", options: { forceInline: true } }, { name: "built package", options: { library: true } }];

async function settle(page: Page, session: CDPSession) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
  await page.waitForTimeout(1000);
  await collectAfterJob(page, session);
}
async function commit(page: Page, action: "replace" | "settle") {
  const before = await page.evaluate(() => window.openUiData.inspect().commits);
  await page.evaluate(action => window.openUiData[action](), action);
  await expect.poll(() => page.evaluate(() => window.openUiData.inspect().commits)).toBe(before + 1);
}

for (const build of builds) for (const scenario of scenarios) test(`${build.name} releases replaced and unmounted rows with open ${scenario.profile} @perf @memory-lifetime`, async ({ page, browserName }, testInfo) => {
  expect(browserName).toBe("chromium");
  const site = await startProductionRetention(build.options);
  let session: CDPSession | undefined;
  try {
    session = await page.context().newCDPSession(page);
    if (build.options.forceInline) {
      expect(site.provenance.inlined.length, "Forced inlining must change the bundle").toBeGreaterThan(0);
      expect(site.provenance.skipped, "Every single-use function must be inlined").toEqual([]);
    }
    await page.goto(site.url + `?profile=${scenario.profile}`);
    const origin = await page.evaluate(() => performance.timeOrigin);
    // 같은 페이지·같은 GC 절차로 강한 보유 검출 → 해제 → 소멸을 먼저 확인한다.
    await page.evaluate(() => window.openUiData.holdCalibration());
    await settle(page, session);
    const calibrationHeld = await page.evaluate(() => window.openUiData.inspect().calibration);
    await page.evaluate(() => window.openUiData.releaseCalibration());
    await settle(page, session);
    const calibrationReleased = await page.evaluate(() => window.openUiData.inspect().calibration);
    expect({ calibrationHeld, calibrationReleased }, "WeakRef calibration").toEqual({ calibrationHeld: true, calibrationReleased: false });
    await scenario.open(page);
    expect(await page.evaluate(() => window.openUiData.inspect())).toMatchObject({ aliveA: 1000, arrayA: true });

    await commit(page, "replace");
    await scenario.afterReplace(page);
    await commit(page, "settle");
    await settle(page, session);
    const replaced = await page.evaluate(() => ({ origin: performance.timeOrigin, ...window.openUiData.inspect() }));

    await scenario.beforeUnmount(page);
    await page.evaluate(() => window.openUiData.unmount());
    await expect(page.locator(".comins-table")).toHaveCount(0);
    await settle(page, session);
    const unmounted = await page.evaluate(() => ({ origin: performance.timeOrigin, ...window.openUiData.inspect() }));
    await testInfo.attach("open-ui-data-lifetime", { body: JSON.stringify({ calibration: { held: calibrationHeld, released: calibrationReleased }, replaced, unmounted, provenance: site.provenance }), contentType: "application/json" });

    expect(replaced.origin).toBe(origin);
    expect(replaced, "rows replaced while the UI was open").toMatchObject({ aliveA: 0, arrayA: false, aliveB: 1000 });
    expect(unmounted.origin).toBe(origin);
    expect(unmounted, "rows after unmount").toMatchObject({ aliveA: 0, arrayA: false, aliveB: 0, arrayB: false, arrayFinal: false });
  } finally {
    try {
      await session?.detach();
      await page.goto("about:blank");
    } finally {
      await site.close();
    }
  }
});
