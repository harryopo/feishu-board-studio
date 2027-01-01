#!/usr/bin/env node
// build-diagram.mjs — 一条命令出合规图：IR → 自动布局寻优 → 范式渲染 → 四重硬门禁 → 自动重试修复（含传递约简）→ 原子发布
// 吸收 Archify 方法论：
//  1. 原子发布（Atomic Publish）：所有尝试写入 .staging/ 临时目录并跑完四重门禁，全过后才原子替换正式 diagram.svg / diagram.png。
//     构建失败绝不覆盖已有的合格好图，失败详情与修复单写入 qa-failure.json。
//  2. 证据化修复单（Diagnostics with Fixes）：失败报告每个问题附带 { actual, required } 证据与 supportedFixes（可执行 IR 修改动作）。
//  3. 传递约简保真台账（Transitive Reduction + Fidelity Ledger）：自动重试可精简冗余直达边，但必须把精简清单写进报告不暗丢关系。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import os from "node:os";
import { layoutIR } from "./layout-diagram.mjs";
import { renderIR } from "./render-ir.mjs";
import { verifySvg } from "./verify-geometry.mjs";
import { buildPaperWithCritic } from "./lib/paper-builder.mjs";
import { compileFeishuNative } from "./lib/feishu-native.mjs";
import { firstJsonPositional } from "./lib/cli-util.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

// 学术官方版式套餐（色板 paperTheme + 字体搭配 fontFamily 一键打包，用户显式指定 paperTheme/fontFamily 时优先覆盖）
export const ACADEMIC_PRESETS = {
  "neurips-sans": { label: "顶会经典版（无衬线标签 + 衬线公式 + 低饱和蓝 pastel）", paperTheme: "neurips", fontFamily: "sans" },
  "academic-serif": { label: "国际期刊衬线版（XITS 衬线 + XITS Math 公式 + 宋体）", paperTheme: "neurips", fontFamily: "academic" },
  "campus-tnr-hei": { label: "高校规范混搭版（中文微软雅黑黑体 + 英文 Times New Roman + 清爽 pastel）", paperTheme: "office", fontFamily: "campus" },
  "classic-times": { label: "经典 Times+宋体版（Times New Roman + 宋体 + 蓝琥珀学术色）", paperTheme: "state", fontFamily: "times" },
  "nature-schematic": { label: "Nature 示意图风（细描边 + 低饱和淡彩分区带 + 无衬线，配 nature-single/136/double 版心）", paperTheme: "nature-schematic", fontFamily: "sans" },
};

export function applyAcademicPreset(rawIR, opts = {}) {
  const key = opts.academicPreset || rawIR.academicPreset;
  if (!key || !ACADEMIC_PRESETS[key]) return rawIR;
  const p = ACADEMIC_PRESETS[key];
  return {
    ...rawIR,
    paperTheme: rawIR.paperTheme || p.paperTheme,
    fontFamily: opts.fontFamily || rawIR.fontFamily || p.fontFamily,
    academicPresetApplied: key,
  };
}

function loadSharp() {
  for (const p of [path.join(__dirname, "..", "node_modules")]) {
    try { return require(path.join(p, "sharp")); } catch { /* next */ }
  }
  try { return require("sharp"); } catch { return null; }
}

