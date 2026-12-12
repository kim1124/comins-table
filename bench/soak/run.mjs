// node bench/soak/run.mjs --out=<폴더> [--src=<src>] [--minutes=60] [--rows=10000] [--cols=12] [--registry] [--leak] [--js-flags=..] [--snapshots]
// 한 문서를 새로 고치지 않고 계속 조작하면서 1분마다 같은 화면 상태로 돌려 GC 후 카운터를 남긴다.
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import react from "@vitejs/plugin-react";
import { build } from "vite";
import { launch } from "../runner/browser.mjs";
import { serve } from "../runner/serve.mjs";
import { takeSnapshot } from "../runner/snapshot.mjs";

const option = (name, fallback) => process.argv.find(value => value.startsWith(`--${name}=`))?.slice(name.length + 3) ?? fallback;
const flag = name => process.argv.includes(`--${name}`);
const here = path.dirname(fileURLToPath(import.meta.url)), out = path.resolve(option("out")), source = path.resolve(option("src", path.join(here, "../../src")));
const minutes = Number(option("minutes", 60)), rows = Number(option("rows", 10_000)), cols = Number(option("cols", 12)), navigations = Number(option("navigate", 0)), REPLACE = 5;
await mkdir(out, { recursive: true });
await build({ configFile: false, root: here, base: "/", logLevel: "error", plugins: [react()], build: { outDir: path.join(out, "dist"), emptyOutDir: true, chunkSizeWarningLimit: 4000 },
  resolve: { alias: [{ find: /^\.\.\/\.\.\/styles\.css$/u, replacement: path.join(source, "../styles.css") }, { find: /^\.\.\/\.\.\/src$/u, replacement: source }] } });
