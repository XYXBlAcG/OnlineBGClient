import { build } from "esbuild";
import { cp, mkdir, rm } from "node:fs/promises";

const output = "artifacts/server";
await rm(output, { recursive: true, force: true });
await mkdir(`${output}/server`, { recursive: true });
await build({
  entryPoints: ["src/server/main.ts", "src/server/ai-worker.ts"],
  outdir: `${output}/server`,
  outExtension: { ".js": ".mjs" },
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node24",
  define: { "process.env.NODE_ENV": '"production"' },
  banner: {
    js: 'import { createRequire } from "node:module"; const require = createRequire(import.meta.url);',
  },
});
await cp("dist", `${output}/web`, { recursive: true });
await cp("LICENSE", `${output}/LICENSE`);
await cp("THIRD-PARTY-NOTICES.md", `${output}/THIRD-PARTY-NOTICES.md`);
console.log(`服务器资源已生成：${output}`);
