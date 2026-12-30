#!/usr/bin/env node
// build-diagram.mjs — 一条命令出合规图：IR → 自动布局寻优 → 纯架构风渲染 → 四重硬门禁 → 自动重试修复 → PNG + QA 报告
// 用法：
//   node scripts/build-diagram.mjs <ir.json> [--out-dir ./diagrams/xxx] [--engine auto|tala-grid|elk|tala]
//        [--skip-whiteboard-cli] [--strict] [--max-attempts 4]
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";
import os from "node:os";
import { layoutIR } from "./layout-diagram.mjs";
import { renderIR } from "./render-ir.mjs";
import { verifySvg } from "./verify-geometry.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

function loadSharp() {
  for (const p of [path.join(__dirname, "..", "node_modules"), "C:/Users/Administrator/.workbuddy/binaries/node/workspace/node_modules"]) {
    try { return require(path.join(p, "sharp")); } catch { /* next */ }
  }
  try { return require("sharp"); } catch { return null; }
}

function runLegacyValidate(svgPath) {
  try {
    const out = execFileSync("node", [path.join(__dirname, "validate-diagram.mjs"), svgPath, "--json", path.join(path.dirname(svgPath), "validation.json")], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
    const j = JSON.parse(out);
    return { ok: j.ok, errors: j.summary.errors, warnings: j.summary.warnings, details: j };
  } catch (e) {
    if (e.stdout) {
      try { const j = JSON.parse(e.stdout); return { ok: false, errors: j.summary.errors, warnings: j.summary.warnings, details: j }; } catch { /* fall */ }
    }
    return { ok: false, errors: 1, warnings: 0, error: String(e.message || e).slice(0, 300) };
  }
}


// 定位已缓存的 @larksuite/whiteboard-cli JS 入口（避免 npx 在含空格路径下的 shell 拆词问题，且免网络检查提速）
function findWhiteboardCliEntry() {
  const candidates = [];
  const localRoot = path.join(process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local"), "npm-cache", "_npx");
  if (fs.existsSync(localRoot)) {
    for (const d of fs.readdirSync(localRoot)) {
      const p = path.join(localRoot, d, "node_modules", "@larksuite", "whiteboard-cli", "package.json");
      if (fs.existsSync(p)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(p, "utf8"));
          const bin = typeof pkg.bin === "string" ? pkg.bin : (pkg.bin && (pkg.bin["whiteboard-cli"] || Object.values(pkg.bin)[0]));
          if (bin) {
            const js = path.resolve(path.dirname(p), bin);
            if (fs.existsSync(js)) candidates.push({ js, mtime: fs.statSync(p).mtimeMs, version: pkg.version });
          }
        } catch { /* skip */ }
      }
    }
  }
  candidates.sort((a, b) => (b.version || "").localeCompare(a.version || "", undefined, { numeric: true }) || b.mtime - a.mtime);
  return candidates.length ? candidates[0].js : null;
}

