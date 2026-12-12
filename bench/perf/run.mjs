// node bench/perf/run.mjs --new=<src 폴더> --out=<폴더> [--pairs=12] [--ops=a,b] [--compare=ab|aa|delay]
// 메인 스레드 CPU 시간(threadTicks)을 새 브라우저 한 쌍씩 순서를 바꿔 가며 비교한다.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import { launch } from "../runner/browser.mjs";
import { serve } from "../runner/serve.mjs";

const option = (name, fallback) => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const here = path.dirname(fileURLToPath(import.meta.url));
// [예열 횟수, 측정 횟수]
const plans = { "mount-500": [6, 6], "mount-100k": [6, 8], "scroll-100k": [2, 3], "sort-10k": [4, 6], "sort-100k": [2, 3], "filter-10k": [4, 8], "filter-100k": [3, 6], "cell-edit": [3, 4], paste: [5, 10], fill: [5, 8], "column-drag": [5, 10], "lazy-load": [3, 4], viewport: [2, 4] };
const out = path.resolve(option("out")), pairs = Number(option("pairs", 12)), compare = option("compare", "ab");
const ops = option("ops", Object.keys(plans).join(",")).split(",");
const THRESHOLD = 0.1, DELAY = 0.2;
await mkdir(out, { recursive: true });

async function bundle(name, source) {
  const outDir = path.join(out, "..", `perf-dist-${name}`);
  const alias = [{ find: /^\.\.\/\.\.\/styles\.css$/u, replacement: path.join(source, "../styles.css") }, { find: /^\.\.\/\.\.\/src$/u, replacement: source }];
  await build({ configFile: false, root: here, base: "/", logLevel: "warn", plugins: [react()], resolve: { alias }, build: { outDir, emptyOutDir: true, chunkSizeWarningLimit: 4000 } });
  return serve(outDir);
}

async function sample(port, op, burn = 0) {
  const browser = await launch();
  try {
    const { session } = browser;
    const evaluate = async expression => {
      const result = await session.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
      if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
      return result.result.value;
    };
    await session.send("Page.enable");
    await session.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
    await session.send("Page.navigate", { url: `http://127.0.0.1:${port}/#op=${op}&burn=${burn}` });
    for (let i = 0; !(await evaluate("Boolean(window.__perf)").catch(() => false)); i += 1) { if (i > 200) throw new Error("page did not load"); await new Promise(resolve => setTimeout(resolve, 25)); }
    await evaluate("__perf.setup()");
    const run = op !== "column-drag" ? count => evaluate(`__perf.run(${count})`) : async count => {
      for (let i = 0; i < count; i += 1) {
        const before = await evaluate("__perf.order()"), first = before.split(",")[0];
        const from = await evaluate(`__perf.rect('[data-testid="column-move-handle-${first}"]')`), to = await evaluate(`__perf.rect('[data-testid="header-${before.split(",")[2]}"]')`);
        const mouse = (type, point, buttons) => session.send("Input.dispatchMouseEvent", { type, button: "left", buttons, clickCount: 1, ...point });
        await mouse("mouseMoved", from, 0); await mouse("mousePressed", from, 1);
        for (let step = 1; step <= 20; step += 1) await mouse("mouseMoved", { x: from.x + (to.x - from.x) * step / 20, y: from.y }, 1);
        await mouse("mouseReleased", to, 0);
        await evaluate("__perf.run(1)");
        if (await evaluate("__perf.order()") === before) throw new Error("column-drag: 열이 움직이지 않음");
      }
    };
    const [warmup, measured] = plans[op];
    await run(warmup);
    await session.send("HeapProfiler.collectGarbage");
    await session.send("Performance.enable", { timeDomain: "threadTicks" });
    const read = async () => Object.fromEntries((await session.send("Performance.getMetrics")).metrics.map(({ name, value }) => [name, value * 1000]));
    const before = await read();
    await run(measured);
    const after = await read();
    const delta = key => (after[key] - before[key]) / measured;
    return { total: delta("TaskDuration"), script: delta("ScriptDuration"), layout: delta("LayoutDuration") + delta("RecalcStyleDuration") };
  } finally { await browser.session.close(); await browser.close(); }
}

const median = values => { const sorted = [...values].sort((a, b) => a - b), half = sorted.length >> 1; return sorted.length % 2 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2; };
/** 쌍별 비율의 중앙값과 쌍 단위 bootstrap 95% 구간. 시드를 고정해 같은 자료에서 같은 값이 나온다. */
function ratio(rows) {
  const values = rows.map(({ a, b }) => b.total / a.total - 1);
  let seed = 20261212;
  const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
  const boots = Array.from({ length: 10_000 }, () => median(values.map(() => values[Math.floor(random() * values.length)]))).sort((x, y) => x - y);
  return { change: median(values), low: boots[250], high: boots[9749] };
}
const verdict = ({ low, high }) => low > THRESHOLD ? "10% 넘게 느려짐" : high < 0 ? "빨라짐" : high <= THRESHOLD ? low > 0 ? "느려짐(10% 이내)" : "차이 없음(10% 이내)" : "미판정";

const oldServer = compare === "delay" ? undefined : await bundle("old", path.join(here, "../../src"));
const newServer = compare === "aa" ? await bundle("old-copy", path.join(here, "../../src")) : await bundle("new", path.resolve(option("new")));
const A = oldServer ?? newServer, B = newServer, results = {};
try {
  for (const op of ops) {
    const rows = [], burn = compare === "delay" ? median([(await sample(A.port, op)).total, (await sample(A.port, op)).total, (await sample(A.port, op)).total]) * DELAY : 0;
    for (let pair = 0; pair < pairs; pair += 1) {
      let a, b;
      if (pair % 2) { b = await sample(B.port, op, burn); a = await sample(A.port, op); } else { a = await sample(A.port, op); b = await sample(B.port, op, burn); }
      rows.push({ a, b });
    }
    const result = ratio(rows);
    results[op] = { ...result, burn, verdict: verdict(result), a: median(rows.map(row => row.a.total)), b: median(rows.map(row => row.b.total)), rows };
    const percent = value => `${value >= 0 ? "+" : ""}${(value * 100).toFixed(1)}%`;
    console.log(`${compare} ${op}: ${results[op].a.toFixed(2)} -> ${results[op].b.toFixed(2)} ms  ${percent(result.change)} [${percent(result.low)}, ${percent(result.high)}] ${results[op].verdict}`);
    await writeFile(path.join(out, `${compare}.json`), JSON.stringify({ threshold: THRESHOLD, pairs, results }, null, 1));
  }
} finally { await oldServer?.close(); await newServer.close(); }
