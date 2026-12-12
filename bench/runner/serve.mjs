import { readFile } from "node:fs/promises";
import http from "node:http";
import path from "node:path";

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
/** 빈 임시 포트를 OS에서 받는다(4002 등 고정 포트를 쓰지 않음). */
export async function serve(directory) {
  const server = http.createServer(async (request, response) => {
    const pathname = new URL(request.url, "http://localhost").pathname;
    const file = path.extname(pathname) ? pathname : "/index.html";
    const target = path.join(directory, path.normalize(file));
    try {
      const body = await readFile(target);
      response.writeHead(200, { "content-type": types[path.extname(target)] ?? "application/octet-stream" }).end(body);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  return { port: server.address().port, close: () => new Promise(resolve => { server.close(resolve); server.closeAllConnections(); }) };
}
