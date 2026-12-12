/** 원본은 메모리에서만 다루고, 보존이 필요할 때만 호출자가 압축해 저장한다. */
export async function takeSnapshot(session) {
  const chunks = [];
  session.on("HeapProfiler.addHeapSnapshotChunk", ({ chunk }) => chunks.push(chunk));
  await session.send("HeapProfiler.takeHeapSnapshot", { reportProgress: false });
  session.off("HeapProfiler.addHeapSnapshotChunk");
  return chunks.join("");
}

export function summarizeSnapshot(text) {
  const heap = JSON.parse(text);
  const fields = heap.snapshot.meta.node_fields, types = heap.snapshot.meta.node_types[0];
  const width = fields.length, size = fields.indexOf("self_size"), name = fields.indexOf("name");
  const counts = {}, bytes = {}, names = {};
  for (let offset = 0; offset < heap.nodes.length; offset += width) {
    const type = types[heap.nodes[offset]];
    counts[type] = (counts[type] ?? 0) + 1;
    bytes[type] = (bytes[type] ?? 0) + heap.nodes[offset + size];
    if (type === "object") { const key = heap.strings[heap.nodes[offset + name]]; names[key] = (names[key] ?? 0) + 1; }
  }
  return { counts, bytes, names };
}