const server = await serve(path.join(out, "dist"));
const browser = await launch(option("js-flags"));
const { session } = browser;
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const errors = [];
session.on("Runtime.exceptionThrown", ({ exceptionDetails }) => errors.push(String(exceptionDetails.exception?.description ?? exceptionDetails.text).slice(0, 400)));
const evaluate = async expression => {
  const result = await session.send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
};
const soak = (name, ...args) => evaluate(`__soak.${name}(${args.map(value => JSON.stringify(value)).join(",")})`);
const waitFor = async (check, label) => { const end = Date.now() + 15_000; for (;;) { const value = await check(); if (value) return value; if (Date.now() > end) throw new Error(`시간 초과: ${label}`); await sleep(15); } };
const has = selector => waitFor(() => soak("has", selector), selector);
const gone = selector => waitFor(async () => !(await soak("has", selector)), `없어져야 함 ${selector}`);
const attr = (selector, name, expected) => waitFor(async () => (await soak("attr", selector, name)) === String(expected), `${selector} ${name}=${expected}`);
const rect = async selector => { let previous; return waitFor(async () => { const box = await soak("rect", selector); const same = box && previous && box.x === previous.x && box.y === previous.y; previous = box; return same ? box : undefined; }, `좌표 ${selector}`); };
const mouse = (type, x, y, extra = {}) => session.send("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: 0, ...extra });
const click = async (selector, { button = "left", modifiers = 0 } = {}) => {
  const { x, y } = await rect(selector);
  await mouse("mouseMoved", x, y, { button: "none" });
  await mouse("mousePressed", x, y, { button, buttons: button === "right" ? 2 : 1, clickCount: 1, modifiers });
  await mouse("mouseReleased", x, y, { button, clickCount: 1, modifiers });
};
const drag = async (from, to) => {
  await mouse("mouseMoved", from.x, from.y, { button: "none" }); await mouse("mousePressed", from.x, from.y, { buttons: 1, clickCount: 1 });
  for (let step = 1; step <= 10; step += 1) await mouse("mouseMoved", from.x + (to.x - from.x) * step / 10, from.y + (to.y - from.y) * step / 10, { buttons: 1 });
  await mouse("mouseReleased", to.x, to.y, { clickCount: 1 });
};
const wheel = async (selector, deltaY, deltaX = 0) => { const { x, y } = await rect(selector); await session.send("Input.dispatchMouseEvent", { type: "mouseWheel", x, y, deltaX, deltaY }); await sleep(16); };
const codes = { Enter: 13, Escape: 27 };
const key = async (name, text) => { const event = { key: name, windowsVirtualKeyCode: codes[name] ?? name.toUpperCase().charCodeAt(0) }; await session.send("Input.dispatchKeyEvent", { type: text ? "keyDown" : "rawKeyDown", text, ...event }); await session.send("Input.dispatchKeyEvent", { type: "keyUp", ...event }); };
const type = async text => { for (const char of text) await key(char, char); };

let seed = 20261212, turn = 0, version = 0, page = 0, query = 0, wide = false;
const random = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = count => Math.floor(random() * count);
const zone = name => `[data-zone="${name}"]`, main = zone("main"), body = name => `${zone(name)} .comins-table__body-viewport`;
const id = value => `[data-testid="${value}"]`;
const cell = (row, column, where = main) => `${where} tr[data-comins-row-data-index="${row}"] td[data-comins-cell-column-id="${column}"]`;
// 휠 스크롤의 관성이 끝날 때까지 맨 위를 지킨다.
const home = async name => { for (let still = 0; still < 4;) { const at = await evaluate(`document.querySelector(${JSON.stringify(body(name))}).scrollTop`); if (at === 0) still += 1; else { still = 0; await soak("scroll", body(name), 0); } await sleep(30); } };
const top = async () => { await home("main"); await has(cell(0, "name")); };

const ops = {
  async scroll() { for (let i = 0; i < 12; i += 1) await wheel(body("main"), 200 + pick(1200)); for (let i = 0; i < 3; i += 1) { await soak("scroll", body("main"), pick(1_400_000), pick(800)); await sleep(30); } await has(`${main} tr[data-comins-row-data-index]`); await top(); },
  async sort() { for (const column of ["age", "name", "age"]) { await click(`${main} ${id(`header-${column}`)}`); await sleep(40); } await soak("call", "calm"); await top(); },
  async filter() {
    await click(`${main} ${id("column-filter-trigger-name")}`); await click(id("column-filter-value-name")); await type(`n${1 + pick(9)}`); await attr(main, "data-rules", 1); await sleep(60);
    await click(id("column-filter-clear-name")); await attr(main, "data-rules", 0); await key("Escape"); await gone(id("column-filter-popover-name")); await top();
  },
  async edit() {
    for (let i = 0; i < 2; i += 1) {
      const row = 1 + pick(8), value = `e${turn += 1}`;
      // 편집기는 선택한 행에서만 나타난다.
      await click(cell(row, "note")); await click(`${cell(row, "edit")} input`); await evaluate("document.activeElement.select()"); await type(value); await key("Enter", "\r");
      await waitFor(async () => (await soak("text", cell(row, "name"))) === value, `편집 ${value}`);
    }
    await click(cell(10, "note"));
  },
  async paste() { const tag = `p${turn += 1}`; await click(cell(2, "name")); await soak("paste", cell(2, "name"), Array.from({ length: 30 }, (_, i) => `${tag}-${i}\t${i}`).join("\n")); await waitFor(async () => (await soak("text", cell(5, "name"))) === `${tag}-3`, `붙여넣기 ${tag}`); },
  async fill() {
    // 이미 같은 값으로 채운 범위는 변경이 없어 거절되므로 새 값부터 넣는다.
    const fresh = String(1000 + (turn += 1)); await click(cell(2, "age")); await soak("paste", cell(2, "age"), fresh); await waitFor(async () => (await soak("text", cell(2, "age"))) === fresh, "채울 값");
    await drag(await rect(cell(2, "age")), await rect(cell(9, "role"))); await has(`${cell(9, "role")}[data-range-selected="true"]`); const value = await soak("text", cell(2, "age"));
    if (!await soak("fill")) throw new Error("채우기 거절"); await waitFor(async () => (await soak("text", cell(9, "age"))) === value, "채우기");
  },
  async select() { await click(cell(1, "name")); await click(cell(6, "name"), { modifiers: 8 }); await drag(await rect(cell(2, "name")), await rect(cell(8, "role"))); await has(`${cell(8, "role")}[data-range-selected="true"]`); },
  async column() {
    const order = () => evaluate(`[...document.querySelectorAll('${main} tr[data-comins-row-data-index="0"] td')].map(td=>td.dataset.cominsCellColumnId).join()`);
    const before = await order(), first = before.indexOf("name") < before.indexOf("age") ? ["name", "age"] : ["age", "name"];
    await drag(await rect(`${main} ${id(`column-move-handle-${first[0]}`)}`), await rect(`${main} ${id(`header-${first[1]}`)}`)); await waitFor(async () => (await order()) !== before, "열 이동"); await sleep(50); await waitFor(() => evaluate("document.getAnimations().length === 0"), "열 이동 애니메이션");
    const grip = await rect(`${main} ${id("resize-age")}`), delta = (wide = !wide) ? 30 : -30; await drag(grip, { x: grip.x + delta, y: grip.y });
  },
  async schema() { await soak("call", "hide"); await gone(cell(0, "city")); await soak("call", "hide"); await has(cell(0, "city")); },
  async menu() { /* 선택한 셀의 툴팁이 아래 셀을 덮으므로 먼저 치운다. */ await click(cell(10, "note")); await gone("[role=tooltip]"); await click(cell(pick(8), "name"), { button: "right" }); await click("[data-menu]"); await gone("[data-menu]"); },
  async tooltip() { for (let i = 0; i < 5; i += 1) { const { x, y } = await rect(cell(i, "name")); await mouse("mouseMoved", x, y, { button: "none" }); await has("[role=tooltip]"); } const box = await rect(cell(9, "note")); await mouse("mouseMoved", box.x, box.y, { button: "none" }); await gone("[role=tooltip]"); },
  async detail() { await click(`${main} ${id("row-detail-toggle-r0")}`); await has('[data-detail="r0"]'); await wheel(body("main"), 3000); await top(); await click(`${main} ${id("row-detail-toggle-r0")}`); await gone('[data-detail="r0"]'); },
  async tree() { const parent = pick(5) * 51; await click(`${zone("tree")} ${id(`tree-expander-r${parent}`)}`); await attr(zone("tree"), "data-open", 1); for (let i = 0; i < 4; i += 1) await wheel(body("tree"), 600); await home("tree"); await soak("call", "fold"); await attr(zone("tree"), "data-open", 0); },
  async group() { await click(`${zone("grouped")} ${id("group-toggle-admin")}`); await attr(zone("grouped"), "data-open", 1); for (let i = 0; i < 4; i += 1) await wheel(body("grouped"), 900); await home("grouped"); await click(`${zone("grouped")} ${id("group-toggle-admin")}`); await attr(zone("grouped"), "data-open", 0); },
  async page() { page = (page + 1) % 20; await soak("call", "page", page); await attr(zone("paged"), "data-page", page); await wheel(body("paged"), 800); },
  async lazy() { for (let i = 0; i < 4; i += 1) { const before = Number(await soak("attr", zone("lazy"), "data-rows")); if (before >= 2000) break; /* 진행 중인 요청이 있으면 스크롤이 무시되므로 다시 내린다. */ await waitFor(async () => { if (Number(await soak("attr", zone("lazy"), "data-rows")) > before) return true; await soak("scroll", body("lazy"), 0); await sleep(30); await soak("scroll", body("lazy"), 1e7); await sleep(40); }, "Lazy Load"); } if (random() < 0.3) { await soak("call", "lazy"); await soak("scroll", body("lazy"), 0); } },
  async viewport() { for (let i = 0; i < 6; i += 1) { await soak("scroll", body("remote"), pick(1_400_000)); await sleep(50); } await waitFor(() => soak("text", `${zone("remote")} tr[data-comins-row-data-index] td[data-comins-cell-column-id="name"]`), "Viewport 행"); if (random() < 0.4) { query = (query + 1) % 7; await soak("call", "query", query); await attr(zone("remote"), "data-query", query); } },
};

async function leave(index) {
  // 필터 창이 열린 채, 범위를 끄는 채, 열을 끄는 채로도 화면을 떠난다.
  if (index % 4 === 1) { await click(`${main} ${id("column-filter-trigger-age")}`); await has(id("column-filter-popover-age")); }
  if (index % 4 > 1) { const from = await rect(index % 4 === 2 ? cell(2, "name") : `${main} ${id("column-move-handle-role")}`); await mouse("mouseMoved", from.x, from.y, { button: "none" }); await mouse("mousePressed", from.x, from.y, { buttons: 1, clickCount: 1 }); for (let i = 1; i < 6; i += 1) await mouse("mouseMoved", from.x + i * 20, from.y + i * 4, { buttons: 1 }); }
  if (flag("registry")) await soak("observe");
  await soak("call", "navigate", false); await has("[data-empty]"); await mouse("mouseReleased", 800, 400, { clickCount: 1 });
  if (await evaluate("document.querySelectorAll('[data-comins-table-instance-id], [role=tooltip], [data-testid^=column-filter-popover], [data-testid=column-move-ghost]').length")) throw new Error("떠난 뒤 표 요소가 남음");
}
async function sampleFree(count) {
  await sleep(150); await soak("forget"); for (let i = 0; i < 3; i += 1) { await soak("call", "tick"); await sleep(30); }
  await click("[data-focus]"); await sleep(300);
  const { latency, longTasks } = JSON.parse(await soak("drain"));
  for (let i = 0; i < 4; i += 1) await session.send("HeapProfiler.collectGarbage");
  const heap = await session.send("Runtime.getHeapUsage"), dom = await session.send("Memory.getDOMCounters");
  return { count, heap: heap.usedSize, backing: heap.backingStorageSize, ...dom, latency, longTasks, ...(flag("registry") ? JSON.parse(await soak("alive")) : {}) };
}

/** 화면 상태를 처음과 같게 돌린 뒤 잰다. */
async function sample(minute) {
  await soak("call", "calm"); await soak("call", "lazy"); await soak("call", "page", 0); await soak("call", "query", 0); page = 0; query = 0;
  for (const name of ["main", "tree", "grouped", "paged", "lazy", "remote"]) await home(name);
  await click(cell(0, "role")); await mouse("mouseMoved", 1550, 880, { button: "none" }); await sleep(500);
  const used = (await session.send("Runtime.getHeapUsage")).usedSize, { latency, longTasks } = JSON.parse(await soak("drain"));
  for (let i = 0; i < 4; i += 1) await session.send("HeapProfiler.collectGarbage");
  const heap = await session.send("Runtime.getHeapUsage"), dom = await session.send("Memory.getDOMCounters");
  return { minute, version, beforeGc: used, heap: heap.usedSize, backing: heap.backingStorageSize, ...dom, latency, longTasks, ...(flag("registry") ? JSON.parse(await soak("alive")) : {}) };
}

const slow = {}, failures = [], mounts = [], trail = [], points = [], counts = {}, names = Object.keys(ops), started = Date.now();
const save = () => writeFile(path.join(out, "soak.json"), JSON.stringify({ rows, cols, minutes, source, jsFlags: option("js-flags"), browser: browser.version, counts, errors, failures, slow, points }));
const snapshot = async name => { if (flag("snapshots") || (flag("every-minute") && name.startsWith("minute"))) try { await writeFile(path.join(out, `${name}.heapsnapshot.gz`), gzipSync(await takeSnapshot(session))); } catch (error) { console.log(`스냅샷 실패 ${name}: ${error.message}`); } };
try {
  await session.send("Page.enable"); await session.send("Runtime.enable");
  await session.send("Emulation.setDeviceMetricsOverride", { width: 1600, height: 900, deviceScaleFactor: 1, mobile: false });
  await session.send("Page.navigate", { url: `http://127.0.0.1:${server.port}/#rows=${rows}&cols=${cols}${option("fields") ? `&fields=${option("fields")}` : ""}${flag("registry") ? "&registry=1" : ""}${flag("leak") ? "&leak=1" : ""}${navigations ? "&navigate=1" : ""}` });
  await waitFor(() => evaluate("Boolean(window.__soak)").catch(() => false), "페이지");
  if (navigations) {
    for (let index = 1; index <= navigations; index += 1) {
      const start = performance.now(); await soak("call", "navigate", true); await has(cell(0, "name")); const mount = performance.now() - start; await sleep(80); /* 다음 프레임에 열 너비가 화면에 맞춰진다. */ page = 0; query = 0;
      const chosen = index <= names.length ? [names[index - 1]] : [names[pick(names.length)], names[pick(names.length)]];
      for (const name of chosen) { trail.push(name); try { await ops[name](); } catch (error) { failures.push(`${index}회 ${trail.slice(-3).join(" > ")}: ${error.message}`); console.log(`조작 실패 ${failures.at(-1)}`); if (failures.length >= 5) throw new Error("조작 실패 5회"); await key("Escape"); } counts[name] = (counts[name] ?? 0) + 1; }
      await soak("call", "calm"); await top(); await leave(index); mounts.push(Math.round(mount));
      if (index === 10 || index % 50 === 0) {
        const point = { ...await sampleFree(index), mounts: mounts.splice(0) }; points.push(point); await save();
        console.log(`${index}회 heap=${(point.heap / 1e6).toFixed(3)}MB nodes=${point.nodes} listeners=${point.jsEventListeners} 장착=${[...point.mounts].sort((a, b) => a - b)[point.mounts.length >> 1]}ms err=${errors.length}${point.alive ? ` alive=${JSON.stringify(point.alive)}` : ""}`);
        if (index === 100 || index === navigations) await snapshot(`navigate-${index}`);
      }
    }
  } else {
  await has(cell(0, "name"));
  for (const name of names) { await ops[name](); counts[name] = 1; }
  points.push(await sample(0));
  for (let minute = 1; minute <= minutes; minute += 1) {
    while (Date.now() < started + minute * 60_000) {
      const name = names[pick(names.length)];
      trail.push(name); try { await ops[name](); } catch (error) {
        // 실패를 숨기지 않고 남긴 뒤, 사용자처럼 열린 것을 닫고 계속한다. 다섯 번이면 중단한다.
        const reason = `${minute}분 ${trail.slice(-4).join(" > ")}: ${error.message}`; failures.push(reason); console.log(`조작 실패 ${reason}`);
        await writeFile(path.join(out, `failure-${failures.length}.png`), Buffer.from((await session.send("Page.captureScreenshot")).data, "base64"));
        if (failures.length >= 5) throw new Error("조작 실패 5회"); await key("Escape"); await soak("call", "calm"); await top();
      }
      await soak("observe"); counts[name] += 1; (slow[name] ??= []).push(await soak("longest"));
    }
    if (minute % REPLACE === 0) { version += 1; await soak("call", "replace", version); await soak("call", "tree", version); await soak("call", "grouped", version); await attr(main, "data-version", `v${version}`); }
    points.push(await sample(minute)); await save();
    const point = points.at(-1), sorted = [...point.latency].sort((a, b) => a - b), at = q => sorted[Math.floor(sorted.length * q)];
    console.log(`${minute}분 heap=${(point.heap / 1e6).toFixed(3)}MB gc전=${(point.beforeGc / 1e6).toFixed(0)}MB nodes=${point.nodes} listeners=${point.jsEventListeners} p50=${at(0.5)} p95=${at(0.95)} long=${point.longTasks.length} ops=${Object.values(counts).reduce((a, b) => a + b, 0)} err=${errors.length}${point.alive ? ` alive=${JSON.stringify(point.alive)}` : ""}`);
    if (flag("every-minute")) await snapshot(`minute-${minute}`);
    if (minute === Math.round(minutes / 2)) await snapshot("middle");
    if (minute === Math.min(10, minutes)) await snapshot("early");
  }
  await snapshot("last");
  }
  console.log(`완료 ${JSON.stringify(counts)} 등록 ${JSON.stringify(points.at(-1).registered ?? {})}`);
} catch (error) {
  console.log(`중단: ${error.message}\n직전 조작: ${trail.slice(-8).join(" > ")}\n페이지 오류: ${errors.slice(0, 3).join("\n")}`); await save();
  // 좌표가 계속 바뀌는지 본다.
  for (let i = 0; i < 6; i += 1) { console.log(await evaluate(`JSON.stringify([...document.querySelectorAll('[data-zone=main] tr[data-comins-row-data-index]')].slice(0,10).map(tr=>{const r=tr.getBoundingClientRect();return [tr.dataset.cominsRowDataIndex,Math.round(r.y*10)/10,r.height]}))`).catch(String)); await sleep(50); }
  await writeFile(path.join(out, "error.png"), Buffer.from((await session.send("Page.captureScreenshot")).data, "base64")).catch(() => {}); process.exitCode = 1;
} finally { await session.close(); await browser.close(); await server.close(); }