function atomicWrite(targetPath, content) {
  const tmp = `${targetPath}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, content);
  try {
    fs.renameSync(tmp, targetPath);
  } catch {
    fs.copyFileSync(tmp, targetPath);
  }
}

function runLegacyValidate(svgPath, outDir) {
  try {
    const out = execFileSync("node", [path.join(__dirname, "validate-diagram.mjs"), svgPath, "--json", path.join(outDir, "validation.json")], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
    const j = JSON.parse(out);
    return { ok: j.ok, errors: j.summary.errors, warnings: j.summary.warnings, details: j };
  } catch (e) {
    if (e.stdout) {
      try { const j = JSON.parse(e.stdout); return { ok: false, errors: j.summary.errors, warnings: j.summary.warnings, details: j }; } catch { /* fall */ }
    }
    return { ok: false, errors: 1, warnings: 0, error: String(e.message || e).slice(0, 300) };
  }
}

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
    return { ok: (c.errors || 0) === 0 && (c.warnings || 0) === 0, errors: c.errors ?? 0, warnings: c.warnings ?? 0, summary: c.summary || {}, issues: c.issues || [] };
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

// —— 证据化修复单（吸收 Archify supportedFixes：Agent 拿到后可直接改 IR）——
function generateFixPlan(geometryErrors, legacyErrors, wbIssues, layoutFailedMsg) {
  const plan = [];
  const push = (action, irHint) => {
    if (!plan.some((p) => p.action === action)) plan.push({ action, ...(irHint ? { irHint } : {}) });
  };
  if (layoutFailedMsg) {
    if (/无合法空位|未放置/.test(layoutFailedMsg)) {
      push("标签无合规空位：增大 gapLayer（层间距）至 96~112，或为边精简/删减非必要 label", { gapLayer: 104 });
      push("改为主干总线布局 layout:'spine' 用母线汇流减少走廊拥挤", { layout: "spine" });
    } else {
      push(`布局阶段报错：${String(layoutFailedMsg).replace(/^Error:\s*/, "").slice(0, 240)}`);
      if (/IR 校验失败/.test(layoutFailedMsg)) push("按上方 IR 校验提示精简超宽小注/修正节点 id 与容器引用后重跑");
      else push("检查 IR 的 id 引用是否存在、容器与节点关系是否正确");
    }
  }
  const allIssues = [
    ...geometryErrors.map((e) => ({ check: e.check, evidence: e.extra?.evidence })),
    ...legacyErrors.map((e) => ({ check: e.check })),
    ...wbIssues.map((i) => ({ check: i.type || i.check, message: i.message })),
  ];
  for (const it of allIssues) {
    switch (it.check) {
      case "overlapping-segments":
        push("多条线共线叠压：改用 layout:'spine' 让汇流走公共母线，或调整同层 nodes 顺序", { layout: "spine" });
        break;
      case "dom-arrow-occluded":
      case "text-crosses-zone-border":
      case "dom-text-zone-border":
      case "text-overflow":
      case "edge-label-touches-node":
        push("增大层间距 gapLayer 至 96~112 给标签/箭头留出干净走廊", { gapLayer: 104 });
        break;
      case "edge-cross-node":
      case "edge-pierces-own-node":
      case "container-border-run":
      case "dom-line-over-text":
        push("连线穿过/贴近节点：调整 containers 分层或声明 layout:'spine' 固定主链走向", { layout: "spine" });
        push("换用引擎重新寻优或增大 gapLayer/gapNode 间距", { gapLayer: 96 });
        break;
      case "short-terminal-segment":
      case "corner-port":
        push("增大节点间距（gapLayer / gapNode）使末段直段 ≥20px、端口离角 ≥12px", { gapLayer: 96, gapNode: 64 });
        push("改用 layout:'spine' 自动分位与正交母线路由", { layout: "spine" });
        break;
      case "parallel-lines-too-close":
        push("平行线净距过近：增大 gapLayer / gapNode，或合并同路径的平行冗余边", { gapNode: 64 });
        break;
      case "orphan-edge-label":
      case "dom-orphan-edge-label":
      case "unplaced-label":
        push("边标签拥挤/太远：缩短标签至 ≤6 字，或删减非必要连线 label", { shortenLabels: true });
        break;
      case "node-overlap":
      case "dom-text-overlap":
        push("节点/文字重叠：增大 gapNode 与 gapLayer，或减少单图节点数量（拆分总览+细部）", { gapNode: 64 });
        break;
      case "contrast-ratio":
        push("对比度不足：改用默认 tech-blue 色板，或缩短/上移文字避免压在彩色标签块边缘");
        break;
      case "unsupported-glyph":
        push("文字含飞书画板不支持字形（如 Unicode 下标 ₀₁₂ₙ、⊗、∇）：改用 LaTeX 数学写法（label/note 写 $x_1$、$\\otimes$，或节点用 math/symbol 字段），paper 范式自动渲染矢量公式");
        break;
      case "dom-math-overflow":
      case "dom-math-overlap":
        push("公式与卡片/文字相碰：缩短公式（用缩写符号，完整公式放图注），或增大 gapLayer/gapNode 或减少卡片文字行数");
        break;
      case "dom-trapezoid-overflow":
        push("梯形内文字超斜边安全区：缩短梯形 label 文字或改用普通卡片节点");
        break;
      default:
        if (it.message && /overflows container/.test(it.message)) push("画板判定文字溢出容器：缩短对应 label/note 文案或增大 gapLayer 让标签脱离容器边线");
    }
  }
  return plan;
}

// —— 通用路径重试计划（纯函数，供构建与红绿测试共用）——
export function buildRetryPlan(rawIR, opts = {}) {
  const plan = [];
  const explicit = opts.engine && opts.engine !== "auto" ? opts.engine : null;
  const baseEngine = explicit || (rawIR.engine && rawIR.engine !== "auto" ? rawIR.engine : "auto");
  const isSpine = rawIR.layout === "spine" || baseEngine === "spine";
  const allowTR = rawIR.allowTransitiveReduction !== false; // 默认 auto 重试可精简并记台账；显式 false 严格禁止删边
  if (explicit) {
    plan.push({ engine: explicit, gapScale: 1 });
    plan.push({ engine: explicit, gapScale: 1.2 });
    plan.push({ engine: explicit, gapScale: 1.4 });
    plan.push({ engine: explicit, gapScale: 1.3, directionFlip: true });
  } else if (isSpine) {
    plan.push({ engine: "spine", gapScale: 1 });
    plan.push({ engine: "spine", gapScale: 1.2 });
    plan.push({ engine: "spine", gapScale: 1.4 });
    plan.push({ engine: "spine", gapScale: 1.3, directionFlip: true });
  } else if (baseEngine !== "auto") {
    // IR 显式指定 engine（如 tala / tala-grid / elk）：首轮尊重指定引擎，重试再扩展间距或回退 auto
    plan.push({ engine: baseEngine, gapScale: 1 });
    plan.push({ engine: baseEngine, gapScale: 1.2 });
    plan.push({ engine: "auto", gapScale: 1.2, transitiveReduction: allowTR });
    plan.push({ engine: "elk", gapScale: 1.35, transitiveReduction: allowTR });
  } else {
    plan.push({ engine: "auto", gapScale: 1 });
    plan.push({ engine: "elk", gapScale: 1.15 });
    plan.push(allowTR
      ? { engine: "auto", gapScale: 1.2, transitiveReduction: true }
      : { engine: "auto", gapScale: 1.28 });
    plan.push(allowTR
      ? { engine: "elk", gapScale: 1.35, transitiveReduction: true }
      : { engine: "elk", gapScale: 1.45 });
  }
  return plan;
}

// —— 传递约简（保持图可达性不变，剔除冗余直达边）——
export function reduceTransitiveEdges(irObj) {
  if (irObj.layout === "spine") return { ir: irObj, removed: [] }; // 主干总线由用户显式控制主链，不自动精简
  const nodes = (irObj.nodes || []).map((n) => String(n.id));
  let edges = (irObj.edges || []).map((e, i) => ({ ...e, _key: `${e.from}->${e.to}#${i}` }));
  // 只在非自环、且非重复唯一边的图上做：按 from/to 排序让长链跨度优先处理
  const removed = [];
  const canReach = (src, dst, edgeSet) => {
    if (src === dst) return false;
    const seen = new Set([src]);
    const queue = [src];
    while (queue.length) {
      const cur = queue.shift();
      for (const e of edgeSet) {
        if (e.from !== cur) continue;
        if (e.to === dst) return true;
        if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
      }
    }
    return false;
  };
  // 多轮扫描：优先处理跨越多个非端点中间节点的长边（按源与目标在 nodes 中的位置差绝对值从大到小）
  const idxOf = new Map(nodes.map((id, i) => [id, i]));
  const order = [...edges].sort((a, b) => Math.abs((idxOf.get(b.to) || 0) - (idxOf.get(b.from) || 0)) - Math.abs((idxOf.get(a.to) || 0) - (idxOf.get(a.from) || 0)));
  for (const cand of order) {
    if (cand.from === cand.to) continue;
    const others = edges.filter((e) => e !== cand);
    // 仅当存在长度 ≥2 的替代路径（即中间至少经过一个节点，避免仅互换平行边）时才算传递冗余
    if (canReachViaTwoHops(cand.from, cand.to, others)) {
      edges = others;
      removed.push({ from: cand.from, to: cand.to, label: cand.label || "" });
    }
  }
  void canReach;
  const out = { ...irObj, edges };
  return { ir: out, removed };
}

