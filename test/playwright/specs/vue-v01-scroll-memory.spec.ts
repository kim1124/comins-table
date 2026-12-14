import { expect, test, type Locator, type Page, type TestInfo } from '@playwright/test';
import { initializePlaygroundLocale } from '../helpers/playground-locale';
import { bodyViewport, collectVueDiagnostics, dataRows, numericRow } from '../helpers/vue-async';

// A controlled native-scrollbar measurement environment, not the default overlay-scrollbar/theme matrix.
test.use({ headless: false, viewport: { width: 1280, height: 900 } });
test.beforeEach(async ({ page }) => initializePlaygroundLocale(page, 'en'));
const environment = { framework: 'Vue', browser: 'Chromium', headed: true, nativeScrollbarWidth: 24,
  scope: 'Official Vue routes inside the shared React documentation shell',
  limits: 'Local bounded audit; no other browser/OS coverage or full leak-proof claim' };
async function attach(testInfo: TestInfo, name: string, value: unknown) {
  await testInfo.attach(name, { body: JSON.stringify({ environment, value }, null, 2), contentType: 'application/json' });
}
async function paint(page: Page) {
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}
async function settle(viewport: Locator) {
  await expect.poll(() => viewport.evaluate(async element => {
    const read = () => `${element.scrollTop}:${element.scrollHeight}:${element.querySelector('tr[data-comins-row-key]')?.getBoundingClientRect().top}`;
    const before = read(); await new Promise(requestAnimationFrame); await new Promise(requestAnimationFrame); return before === read();
  })).toBe(true);
}
async function exposeNativeScrollbar(page: Page, tableId: string) {
  await page.addStyleTag({ content: `
    [data-testid="${tableId}"] .comins-table__body-viewport {
      overflow-y: scroll !important; scrollbar-gutter: stable; scrollbar-color: auto !important; scrollbar-width: auto !important;
    }
    [data-testid="${tableId}"] .comins-table__body-viewport::-webkit-scrollbar { width: 24px; height: 24px; }
    [data-testid="${tableId}"] .comins-table__body-viewport::-webkit-scrollbar-button { display: none; }
    [data-testid="${tableId}"] .comins-table__body-viewport::-webkit-scrollbar-thumb { min-height: 28px; background: #555; border: 0; }
  ` });
}
async function rendered(viewport: Locator) {
  return viewport.evaluate(element => {
    const rows = Array.from(element.querySelectorAll<HTMLElement>('tr[data-comins-row-key^="data:number:"]'));
    return { scrollTop: element.scrollTop, maxScroll: element.scrollHeight - element.clientHeight,
      first: Number(rows[0]?.dataset.cominsRowKey?.slice('data:number:'.length) ?? -1),
      last: Number(rows.at(-1)?.dataset.cominsRowKey?.slice('data:number:'.length) ?? -1), rows: rows.length };
  });
}
async function nativeThumb(page: Page, viewport: Locator, ratio: number, testInfo: TestInfo, correctionId?: number) {
  await viewport.evaluate(element => element.scrollIntoView({ block: 'center', inline: 'nearest' })); await paint(page);
  const box = await viewport.boundingBox(); expect(box).not.toBeNull();
  const metrics = await viewport.evaluate(element => {
    const style = getComputedStyle(element), rect = element.getBoundingClientRect();
    const rightBorder = Number.parseFloat(style.borderRightWidth) || 0, leftBorder = Number.parseFloat(style.borderLeftWidth) || 0;
    const gutter = element.offsetWidth - element.clientWidth - rightBorder - leftBorder;
    return { clientHeight: element.clientHeight, scrollHeight: element.scrollHeight, scrollTop: element.scrollTop,
      gutter, rightBorder, topInset: element.clientTop, direction: style.direction,
      owner: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }, window: { width: innerWidth, height: innerHeight } };
  });
  await attach(testInfo, 'native-track-attempt', { requestedRatio: ratio, box, metrics });
  if (metrics.gutter <= 0) {
    testInfo.annotations.push({ type: 'environment-blocked', description: 'Native scrollbar gutter was not exposed; no thumb coverage and no script/wheel substitute.' });
  }
  expect(metrics.gutter, 'Environment unverified: a painted native gutter is required').toBeGreaterThan(0);
  expect(metrics.direction).toBe('ltr'); expect(metrics.scrollHeight).toBeGreaterThan(metrics.clientHeight);
  expect(metrics.owner.top).toBeGreaterThanOrEqual(0); expect(metrics.owner.bottom).toBeLessThanOrEqual(metrics.window.height);
  expect(metrics.owner.left).toBeGreaterThanOrEqual(0); expect(metrics.owner.right).toBeLessThanOrEqual(metrics.window.width);
  const trackTop = box!.y + metrics.topInset, trackHeight = metrics.clientHeight;
  const thumbHeight = Math.min(trackHeight, Math.max(28, metrics.clientHeight / metrics.scrollHeight * trackHeight));
  const travel = trackHeight - thumbHeight, maximum = metrics.scrollHeight - metrics.clientHeight;
  const x = box!.x + box!.width - metrics.rightBorder - metrics.gutter / 2;
  const start = trackTop + thumbHeight / 2 + metrics.scrollTop / maximum * travel;
  const end = ratio === 1 ? trackTop + trackHeight - 1 : ratio === 0 ? trackTop + 1
    : trackTop + thumbHeight / 2 + ratio * travel;
  expect(travel).toBeGreaterThan(0);
  expect(x).toBeGreaterThan(metrics.owner.right - metrics.rightBorder - metrics.gutter);
  expect(x).toBeLessThan(metrics.owner.right - metrics.rightBorder);
  const hit = await viewport.evaluate((owner, point) => {
    const element = owner.ownerDocument.elementFromPoint(point.x, point.y);
    // Native scrollbar pseudo-elements do not have independent DOM nodes; record the DOM hit, not a fabricated thumb element.
    return { tag: element?.tagName ?? null, class: element?.getAttribute('class') ?? null, ownerContainsHit: element !== null && owner.contains(element) };
  }, { x, y: start });
  const before = await rendered(viewport);
  const correctionBefore = correctionId === undefined ? undefined : await endpointSnapshot(viewport, correctionId, ratio === 0 ? 'start' : 'end');
  if (correctionBefore) expect(correctionBefore.row).not.toBeNull();
  await page.mouse.move(x, start); await page.mouse.down();
  try { await page.mouse.move(x, end, { steps: 45 }); } finally { await page.mouse.up(); }
  await attach(testInfo, 'native-mouse-phase', { requestedRatio: ratio, correction: correctionId !== undefined, before, afterPointerUp: await rendered(viewport),
    endpointAfterPointerUp: correctionId === undefined ? undefined : await endpointSnapshot(viewport, correctionId, ratio === 0 ? 'start' : 'end') });
  // This phase contains no wheel or scrollTop assignment. Movement must come from the native thumb itself.
  await expect.poll(() => viewport.evaluate((element, previous) => Math.abs(element.scrollTop - previous), before.scrollTop)).toBeGreaterThan(1);
  if (correctionBefore) {
    // A second end gesture can stay inside the same rendered window. Prove actual scroll and row geometry movement instead.
    await expect.poll(async () => {
      const current = await endpointSnapshot(viewport, correctionId!, ratio === 0 ? 'start' : 'end');
      return current.row ? Math.max(Math.abs(current.row.top - correctionBefore.row!.top), Math.abs(current.row.bottom - correctionBefore.row!.bottom)) : 0;
    }).toBeGreaterThan(1);
  } else await expect.poll(async () => (await rendered(viewport)).first).not.toBe(before.first);
  await settle(viewport);
  const after = await rendered(viewport);
  const evidence = { requestedRatio: ratio, correction: correctionId !== undefined, correctionBefore, metrics,
    thumb: { x, startY: start, endY: end, height: thumbHeight, travel }, hit, before, after };
  await attach(testInfo, `native-thumb-${ratio}`, evidence); return evidence;
}
async function endpointSnapshot(viewport: Locator, id: number, edge: 'start' | 'end') {
  return viewport.evaluate((element, target) => {
    const rect = element.getBoundingClientRect();
    const clip = { top: rect.top + element.clientTop, bottom: rect.top + element.clientTop + element.clientHeight,
      left: rect.left + element.clientLeft, right: rect.left + element.clientLeft + element.clientWidth };
    const owner = element.querySelector<HTMLElement>(`tr[data-comins-row-key="data:number:${target.id}"]`);
    const bounds = owner?.getBoundingClientRect();
    const row = bounds ? { top: bounds.top, bottom: bounds.bottom, left: bounds.left, right: bounds.right, height: bounds.height } : null;
    const intersectionHeight = row ? Math.max(0, Math.min(row.bottom, clip.bottom) - Math.max(row.top, clip.top)) : 0;
    const intersectionWidth = row ? Math.max(0, Math.min(row.right, clip.right) - Math.max(row.left, clip.left)) : 0;
    const point = row && intersectionHeight > 0 && intersectionWidth > 0
      ? { x: (Math.max(row.left, clip.left) + Math.min(row.right, clip.right)) / 2,
        y: (Math.max(row.top, clip.top) + Math.min(row.bottom, clip.bottom)) / 2 } : null;
    const hit = point ? element.ownerDocument.elementFromPoint(point.x, point.y) : null;
    const maxScroll = element.scrollHeight - element.clientHeight;
    return { id: target.id, edge: target.edge, observedAt: performance.now(), scrollTop: element.scrollTop, maxScroll,
      distanceToEdge: Math.abs(target.edge === 'start' ? element.scrollTop : maxScroll - element.scrollTop), clip, row,
      fitsVertically: row !== null && row.height <= element.clientHeight,
      fullyVisibleVertically: row !== null && row.top >= clip.top - 1 && row.bottom <= clip.bottom + 1,
      intersectionHeight, intersectionWidth, point, hitTag: hit?.tagName ?? null, rowContainsHit: owner !== null && hit !== null && owner.contains(hit),
      placeholders: element.querySelectorAll('[data-comins-viewport-placeholder]').length };
  }, { id, edge });
}
type EndpointSnapshot = Awaited<ReturnType<typeof endpointSnapshot>>;
function endpointReached(value: EndpointSnapshot) {
  // CSSOM scroll extents are integer-rounded while scrollTop/rectangles can be fractional: use the existing 1 CSS px geometry bound.
  return value.distanceToEdge <= 1 && value.placeholders === 0 && value.fitsVertically && value.fullyVisibleVertically
    && value.intersectionHeight > 0 && value.intersectionWidth > 0 && value.rowContainsHit;
}
function assertEndpoint(value: EndpointSnapshot) {
  const context = JSON.stringify(value);
  expect(value.row, context).not.toBeNull(); expect(value.distanceToEdge, context).toBeLessThanOrEqual(1);
  expect(value.placeholders, context).toBe(0); expect(value.fitsVertically, context).toBe(true);
  expect(value.fullyVisibleVertically, context).toBe(true);
  expect(value.intersectionHeight, context).toBeGreaterThan(0); expect(value.intersectionWidth, context).toBeGreaterThan(0);
  expect(value.rowContainsHit, context).toBe(true);
}
async function nativeEndpoint(page: Page, table: Locator, viewport: Locator, id: number, ratio: 0 | 1, testInfo: TestInfo) {
  const edge = ratio === 0 ? 'start' : 'end';
  const attempts: Array<{ before: EndpointSnapshot; gesture: Awaited<ReturnType<typeof nativeThumb>>; stableSamples: EndpointSnapshot[] }> = [];
  try {
    // One additional gesture is justified by the observed estimate/measurement extent change; never increase this to hide nonconvergence.
    for (let attempt = 0; attempt < 2; attempt++) {
      const before = await endpointSnapshot(viewport, id, edge);
      const gesture = await nativeThumb(page, viewport, ratio, testInfo, attempt === 0 ? undefined : id);
      await expect(table.locator('[data-comins-viewport-placeholder]')).toHaveCount(0);
      await expect(numericRow(table, id)).toBeAttached(); await settle(viewport);
      const stableSamples = [await endpointSnapshot(viewport, id, edge)];
      for (let sample = 0; sample < 3; sample++) { await paint(page); stableSamples.push(await endpointSnapshot(viewport, id, edge)); }
      attempts.push({ before, gesture, stableSamples });
      if (stableSamples.every(endpointReached)) {
        stableSamples.forEach(assertEndpoint); return stableSamples.at(-1)!;
      }
      if (attempt === 0) {
        const originalMax = gesture.metrics.scrollHeight - gesture.metrics.clientHeight;
        expect(Math.abs(stableSamples.at(-1)!.maxScroll - originalMax),
          'Only a measured extent change permits one additional native end gesture').toBeGreaterThan(1);
      }
    }
    assertEndpoint(attempts.at(-1)!.stableSamples.at(-1)!);
    throw new Error('Endpoint did not remain inside the real clip after at most two native gestures');
  } finally {
    await attach(testInfo, `native-${edge}-clip-proof-${id}`, { maximumGestures: 2, attempts,
      scope: 'Small endpoint rows must fit fully inside the actual content clip, hit-test to that row, and be within 1 CSS px of the live scroll edge.',
      limitation: 'One-gesture automatic endpoint pinning after dynamic remeasurement is not established; at most one extra genuine native gesture is allowed.' });
  }
}
async function contiguous(viewport: Locator, bound: number) {
  const geometry = await viewport.evaluate(element => {
    const rect = element.getBoundingClientRect(), top = rect.top + element.clientTop, bottom = top + element.clientHeight;
    const rows = Array.from(element.querySelectorAll<HTMLElement>('tr[data-comins-row-key^="data:number:"]')).map(row => {
      const bounds = row.getBoundingClientRect(); return { id: Number(row.dataset.cominsRowKey!.slice('data:number:'.length)), top: bounds.top, bottom: bounds.bottom };
    });
    return { rows, top, bottom };
  });
  expect(geometry.rows.length).toBeGreaterThan(0); expect(geometry.rows.length).toBeLessThan(bound);
  expect(geometry.rows[0]!.top).toBeLessThanOrEqual(geometry.top + 1);
  expect(geometry.rows.at(-1)!.bottom).toBeGreaterThanOrEqual(geometry.bottom - 1);
  for (let index = 1; index < geometry.rows.length; index++) {
    expect(geometry.rows[index]!.id).toBe(geometry.rows[index - 1]!.id + 1);
    expect(Math.abs(geometry.rows[index]!.top - geometry.rows[index - 1]!.bottom)).toBeLessThanOrEqual(1);
  }
  return geometry;
}
async function wheelLatency(page: Page, viewport: Locator, delta: number) {
  const durations: number[] = []; let timeoutCount = 0;
  await viewport.hover();
  for (let sample = 0; sample < 6; sample++) {
    const before = await rendered(viewport), started = performance.now(); await page.mouse.wheel(0, delta);
    const changed = await page.waitForFunction(previous => {
      const element = document.querySelector<HTMLElement>('[data-testid="data-table-viewport"] .comins-table__body-viewport');
      const row = element?.querySelector<HTMLElement>('tr[data-comins-row-key^="data:number:"]');
      const first = Number(row?.dataset.cominsRowKey?.slice('data:number:'.length) ?? -1);
      return element !== null && (first !== previous.first || Math.abs(element.scrollTop - previous.scrollTop) > 1);
    }, before, { timeout: 1200 }).then(() => true).catch(() => false);
    if (!changed) timeoutCount++; durations.push(performance.now() - started);
    await settle(viewport);
  }
  const sorted = [...durations].sort((a, b) => a - b);
  return { measurement: 'scroll-or-first-rendered-row change, including browser IPC; not paint-only latency', durations,
    average: durations.reduce((sum, value) => sum + value, 0) / durations.length, p95: sorted[Math.ceil(sorted.length * .95) - 1]!, timeoutCount };
}

