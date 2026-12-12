// node bench/runner/run.mjs [--smoke] [--only=lifetime|count|bytes|maxopt] [--modes=a,b] [--repeats=3] [--out=name] [--js-flags=--max-opt=1] [--feature=name] [--no-focus-reset] [--src=folder]
import { spawnSync } from "node:child_process";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { launch } from "./browser.mjs";
import { buildVariant, cache, modes as allModes, worktree } from "./build.mjs";
import { renderReport } from "./report.mjs";
import { RULES, scoreByteFloor, scoreBytes, scoreGrowth, scoreLegacy, scoreRetired } from "./score.mjs";
import { serve } from "./serve.mjs";
import { summarizeSnapshot, takeSnapshot } from "./snapshot.mjs";
import { createDriver } from "./workload.mjs";

const option = (name, fallback) => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const smoke = process.argv.includes("--smoke");
const only = option("only", "all");
const feature = option("feature", "column-groups");
// 출력 이름마다 빌드를 나눠, 진행 중인 다른 실행이 제공하는 파일을 덮지 않는다.
const out = option("out", smoke ? "smoke" : "pilot");
const jsFlags = option("js-flags");
const source = option("src");
const saveAlways = process.argv.includes("--save");
const focusReset = !process.argv.includes("--no-focus-reset");
const modes = option("modes", allModes.join(",")).split(",");
const repeats = Number(option("repeats", smoke ? 1 : 3));
// V8의 AllocationSite 원형 객체가 10~11번째 사이클까지 늘어난 뒤 멈추므로 15회 예열한다.
const warmup = Number(option("warmup", 15));
const countPlan = { warmup, cycles: smoke ? 6 : 30 };
const bytePlan = { warmup, cycles: smoke ? 40 : 300, every: 10 };
const legacySteps = [0, 10, 50, 100, 200, 300];
const directory = path.join(cache, out);
const sum = object => Object.values(object).reduce((a, b) => a + b, 0);

async function counters(session) {
  for (let i = 0; i < 3; i += 1) await session.send("HeapProfiler.collectGarbage");
  const dom = await session.send("Memory.getDOMCounters");
  const { metrics } = await session.send("Performance.getMetrics");
  return { ...dom, heap: metrics.find(metric => metric.name === "JSHeapUsedSize").value };
}

async function probe(session, expression = "__bench.read()") {
  const result = await session.send("Runtime.evaluate", { expression, returnByValue: true });
  if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails));
  return result.result.value === undefined ? undefined : JSON.parse(result.result.value);
}

async function withPage(dist, jsFlags, body) {
  const server = await serve(dist);
  const browser = await launch(jsFlags);
  const errors = [];
  let driver;
  try {
    const { session } = browser;
    session.on("Runtime.exceptionThrown", event => errors.push(event.exceptionDetails.exception?.description ?? event.exceptionDetails.text));
    session.on("Log.entryAdded", ({ entry }) => { if (entry.level === "error") errors.push(entry.text); });
    for (const domain of ["Page", "Performance", "HeapProfiler", "Log"]) await session.send(`${domain}.enable`);
    await session.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false });
    await session.send("Page.navigate", { url: `http://127.0.0.1:${server.port}/empty` });
    driver = createDriver(browser.open, feature, focusReset);
    await driver.until('[data-page="empty"]');
    const { frameTree } = await session.send("Page.getFrameTree");
    const loader = frameTree.frame.loaderId;
    const result = await body(session, driver);
    const { frameTree: after } = await session.send("Page.getFrameTree");
    if (after.frame.loaderId !== loader) throw new Error("Document changed during run");
    if (errors.length) throw new Error(`Browser errors: ${errors.join("; ")}`);
    return { browser: browser.version, v8: browser.v8, port: server.port, flagWarnings: browser.stderr().split("\n").filter(line => /illegal|unrecognized.*flag/iu.test(line)), ...result };
  } catch (error) {
    const shot = await browser.session.send("Page.captureScreenshot", { format: "png" }).catch(() => undefined);
    if (shot) await writeFile(path.join(directory, "error.png"), Buffer.from(shot.data, "base64"));
    throw error;
  } finally {
    await driver?.release();
    await browser.session.close();
    await browser.close();
    await server.close();
  }
}

async function saveOnFail(scores, files) {
  if (!saveAlways && !Object.values(scores).some(score => score.fail)) return [];
  const saved = [];
  for (const [label, text] of files) {
    const file = path.join(directory, `${label}.heapsnapshot.gz`);
    await writeFile(file, gzipSync(text));
    saved.push(path.relative(worktree, file));
  }
  return saved;
}

