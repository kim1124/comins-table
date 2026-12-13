import { readCsvFileRows, type CsvFileReply } from "./csv-file-import";

self.onmessage = async (event: MessageEvent<File>) => {
  let reply: CsvFileReply;
  try {
    reply = { ok: true, rows: readCsvFileRows(await event.data.arrayBuffer()) };
  } catch {
    reply = { ok: false };
  }
  self.postMessage(reply);
};
