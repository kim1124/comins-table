import { expect, test } from "@playwright/test";
import type { RetentionController } from "../../fixtures/react-retention-consumer/main";
import { collectAfterJob, startProductionRetention } from "../helpers/production-retention";

declare global { interface Window { retention: RetentionController } }

// 소비자 압축기는 한 번만 호출되는 함수를 렌더 안으로 합칠 수 있다. 그래도 이전 데이터가 남지 않아야 한다.
const cases = [false, true].flatMap(library => (["basic", "paths", "tree", "public"] as const).map(scenario => ({ scenario, library })));

for (const { scenario, library } of cases) {
  test(`${library ? "built package" : "force-inlined production bundle"} releases replaced and unmounted data: ${scenario} @perf @memory-lifetime`, async ({ page }, testInfo) => {
    const site = await startProductionRetention({ forceInline: !library, library });
    const session = await page.context().newCDPSession(page);
    try {
      if (!library) {
        const { inlined, skipped } = site.provenance;
        expect(inlined.length, "Forced inlining must change the bundle").toBeGreaterThan(0);
        expect(skipped, "Every single-use function must be inlined").toEqual([]);
      }
      await page.goto(`${site.url}?profile=basic${scenario === "basic" ? "" : `&${scenario}`}`);
      await expect.poll(() => page.evaluate(() => window.retention?.status().commit ?? 0)).toBe(1);
      await page.evaluate(() => window.retention.releaseControl());
      for (const label of ["A2", "B1", "B2", "settle1", "settle2"]) {
        const before = await page.evaluate(() => window.retention.status().commit);
        await page.evaluate(label => {
          if (label.startsWith("settle")) window.retention.fresh(label, label === "settle1");
          else window.retention.replace(label[0]!, label);
        }, label);
        await expect.poll(() => page.evaluate(() => window.retention.status().commit)).toBe(before + 1);
        await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 50)));
      }
      await collectAfterJob(page, session);
      const snapshot = await page.evaluate(() => window.retention.inspect());
      await testInfo.attach("force-inline-retention", { body: JSON.stringify({ snapshot, provenance: site.provenance }), contentType: "application/json" });
      expect(snapshot.controlAlive).toBe(false);
      expect(snapshot.currentArrayAlive).toBe(true);
      expect(snapshot.cohorts.length).toBeGreaterThan(0);
      for (const cohort of snapshot.cohorts) expect(cohort, cohort.label).toMatchObject({ obsoleteArray: false, obsoleteRows: 0 });
      // paths는 소비자가 imperative handle을 계속 보유한 채 언마운트한다.
      expect(await page.evaluate(() => window.retention.handleHeld())).toBe(scenario === "paths");
      await page.evaluate(() => window.retention.unmount());
      await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
      await collectAfterJob(page, session);
      const released = await page.evaluate(() => window.retention.inspect());
      expect(released.cohorts.length).toBeGreaterThan(0);
      for (const cohort of released.cohorts) expect(cohort, cohort.label).toMatchObject({ obsoleteArray: false, obsoleteRows: 0, previousArray: false });
    } finally {
      await session.detach();
      await page.goto("about:blank");
      await site.close();
    }
  });
}