test('Vue native thumb alone reaches both 100000-row ends and retains subsequent wheel updates @perf', async ({ page, browserName }, testInfo) => {
  test.setTimeout(90_000); expect(browserName, 'This CDP/native-thumb measurement requires Chromium').toBe('chromium');
  const issues = collectVueDiagnostics(page); await page.goto('/vue/performance/virtualization?fixture=row-detail-fixed');
  const table = page.getByTestId('data-table-viewport'), viewport = bodyViewport(table);
  await expect(numericRow(table, 0)).toBeVisible(); await exposeNativeScrollbar(page, 'data-table-viewport');
  await nativeThumb(page, viewport, .25, testInfo); await contiguous(viewport, 40);
  const baseline = await wheelLatency(page, viewport, 180);
  await nativeEndpoint(page, table, viewport, 99999, 1, testInfo); await expect(numericRow(table, 99999)).toContainText('Data 100000');
  await contiguous(viewport, 40);
  const afterDrag = await wheelLatency(page, viewport, -180);
  expect(afterDrag.timeoutCount).toBe(0); expect(baseline.timeoutCount).toBe(0);
  expect(afterDrag.average).toBeLessThanOrEqual(Math.max(48, baseline.average * 1.35));
  expect(afterDrag.p95).toBeLessThanOrEqual(Math.max(72, baseline.p95 * 1.35));
  await contiguous(viewport, 40); await nativeEndpoint(page, table, viewport, 0, 0, testInfo); await expect(numericRow(table, 0)).toBeVisible();
  await contiguous(viewport, 40); await attach(testInfo, 'wheel-baseline-and-after-thumb', { baseline, afterDrag });
  await table.screenshot({ path: testInfo.outputPath('vue-native-thumb-return-top.png') }); expect(issues).toEqual([]);
});

