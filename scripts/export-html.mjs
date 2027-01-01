#!/usr/bin/env node
// export-html.mjs — 自包含交互式 HTML 导出（Archify / Cocoon 路线：内联 SVG + 原生 JS 平移缩放 + 导出 SVG/PNG）
// 方法论来源：
//  - archify（tt-a1i，116k 星）：JSON IR -> 单文件交互 HTML，内联 SVG，浏览器内平移缩放，可回导矢量 SVG
//  - Cocoon architecture-diagram-generator（7.8k 星）：暗色主题 HTML+SVG，slate-950 底、语义色描边、等宽字体栈、导出工具栏
// 关键保证：
//  1. 产物零外链：无 CDN 脚本/样式/字体 URL，无 <script src>、无 <link rel="stylesheet" href>、无 @import url(；离线可开
//  2. 交互纯原生 JS：滚轮以光标为中心缩放、拖拽平移、双击/按钮复位 1:1；工具栏按钮导出 SVG、导出 2x PNG、打印隐藏控制条
//  3. 双主题：light（纸白 #F5F5F5 / 墨 #2D3142 / 陶土橙 #BF4520）；dark（slate-950 #0B1220 / 语义色描边 / 等宽字体栈）
//  4. buildHtml(layout, svgText, opts) 为纯函数，便于单测；CLI 只做参数解析、文件读写与摘要打印
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { firstJsonPositional } from "./lib/cli-util.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const EXPORT_HTML_VERSION = "2.15.0";

const LIGHT_THEME = {
  bg: "#F5F5F5",
  panel: "#FFFFFF",
  ink: "#2D3142",
  note: "#6B7280",
  accent: "#BF4520",
  border: "#E2E2E0",
  toolbarBg: "#FFFFFF",
};

const DARK_THEME = {
  bg: "#0B1220",
  panel: "#111A2E",
  ink: "#E2E8F0",
  note: "#94A3B8",
  accent: "#22D3EE",
  border: "#1E293B",
  toolbarBg: "#111A2E",
};

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 从内联 SVG 文本解析 viewBox（回退 width/height 属性），供初始适配与 PNG 导出尺寸使用
export function parseSvgViewBox(svgText) {
  if (!svgText || typeof svgText !== "string") return null;
  const vb = /viewBox\s*=\s*"([^"]+)"/.exec(svgText);
  if (vb) {
    const parts = vb[1].trim().split(/[\s,]+/).map(Number);
    if (parts.length === 4 && parts.every(Number.isFinite)) {
      return { x: parts[0], y: parts[1], width: parts[2], height: parts[3] };
    }
  }
  const w = /\bwidth\s*=\s*"([\d.]+)"/.exec(svgText);
  const h = /\bheight\s*=\s*"([\d.]+)"/.exec(svgText);
  if (w && h) return { x: 0, y: 0, width: Number(w[1]), height: Number(h[1]) };
  return null;
}

// 内联 SVG 固有尺寸兜底：来源 SVG 常只带 viewBox、不带 width/height；内联到绝对定位层后盒尺寸会塌成 0（图区空白）。
// 这里按 viewBox 给根 <svg> 补齐 width/height（用户单位 px），保证缩放/平移与 PNG 导出都有基准盒。
function ensureSvgIntrinsicSize(svgText, vb) {
  if (!vb) return svgText;
  const open = /<svg\b[^>]*>/i.exec(svgText);
  if (!open) return svgText;
  const tag = open[0];
  const hasW = /\bwidth\s*=/.test(tag);
  const hasH = /\bheight\s*=/.test(tag);
  if (hasW && hasH) return svgText;
  let next = tag;
  if (!hasW) next = next.replace(/<svg\b/, `<svg width="${vb.width}"`);
  if (!hasH) next = next.replace(/<svg\b/, `<svg height="${vb.height}"`);
  return svgText.replace(tag, next);
}

