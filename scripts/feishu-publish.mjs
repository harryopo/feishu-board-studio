#!/usr/bin/env node
// feishu-publish.mjs — 飞书原生可编辑发布 CLI
// 用法示例：
//   node scripts/feishu-publish.mjs --check
//   node scripts/feishu-publish.mjs --openapi ./out/layout.json --out-dir ./out --svg ./out/diagram.svg --typography-preset academic
//   node scripts/feishu-publish.mjs --from-svg-openapi ./out/diagram.svg --out-dir ./out
//   node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out --whiteboard-token wbcnXXX --dry-run
//   node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out --whiteboard-token wbcnXXX --overwrite --yes
import fs from "node:fs";
import path from "node:path";
import { compileFeishuNative } from "./lib/feishu-native.mjs";
import {
  checkAuthStatus, findWhiteboardCliEntry,
  whiteboardCliToOpenApi, probeOverwrite, writeWhiteboard,
  exportWhiteboard, queryWhiteboard, readbackVerify, publishNativeToFeishu,
} from "./lib/feishu-cli.mjs";

const args = process.argv.slice(2);
const has = (k) => args.includes(k);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const outDir = path.resolve(opt("--out-dir", "diagram-output"));
fs.mkdirSync(outDir, { recursive: true });

const layoutPath = opt("--publish") || opt("--openapi");
const svgPath = opt("--svg") || opt("--from-svg-openapi");

let report;
try {
  if (has("--check") || args.length === 0) {
    report = { ok: true, auth: checkAuthStatus(), whiteboardCli: findWhiteboardCliEntry() };
  } else if (layoutPath && has("--publish")) {
    const layout = JSON.parse(fs.readFileSync(path.resolve(layoutPath), "utf8"));
    report = publishNativeToFeishu({
      layout, outDir,
      svgText: svgPath && fs.existsSync(svgPath) ? fs.readFileSync(svgPath, "utf8") : null,
      whiteboardToken: opt("--whiteboard-token"),
      docUrl: opt("--doc-url"), docId: opt("--doc-id"), createDocTitle: opt("--create-doc-title"),
      idempotentToken: opt("--idempotent-token"),
      typographyPreset: opt("--typography-preset", "classic"),
      overwrite: has("--overwrite"),
      yes: has("--yes"),
      readback: !has("--no-readback"),
      preview: has("--preview"),
    });
  } else if (layoutPath && has("--openapi")) {
    const layout = JSON.parse(fs.readFileSync(path.resolve(layoutPath), "utf8"));
    const native = compileFeishuNative(layout, {
      typographyPreset: opt("--typography-preset", "classic"),
      svgText: svgPath && fs.existsSync(svgPath) ? fs.readFileSync(svgPath, "utf8") : null,
    });
    const p = path.join(outDir, "diagram.openapi.json");
    fs.writeFileSync(p, JSON.stringify({ nodes: native.nodes }, null, 2), "utf8");
    report = { ok: true, openapiPath: p, nativeMeta: native.meta };
  } else if (svgPath && has("--from-svg-openapi")) {
    report = whiteboardCliToOpenApi(svgPath, path.join(outDir, "diagram.svg.openapi.json"));
  } else if (has("--probe")) {
    report = probeOverwrite({
      whiteboardToken: opt("--whiteboard-token"),
      source: path.resolve(opt("--source", path.join(outDir, "diagram.openapi.json"))),
      inputFormat: opt("--input-format", "raw"),
      idempotentToken: opt("--idempotent-token"),
    });
  } else if (has("--write")) {
    report = writeWhiteboard({
      whiteboardToken: opt("--whiteboard-token"),
      source: path.resolve(opt("--source", path.join(outDir, "diagram.openapi.json"))),
      inputFormat: opt("--input-format", "raw"),
      idempotentToken: opt("--idempotent-token"),
      overwrite: has("--overwrite"), yes: has("--yes"),
    });
  } else if (has("--export")) {
    report = exportWhiteboard({
      whiteboardToken: opt("--whiteboard-token"),
      outputType: opt("--export"),
      output: opt("--output", path.join(outDir, "feishu-export")),
    });
  } else if (has("--query")) {
    report = queryWhiteboard({
      whiteboardToken: opt("--whiteboard-token"),
      outputAs: opt("--query"),
      output: opt("--output", path.join(outDir, "feishu-query")),
    });
  } else if (has("--readback")) {
    report = readbackVerify({ whiteboardToken: opt("--whiteboard-token"), outDir });
  } else {
    report = { ok: false, error: "未识别操作。使用 --check / --publish / --openapi / --from-svg-openapi / --probe / --write / --export / --query / --readback" };
  }
} catch (e) {
  report = { ok: false, error: String(e.stack || e.message || e) };
}
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