/** L1과 저장소 크기. 등록부 빌드에서만 실행하며 힙 개수·바이트는 판정하지 않는다. */
async function lifetimeRun(dist, mode, repeat, jsFlags) {
  return withPage(dist, jsFlags, async (session, driver) => {
    for (let i = 0; i < countPlan.warmup; i += 1) await driver.cycle();
    const points = [];
    for (let cycle = 1; cycle <= countPlan.cycles; cycle += 1) {
      await driver.cycle();
      await driver.release();
      await counters(session);
      points.push({ cycle, registry: await probe(session) });
    }
    // 매회 checkpoint에는 응답을 기다리는 요청이 한 세대 남아 있다. 모두 끝낸 뒤의 생존 수로 L1을 판정한다.
    const held = points.at(-1).registry.held;
    const pendingSnapshot = held ? await takeSnapshot(session) : undefined;
    if (held) {
      await driver.settle();
      await driver.settled();
      await driver.release();
      await counters(session);
    }
    const settled = await probe(session);
    const alive = points.map(point => sum(point.registry.retired)), end = settled;
    const scores = {
      retired: { ...scoreRetired(sum(end.retired)), kinds: end.retired, max: Math.max(...alive) },
      pending: { ...scoreRetired(held ? alive.at(-1) : 0), held, kinds: held ? points.at(-1).registry.retired : {} },
      store: scoreGrowth(points.map(point => point.cycle), points.map(point => point.registry.injected.items + point.registry.instance.size)),
    };
    const saved = await saveOnFail(scores, [[`lifetime-${mode}-${repeat}-last`, await takeSnapshot(session)], ...(pendingSnapshot ? [[`lifetime-${mode}-${repeat}-pending`, pendingSnapshot]] : [])]);
    // 양성 대조: 주입 참조를 놓으면 사라져야 등록부가 객체를 직접 붙잡지 않는다는 뜻이다.
    await probe(session, "void __bench.release()");
    await counters(session);
    const released = sum((await probe(session)).retired);
    return { points, scores, releasedControl: { alive: released, ok: released === 0 }, saved };
  });
}

/** 등록부 없는 빌드의 매회 개수. 페이지 JS는 한 번도 호출하지 않는다. */
async function countRun(dist, mode, repeat, jsFlags) {
  return withPage(dist, jsFlags, async (session, driver) => {
    for (let i = 0; i < countPlan.warmup; i += 1) await driver.cycle();
    const points = [];
    let first, last;
    for (let cycle = 1; cycle <= countPlan.cycles; cycle += 1) {
      await driver.cycle();
      await driver.release();
      const dom = await counters(session);
      last = await takeSnapshot(session);
      first ??= last;
      const heap = summarizeSnapshot(last);
      points.push({ cycle, ...dom, objects: heap.counts.object, arrayBytes: heap.bytes.array, snapshot: { counts: heap.counts, bytes: heap.bytes }, names: cycle === 1 || cycle === countPlan.cycles ? heap.names : undefined });
    }
    const xs = points.map(point => point.cycle), series = key => points.map(point => point[key]);
    const scores = { objects: scoreGrowth(xs, series("objects")), listeners: scoreGrowth(xs, series("jsEventListeners")), nodes: scoreGrowth(xs, series("nodes")), arrayBytes: scoreBytes(xs, series("arrayBytes")) };
    const saved = await saveOnFail(scores, [[`count-${mode}-${repeat}-first`, first], [`count-${mode}-${repeat}-last`, last]]);
    return { points, scores, saved };
  });
}

async function byteRun(dist, mode, repeat, jsFlags) {
  return withPage(dist, jsFlags, async (session, driver) => {
    for (let i = 0; i < bytePlan.warmup; i += 1) await driver.cycle();
    const points = [];
    const point = async cycle => { await driver.release(); points.push({ cycle, ...await counters(session) }); };
    await point(0);
    for (let cycle = 1; cycle <= bytePlan.cycles; cycle += 1) {
      await driver.cycle();
      if (cycle % bytePlan.every === 0) await point(cycle);
    }
    const xs = points.map(value => value.cycle), heap = points.map(value => value.heap);
    const legacy = points.filter(value => legacySteps.includes(value.cycle)).map(value => value.heap);
    const late = points.filter(value => value.cycle >= bytePlan.cycles / 2);
    const scores = { bytes: scoreBytes(xs, heap), byteFloor: scoreByteFloor(xs, heap), lateBytes: scoreBytes(late.map(value => value.cycle), late.map(value => value.heap)), legacy: scoreLegacy(legacy) };
    // 스냅샷은 측정이 모두 끝난 뒤에만 찍으며 FAIL일 때만 남긴다.
    const text = await takeSnapshot(session);
    const saved = await saveOnFail(scores, [[`bytes-${mode}-${repeat}`, text]]);
    const heapSummary = summarizeSnapshot(text);
    return { points, scores, finalSnapshot: { counts: heapSummary.counts, bytes: heapSummary.bytes }, saved };
  });
}