// 定位待内联的 SVG 文件：显式 --svg 优先；否则与 layout.json 同目录的 diagram.svg；都没有则抛清晰错误（不编造 SVG）
export function resolveSvgPath(layoutPath, explicitSvg) {
  if (explicitSvg) return path.resolve(explicitSvg);
  const sibling = path.join(path.dirname(path.resolve(layoutPath)), "diagram.svg");
  if (fs.existsSync(sibling)) return sibling;
  throw new Error(`未找到内联 SVG：请用 --svg <diagram.svg> 指定，或在 layout.json 同目录放置 diagram.svg（当前目录：${path.dirname(path.resolve(layoutPath))}）`);
}

const PAGE_SCRIPT = `
(function () {
  "use strict";
  var viewport = document.getElementById("viewport");
  var layer = document.getElementById("layer");
  var svg = layer.querySelector("svg");
  var state = { k: 1, x: 0, y: 0, dragging: false, lastX: 0, lastY: 0 };

  function fitScale() {
    if (!svg) return 1;
    var vb = svg.viewBox.baseVal && svg.viewBox.baseVal.width
      ? { w: svg.viewBox.baseVal.width, h: svg.viewBox.baseVal.height }
      : (function () { var r = svg.getBoundingClientRect(); return { w: r.width, h: r.height }; })();
    var vw = viewport.clientWidth || 800;
    var vh = viewport.clientHeight || 600;
    var margin = 48;
    var k = Math.min((vw - margin) / vb.w, (vh - margin) / vb.h);
    return Math.max(0.1, Math.min(1.25, k));
  }

  function applyTransform() {
    layer.style.transform = "translate(" + state.x + "px," + state.y + "px) scale(" + state.k + ")";
  }

  function reset() {
    state.k = fitScale();
    var vw = viewport.clientWidth || 800;
    var vh = viewport.clientHeight || 600;
    var vbW = svg && svg.viewBox.baseVal.width ? svg.viewBox.baseVal.width : 800;
    var vbH = svg && svg.viewBox.baseVal.height ? svg.viewBox.baseVal.height : 600;
    state.x = (vw - vbW * state.k) / 2;
    state.y = (vh - vbH * state.k) / 2;
    applyTransform();
  }

  function zoomAt(cx, cy, factor) {
    var nk = Math.max(0.1, Math.min(8, state.k * factor));
    var ratio = nk / state.k;
    state.x = cx - (cx - state.x) * ratio;
    state.y = cy - (cy - state.y) * ratio;
    state.k = nk;
    applyTransform();
  }

  viewport.addEventListener("wheel", function (ev) {
    ev.preventDefault();
    var rect = viewport.getBoundingClientRect();
    var factor = Math.exp(-ev.deltaY * 0.0015);
    zoomAt(ev.clientX - rect.left, ev.clientY - rect.top, factor);
  }, { passive: false });

  viewport.addEventListener("pointerdown", function (ev) {
    state.dragging = true;
    state.lastX = ev.clientX;
    state.lastY = ev.clientY;
    viewport.setPointerCapture(ev.pointerId);
    viewport.style.cursor = "grabbing";
  });
  viewport.addEventListener("pointermove", function (ev) {
    if (!state.dragging) return;
    state.x += ev.clientX - state.lastX;
    state.y += ev.clientY - state.lastY;
    state.lastX = ev.clientX;
    state.lastY = ev.clientY;
    applyTransform();
  });
  function endDrag(ev) {
    state.dragging = false;
    viewport.style.cursor = "grab";
    try { viewport.releasePointerCapture(ev.pointerId); } catch (e) {}
  }
  viewport.addEventListener("pointerup", endDrag);
  viewport.addEventListener("pointercancel", endDrag);
  viewport.addEventListener("dblclick", reset);

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
  }

  function exportSvg() {
    if (!svg) return;
    var clone = svg.cloneNode(true);
    if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    var text = new XMLSerializer().serializeToString(clone);
    downloadBlob(new Blob([text], { type: "image/svg+xml;charset=utf-8" }), (document.title || "diagram") + ".svg");
  }

  function exportPng() {
    if (!svg) return;
    var vb = svg.viewBox.baseVal && svg.viewBox.baseVal.width
      ? { w: svg.viewBox.baseVal.width, h: svg.viewBox.baseVal.height }
      : (function () { var r = svg.getBoundingClientRect(); return { w: r.width, h: r.height }; })();
    var scale = 2;
    var clone = svg.cloneNode(true);
    clone.setAttribute("width", Math.round(vb.w * scale));
    clone.setAttribute("height", Math.round(vb.h * scale));
    if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
    var text = new XMLSerializer().serializeToString(clone);
    var url = URL.createObjectURL(new Blob([text], { type: "image/svg+xml;charset=utf-8" }));
    var img = new Image();
    img.onload = function () {
      var canvas = document.createElement("canvas");
      canvas.width = Math.round(vb.w * scale);
      canvas.height = Math.round(vb.h * scale);
      var ctx = canvas.getContext("2d");
      var theme = document.documentElement.getAttribute("data-theme") || "light";
      ctx.fillStyle = theme === "dark" ? "#0B1220" : "#FFFFFF";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      canvas.toBlob(function (blob) {
        if (blob) downloadBlob(blob, (document.title || "diagram") + "@2x.png");
      }, "image/png");
    };
    img.src = url;
  }

  var btnReset = document.getElementById("btn-reset");
  var btnSvg = document.getElementById("btn-svg");
  var btnPng = document.getElementById("btn-png");
  var btnPrint = document.getElementById("btn-print");
  if (btnReset) btnReset.addEventListener("click", reset);
  if (btnSvg) btnSvg.addEventListener("click", exportSvg);
  if (btnPng) btnPng.addEventListener("click", exportPng);
  if (btnPrint) btnPrint.addEventListener("click", function () { window.print(); });

  reset();
  window.addEventListener("resize", reset);
})();
`;

