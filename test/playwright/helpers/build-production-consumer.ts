import path from "node:path";
import { build } from "vite";

/** Vite selects the JSX transform before replacing process.env references in the bundle. */
export async function buildProductionConsumer(entry: string): Promise<string> {
  const previousNodeEnv = process.env.NODE_ENV;
  try {
    process.env.NODE_ENV = "production";
    const output = await build({
      configFile: false,
      logLevel: "error",
      define: { "process.env.NODE_ENV": JSON.stringify("production") },
      build: { write: false, minify: false, lib: { entry: path.resolve(entry), formats: ["es"], fileName: "consumer" } },
    });
    const chunk = (Array.isArray(output) ? output[0] : output) as { output: Array<{ type: string; code?: string }> };
    const scripts = chunk.output.filter(item => item.type === "chunk");
    if (scripts.length !== 1 || !scripts[0]?.code) throw new Error("Expected one self-contained production consumer bundle");
    return scripts[0].code;
  } finally {
    if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previousNodeEnv;
  }
}
