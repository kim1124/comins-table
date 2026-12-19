import { expect, test, type Page } from "@playwright/test";
import { startProductionRetention } from "../helpers/production-retention";
import type { ValueFilterRefController } from "../../fixtures/react-retention-consumer/value-filter-ref";

declare global { interface Window { valueFilterRef: ValueFilterRefController } }

test.use({ channel: "chromium", launchOptions: { chromiumSandbox: true } });

// React는 마지막 이벤트 대상의 Fiber와 그 ref를 붙잡는다. 각 ref는 그 요소를 마지막으로 조작해야 시험된다.
const targets = [
  { profile: "value-filter-ref", name: "checkbox Ready", find: (page: Page) => page.getByRole("checkbox", { name: "Ready", exact: true }), calls: 1 },
  { profile: "value-filter-ref", name: "checkbox Select all matching values", find: (page: Page) => page.getByRole("checkbox", { name: "Select all matching values", exact: true }), calls: 1 },
  { profile: "value-filter-ref", name: "searchbox", find: (page: Page) => page.getByRole("searchbox", { name: /search/i }), calls: 0 },
  { profile: "filter-trigger-ref", name: "trigger", find: (page: Page) => page.getByRole("button", { name: "Filter Status", exact: true }), calls: 1, key: "Enter" },
  { profile: "auto-row-ref", name: "automatic height row", find: (page: Page) => page.locator("tr[data-comins-row-auto-height]").first(), calls: 1, key: "Shift" },
];
const builds = [{ name: "", options: {} }, { name: " (force-inlined)", options: { forceInline: true } }, { name: " (built package)", options: { library: true } }];

for (const build of builds) for (const { profile, name, find, calls, key } of targets) test(`native ${profile} ${name}${build.name} releases table data on unmount before another React event @perf @memory-lifetime`, async ({ page, browserName }, testInfo) => {
  expect(browserName).toBe("chromium");
  const site = await startProductionRetention(build.options);
  const cdp = await page.context().newCDPSession(page);
  try {
    await page.goto(site.url + `?profile=${profile}`);
    const origin = await page.evaluate(() => performance.timeOrigin);
    const ready = find(page);
    await expect(ready).toBeVisible();
    // 클릭하면 버튼 안 아이콘이나 셀이 이벤트 대상이 되므로, 요소 자체의 ref는 키보드로 시험한다.
    if (key) { await ready.press(key); await expect(ready).toBeFocused(); } else await ready.click();
    expect(await page.evaluate(() => window.valueFilterRef.inspect())).toEqual({ calls, dataAlive: true, aliveRows: 1000 });
    // 다음 React 이벤트가 마지막 Fiber를 교체하기 전에 public root를 제거한다.
    await page.evaluate(() => window.valueFilterRef.unmount());
    await expect(page.locator(".comins-table")).toHaveCount(0);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    await page.waitForTimeout(1000);
    for (let index = 0; index < 3; index++) await cdp.send("HeapProfiler.collectGarbage");
    const proof = await page.evaluate(() => ({ origin: performance.timeOrigin, ...window.valueFilterRef.inspect() }));
    await testInfo.attach("native-checkbox-data-release", { body: JSON.stringify({ proof, provenance: site.provenance }), contentType: "application/json" });
    expect(proof.origin).toBe(origin);
    expect(proof).toMatchObject({ calls, dataAlive: false, aliveRows: 0 });
  } finally {
    await cdp.detach();
    await page.goto("about:blank");
    await site.close();
  }
});