function canReachViaTwoHops(src, dst, edgeSet) {
  // BFS 但排除 1 跳直达路径本身已由调用者移除该候选边保证；此处确认路径长度 ≥2
  const q = [{ node: src, depth: 0 }];
  const bestDepth = new Map([[src, 0]]);
  while (q.length) {
    const { node, depth } = q.shift();
    if (depth > 6) continue;
    for (const e of edgeSet) {
      if (e.from !== node) continue;
      const nd = depth + 1;
      if (e.to === dst && nd >= 2) return true;
      if (!bestDepth.has(e.to) || nd < bestDepth.get(e.to)) {
        bestDepth.set(e.to, nd);
        q.push({ node: e.to, depth: nd });
      }
    }
  }
  return false;
}

function emitNativeOpenApi(layout, outDir, opts = {}) {
  if (opts.emitOpenApi === false) return null;
  try {
    const svgPath = path.join(outDir, "diagram.svg");
    const svgText = fs.existsSync(svgPath) ? fs.readFileSync(svgPath, "utf8") : null;
    const native = compileFeishuNative(layout, { typographyPreset: opts.typographyPreset || layout.typographyPreset || "classic", svgText });
    atomicWrite(path.join(outDir, "diagram.openapi.json"), JSON.stringify({ nodes: native.nodes }, null, 2));
    return native.meta;
  } catch (e) {
    return { ok: false, error: String(e.message || e) };
  }
}