test('Vue sparse native thumb retains a remeasured anchor and the contiguous millionth-row window @perf', async ({ page, browserName }, testInfo) => {
  test.setTimeout(90_000); expect(browserName).toBe('chromium'); const issues = collectVueDiagnostics(page);
  await page.goto('/vue/performance/viewport-datasource');
  const table = page.getByTestId('viewport-datasource-viewport'), viewport = bodyViewport(table);
  await expect(numericRow(table, 0)).toBeVisible(); await exposeNativeScrollbar(page, 'viewport-datasource-viewport');
  await nativeThumb(page, viewport, .5, testInfo); await expect(table.locator('[data-comins-viewport-placeholder]')).toHaveCount(0); await settle(viewport);
  await contiguous(viewport, 70);
  const anchor = await viewport.evaluate(element => {
    const top = element.getBoundingClientRect().top + element.clientTop;
    const row = Array.from(element.querySelectorAll<HTMLElement>('tr[data-comins-row-key^="data:number:"]')).find(row => row.getBoundingClientRect().bottom > top)!;
    return { key: row.dataset.cominsRowKey!, height: row.getBoundingClientRect().height, offset: row.getBoundingClientRect().top - top };
  });
  await page.getByTestId('viewport-content').click();
  const owner = table.locator(`tr[data-comins-row-key="${anchor.key}"]`);
  await expect.poll(() => owner.evaluate(row => row.getBoundingClientRect().height)).toBeGreaterThan(anchor.height + 30);
  await expect.poll(() => owner.evaluate((row, offset) => {
    const viewport = row.closest<HTMLElement>('.comins-table__body-viewport')!;
    return Math.abs(row.getBoundingClientRect().top - viewport.getBoundingClientRect().top - viewport.clientTop - offset);
  }, anchor.offset)).toBeLessThanOrEqual(1);
  await contiguous(viewport, 70); const endpoint = await nativeEndpoint(page, table, viewport, 999999, 1, testInfo);
  await expect(numericRow(table, 999999)).toBeVisible(); await expect(table.locator('[data-comins-viewport-placeholder]')).toHaveCount(0);
  await settle(viewport); const last = await contiguous(viewport, 70);
  const cached = Number((await page.getByTestId('viewport-cache-state').textContent())!.match(/Cached:\s*(\d+)/u)![1]); expect(cached).toBeLessThanOrEqual(1200);
  await attach(testInfo, 'sparse-anchor-and-last-window', { anchor, last, cached, endpoint });
  await table.screenshot({ path: testInfo.outputPath('vue-native-million-last-row.png') }); expect(issues).toEqual([]);
});

