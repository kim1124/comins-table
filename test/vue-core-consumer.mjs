// Integration probe for a trusted local artifact; not a public Vue UI support gate.
// Usage: node test/vue-core-consumer.mjs <trusted-local.tgz>
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createServer } from "node:http";
import { once } from "node:events";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, expect } from "@playwright/test";

const repository = resolve(dirname(fileURLToPath(import.meta.url)), "..");
assert.ok(process.argv[2]?.endsWith(".tgz"), "Pass a trusted local package tarball");
const artifact = resolve(process.argv[2]);
const digest = () => createHash("sha256").update(readFileSync(artifact)).digest("hex");
const hash = digest();
const consumer = mkdtempSync(resolve(tmpdir(), "comins-vue-core-"));
const env = { ...process.env, npm_config_cache: resolve(consumer, ".cache"), npm_config_logs_dir: resolve(consumer, ".logs") };
delete env.NODE_PATH;
delete env.NODE_OPTIONS;
const passed = [];
let server;
let browser;
function run(command, args, expectSuccess = true) {
  const result = spawnSync(command, args, { cwd: consumer, env, encoding: "utf8", timeout: 180_000, maxBuffer: 8 * 1024 * 1024 });
  assert.equal(result.error, undefined);
  assert.equal(result.signal, null);
  if (expectSuccess) assert.equal(result.status, 0, `${command} failed:\n${result.stdout}\n${result.stderr}`);
  return result;
}
async function check(label, assertion) { await assertion(); passed.push(label); console.log(`PASS: ${label}`); }