// —— v2.15 可编辑/交互交付扩展（--editable / --drawio / --vsdx / --html）：draw.io + Visio 原生可编辑 + 自包含交互 HTML ——
// 契约：仅在用户要求「可编辑 / 可演示」时显式开启；任一扩展导出失败不影响已通过门禁的出版产物，失败原因原样写进返回值与 qa-report。
async function emitEditableExports(layout, outDir, opts = {}) {
  const wantDrawio = opts.editable === true || opts.drawio === true;
  const wantVsdx = opts.editable === true || opts.vsdx === true;
  const wantHtml = opts.html === true;
  if (!wantDrawio && !wantVsdx && !wantHtml) return null;
  const res = { requested: { drawio: wantDrawio, vsdx: wantVsdx, html: wantHtml } };
  if (wantDrawio) {
    try {
      const { buildDrawioModel, validateDrawioXml } = await import("./export-drawio.mjs");
      const { xml, stats } = buildDrawioModel(layout, { containers: true });
      const check = validateDrawioXml(xml);
      if (!check.ok) throw new Error(`drawio 结构自检未通过: ${JSON.stringify(check)}`);
      const outPath = path.join(outDir, "diagram.drawio");
      fs.writeFileSync(outPath, xml.replace(/\s*\n\s*/g, ""), "utf8");
      res.drawio = { ok: true, path: outPath, shapeCount: stats.shapeCount, edgeCount: stats.edgeCount, waypointCount: stats.waypointCount, check };
    } catch (e) {
      res.drawio = { ok: false, error: String(e.message || e) };
    }
  }
  if (wantVsdx) {
    try {
      const { runVsdxExport } = await import("./export-vsdx.mjs");
      const outPath = path.join(outDir, "diagram.vsdx");
      const r = runVsdxExport(layout, { outPath, png: path.join(outDir, "vsdx-preview.png"), widthPt: opts.widthPt || 415, force: true });
      res.vsdx = r.ok === true
        ? { ok: true, path: outPath, previewPath: path.join(outDir, "vsdx-preview.png"), shapeCount: r.shapeCount, edgeCount: r.edgeCount, waypointCount: r.waypointCount, widthPt: r.widthPt, heightPt: r.heightPt, executable: r.executable }
        : { ok: false, error: r.reason || "vsdx 导出失败", exitCode: r.exitCode ?? null, stderr: r.stderr ? String(r.stderr).slice(0, 400) : undefined };
    } catch (e) {
      res.vsdx = { ok: false, error: String(e.message || e) };
    }
  }
  if (wantHtml) {
    try {
      const { buildHtml } = await import("./export-html.mjs");
      const svgPath = path.join(outDir, "diagram.svg");
      if (!fs.existsSync(svgPath)) throw new Error("缺少 diagram.svg，无法内联生成交互 HTML");
      const theme = opts.htmlTheme === "dark" ? "dark" : "light";
      const html = buildHtml(layout, fs.readFileSync(svgPath, "utf8"), { theme });
      const outPath = path.join(outDir, "diagram.html");
      fs.writeFileSync(outPath, html, "utf8");
      res.html = { ok: true, path: outPath, bytes: Buffer.byteLength(html, "utf8"), theme };
    } catch (e) {
      res.html = { ok: false, error: String(e.message || e) };
    }
  }
  return res;
}

