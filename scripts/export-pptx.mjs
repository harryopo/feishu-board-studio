// export-pptx.mjs — 原生可编辑 PowerPoint 导出（每个模块一个原生形状，每段连线一个原生连接线带箭头，文本原生可编辑）
// 吸收 FigGenie pptx-export.md 最佳实践（MIT）：
//  - 保护手改：若目标 .pptx 已存在且未显式 force，绝不覆盖！另存为 *.generated.pptx 并在返回值中明确提示。
//  - 原生形状映射：roundRect / rect / ellipse / trapezoid / cube / line（line 末端 endArrowType="triangle"），
//    文字放独立原生文本框或形状内富文本（数学段用 Cambria Math 斜体），Selection Pane 可读命名（name/altText）。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseRich } from "./lib/math-tex.mjs";
import { visualBounds } from "./lib/paper-critic.mjs";
import { paperLegendGeom, getPaperCardStyle, getPaperEdgeVis } from "./lib/styles/render-paper.mjs";
import { TENSOR_DEPTH } from "./lib/styles/specs.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

let pptxClassCache = null;
function loadPptxGen() {
  if (pptxClassCache) return pptxClassCache;
  const candidates = [
    path.join(__dirname, "..", "node_modules", "pptxgenjs"),
    "C:/Users/Administrator/.workbuddy/binaries/node/workspace/node_modules/pptxgenjs",
  ];
  for (const c of candidates) {
    try { pptxClassCache = require(c); return pptxClassCache; } catch { /* next */ }
  }
  try { pptxClassCache = require("pptxgenjs"); return pptxClassCache; } catch { throw new Error("未找到 pptxgenjs，请先在 skill 目录执行 npm install"); }
}

function cleanHex(h) { return String(h || "334155").replace(/^#/, "").toUpperCase(); }
const cleanNum = (v) => Number(v.toFixed(4));

// TeX 数学字符串 → PowerPoint Cambria Math 可读的 Unicode 线性公式（PowerPoint 字体原生支持希腊字母/上下标/算子）
export function latexToUnicodeMath(tex) {
  let s = String(tex || "");
  s = s.replace(/\\otimes/g, "\u0001").replace(/\\oplus/g, "\u0002");
  s = s.replace(/\\mathcal\s*\{([^{}]*)\}/g, "$1").replace(/\\(?:mathrm|mathbf|text|operatorname)\s*\{([^{}]*)\}/g, "$1");
  s = s.replace(/\\frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, "$1/$2");
  const map = {
    "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ", "\\epsilon": "ε", "\\theta": "θ", "\\lambda": "λ", "\\mu": "μ",
    "\\pi": "π", "\\sigma": "σ", "\\phi": "φ", "\\omega": "ω", "\\sum": "∑", "\\prod": "∏", "\\infty": "∞", "\\approx": "≈", "\\leq": "≤", "\\geq": "≥",
    "\\times": "×", "\\cdot": "·", "\\in": "∈", "\\partial": "∂", "\\rightarrow": "→", "\\to": "→", "\\hat": "",
  };
  for (const [k, v] of Object.entries(map)) s = s.split(k).join(v);
  s = s.replace(/([_^])\{([^{}]*)\}/g, "$1$2").replace(/[\\{}]/g, "").replace(/\s+/g, " ").trim();
  const subMap = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "t": "ₜ", "n": "ₙ", "i": "ᵢ", "l": "ₗ" };
  const supMap = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "l": "ˡ", "T": "ᵀ" };
  s = s.replace(/_([0-9a-z]+)/g, (_, g) => [...g].map((c) => subMap[c] || c).join(""));
  s = s.replace(/\^([0-9a-z]+)/g, (_, g) => [...g].map((c) => supMap[c] || c).join(""));
  return s.replace(/\u0001/g, "⊗").replace(/\u0002/g, "⊕");
}