/** 다른 프로세스가 측정 브라우저를 돌리는지 기록한다. 자신의 자식은 시작 전에 확인하므로 섞이지 않는다. */
function foreignMeasurement() {
  const { stdout } = spawnSync("ps", ["axo", "pid,command"], { encoding: "utf8", maxBuffer: 1 << 26 });
  return stdout.split("\n").filter(line => /ms-playwright\/chromium|playwright test|serve-memory-playground/u.test(line) && !/--type=/u.test(line)).map(line => line.trim().slice(0, 160));
}

await mkdir(directory, { recursive: true });
const git = args => spawnSync("git", args, { cwd: worktree, encoding: "utf8" }).stdout.trim();
const summary = { feature, source: source || "src", focusReset, startedAt: new Date().toISOString(), commit: git(["rev-parse", "HEAD"]), dirty: git(["status", "--short"]), node: process.version, rules: RULES, countPlan, bytePlan, legacySteps, runs: [] };
const persist = () => writeFile(path.join(directory, "summary.json"), JSON.stringify(summary, null, 1));
const jobs = [];
// 반복을 바깥에 두어 시간대 편향이 한 모드에 몰리지 않게 한다.
for (let repeat = 1; repeat <= repeats; repeat += 1) {
  for (const mode of modes) {
    if (["all", "lifetime"].includes(only)) jobs.push({ kind: "lifetime", mode, repeat, jsFlags });
    if (["all", "count"].includes(only)) jobs.push({ kind: "count", mode, repeat, jsFlags });
    if (["all", "bytes"].includes(only)) jobs.push({ kind: "bytes", mode, repeat, jsFlags });
  }
  if (!jsFlags && ["all", "maxopt"].includes(only)) jobs.push({ kind: "bytes", mode: "none", repeat, jsFlags: "--max-opt=1" });
}
const builds = {};
for (const job of jobs) { const key = `${job.mode}/${job.kind === "lifetime"}`; builds[key] ??= await buildVariant(feature, job.mode, job.kind === "lifetime", `dist-${out.replaceAll("/", "-")}`, source); }
for (const job of jobs) {
  const started = Date.now(), foreign = foreignMeasurement();
  const dist = builds[`${job.mode}/${job.kind === "lifetime"}`];
  let outcome;
  try {
    outcome = { completed: true, ...(job.kind === "lifetime" ? await lifetimeRun(dist, job.mode, job.repeat, job.jsFlags) : job.kind === "count" ? await countRun(dist, job.mode, job.repeat, job.jsFlags) : await byteRun(dist, job.jsFlags ? `${job.mode}-maxopt1` : job.mode, job.repeat, job.jsFlags)) };
  } catch (error) { outcome = { completed: false, error: String(error?.stack ?? error) }; }
  const run = { ...job, ...outcome, foreign, seconds: (Date.now() - started) / 1000 };
  summary.runs.push(run);
  await persist();
  const brief = run.completed ? Object.entries(run.scores).map(([key, score]) => `${key}=${score.fail ? "FAIL" : "PASS"}(${(score.alive ?? score.slope ?? score.growth * 100).toFixed(2)})`).join(" ") : run.error;
  console.log(`${job.kind} ${job.mode}${job.jsFlags ?? ""} #${job.repeat} ${run.seconds.toFixed(0)}s ${brief}${run.releasedControl ? ` released=${run.releasedControl.alive}` : ""}`);
}
summary.finishedAt = new Date().toISOString();
await persist();
const report = renderReport(summary);
await writeFile(path.join(directory, "result.md"), report);
if (!smoke && !jsFlags && feature === "column-groups" && only === "all" && modes.length === allModes.length) await writeFile(path.join(cache, "pilot-result.md"), report);
if (summary.runs.some(run => !run.completed)) process.exitCode = 1;