// 把可编辑扩展结果补写回 qa-report.json（paper 分支的报告由 paper-builder 先落盘）
function attachEditableExportsToReport(outDir, extras) {
  if (!extras) return;
  try {
    const p = path.join(outDir, "qa-report.json");
    if (!fs.existsSync(p)) return;
    const rep = JSON.parse(fs.readFileSync(p, "utf8"));
    rep.editableExports = extras;
    atomicWrite(p, JSON.stringify(rep, null, 2));
  } catch { /* 报告补写失败不推翻已发布产物 */ }
}

export async function buildDiagram(rawIR, opts = {}) {
  rawIR = applyAcademicPreset(rawIR, opts);
  const outDir = path.resolve(opts.outDir || path.join(process.cwd(), "diagram-output"));
  fs.mkdirSync(outDir, { recursive: true });
  const stagingDir = path.join(outDir, ".staging");
  fs.mkdirSync(stagingDir, { recursive: true });
  const maxAttempts = opts.maxAttempts || 4;
  const skipWb = Boolean(opts.skipWhiteboardCli);

  // paper 范式（或显式 optimize）：启用 PaperBanana 式 Critic 多候选闭环 + 出版级导出；其它风格保持原有稳定构建路径
  if (rawIR.style === "paper" || opts.optimize === true) {
    const rep = await buildPaperWithCritic(rawIR, {
      outDir, stagingDir, skipWb, opts: { ...opts, maxAttempts },
      layoutIR, renderIR, verifySvg, runLegacyValidate, runWhiteboardCheck, runWhiteboardRender, generateFixPlan, atomicWrite,
    });
    if (rep.ok) {
      const layout = JSON.parse(fs.readFileSync(path.join(outDir, "layout.json"), "utf8"));
      rep.feishuNative = emitNativeOpenApi(layout, outDir, opts);
      const pubWidthPt = rep.publication && rep.publication.tex && rep.publication.tex.widthPt ? rep.publication.tex.widthPt : opts.widthPt;
      rep.editableExports = await emitEditableExports(layout, outDir, { ...opts, widthPt: pubWidthPt });
      attachEditableExportsToReport(outDir, rep.editableExports);
    }
    return rep;
  }

  const plan = buildRetryPlan(rawIR, { ...opts, engine: opts.engine });
  const attempts = maxAttempts > 0 ? plan.slice(0, maxAttempts) : plan.slice(0, 4);
  const attemptHistory = [];

  for (let i = 0; i < attempts.length; i += 1) {
    const step = attempts[i];
    let modIR = JSON.parse(JSON.stringify(rawIR));
    let reducedEdges = [];
    if (step.transitiveReduction && rawIR.allowTransitiveReduction !== false) {
      const r = reduceTransitiveEdges(modIR);
      modIR = r.ir; reducedEdges = r.removed;
    }
    if (step.gapScale !== 1) {
      modIR.gapLayer = Math.round(((rawIR.gapLayer || 72) * step.gapScale) / 4) * 4;
      modIR.gapNode = Math.round(((rawIR.gapNode || 48) * Math.min(step.gapScale, 1.2)) / 4) * 4;
    }
    if (step.directionFlip && modIR.direction) modIR.direction = modIR.direction === "RIGHT" ? "DOWN" : "RIGHT";

    const stgSvg = path.join(stagingDir, "diagram.svg");
    const stgLayout = path.join(stagingDir, "layout.json");
    const stgPng = path.join(stagingDir, "diagram.png");

    let layout, svg, geometry = { ok: false, errors: [], warnings: [], summary: { errors: 1, warnings: 0 } }, legacy = { ok: false, errors: 1 }, wb = { ok: false, issues: [], summary: {} }, layoutErr = null;
    try {
      layout = await layoutIR(modIR, { engine: step.engine });
      svg = renderIR(layout);
      atomicWrite(stgSvg, svg);
      atomicWrite(stgLayout, JSON.stringify(layout, null, 2));
      geometry = await verifySvg(stgSvg, { strict: opts.strict, layout });
      legacy = runLegacyValidate(stgSvg, stagingDir);
      wb = skipWb ? { ok: true, skipped: true } : runWhiteboardCheck(stgSvg);
    } catch (e) {
      layoutErr = String(e.message || e);
    }

    let rendered = null;
    if (!layoutErr && geometry.ok && legacy.ok && wb.ok) {
      rendered = await runWhiteboardRender(stgSvg, stgPng);
    }
    const renderOk = !rendered || rendered.ok !== false;
    const ok = !layoutErr && geometry.ok && legacy.ok && wb.ok && rendered && renderOk !== false;
    // 修正布尔表达式：当 rendered 为 null 说明没进渲染（不可能 ok），正确判定：
    const passed = !layoutErr && geometry.ok && legacy.ok && wb.ok && rendered !== null && rendered.ok !== false;

    const fixPlan = passed ? [] : generateFixPlan(geometry.errors || [], (legacy.details && legacy.details.errors) || [], wb.issues || [], layoutErr);
    const attemptReport = {
      attempt: i + 1, params: step, engineUsed: layout ? layout.engine : null, ok: passed,
      reducedTransitiveEdges: reducedEdges,
      gates: { geometry: geometry.summary, legacy: legacy.summary || { errors: legacy.errors }, whiteboard: wb.skipped ? "skipped" : { ok: wb.ok, errors: wb.errors, warnings: wb.warnings } },
      layoutError: layoutErr,
      geometryIssues: (geometry.errors || []).slice(0, 10),
      legacyIssues: ((legacy.details && legacy.details.errors) || []).slice(0, 10),
      whiteboardIssues: wb.issues || [],
      supportedFixes: fixPlan,
    };
    void ok;
    attemptHistory.push(attemptReport);

    if (passed) {
      // 原子发布：全部通过后才替换正式产物
      const finalSvg = path.join(outDir, "diagram.svg");
      const finalPng = path.join(outDir, "diagram.png");
      const finalLayout = path.join(outDir, "layout.json");
      atomicWrite(finalSvg, fs.readFileSync(stgSvg));
      atomicWrite(finalPng, fs.readFileSync(stgPng));
      atomicWrite(finalLayout, JSON.stringify(layout, null, 2));
      if (fs.existsSync(path.join(stagingDir, "validation.json"))) atomicWrite(path.join(outDir, "validation.json"), fs.readFileSync(path.join(stagingDir, "validation.json")));

      const fidelityLedger = {
        removedTransitiveEdges: reducedEdges,
        note: reducedEdges.length ? `为减少跨层冗线，自动精简了 ${reducedEdges.length} 条可由其它路径替代的直达边（可达性保持不变）` : "未精简任何连线",
      };
      const editableExports = await emitEditableExports(layout, outDir, opts);
      const report = {
        ok: true, publishedAtomically: true, outDir, svgPath: finalSvg, pngPath: finalPng, layoutPath: finalLayout,
        engine: layout.engine, attemptsUsed: i + 1,
        gates: { geometry: { ok: true, ...geometry.summary, domMode: geometry.domMode, metrics: geometry.metrics }, legacy: { ok: true, ...legacy.summary }, whiteboard: wb.skipped ? { skipped: true } : { ok: true, errors: wb.errors, warnings: wb.warnings, summary: wb.summary } },
        render: rendered,
        fidelityLedger,
        feishuNative: emitNativeOpenApi(layout, outDir, opts),
        editableExports,
        layoutMetrics: layout.metrics,
        attemptHistory,
      };
      atomicWrite(path.join(outDir, "qa-report.json"), JSON.stringify(report, null, 2));
      return report;
    }
  }

  // 原子保护：不覆盖原有 diagram.svg / diagram.png / qa-report.json 合格产物；失败详情写 qa-failure.json
  const lastFixes = attemptHistory.length ? attemptHistory[attemptHistory.length - 1].supportedFixes : [];
  const report = {
    ok: false, publishedAtomically: false, outDir, attemptsUsed: attempts.length, attemptHistory,
    supportedFixes: lastFixes,
    preservedExistingOutput: fs.existsSync(path.join(outDir, "diagram.svg")),
    failureReportPath: path.join(outDir, "qa-failure.json"),
    message: "所有自动尝试均未通过全部硬门禁。已启用原子保护：未覆盖目录内原有的合格 SVG/PNG。请按 supportedFixes 修改 IR 后重跑（失败详情见 qa-failure.json）。",
  };
  atomicWrite(path.join(outDir, "qa-failure.json"), JSON.stringify(report, null, 2));
  return report;
}