export async function exportPptx(layout, opts = {}) {
  const PptxGenJS = loadPptxGen();
  const pptx = new PptxGenJS();
  const scale = Number(opts.scale) || 1.25; // 默认放大到 1.25pt/px 便于在 PPT 里手改（16px 标签 ≈ 20pt）
  const b = visualBounds(layout);
  const padPx = 20;
  const slideWpt = (b.w + padPx * 2) * scale, slideHpt = (b.h + padPx * 2) * scale;
  pptx.defineLayout({ name: "FIG_SLIDE", width: cleanNum(slideWpt / 72), height: cleanNum(slideHpt / 72) });
  pptx.layout = "FIG_SLIDE";
  pptx.author = "feishu-board-studio";
  pptx.subject = "Paper architecture figure (editable native shapes)";
  pptx.title = layout.title || "Paper Figure";

  const slide = pptx.addSlide();
  slide.background = { color: "FFFFFF" };

  const X = (x) => ((x - b.minX + padPx) * scale) / 72; // 英寸
  const Y = (y) => ((y - b.minY + padPx) * scale) / 72;
  const W = (w) => (w * scale) / 72;
  const fsPt = (px) => cleanNum(px * scale);
  const swPt = (w) => cleanNum(Math.max(0.6, w * scale));
  const SH = pptx.ShapeType;

  const nameOpt = (nm) => ({ name: nm, altText: nm });

  // 1) 容器面板
  for (const c of layout.containers || []) {
    const pal = getPaperCardStyle({ container: c.id, kind: "card" }, layout);
    void pal;
    const zStroke = ["5B8DEF", "8E76CC", "C7A157", "3F9E74"][(c.colorIndex || 0) % 4];
    const shape = c.panel || c.square ? SH.rect : SH.roundRect;
    slide.addShape(shape, {
      ...nameOpt(`zone:${c.id}`),
      x: X(c.x), y: Y(c.y), w: W(c.w), h: W(c.h),
      fill: { color: "FFFFFF" },
      line: { color: zStroke, width: swPt(1.1), dashType: c.panel || c.square ? "solid" : "dash" },
      ...(c.panel || c.square ? {} : { rectRadius: 0.08 }),
    });
    const title = c.tag ? `${c.tag} ${c.label}` : c.label;
    if (title && title.trim()) {
      slide.addText(richRunsForPptx(title, fsPt(14), cleanHex(zStroke), true), {
        ...nameOpt(`zone-title:${c.id}`),
        x: X(c.x + 12), y: Y(c.y + 6), w: W(Math.max(60, c.w - 24)), h: W(26),
        align: "left", valign: "middle", margin: 0, wrap: false,
      });
    }
  }

  // 2) 母线（原生线条，无箭头）
  for (const bb of layout.busBars || []) drawPolyLines(slide, SH, bb.points, X, Y, W, { color: "475569", width: swPt(1.5), dashType: "solid", arrow: false }, "bus");

  // 3) 连线（分段原生 line 形状；最后一段带原生三角箭头）
  for (const e of layout.edges || []) {
    const vis = getPaperEdgeVis(e, layout.paperTheme);
    const dashType = e.style === "aux" ? "dash" : (e.style === "grad" ? "sysDot" : "solid");
    drawPolyLines(slide, SH, e.points || [], X, Y, W, { color: cleanHex(vis.stroke), width: swPt(vis.width || 1.5), dashType, arrow: !e.isBranch }, `edge:${e.id}`);
  }

  // 4) 节点主体（原生形状）
  for (const n of layout.nodes || []) {
    const cs = getPaperCardStyle(n, layout);
    const nm = `n:${n.id} ${n.label || n.kind}`;
    if (n.kind === "op") {
      slide.addShape(SH.ellipse, { ...nameOpt(nm), x: X(n.x), y: Y(n.y), w: W(n.w), h: W(n.h), fill: { color: "FFFFFF" }, line: { color: "334155", width: swPt(1.5) } });
      continue;
    }
    if (n.kind === "tensor") {
      // 用 PowerPoint 原生 cube 立体块作为特征图块（单个原生 3D 形状可编辑），文字独立叠在正面
      slide.addShape(SH.cube, { ...nameOpt(nm), x: X(n.x), y: Y(n.y - TENSOR_DEPTH.dy), w: W(n.w + TENSOR_DEPTH.dx), h: W(n.h + TENSOR_DEPTH.dy), fill: { color: cleanHex(cs.fill) }, line: { color: cleanHex(cs.stroke), width: swPt(cs.sw || 1.2) } });
      continue;
    }
    if (n.kind === "tokens") {
      slide.addShape(SH.rect, { ...nameOpt(nm), x: X(n.x), y: Y(n.y), w: W(n.w), h: W(n.h), fill: { color: cleanHex(cs.fill) }, line: { color: cleanHex(cs.stroke), width: swPt(1.2) } });
      continue;
    }
    if (n.kind === "trapezoid") {
      // PowerPoint trapezoid 默认窄上边宽下边；旋转 90° 使窄边在右（编码器 taper=right），270° 窄边在左
      const rotate = n.taper === "left" ? 270 : 90;
      const cxIn = X(n.x + n.w / 2), cyIn = Y(n.y + n.h / 2);
      const wRot = W(n.h), hRot = W(n.w);
      slide.addShape(SH.trapezoid, { ...nameOpt(nm), x: cxIn - wRot / 2, y: cyIn - hRot / 2, w: wRot, h: hRot, rotate, fill: { color: cleanHex(cs.fill) }, line: { color: cleanHex(cs.stroke), width: swPt(cs.sw || 1.2) } });
      continue;
    }
    const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
    slide.addShape(isPill ? SH.roundRect : SH.roundRect, {
      ...nameOpt(nm),
      x: X(n.x), y: Y(n.y), w: W(n.w), h: W(n.h),
      fill: { color: cleanHex(cs.fill) },
      line: { color: cleanHex(cs.stroke), width: swPt(cs.sw || 1.3) },
      rectRadius: isPill ? W(n.h / 2) : 0.07,
    });
  }

  // 5) 节点文字（原生文本框，数学段 Cambria Math 斜体；位置与 SVG 主体文字对齐）
  for (const n of layout.nodes || []) {
    const cs = getPaperCardStyle(n, layout);
    const col = cleanHex(cs.labelColor), ncol = cleanHex(cs.noteColor);
    if (n.kind === "op") {
      const sym = n.symbol || n.label || "+";
      const symStr = sym.startsWith("\\") ? latexToUnicodeMath(sym) : (sym === "⊗" ? "⊗" : sym);
      slide.addText(symStr, { ...nameOpt(`txt:${n.id}`), x: X(n.x), y: Y(n.y), w: W(n.w), h: W(n.h), align: "center", valign: "middle", margin: 0, fontSize: fsPt(20), fontFace: "Cambria Math", bold: true, color: col });
      continue;
    }
    if (n.kind === "tokens") {
      const toks = n.tokens || [];
      const cellW = toks.length ? n.w / toks.length : n.w;
      toks.forEach((t, k) => {
        slide.addText(richRunsForPptx(t, fsPt(14), col, true), { ...nameOpt(`tok:${n.id}:${k}`), x: X(n.x + k * cellW), y: Y(n.y), w: W(cellW), h: W(n.h), align: "center", valign: "middle", margin: 0, fontSize: fsPt(14) });
      });
      continue;
    }
    const txX = X(n.x + 14), txW = W(Math.max(24, n.w - 28 - (n.state || n.verdict || n.stackLabel || n.badge ? 24 : 0)));
    const second = n.math ? latexToUnicodeMath(n.math) : (n.kind === "tensor" ? (n.dims || n.note || "") : (n.note || ""));
    if (second) {
      slide.addText(richRunsForPptx(n.label || "", fsPt(n.kind === "tensor" ? 15 : 16), col, true), { ...nameOpt(`txt:${n.id}:l1`), x: txX, y: Y(n.y + 8), w: txW, h: W(26), align: "left", valign: "middle", margin: 0, fontSize: fsPt(16) });
      slide.addText(second.includes(" ") || n.math || n.note?.includes("$") ? richRunsForPptx(n.math ? `$${n.math}$` : second, fsPt(14), ncol, false) : second, { ...nameOpt(`txt:${n.id}:l2`), x: txX, y: Y(n.y + n.h - 36), w: txW, h: W(28), align: "left", valign: "middle", margin: 0, fontSize: fsPt(14), color: ncol, fontFace: n.math ? "Cambria Math" : undefined });
    } else {
      slide.addText(richRunsForPptx(n.label || "", fsPt(n.kind === "tensor" ? 15 : 16), col, true), { ...nameOpt(`txt:${n.id}`), x: txX, y: Y(n.y + 4), w: txW, h: W(n.h - 8), align: "left", valign: "middle", margin: 0, fontSize: fsPt(16) });
    }
    // 角标文字标记（×N / badge / verdict / 训练状态文字，PPT 中同样一眼可辨可改）
    const cornerTxt = n.verdict === "good" ? "✓" : n.verdict === "bad" ? "✗" : (n.badge || n.stackLabel || (n.state === "frozen" ? "❄" : (n.state === "trainable" ? "▲" : "")));
    if (cornerTxt) {
      slide.addText(cornerTxt, { ...nameOpt(`badge:${n.id}`), x: X(n.x + n.w - 44), y: Y(n.y + 4), w: W(36), h: W(20), align: "right", valign: "middle", margin: 0, fontSize: fsPt(12), bold: true, color: n.verdict === "bad" ? "B91C1C" : (n.verdict === "good" ? "15803D" : ncol) });
    }
  }

  // 6) 边标签
  for (const e of layout.edges || []) {
    if (!e.label || !e.labelBox || e.isBranch) continue;
    const vis = getPaperEdgeVis(e, layout.paperTheme);
    const b0 = e.labelBox;
    slide.addText(richRunsForPptx(e.label, fsPt(14), cleanHex(vis.labelColor), false), {
      ...nameOpt(`elabel:${e.id}`),
      x: X(b0.x - 10), y: Y(b0.y), w: W(b0.w + 20), h: W(24),
      align: "center", valign: "middle", margin: 0, fontSize: fsPt(13), color: cleanHex(vis.labelColor),
    });
  }

  // 7) 自由注记、标题与图例
  for (const ft of layout.freeTexts || []) {
    const w = 200;
    slide.addText(ft.text, { ...nameOpt("free-text"), x: ft.align === "center" ? X(ft.x - w / 2) : X(ft.x), y: Y(ft.y - (ft.size || 16)), w: W(w), h: W(24), align: ft.align || "left", valign: "middle", margin: 0, fontSize: fsPt(ft.size || 16), bold: ft.bold !== false, color: cleanHex(ft.color || "#334155") });
  }
  if (layout.title) {
    slide.addText(layout.title, { ...nameOpt("title"), x: X(50), y: Y(18), w: W(600), h: W(34), fontSize: fsPt(22), bold: true, color: "0F172A", margin: 0, wrap: false });
  }
  for (const g of paperLegendGeom(layout)) {
    if (g.swatchKind === "line") {
      drawPolyLines(slide, SH, [[g.x, g.ly - 5], [g.x + 24, g.ly - 5]], X, Y, W, { color: cleanHex(g.stroke), width: swPt(1.5), dashType: g.dash ? "dash" : "solid", arrow: false }, "legend-line");
    } else {
      slide.addShape(SH.roundRect, { ...nameOpt("legend-swatch"), x: X(g.x), y: Y(g.ly - 14), w: W(22), h: W(15), fill: { color: cleanHex(g.swatchKind === "icon" ? "#FFFFFF" : g.fill) }, line: { color: cleanHex(g.strokeCol), width: swPt(1) } });
    }
    slide.addText(g.label, { ...nameOpt("legend-text"), x: X(g.x + 30), y: Y(g.ly - 16), w: W(g.tw * scale + 40), h: W(24), fontSize: fsPt(13), color: "334155", margin: 0, wrap: false, valign: "middle" });
  }

  const outPath = path.resolve(opts.outPath || "diagram.pptx");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  let actualPath = outPath, protectedExisting = false;
  if (fs.existsSync(outPath) && !opts.force) {
    actualPath = outPath.replace(/\.pptx$/i, ".generated.pptx");
    protectedExisting = true;
  }
  await pptx.writeFile({ fileName: actualPath });
  return {
    ok: true, path: actualPath, protectedExisting,
    widthIn: cleanNum(slideWpt / 72), heightIn: cleanNum(slideHpt / 72), scale,
    note: protectedExisting
      ? "检测到目标 .pptx 已存在（可能包含手工修改），已按保护契约另存为 *.generated.pptx 未覆盖原文件。确认覆盖请传 forcePptx:true 或 --force-pptx。"
      : "可编辑原生 PowerPoint 已生成：每个框/圆/梯形均为原生形状，文本与数学符号均可直接修改；折线由原生连接线构成。",
  };
}

