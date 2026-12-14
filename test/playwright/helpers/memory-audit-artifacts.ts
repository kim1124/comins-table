import { createHash } from "node:crypto";
import { closeSync, openSync, writeSync } from "node:fs";
import { mkdir, mkdtemp, writeFile } from "node:fs/promises";
import path from "node:path";

import type { CDPSession, Page } from "@playwright/test";

export async function writeMemoryAuditArtifact(
  scenario: string,
  payload: unknown,
  artifactsRoot = path.join(process.cwd(), "reports", "artifacts", "memory-leak-full-audit"),
) {
  const safeScenario = scenario.replace(/[^a-z0-9-]+/giu, "-").replace(/^-|-$/gu, "");
  await mkdir(artifactsRoot, { recursive: true });
  const directory = await mkdtemp(path.join(artifactsRoot, `${safeScenario}-`));
  const countersPath = path.join(directory, "counters.json");
  const contents = `${JSON.stringify(payload, null, 2)}\n`;
  await writeFile(countersPath, contents, { encoding: "utf8", flag: "wx" });
  const sha256 = createHash("sha256").update(contents).digest("hex");
  await writeFile(path.join(directory, "counters.sha256"), `${sha256}  counters.json\n`, { encoding: "utf8", flag: "wx" });
  return { countersPath, directory, sha256 };
}

export function writeMemoryAuditChunk(
  descriptor: number,
  contents: Buffer,
  onWritten: (contents: Buffer) => void,
  write: (descriptor: number, contents: Buffer, offset: number) => number = writeSync,
) {
  let offset = 0;
  while (offset < contents.length) {
    const written = write(descriptor, contents, offset);
    if (written <= 0) throw new Error("Heap snapshot file write made no progress");
    onWritten(contents.subarray(offset, offset + written));
    offset += written;
  }
}

// This is a post-failure diagnostic, after raw counters and their verdict exist.
// It has no baseline heap and cannot attribute the measured growth to objects.
export async function captureMemoryAuditFailure(page: Page, directory: string, failure: { message: string; countersPath: string; sha256: string }) {
  const heapPath = path.join(directory, "post-failure.heapsnapshot");
  const metadataPath = path.join(directory, "post-failure.json");
  const hash = createHash("sha256");
  const maximumBytes = 512 * 1024 * 1024;
  const timeoutMs = 30_000;
  const startedAt = new Date().toISOString();
  let bytes = 0;
  let completed = false;
  let stopped = false;
  let error: string | undefined;
  let descriptor: number | undefined;
  let session: CDPSession | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let rejectCapture: (error: Error) => void = () => {};
  const captureFailure = new Promise<never>((_resolve, reject) => { rejectCapture = reject; });
  const onChunk = ({ chunk }: { chunk: string }) => {
    if (error || stopped) return;
    try {
      const contents = Buffer.from(chunk, "utf8");
      if (bytes + contents.length > maximumBytes) throw new Error("Heap snapshot exceeded the 512 MiB diagnostic limit");
      // Synchronous chunk writes avoid retaining a snapshot-sized write queue.
      writeMemoryAuditChunk(descriptor!, contents, (written) => {
        hash.update(written);
        bytes += written.length;
      });
    } catch (cause) {
      error = String(cause);
      rejectCapture(new Error(error));
    }
  };

  try {
    descriptor = openSync(heapPath, "wx");
    timer = setTimeout(() => rejectCapture(new Error("Heap snapshot diagnostic timed out after 30000 ms")), timeoutMs);
    await Promise.race([
      (async () => {
        const ownedSession = await page.context().newCDPSession(page);
        if (stopped) {
          void ownedSession.detach().catch(() => {});
          return;
        }
        session = ownedSession;
        session.on("HeapProfiler.addHeapSnapshotChunk", onChunk);
        await session.send("HeapProfiler.enable");
        await session!.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
      })(),
      captureFailure,
    ]);
    completed = true;
  } catch (cause) {
    error = String(cause);
  } finally {
    stopped = true;
    if (timer) clearTimeout(timer);
    session?.off("HeapProfiler.addHeapSnapshotChunk", onChunk);
    if (descriptor !== undefined) {
      try { closeSync(descriptor); } catch (cause) { error ??= String(cause); }
    }
    if (session) {
      let detachTimer: ReturnType<typeof setTimeout> | undefined;
      try {
        await Promise.race([
          session.detach(),
          new Promise<never>((_resolve, reject) => {
            detachTimer = setTimeout(() => reject(new Error("Heap snapshot session detach timed out after 1000 ms")), 1_000);
          }),
        ]);
      } catch (cause) {
        error ??= String(cause);
      } finally {
        if (detachTimer) clearTimeout(detachTimer);
      }
    }
  }

  const metadata = {
    bytes, completed, error, failure, heapCreated: descriptor !== undefined,
    heapPath: descriptor === undefined ? null : heapPath, maximumBytes,
    sha256: descriptor === undefined ? null : hash.digest("hex"),
    startedAt, finishedAt: new Date().toISOString(), timeoutMs,
    observation: "post-failure; raw counters and assertion already evaluated; no baseline heap or growth attribution",
  };
  await writeFile(metadataPath, `${JSON.stringify(metadata, null, 2)}\n`, { encoding: "utf8", flag: "wx" });
  return { ...metadata, metadataPath };
}
