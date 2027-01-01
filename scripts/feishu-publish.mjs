#!/usr/bin/env node
// feishu-publish.mjs — 飞书原生可编辑发布 CLI
// 用法示例：
//   node scripts/feishu-publish.mjs --check
//   node scripts/feishu-publish.mjs --login
//   node scripts/feishu-publish.mjs --complete-login
//   node scripts/feishu-publish.mjs --openapi ./out/layout.json --out-dir ./out --svg ./out/diagram.svg --typography-preset academic
//   node scripts/feishu-publish.mjs --from-svg-openapi ./out/diagram.svg --out-dir ./out
//   node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out --doc-url <URL> --create-doc-title "架构图"
//   node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out --whiteboard-token wbcnXXX --overwrite --yes --preview
import fs from "node:fs";
import path from "node:path";
import { compileFeishuNative } from "./lib/feishu-native.mjs";
import {
  checkAuthStatus, findWhiteboardCliEntry,
  whiteboardCliToOpenApi, probeOverwrite, writeWhiteboard,
  exportWhiteboard, queryWhiteboard, readbackVerify, publishNativeToFeishu,
  startDeviceLogin, completeDeviceLogin,
} from "./lib/feishu-cli.mjs";

const args = process.argv.slice(2);
const has = (k) => args.includes(k);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const outDir = path.resolve(opt("--out-dir", "diagram-output"));

const layoutPath = opt("--publish") || opt("--openapi");
const svgPath = opt("--svg") || opt("--from-svg-openapi");
const readSvg = (fallbackBaseDir) => {
  if (svgPath && fs.existsSync(svgPath)) return fs.readFileSync(svgPath, "utf8");
  const auto = path.join(fallbackBaseDir || outDir, "diagram.svg");
  return fs.existsSync(auto) ? fs.readFileSync(auto, "utf8") : null;
};

let report;
try {
  if (has("--check") || args.length === 0) {
    report = { ok: true, auth: checkAuthStatus(), whiteboardCli: findWhiteboardCliEntry() };
  } else if (has("--login")) {
    report = startDeviceLogin({ qrOutputPath: opt("--qr", undefined) });
  } else if (has("--complete-login")) {
    report = completeDeviceLogin({});
  } else if (layoutPath && has("--publish")) {
    fs.mkdirSync(outDir, { recursive: true });
    const absLayout = path.resolve(layoutPath);
    const layout = JSON.parse(fs.readFileSync(absLayout, "utf8"));
    report = publishNativeToFeishu({
      layout, outDir,
      svgText: readSvg(path.dirname(absLayout)),
      whiteboardToken: opt("--whiteboard-token"),
      docUrl: opt("--doc-url"), docId: opt("--doc-id"), createDocTitle: opt("--create-doc-title"),
      idempotentToken: opt("--idempotent-token"),
      typographyPreset: opt("--typography-preset", layout.typographyPreset || "classic"),
      overwrite: has("--overwrite"),
      yes: has("--yes"),
      readback: !has("--no-readback"),
      preview: has("--preview"),
    });
  } else if (layoutPath && has("--openapi")) {
    fs.mkdirSync(outDir, { recursive: true });
    const absLayout = path.resolve(layoutPath);
    const layout = JSON.parse(fs.readFileSync(absLayout, "utf8"));
    const native = compileFeishuNative(layout, {
      typographyPreset: opt("--typography-preset", layout.typographyPreset || "classic"),
      svgText: readSvg(path.dirname(absLayout)),
    });
    const p = path.join(outDir, "diagram.openapi.json");
    fs.writeFileSync(p, JSON.stringify({ nodes: native.nodes }, null, 2), "utf8");
    report = { ok: true, openapiPath: p, nativeMeta: native.meta };
  } else {
    fs.mkdirSync(outDir, { recursive: true });
    if (svgPath && has("--from-svg-openapi")) {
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
      report = { ok: false, error: "未识别操作。使用 --check / --login / --complete-login / --publish / --openapi / --from-svg-openapi / --probe / --write / --export / --query / --readback" };
    }
  }
} catch (e) {
  report = { ok: false, error: String(e.stack || e.message || e) };
}
console.log(JSON.stringify(report, null, 2));
process.exit(report.ok ? 0 : 1);