function drawPolyLines(slide, SH, pts, X, Y, W, style, tag) {
  if (!pts || pts.length < 2) return;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    if (x1 === x2 && y1 === y2) continue;
    const left = Math.min(x1, x2), top = Math.min(y1, y2);
    const wIn = Math.max(0.001, W(Math.abs(x2 - x1))), hIn = Math.max(0.001, W(Math.abs(y2 - y1)));
    const isLast = i === pts.length - 2;
    slide.addShape(SH.line, {
      name: `${tag}:seg${i}`,
      x: X(left), y: Y(top), w: wIn, h: hIn,
      flipH: x2 < x1, flipV: y2 < y1,
      line: {
        color: style.color, width: style.width, dashType: style.dashType,
        ...(style.arrow && isLast ? { endArrowType: "triangle" } : {}),
      },
    });
  }
}

function richRunsForPptx(input, sizePt, colorHex, bold) {
  const runs = parseRich(input);
  const out = [];
  runs.forEach((r, i) => {
    if (i > 0) out.push({ text: " ", options: { fontSize: sizePt } });
    if (r.type === "math") {
      out.push({ text: latexToUnicodeMath(r.tex), options: { fontSize: sizePt, fontFace: "Cambria Math", italic: true, color: colorHex, bold } });
    } else {
      out.push({ text: r.text, options: { fontSize: sizePt, bold, color: colorHex } });
    }
  });
  return out.length ? out : [{ text: "", options: {} }];
}