try {
  writeFileSync(resolve(consumer, "package.json"), JSON.stringify({ private: true, type: "module" }));
  run("npm", ["install", "--ignore-scripts", "--no-audit", "--no-fund", artifact, "vue@3.5.43"]);
  const lock = JSON.parse(readFileSync(resolve(consumer, "package-lock.json"), "utf8"));
  const allowed = new Set(["MIT", "MIT-0", "ISC", "0BSD", "BSD-2-Clause", "BSD-3-Clause", "Apache-2.0"]);
  for (const [name, item] of Object.entries(lock.packages)) {
    if (name) assert.ok(allowed.has(item.license), `Review required: ${name} (${item.license})`);
  }
  const audit = JSON.parse(run("npm", ["audit", "--json"]).stdout);
  assert.equal(audit.metadata.vulnerabilities.total, 0);
  console.log(`Artifact SHA-256: ${hash}; Vue 3.5.43; consumer audit 0; license inventory passed`);

  // Normal npm installation currently brings React through package metadata.
  // Remove it only inside this disposable probe to test Core runtime isolation.
  const requireConsumer = createRequire(resolve(consumer, "package.json"));
  const installedReact = ["react", "react-dom"].filter(name => existsSync(resolve(consumer, "node_modules", name)));
  console.log(`Normal installation React packages: ${installedReact.join(", ") || "none"}`);
  for (const name of installedReact) renameSync(resolve(consumer, "node_modules", name), resolve(consumer, `held-${name}`));
  for (const name of ["react", "react-dom"]) assert.throws(() => requireConsumer.resolve(name), { code: "MODULE_NOT_FOUND" });

  cpSync(resolve(repository, "test/fixtures/vue-core-consumer"), consumer, { recursive: true });
  writeFileSync(resolve(consumer, "styles.d.ts"), 'declare module "*.css";\n');
  writeFileSync(resolve(consumer, "tsconfig.json"), JSON.stringify({
    compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", strict: true,
      noUncheckedIndexedAccess: true, skipLibCheck: false, types: [], lib: ["ES2022", "DOM", "DOM.Iterable"], noEmit: true },
    files: ["consumer.ts", "styles.d.ts"],
  }));
  const tsc = resolve(repository, "node_modules/typescript/bin/tsc");
  await check("Vue + packed Core strict types without React", () => run(tsc, ["-p", "tsconfig.json"]));
  const declaration = resolve(consumer, "node_modules/comins-table/dist/core.d.ts");
  renameSync(declaration, `${declaration}.held`);
  try {
    const negative = run(tsc, ["-p", "tsconfig.json"], false);
    assert.notEqual(negative.status, 0);
    assert.match(negative.stdout + negative.stderr, /comins-table\/core/);
    console.log("PASS: missing Core declaration rejected (negative control)");
  } finally { renameSync(`${declaration}.held`, declaration); }
  run(tsc, ["-p", "tsconfig.json"]);

  writeFileSync(resolve(consumer, "index.html"), '<!doctype html><html><body><div id="app"></div><button id="unmount">Unmount probe</button><script type="module" src="/consumer.ts"></script></body></html>');
  writeFileSync(resolve(consumer, "vite.config.mjs"), `import { writeFileSync } from 'node:fs';
export default { plugins: [{ name: 'probe-module-inventory', generateBundle(_, bundle) {
  writeFileSync('module-inventory.json', JSON.stringify(Object.values(bundle).flatMap(chunk => chunk.type === 'chunk' ? Object.keys(chunk.modules) : [])));
} }] };`);
  run(resolve(repository, "node_modules/.bin/vite"), ["build"]);
  const modules = JSON.parse(readFileSync(resolve(consumer, "module-inventory.json"), "utf8"));
  assert.ok(modules.some(name => name.includes("/node_modules/@vue/runtime-dom/")));
  assert.ok(modules.some(name => name.includes("/node_modules/comins-table/dist/")));
  assert.ok(!modules.some(name => /\/node_modules\/(?:react|react-dom|@radix-ui\/react-icons)\//u.test(name)));
  assert.ok(readdirSync(resolve(consumer, "dist/assets")).some(name => name.endsWith(".css")));
  console.log("PASS: Vue/Core browser bundle and CSS; no React modules");

  const assets = new Map([["/", readFileSync(resolve(consumer, "dist/index.html"))]]);
  for (const name of readdirSync(resolve(consumer, "dist/assets"))) assets.set(`/assets/${name}`, readFileSync(resolve(consumer, "dist/assets", name)));
  server = createServer((request, response) => {
    const path = new URL(request.url, "http://localhost").pathname;
    if (path === "/favicon.ico") { response.writeHead(204).end(); return; }
    const body = assets.get(path);
    if (!body) { response.writeHead(404).end(); return; }
    response.setHeader("Content-Type", { ".js": "text/javascript", ".css": "text/css" }[extname(path)] ?? "text/html");
    response.end(body);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const diagnostics = [];
  page.on("pageerror", error => diagnostics.push(error.message));
  page.on("console", message => { if (["error", "warning"].includes(message.type())) diagnostics.push(message.text()); });
  await page.route("**/*", route => {
    if (new URL(route.request().url()).origin === origin) return route.continue();
    diagnostics.push("Unexpected external request");
    return route.abort();
  });
  await page.goto(origin);
  const click = label => page.getByRole("button", { name: label, exact: true }).click();
  const ids = () => page.locator("tbody tr").evaluateAll(rows => rows.map(row => row.getAttribute("data-row-id")));
  const scores = () => page.locator("tbody tr td:last-child").allTextContents();
  await check("client mount", async () => { await expect(page.locator("tbody tr")).toHaveCount(2); assert.deepEqual(await ids(), ["a", "b"]); });
  await check("reactive sort", async () => { await click("Sort ascending"); assert.deepEqual(await ids(), ["b", "a"]); });
  await check("reactive selection", async () => { await click("Select a"); await expect(page.locator("#selection")).toHaveText("a"); });
  await check("immutable edit", async () => { await click("Edit a"); assert.deepEqual(await scores(), ["10", "30"]); await expect(page.locator("#original")).toHaveText('[{"id":"a","score":20},{"id":"b","score":10}]'); });
  await check("invalid batch is atomic", async () => { await click("Reject invalid edit"); await expect(page.getByRole("alert")).toHaveText("Invalid score"); assert.deepEqual(await scores(), ["10", "30"]); });
  await check("fill", async () => { await click("Fill scores"); assert.deepEqual(await scores(), ["30", "30"]); });
  await check("CSV replacement clears selection", async () => { await click("Replace from CSV"); assert.deepEqual(await ids(), ["c"]); await expect(page.locator("#selection")).toHaveText(""); });
  await check("CSV export", async () => { await click("Export rows"); await expect(page.locator("#export")).toHaveText("score\n7"); });
  await check("collapsed Tree export", async () => { await click("Export collapsed tree"); await expect(page.locator("#export")).toHaveText("score,__rowId,__parentId,__depth\n20,a,,0\n10,b,a,1"); });
  await check("ordered Group export", async () => { await click("Export groups"); await expect(page.locator("#export")).toHaveText("score,__rowId,__groupId\n10,b,second\n20,a,first"); });
  await check("unmount", async () => { await click("Unmount probe"); await expect(page.locator("#app")).toBeEmpty(); await expect(page.locator("body")).toHaveAttribute("data-probe-disposed", "true"); });
  assert.deepEqual(diagnostics, []);
  assert.equal(digest(), hash);
  console.log(JSON.stringify({ result: "passed", vue: "3.5.43", checks: passed, installedReact, artifactSha256: hash, limitation: "Core integration probe only; no Comins Vue Table component, pointer/virtualization or SFC support claim" }, null, 2));
} finally {
  await browser?.close();
  if (server) await new Promise(resolveClose => server.close(resolveClose));
  rmSync(consumer, { recursive: true, force: true });
}