type MemorySnapshot = { step: string; documents: number; nodes: number; listeners: number; heapBytes: number; liveElements: number; path: string; basicRows: number; observedAt: number };
async function memory(page: Page, step: string): Promise<MemorySnapshot> {
  await page.evaluate(() => new Promise<void>(resolve => setTimeout(resolve, 0)));
  await paint(page); const session = await page.context().newCDPSession(page);
  try {
    await session.send('HeapProfiler.enable'); await session.send('HeapProfiler.collectGarbage'); await session.send('HeapProfiler.collectGarbage');
    await session.send('Performance.enable');
    const [dom, metrics] = await Promise.all([session.send('Memory.getDOMCounters'), session.send('Performance.getMetrics')]);
    const heap = metrics.metrics.find(metric => metric.name === 'JSHeapUsedSize'); expect(heap).toBeDefined();
    const screen = await page.evaluate(() => ({ liveElements: document.querySelectorAll('*').length, path: location.pathname,
      basicRows: document.querySelectorAll('[data-testid="data-table-viewport"] tr[data-comins-row-data-index]').length, observedAt: performance.now() }));
    expect(screen.path).toBe('/vue/docs/getting-started'); expect(screen.basicRows).toBe(30); expect(heap!.value).toBeGreaterThan(0);
    return { step, documents: dom.documents, nodes: dom.nodes, listeners: dom.jsEventListeners, heapBytes: heap!.value, ...screen };
  } finally { await session.detach(); }
}
async function devtoolsState(page: Page, step: string) {
  return page.evaluate(step => {
    const replay: unknown = Reflect.get(window, '__VUE_DEVTOOLS_HOOK_REPLAY__');
    return { step, at: performance.now(), path: location.pathname,
      hookPresent: Boolean(Reflect.get(window, '__VUE_DEVTOOLS_GLOBAL_HOOK__')),
      replay: Array.isArray(replay) ? 'array' : replay === null ? 'null' : replay === undefined ? 'absent' : 'other',
      replayLength: Array.isArray(replay) ? replay.length : null };
  }, step);
}
async function devtoolsReady(page: Page, observations: Awaited<ReturnType<typeof devtoolsState>>[]) {
  const before = await devtoolsState(page, 'after-warmup-before-readiness'); observations.push(before);
  // Vue's development runtime holds component instances for late DevTools injection for 3000ms.
  // GC cannot release that strong buffer. Observe its natural expiry; never install a hook or clear it.
  if (before.replay === 'array') {
    const ready = await page.waitForFunction(() => Reflect.get(window, '__VUE_DEVTOOLS_HOOK_REPLAY__') === null, undefined, { timeout: 5000 });
    await ready.dispose();
  }
  const after = await devtoolsState(page, 'after-natural-devtools-readiness'); observations.push(after);
  expect(after.replay, 'Measurement unverified: Vue DevTools late-injection buffer is still pending').not.toBe('array');
}
async function validBaseline(page: Page, observations: MemorySnapshot[]): Promise<MemorySnapshot> {
  // Readiness is independent of stability: an unexpired DevTools buffer can be stably inflated.
  // Once ready, require three consecutive same-screen samples; at most eight samples, no extremum selection.
  for (let attempt = 1; attempt <= 8; attempt++) {
    observations.push(await memory(page, `ready-baseline-${attempt}`));
    const recent = observations.slice(-3); if (recent.length < 3) continue;
    const last = recent[2]!;
    const sameCounters = recent.every(value => value.nodes === last.nodes && value.listeners === last.listeners
      && value.documents === last.documents && value.liveElements === last.liveElements);
    const heaps = recent.map(value => value.heapBytes);
    if (sameCounters && Math.max(...heaps) / Math.min(...heaps) <= 1.1) return last;
  }
  throw new Error(`Measurement unverified: no valid warmed baseline within eight samples: ${JSON.stringify(observations)}`);
}
async function spa(page: Page, path: string) {
  await page.locator(`.docs-sidebar__link[href="/vue/${path}"]`).click(); await expect(page).toHaveURL(new RegExp(`/vue/${path}$`, 'u'));
}
async function basic(page: Page) {
  await spa(page, 'docs/getting-started'); await expect(dataRows(page.getByTestId('data-table-viewport'))).toHaveCount(30);
}
async function lifecycle(page: Page) {
  await spa(page, 'performance/virtualization');
  const body = page.getByTestId('data-table-viewport'); await expect(numericRow(body, 0)).toBeVisible();
  await bodyViewport(body).hover(); await page.mouse.wheel(0, 2400);
  await expect.poll(() => rendered(bodyViewport(body)).then(value => value.first)).toBeGreaterThan(0); expect(await dataRows(body).count()).toBeLessThan(40);
  await spa(page, 'performance/auto-row-height');
  const auto = page.getByTestId('auto-height-viewport'), first = numericRow(auto, 0); await expect(first).toBeVisible();
  const height = await first.evaluate(row => row.getBoundingClientRect().height);
  await auto.getByTestId('renderer-resize').click(); await expect.poll(() => first.evaluate(row => row.getBoundingClientRect().height)).toBeGreaterThan(height + 40);
  await spa(page, 'examples/row-expand');
  const detail = page.getByTestId('vue-row-expand-auto'); await detail.getByRole('button', { name: 'Toggle row detail', exact: true }).first().click();
  await detail.getByTestId('auto-detail-grow-auto-1').click(); await expect(detail.getByTestId('auto-detail-grown-content')).toBeVisible();
  await spa(page, 'examples/column-filtering'); await expect(page.getByTestId('auto-detail-grown-content')).toHaveCount(0);
  const filter = page.getByTestId('vue-column-filtering-controlled'), trigger = filter.getByRole('button', { name: 'Filter name', exact: true });
  await trigger.click(); await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  const id = await trigger.getAttribute('aria-controls'); expect(id).toBeTruthy();
  const popup = page.locator(`[id="${id}"]`); await expect(popup).toBeVisible();
  const removed = await filter.elementHandle(); expect(removed).not.toBeNull();
  await basic(page); await expect(popup).toHaveCount(0); await expect(page.locator('.comins-table__row-detail')).toHaveCount(0);
  // Observe disconnection, then release this test's own handle before collecting heap/DOM counters.
  try { expect(await removed!.evaluate(element => element.isConnected)).toBe(false); } finally { await removed!.dispose(); }
}
function slope(values: number[]) {
  if (values.length < 2) return null;
  const middle = (values.length - 1) / 2, mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return values.reduce((sum, value, index) => sum + (index - middle) * (value - mean), 0)
    / values.reduce((sum, _value, index) => sum + (index - middle) ** 2, 0);
}

