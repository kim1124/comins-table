import { readFileSync } from "node:fs";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createXlsxWorkerCompressionPlugin } from "./example/build/xlsx-worker-compression";

export default defineConfig({
  plugins: [react(), {
    name: "playground-favicon",
    transformIndexHtml() {
      // Chrome can revalidate a URL favicon after same-document navigation.
      const svg = readFileSync(new URL("./example/public/comins-symbol.svg", import.meta.url));
      return [{
        tag: "link",
        attrs: { rel: "icon", type: "image/svg+xml", href: `data:image/svg+xml;base64,${svg.toString("base64")}` },
        injectTo: "head",
      }];
    },
  }],
  worker: { plugins: () => [createXlsxWorkerCompressionPlugin()] },
  root: "example",
  optimizeDeps: { include: ["xlsx", "@federicocarboni/saxe", "write-excel-file/universal", "write-excel-file/utility", "@zip.js/zip.js/index-native.js"] },
  server: {
    host: "127.0.0.1",
    port: 4002,
    strictPort: true,
  },
});