// 纯函数：把 layout 元数据 + 内联 SVG 拼成单文件自包含 HTML
// opts: { theme: "light"|"dark", title, subtitle, version, exportedAt }
export function buildHtml(layout, svgText, opts = {}) {
  if (!svgText || typeof svgText !== "string" || !svgText.trim()) {
    throw new Error("buildHtml: svgText 为空，无法生成 HTML（不编造 SVG）");
  }
  const theme = opts.theme === "dark" ? "dark" : "light";
  const pal = theme === "dark" ? DARK_THEME : LIGHT_THEME;
  const title = escapeHtml(opts.title || (layout && layout.title) || "Diagram");
  const subtitle = escapeHtml(opts.subtitle || (layout && layout.subtitle) || "");
  const version = escapeHtml(opts.version || EXPORT_HTML_VERSION);
  const exportedAt = escapeHtml(opts.exportedAt || new Date().toISOString());
  const vb = parseSvgViewBox(svgText);
  const sizedSvg = ensureSvgIntrinsicSize(svgText, vb);
  const metaSize = vb ? `data-svg-width="${Math.round(vb.width)}" data-svg-height="${Math.round(vb.height)}"` : "";

  const css = `
:root {
  --bg: ${pal.bg}; --panel: ${pal.panel}; --ink: ${pal.ink}; --note: ${pal.note};
  --accent: ${pal.accent}; --border: ${pal.border}; --toolbar-bg: ${pal.toolbarBg};
}
* { margin: 0; padding: 0; box-sizing: border-box; }
html, body { height: 100%; }
body {
  background: var(--bg); color: var(--ink);
  font-family: -apple-system, "Segoe UI", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
  display: flex; flex-direction: column;
}
header {
  display: flex; align-items: center; gap: 0.75rem;
  padding: 0.9rem 1.25rem; border-bottom: 1px solid var(--border);
}
header .titles { flex: 1; min-width: 0; }
header h1 { font-size: 1.05rem; font-weight: 600; letter-spacing: -0.01em; }
header .subtitle { font-size: 0.78rem; color: var(--note); margin-top: 0.15rem; }
.toolbar { display: flex; gap: 0.4rem; flex-shrink: 0; align-items: center; }
.toolbar button {
  background: var(--toolbar-bg); border: 1px solid var(--border); color: var(--note);
  border-radius: 0.4rem; padding: 0.35rem 0.7rem; font-size: 0.78rem; cursor: pointer;
  font-family: inherit;
}
.toolbar button:hover { color: var(--ink); border-color: var(--accent); }
#viewport {
  flex: 1; position: relative; overflow: hidden; cursor: grab;
  margin: 1rem 1.25rem; border: 1px solid var(--border); border-radius: 0.75rem;
  background: var(--panel);
}
#layer { position: absolute; top: 0; left: 0; transform-origin: 0 0; }
#layer svg { display: block; max-width: none; }
footer {
  padding: 0.6rem 1.25rem; color: var(--note); font-size: 0.72rem;
  display: flex; justify-content: space-between; gap: 1rem;
  font-family: "JetBrains Mono", ui-monospace, "Cascadia Code", Consolas, monospace;
}
@media print {
  header .toolbar, footer .toolbar, #btn-print { display: none !important; }
  body { background: #FFFFFF; }
  #viewport { border: none; margin: 0; }
}
`;

  return `<!DOCTYPE html>
<html lang="zh-CN" data-theme="${theme}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${title}</title>
<style>${css}</style>
</head>
<body>
<header class="no-print">
  <div class="titles">
    <h1>${title}</h1>
    ${subtitle ? `<div class="subtitle">${subtitle}</div>` : ""}
  </div>
  <div class="toolbar">
    <button id="btn-reset" type="button">复位 1:1</button>
    <button id="btn-svg" type="button">导出 SVG</button>
    <button id="btn-png" type="button">导出 PNG 2x</button>
    <button id="btn-print" type="button">打印</button>
  </div>
</header>
<main id="viewport" ${metaSize}><div id="layer">
${sizedSvg.trim()}
</div></main>
<footer class="no-print">
  <span>feishu-board-studio v${version}</span>
  <span>导出时间 ${exportedAt}</span>
</footer>
<script>${PAGE_SCRIPT}</script>
</body>
</html>
`;
}