function runWbCli(args) {
  const entry = findWhiteboardCliEntry();
  if (entry) {
    try {
      const out = execFileSync(process.execPath, [entry, ...args], { encoding: "utf8", shell: false, timeout: 90000, maxBuffer: 30 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
      return { okExec: true, out };
    } catch (e) {
      return { okExec: false, out: (e.stdout || "").toString(), err: String(e.stderr || e.message || e) };
    }
  }
  // 兜底：npx.cmd 直接调用（无 shell 拼接，参数数组逐个转义）
  try {
    const out = execFileSync(process.platform === "win32" ? "npx.cmd" : "npx", ["-y", "@larksuite/whiteboard-cli@^0.2.13", ...args], { encoding: "utf8", timeout: 120000, maxBuffer: 30 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    return { okExec: true, out };
  } catch (e) {
    return { okExec: false, out: (e.stdout || "").toString(), err: String(e.stderr || e.message || e) };
  }
}

function runWhiteboardCheck(svgPath) {
  const r = runWbCli(["-i", svgPath, "-f", "svg", "--check"]);
  const j = extractJson(r.out);
  if (j) {
    const c = (j.data && j.data.check) || j.check || {};
    return { ok: (c.errors || 0) === 0 && (c.warnings || 0) === 0, errors: c.errors ?? 0, warnings: c.warnings ?? 0, summary: c.summary || {}, issues: c.issues || [], errorMessage: r.okExec ? null : (r.err || "").slice(0, 300) };
  }
  return { ok: false, errors: 1, warnings: 0, summary: {}, issues: [], errorMessage: (r.err || r.out || "whiteboard-cli 无有效输出").slice(0, 300) };
}

async function runWhiteboardRender(svgPath, pngPath) {
  const r = runWbCli(["-i", svgPath, "-o", pngPath, "-f", "svg"]);
  if (r.okExec && fs.existsSync(pngPath) && fs.statSync(pngPath).size > 1000) return { ok: true, renderer: "whiteboard-cli" };
  const sharp = loadSharp();
  if (sharp) {
    try {
      await sharp(Buffer.from(fs.readFileSync(svgPath, "utf8"))).png().toFile(pngPath);
      return { ok: true, renderer: "sharp-fallback", note: (r.err || "").slice(0, 160) };
    } catch (e) { return { ok: false, error: String(e.message || e) }; }
  }
  return { ok: false };
}

function extractJson(text) {
  const s = String(text || "");
  const i = s.indexOf("{");
  if (i < 0) return null;
  try { return JSON.parse(s.slice(i)); } catch { return null; }
}

export async function buildDiagram(rawIR, opts = {}) {
  const outDir = path.resolve(opts.outDir || path.join(process.cwd(), "diagram-output"));
  fs.mkdirSync(outDir, { recursive: true });
  const maxAttempts = opts.maxAttempts || 4;
  const skipWb = Boolean(opts.skipWhiteboardCli);

  // 候选尝试计划（门禁失败自动切换策略重试）
  const plan = [];
  const explicit = opts.engine && opts.engine !== "auto" ? opts.engine : null;
  const baseEngine = explicit || rawIR.engine || "auto";
  if (explicit) {
    // 显式指定引擎时：保持该引擎不变，只调间距与方向（尊重无 D2 等环境约束）
    plan.push({ engine: explicit, gapScale: 1 });
    plan.push({ engine: explicit, gapScale: 1.2 });
    plan.push({ engine: explicit, gapScale: 1.4 });
    plan.push({ engine: explicit, gapScale: 1.3, directionFlip: true });
  } else {
    plan.push({ engine: "auto", gapScale: 1 });
    plan.push({ engine: "elk", gapScale: 1.15 });
    plan.push({ engine: "tala", gapScale: 1.25 });
    plan.push({ engine: "auto", gapScale: 1.35, directionFlip: true });
  }
  const attempts = maxAttempts > 0 ? plan.slice(0, maxAttempts) : plan.slice(0, 4);
  const attemptHistory = [];

  let finalRes = null;
  for (let i = 0; i < attempts.length; i += 1) {
    const step = attempts[i];
    const modIR = JSON.parse(JSON.stringify(rawIR));
    if (step.gapScale !== 1) {
      modIR.gapLayer = Math.round(((rawIR.gapLayer || 72) * step.gapScale) / 4) * 4;
      modIR.gapNode = Math.round(((rawIR.gapNode || 48) * Math.min(step.gapScale, 1.2)) / 4) * 4;
    }
    if (step.directionFlip && modIR.direction) modIR.direction = modIR.direction === "RIGHT" ? "DOWN" : "RIGHT";

    let layout, svg;
    try {
      layout = await layoutIR(modIR, { engine: step.engine });
      svg = renderIR(layout);
    } catch (e) {
      finalRes = { ok: false, stage: "layout-render", attempt: i + 1, error: String(e.message || e) };
      continue;
    }
    const svgPath = path.join(outDir, "diagram.svg");
    fs.writeFileSync(svgPath, svg);
    fs.writeFileSync(path.join(outDir, "layout.json"), JSON.stringify(layout, null, 2));

    const geometry = await verifySvg(svgPath, { strict: opts.strict, layout });
    const legacy = runLegacyValidate(svgPath);
    const wb = skipWb ? { ok: true, skipped: true } : runWhiteboardCheck(svgPath);

    const ok = geometry.ok && legacy.ok && wb.ok;
    const attemptReport = {
      attempt: i + 1, params: step, engineUsed: layout.engine, ok,
      gates: { geometry: geometry.summary, legacy: legacy.summary || { errors: legacy.errors }, whiteboard: wb.skipped ? "skipped" : { ok: wb.ok, errors: wb.errors, warnings: wb.warnings } },
      geometryIssues: geometry.errors.slice(0, 10),
      legacyIssues: (legacy.details && legacy.details.errors ? legacy.details.errors : []).slice(0, 10),
      whiteboardIssues: wb.issues || [],
    };
    attemptHistory.push(attemptReport);

    if (ok) {
      const pngPath = path.join(outDir, "diagram.png");
      const rendered = await runWhiteboardRender(svgPath, pngPath);
      const report = {
        ok: true, outDir, svgPath, pngPath, layoutPath: path.join(outDir, "layout.json"),
        engine: layout.engine, attemptsUsed: i + 1,
        gates: { geometry: { ok: true, ...geometry.summary, domMode: geometry.domMode, metrics: geometry.metrics }, legacy: { ok: true, ...legacy.summary }, whiteboard: wb.skipped ? { skipped: true } : { ok: true, errors: wb.errors, warnings: wb.warnings, summary: wb.summary } },
        render: rendered,
        layoutMetrics: layout.metrics,
        attemptHistory: attemptHistory,
      };
      fs.writeFileSync(path.join(outDir, "qa-report.json"), JSON.stringify(report, null, 2));
      return report;
    }
  }
  const report = {
    ok: false, outDir, attemptsUsed: attempts.length, attemptHistory,
    message: "所有自动尝试均未同时通过全部硬门禁，未标记为合格产物。请查看 qa-report.json 中的具体几何问题调整 IR（如减少连线、简化跨层回流或增大间距）",
  };
  fs.writeFileSync(path.join(outDir, "qa-report.json"), JSON.stringify(report, null, 2));
  return report;
}

// CLI
if (process.argv[1] && process.argv[1].endsWith("build-diagram.mjs")) {
  const args = process.argv.slice(2);
  const input = args.find((a) => !a.startsWith("--") && a.endsWith(".json"));
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  if (!input || args.includes("--help")) {
    console.log("Usage: node build-diagram.mjs <ir.json> [--out-dir dir] [--engine auto] [--skip-whiteboard-cli] [--strict]");
    process.exit(input ? 0 : 2);
  }
  const rawIR = JSON.parse(fs.readFileSync(path.resolve(input), "utf8"));
  // 替换全局 history 收集
  const origPush = Array.prototype.push;
  void origPush;
  buildDiagram(rawIR, {
    outDir: opt("--out-dir", null) || undefined,
    engine: opt("--engine", undefined),
    skipWhiteboardCli: args.includes("--skip-whiteboard-cli"),
    strict: args.includes("--strict"),
    maxAttempts: Number(opt("--max-attempts", 4)),
  }).then((rep) => {
    // 简洁摘要输出
    const brief = { ok: rep.ok, outDir: rep.outDir, engine: rep.engine, attemptsUsed: rep.attemptsUsed, gates: rep.gates, metrics: rep.layoutMetrics, attemptHistoryCount: (rep.attemptHistory || []).length };
    console.log(JSON.stringify(brief, null, 2));
    process.exit(rep.ok ? 0 : 1);
  }).catch((e) => { console.error(e.stack || e); process.exit(1); });
}
