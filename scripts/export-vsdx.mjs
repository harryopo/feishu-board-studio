#!/usr/bin/env node
// export-vsdx.mjs — v2.15 .vsdx 导出的 Node 壳：定位 pwsh/powershell，把 layout 与参数交给 export-vsdx.ps1（Vis COM）执行
// 中文一律走临时 JSON 文件传递，避免命令行编码问题；PS 的 JSON 结果原样透传到 stdout。
// CLI:
//   node scripts/export-vsdx.mjs <layout.json> --out <diagram.vsdx> [--png <preview.png>] [--width-pt 415] [--force]
// stdout: 单行 JSON 摘要（PS 侧结果原样，壳层补 outPath / stats 字段）
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { texToPlain } from "./lib/math-tex.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PS1_PATH = path.join(__dirname, "export-vsdx.ps1");

function parseArgs(argv) {
  const args = argv.slice(2);
  const pos = args.filter((a) => !a.startsWith("--"));
  const opt = (k, d) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : d;
  };
  return {
    layoutPath: pos[0] || null,
    outPath: opt("--out", null),
    png: opt("--png", null),
    widthPt: opt("--width-pt", null) ? Number(opt("--width-pt", null)) : 415,
    force: args.includes("--force"),
    help: args.includes("--help") || args.includes("-h"),
  };
}

function findPowerShell() {
  const candidates = ["pwsh", "powershell"];
  for (const exe of candidates) {
    const probe = spawnSync(exe, ["-NoProfile", "-Command", "echo ok"], { encoding: "utf8" });
    if (probe.error == null) return exe;
  }
  return null;
}

// 读取 layout，预计算纯文本公式（PS 侧不再解析 TeX），返回 resolved layout 对象
export function prepareLayout(layout) {
  const nodes = (layout.nodes || []).map((n) => ({
    ...n,
    _plainMath: n.math ? texToPlain(n.math) : "",
  }));
  return { ...layout, nodes };
}

export function runVsdxExport(layout, opts) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-vsdx-"));
  const resolvedPath = path.join(tmpDir, "layout.resolved.json");
  const configPath = path.join(tmpDir, "vsdx.config.json");
  fs.writeFileSync(resolvedPath, JSON.stringify(prepareLayout(layout)), "utf8");

  const config = {
    layoutPath: resolvedPath,
    outVsdx: path.resolve(opts.outPath),
    outPng: opts.png ? path.resolve(opts.png) : "",
    widthPt: opts.widthPt ?? 415,
    force: Boolean(opts.force),
  };
  fs.writeFileSync(configPath, JSON.stringify(config), "utf8");

  const ps = findPowerShell();
  if (!ps) return { ok: false, reason: "未找到 pwsh / powershell 可执行文件" };

  const psArgs = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", PS1_PATH, "-ConfigJson", configPath];
  const res = spawnSync(ps, psArgs, { encoding: "utf8", maxBuffer: 4 * 1024 * 1024 });
  const stdout = (res.stdout || "").trim();
  const stderr = (res.stderr || "").trim();

  let parsed = null;
  const lastLine = stdout.split(/\r?\n/).filter(Boolean).pop();
  if (lastLine) {
    try { parsed = JSON.parse(lastLine); } catch { parsed = null; }
  }
  if (res.status !== 0 || !parsed || parsed.ok !== true) {
    return {
      ok: false,
      exitCode: res.status,
      reason: parsed && parsed.reason ? parsed.reason : "vsdx 导出失败",
      stdout,
      stderr,
    };
  }
  return { ...parsed, outPath: config.outVsdx, executable: ps };
}

function main() {
  const a = parseArgs(process.argv);
  if (a.help || !a.layoutPath || !a.outPath) {
    console.log("Usage: node scripts/export-vsdx.mjs <layout.json> --out <diagram.vsdx> [--png <preview.png>] [--width-pt 415] [--force]");
    process.exit(a.help ? 0 : 2);
  }
  const layout = JSON.parse(fs.readFileSync(path.resolve(a.layoutPath), "utf8"));
  const result = runVsdxExport(layout, a);
  console.log(JSON.stringify(result));
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__dirname, "export-vsdx.mjs")) {
  main();
}
