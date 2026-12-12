import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { chromium } from "@playwright/test";

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

/**
 * Playwright가 내려받은 Chromium을 직접 띄우고 원시 CDP로만 조작한다.
 * Playwright API로 page를 만들면 같은 isolate에 utility world와 주입 코드가 생기므로 쓰지 않는다.
 */
export async function launch(jsFlags) {
  const profile = await mkdtemp(path.join(os.tmpdir(), "comins-bench-"));
  const executable = chromium.executablePath();
  const child = spawn(executable, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check",
    "--disable-extensions", "--disable-component-extensions-with-background-pages", "--disable-background-networking", "--disable-component-update",
    "--disable-sync", "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
    "--use-mock-keychain", "--password-store=basic", "--window-size=1280,800", ...(jsFlags ? [`--js-flags=${jsFlags}`] : []), "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  let stderr = "";
  child.stderr.on("data", chunk => { stderr = (stderr + chunk).slice(-20_000); });
  const exited = new Promise(resolve => child.once("exit", resolve));
  const close = async () => {
    child.kill("SIGTERM");
    await Promise.race([exited, sleep(5000).then(() => child.kill("SIGKILL"))]);
    await exited;
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  };
  try {
    const portFile = path.join(profile, "DevToolsActivePort");
    for (let i = 0; !existsSync(portFile); i += 1) { if (i > 150 || child.exitCode !== null) throw new Error(`Chromium did not start: ${stderr}`); await sleep(100); }
    await sleep(100);
    const port = (await readFile(portFile, "utf8")).split("\n")[0];
    const version = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const targets = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
    const target = targets.find(value => value.type === "page");
    const session = await connect(target.webSocketDebuggerUrl);
    return { session, open: () => connect(target.webSocketDebuggerUrl), close, executable, version: version.Browser, v8: version["V8-Version"], stderr: () => stderr, targets: targets.map(value => value.type) };
  } catch (error) { await close(); throw error; }
}

async function connect(url) {
  const socket = new WebSocket(url);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = () => reject(new Error("CDP connection failed")); });
  let id = 0;
  const pending = new Map(), listeners = new Map();
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const { resolve, reject, method } = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) reject(new Error(`${method}: ${message.error.message}`)); else resolve(message.result);
    } else listeners.get(message.method)?.(message.params);
  };
  socket.onclose = () => { for (const { reject, method } of pending.values()) reject(new Error(`${method}: CDP closed`)); pending.clear(); };
  return {
    send: (method, params = {}) => new Promise((resolve, reject) => { id += 1; pending.set(id, { resolve, reject, method }); socket.send(JSON.stringify({ id, method, params })); }),
    on: (method, listener) => listeners.set(method, listener),
    off: method => listeners.delete(method),
    close: () => new Promise(resolve => { if (socket.readyState === WebSocket.CLOSED) resolve(); else { socket.addEventListener("close", resolve); socket.close(); } }),
  };
}