function parseArgs(args) {
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  return {
    layoutPath: firstJsonPositional(args),
    out: opt("--out", null),
    svg: opt("--svg", null),
    theme: opt("--theme", "light"),
    title: opt("--title", null),
    version: opt("--version", null),
    exportedAt: opt("--time", null),
  };
}

function main() {
  const args = process.argv.slice(2);
  const a = parseArgs(args);
  if (!a.layoutPath || args.includes("--help")) {
    console.log("Usage: node export-html.mjs <layout.json> --out <diagram.html> [--svg <diagram.svg>] [--theme light|dark] [--title \"...\"] [--version 2.15.0] [--time <iso>]");
    process.exit(a.layoutPath ? 0 : 2);
  }
  const layoutPath = path.resolve(a.layoutPath);
  if (!fs.existsSync(layoutPath)) {
    console.error(`[ERROR] layout.json 不存在：${layoutPath}`);
    process.exit(2);
  }
  const layout = JSON.parse(fs.readFileSync(layoutPath, "utf8"));
  const svgPath = resolveSvgPath(layoutPath, a.svg);
  const svgText = fs.readFileSync(svgPath, "utf8");

  const outPath = path.resolve(a.out || path.join(path.dirname(layoutPath), "diagram.html"));
  const html = buildHtml(layout, svgText, {
    theme: a.theme,
    title: a.title || undefined,
    version: a.version || undefined,
    exportedAt: a.exportedAt || undefined,
  });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, "utf8");

  const summary = {
    ok: true,
    outPath,
    bytes: Buffer.byteLength(html, "utf8"),
    theme: a.theme === "dark" ? "dark" : "light",
    hasInlineSvg: /<svg[\s>]/.test(html),
    controls: ["pan", "zoom", "reset", "export-svg", "export-png", "print"],
    source: { layoutPath, svgPath },
  };
  console.log(JSON.stringify(summary));
}

if (process.argv[1] && process.argv[1].endsWith("export-html.mjs")) {
  main();
}
