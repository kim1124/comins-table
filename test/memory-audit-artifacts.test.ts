import { createHash } from "node:crypto";
import { closeSync, openSync, writeSync } from "node:fs";
import { EventEmitter } from "node:events";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

import type { Page } from "@playwright/test";
import { expect, test, vi } from "vitest";

import { captureMemoryAuditFailure, writeMemoryAuditArtifact, writeMemoryAuditChunk } from "./playwright/helpers/memory-audit-artifacts";

test("repeated memory scenarios preserve the first raw counters and their bytes", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "comins-memory-artifacts-"));
  try {
    const first = await writeMemoryAuditArtifact("header-row-cell-size", { heap: 101, cycle: 1 }, directory);
    const original = await readFile(first.countersPath);
    const originalHash = createHash("sha256").update(original).digest("hex");
    const second = await writeMemoryAuditArtifact("header-row-cell-size", { heap: 202, cycle: 2 }, directory);
    const preserved = await readFile(first.countersPath);

    expect(preserved).toEqual(original);
    expect(createHash("sha256").update(preserved).digest("hex")).toBe(originalHash);
    expect(second.countersPath).not.toBe(first.countersPath);
    expect(JSON.parse(await readFile(second.countersPath, "utf8"))).toEqual({ heap: 202, cycle: 2 });
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test("partial heap writes preserve the actual byte count and hash when the next write fails", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "comins-memory-partial-"));
  const heapPath = path.join(directory, "partial.heapsnapshot");
  const descriptor = openSync(heapPath, "wx");
  const hash = createHash("sha256");
  let bytes = 0;
  let calls = 0;
  try {
    expect(() => writeMemoryAuditChunk(descriptor, Buffer.from("snapshot chunk"), (written) => {
      hash.update(written);
      bytes += written.length;
    }, (fd, contents, offset) => {
      if (calls++ > 0) throw new Error("injected disk write failure");
      return writeSync(fd, contents, offset, 3);
    })).toThrow("injected disk write failure");
    const actual = await readFile(heapPath);
    expect(actual.toString()).toBe("sna");
    expect(bytes).toBe(actual.length);
    expect(hash.digest("hex")).toBe(createHash("sha256").update(actual).digest("hex"));
  } finally {
    closeSync(descriptor);
    await rm(directory, { recursive: true, force: true });
  }
});

test("a stalled heap file write fails without spinning or counting unwritten bytes", () => {
  let calls = 0;
  let bytes = 0;
  expect(() => writeMemoryAuditChunk(-1, Buffer.from("snapshot chunk"), (written) => {
    bytes += written.length;
  }, () => { calls += 1; return 0; })).toThrow("made no progress");
  expect(calls).toBe(1);
  expect(bytes).toBe(0);
});

test("a stalled CDP session setup times out and preserves a failure metadata file", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "comins-memory-session-"));
  vi.useFakeTimers();
  try {
    const page = { context: () => ({ newCDPSession: () => new Promise(() => {}) }) } as unknown as Page;
    const capture = captureMemoryAuditFailure(page, directory, { message: "original assertion", countersPath: "raw.json", sha256: "raw-sha" });
    await vi.advanceTimersByTimeAsync(30_000);
    const result = await capture;
    expect(result.completed).toBe(false);
    expect(result.error).toContain("timed out after 30000 ms");
    expect(JSON.parse(await readFile(result.metadataPath, "utf8")).failure.message).toBe("original assertion");
    expect(result.bytes).toBe((await readFile(result.heapPath!)).length);
  } finally {
    vi.useRealTimers();
    await rm(directory, { recursive: true, force: true });
  }
});

test("a stalled session detach cannot block snapshot metadata or keep its file open", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "comins-memory-detach-"));
  vi.useFakeTimers();
  try {
    const session = Object.assign(new EventEmitter(), {
      send: async (method: string) => {
        if (method === "HeapProfiler.takeHeapSnapshot") session.emit("HeapProfiler.addHeapSnapshotChunk", { chunk: "snapshot bytes" });
      },
      detach: () => new Promise(() => {}),
    });
    const page = { context: () => ({ newCDPSession: async () => session }) } as unknown as Page;
    const capture = captureMemoryAuditFailure(page, directory, { message: "original assertion", countersPath: "raw.json", sha256: "raw-sha" });
    await vi.advanceTimersByTimeAsync(1_000);
    const result = await capture;
    expect(result.completed).toBe(true);
    expect(result.error).toContain("detach timed out after 1000 ms");
    expect(session.listenerCount("HeapProfiler.addHeapSnapshotChunk")).toBe(0);
    const actual = await readFile(result.heapPath!);
    expect(actual.toString()).toBe("snapshot bytes");
    expect(result.bytes).toBe(actual.length);
    expect(result.sha256).toBe(createHash("sha256").update(actual).digest("hex"));
    expect(JSON.parse(await readFile(result.metadataPath, "utf8")).failure.message).toBe("original assertion");
  } finally {
    vi.useRealTimers();
    await rm(directory, { recursive: true, force: true });
  }
});