test('Vue warmed same-document lifecycles recover DOM/listener/heap counters over five bounded cycles @perf', async ({ page, browserName }, testInfo) => {
  test.setTimeout(120_000); expect(browserName).toBe('chromium'); const issues = collectVueDiagnostics(page);
  await page.goto('/vue/docs/getting-started'); await expect(dataRows(page.getByTestId('data-table-viewport'))).toHaveCount(30);
  const readiness = [await devtoolsState(page, 'first-vue-basic-observation')];
  const documentToken = await page.evaluate(() => { const token = crypto.randomUUID(); Reflect.set(window, 'vueV01DocumentToken', token); return token; });
  const baselineSamples: MemorySnapshot[] = [], samples: MemorySnapshot[] = [];
  let baseline: MemorySnapshot | undefined;
  try {
    await lifecycle(page); await devtoolsReady(page, readiness);
    expect(await page.evaluate(() => Reflect.get(window, 'vueV01DocumentToken'))).toBe(documentToken);
    baseline = await validBaseline(page, baselineSamples);
    for (let cycle = 1; cycle <= 5; cycle++) {
      await lifecycle(page); expect(await page.evaluate(() => Reflect.get(window, 'vueV01DocumentToken'))).toBe(documentToken);
      const current = await memory(page, `cycle-${cycle}-basic`); samples.push(current);
      const context = JSON.stringify({ baseline, current, cycle });
      // Reuse the full-audit recovery budget against the fixed, ready baseline; no long-duration slope acceptance limit.
      expect(current.nodes, context).toBeLessThanOrEqual(Math.ceil(baseline.nodes * 1.1));
      expect(current.listeners, context).toBeLessThanOrEqual(Math.ceil(baseline.listeners * 1.1));
      expect(current.heapBytes, context).toBeLessThanOrEqual(Math.ceil(baseline.heapBytes * 1.1));
      expect(current.documents, context).toBe(baseline.documents);
    }
    expect(issues).toEqual([]);
  } finally {
    const diagnosticSlopes = (series: MemorySnapshot[]) => ({ heapBytes: slope(series.map(value => value.heapBytes)),
      nodes: slope(series.map(value => value.nodes)), listeners: slope(series.map(value => value.listeners)) });
    await attach(testInfo, 'bounded-memory-audit', { warmupCycles: 1, measuredCycles: 5, gcPerSnapshot: 2, recoveryMultiplier: 1.1,
      readiness, readinessTimeoutMs: 5000, baselineValidity: { consecutive: 3, maximumSamples: 8, exactCounters: ['nodes', 'listeners', 'documents', 'liveElements'],
        maximumHeapRatio: 1.1, selection: 'last sample of the first valid consecutive triple after natural DevTools readiness' },
      baselineSamples, baseline: baseline ?? null, samples,
      diagnosticSlopePerCycle: { measuredCyclesOnly: diagnosticSlopes(samples), includingBaseline: diagnosticSlopes(baseline ? [baseline, ...samples] : samples) },
      limitations: 'Vue development-build SPA routes inside the shared React docs shell. Natural DevTools buffer expiry is measurement preparation, not a product leak fix. Slopes are diagnostic only. CDP nodes and liveElements are separate; their difference is not detached-node count. Removed handles are disposed before GC. No heap-retainer-path or long-duration leak-proof claim.' });
  }
});