// CLI
if (process.argv[1] && process.argv[1].endsWith("build-diagram.mjs")) {
  const args = process.argv.slice(2);
  const input = firstJsonPositional(args);
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  if (!input || args.includes("--help")) {
    console.log("Usage: node build-diagram.mjs <ir.json> [--out-dir dir] [--engine auto] [--venue neurips|cvpr|iclr|icml|acl|aaai|word|word-a4|word-a4-25|word-a4-narrow|nature-single|nature-136|nature-double] [--column double|single] [--academic-preset neurips-sans|academic-serif|campus-tnr-hei|classic-times] [--font-family academic|times|campus|sans] [--skip-whiteboard-cli] [--strict] [--no-latex-pdf] [--no-pptx] [--force-pptx] [--preview-png] [--evidence-policy strict|report] [--requirements req.json] [--baseline dir] [--preserve-baseline] [--revision-log log.json] [--typography-preset classic|academic|compact|presentation] [--no-openapi] [--editable] [--drawio] [--vsdx] [--html [--html-theme light|dark]]");
    process.exit(input ? 0 : 2);
  }
  const rawIR = JSON.parse(fs.readFileSync(path.resolve(input), "utf8"));
  buildDiagram(rawIR, {
    outDir: opt("--out-dir", null) || undefined,
    engine: opt("--engine", undefined),
    venue: opt("--venue", undefined),
    column: opt("--column", undefined),
    widthPt: opt("--width-pt", undefined) ? Number(opt("--width-pt", undefined)) : undefined,
    fontSizePt: opt("--font-pt", undefined) ? Number(opt("--font-pt", undefined)) : undefined,
    skipWhiteboardCli: args.includes("--skip-whiteboard-cli"),
    strict: args.includes("--strict"),
    maxAttempts: Number(opt("--max-attempts", 4)),
    latexPdf: !args.includes("--no-latex-pdf"),
    pptx: !args.includes("--no-pptx"),
    forcePptx: args.includes("--force-pptx"),
    previewPng: args.includes("--preview-png"),
    fontFamily: opt("--font-family", undefined),
    fontLatin: opt("--font-latin", undefined),
    fontCjk: opt("--font-cjk", undefined),
    academicPreset: opt("--academic-preset", undefined),
    evidencePolicy: opt("--evidence-policy", undefined),
    requirements: opt("--requirements", undefined),
    baseline: opt("--baseline", undefined),
    preserveBaseline: args.includes("--preserve-baseline"),
    revisionLog: opt("--revision-log", undefined),
    typographyPreset: opt("--typography-preset", undefined),
    emitOpenApi: !args.includes("--no-openapi"),
    editable: args.includes("--editable"),
    drawio: args.includes("--drawio"),
    vsdx: args.includes("--vsdx"),
    html: args.includes("--html"),
    htmlTheme: opt("--html-theme", "light"),
  }).then((rep) => {
    const brief = { ok: rep.ok, outDir: rep.outDir, engine: rep.engine, attemptsUsed: rep.attemptsUsed, gates: rep.gates, paperCritic: rep.paperCritic, publication: rep.publication, fidelityLedger: rep.fidelityLedger, revision: rep.revision, feishuNative: rep.feishuNative, editableExports: rep.editableExports, supportedFixes: rep.supportedFixes, attemptHistoryCount: (rep.attemptHistory || []).length };
    console.log(JSON.stringify(brief, null, 2));
    process.exit(rep.ok ? 0 : 1);
  }).catch((e) => { console.error(e.stack || e); process.exit(1); });
}
