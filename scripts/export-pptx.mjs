// export-pptx.mjs — 原生可编辑 PowerPoint 导出（每个模块一个原生形状，每段连线一个原生连接线带箭头，文本原生可编辑）
// 吸收 FigGenie pptx-export.md 最佳实践（MIT）：
//  - 保护手改：若目标 .pptx 已存在且未显式 force，绝不覆盖！另存为 *.generated.pptx 并在返回值中明确提示。
//  - 原生形状映射：roundRect / rect / ellipse / trapezoid / cube / line（line 末端 endArrowType="triangle"），
//    文字放独立原生文本框或形状内富文本（数学段用 Cambria Math 斜体），Selection Pane 可读命名（name/altText）。
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { parseRich, texToPlain } from "./lib/math-tex.mjs";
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
  ];
  for (const c of candidates) {
    try { pptxClassCache = require(c); return pptxClassCache; } catch { /* next */ }
  }
  try { pptxClassCache = require("pptxgenjs"); return pptxClassCache; } catch { throw new Error("未找到 pptxgenjs，请先在 skill 目录执行 npm install"); }
}

function cleanHex(h) { return String(h || "334155").replace(/^#/, "").toUpperCase(); }
const cleanNum = (v) => Number(v.toFixed(4));

// TeX 数学字符串 → 安全纯文本线性公式（复用递归花括号解析 texToPlain，绝不输出 frac/sqrt 等宏名源码）
export function latexToUnicodeMath(tex) {
  return texToPlain(tex);
}

// LaTeX 数学 → PowerPoint 原生富文本 runs（用 subscript/superscript 原生上下标属性与 Cambria Math 正斜体，
// 避免正则硬转 Unicode 假下标留下 _ 或丢 \\hat 帽子的问题；变量斜体、函数名/数字/算子正体）
const MATH_SYMBOL_MAP = {
  alpha: "α", beta: "β", gamma: "γ", delta: "δ", epsilon: "ε", varepsilon: "ε", zeta: "ζ", eta: "η", theta: "θ", vartheta: "θ",
  iota: "ι", kappa: "κ", lambda: "λ", mu: "μ", nu: "ν", xi: "ξ", pi: "π", rho: "ρ", sigma: "σ", tau: "τ", upsilon: "υ",
  phi: "φ", varphi: "φ", chi: "χ", psi: "ψ", omega: "ω",
  Gamma: "Γ", Delta: "Δ", Theta: "Θ", Lambda: "Λ", Xi: "Ξ", Pi: "Π", Sigma: "Σ", Upsilon: "Υ", Phi: "Φ", Psi: "Ψ", Omega: "Ω",
  sum: "∑", prod: "∏", int: "∫", iint: "∬", oint: "∮", infty: "∞", approx: "≈", neq: "≠", ne: "≠",
  leq: "≤", le: "≤", geq: "≥", ge: "≥", ll: "≪", gg: "≫", propto: "∝", sim: "∼", simeq: "≃", equiv: "≡",
  times: "×", cdot: "·", div: "÷", otimes: "⊗", oplus: "⊕", odot: "⊙", pm: "±", mp: "∓", ast: "∗", star: "⋆", circ: "∘", bullet: "•",
  in: "∈", notin: "∉", subset: "⊂", supset: "⊃", subseteq: "⊆", supseteq: "⊇", cup: "∪", cap: "∩", emptyset: "∅", varnothing: "∅",
  forall: "∀", exists: "∃", neg: "¬", land: "∧", lor: "∨", partial: "∂", nabla: "∇", perp: "⊥", angle: "∠", parallel: "∥", mid: "∣",
  rightarrow: "→", to: "→", leftarrow: "←", leftrightarrow: "↔", Rightarrow: "⇒", Leftarrow: "⇐", mapsto: "↦",
  prime: "′", ell: "ℓ", hbar: "ℏ", top: "⊤", bot: "⊥", models: "⊨",
};
const UPRIGHT_FUNCS = new Set(["min", "max", "log", "ln", "exp", "sin", "cos", "tan", "argmax", "argmin", "Pr", "pr"]);

function readBracedIn(s, pos) {
  if (s[pos] !== "{") {
    const m = /^\\[a-zA-Z]+|^./.exec(s.slice(pos));
    const raw = m ? m[0] : "";
    return { inner: raw, next: pos + raw.length };
  }
  let depth = 0;
  for (let j = pos; j < s.length; j += 1) {
    if (s[j] === "{") depth += 1;
    else if (s[j] === "}" && --depth === 0) return { inner: s.slice(pos + 1, j), next: j + 1 };
  }
  return { inner: s.slice(pos + 1), next: s.length };
}

export function latexToPptxMathRuns(inputTex, baseOptions = {}) {
  const base = { fontFace: "Cambria Math", ...baseOptions };
  const parts = [];
  const addText = (txt, patch) => {
    for (const c of Array.from(String(txt || ""))) parts.push({ text: c, options: { ...base, ...patch } });
  };

  const scan = (s, style = {}) => {
    let i = 0;
    while (i < s.length) {
      const ch = s[i];
      if (/\s/.test(ch)) { addText(" ", { ...style, italic: false }); i += 1; continue; }
      if (ch === "{") { const g = readBracedIn(s, i); scan(g.inner, style); i = g.next; continue; }
      if (ch === "_" || ch === "^") {
        const g = readBracedIn(s, i + 1);
        const isSub = ch === "_";
        const plainAlphaOnly = /^[a-zA-Z]$/.test(g.inner) && !UPRIGHT_FUNCS.has(g.inner);
        scan(g.inner, { ...style, ...(isSub ? { subscript: true } : { superscript: true }), italic: plainAlphaOnly });
        i = g.next;
        continue;
      }
      if (ch === "\\") {
        const m = /^\\([a-zA-Z]+|.)/.exec(s.slice(i));
        const cmd = m[1];
        if (cmd === "frac") {
          const g1 = readBracedIn(s, i + 5), g2 = readBracedIn(s, g1.next);
          addText("(", { ...style, italic: false });
          scan(g1.inner, style);
          addText(")/(", { ...style, italic: false });
          scan(g2.inner, style);
          addText(")", { ...style, italic: false });
          i = g2.next;
          continue;
        }
        if (cmd === "sqrt") {
          const g = readBracedIn(s, i + 5);
          addText("√(", { ...style, italic: false });
          scan(g.inner, style);
          addText(")", { ...style, italic: false });
          i = g.next;
          continue;
        }
        if (["left", "right", "big", "Big", "bigg", "Bigg", "limits", "displaystyle"].includes(cmd)) {
          i += 1 + cmd.length;
          continue;
        }
        if (["hat", "widehat", "bar", "overline", "tilde", "vec", "dot"].includes(cmd)) {
          const g = readBracedIn(s, i + 1 + cmd.length);
          const comb = { hat: "̂", widehat: "̂", bar: "̄", overline: "̅", tilde: "̃", vec: "⃗", dot: "̇" }[cmd];
          const beforeLen = parts.length;
          scan(g.inner, { ...style, italic: true });
          if (parts.length > beforeLen) parts.push({ text: comb, options: { ...base, ...style, italic: false } });
          i = g.next;
          continue;
        }
        if (["mathrm", "text", "textrm", "operatorname", "mathbf", "mathcal", "mathbb", "mathit", "mathsf", "boldsymbol", "bm"].includes(cmd)) {
          const g = readBracedIn(s, i + 1 + cmd.length);
          scan(g.inner, { ...style, italic: ["mathrm", "text", "textrm", "operatorname"].includes(cmd) ? false : style.italic, ...(cmd === "mathbf" ? { bold: true } : {}) });
          i = g.next;
          continue;
        }
        if (UPRIGHT_FUNCS.has(cmd)) { addText(cmd, { ...style, italic: false }); i += 1 + cmd.length; continue; }
        if (MATH_SYMBOL_MAP[cmd]) { addText(MATH_SYMBOL_MAP[cmd], { ...style, italic: false }); i += 1 + cmd.length; continue; }
        if (cmd.length === 1 && !/[a-zA-Z]/.test(cmd)) { addText(cmd, { ...style, italic: false }); i += 2; continue; }
        // 未识别宏：绝不把英文宏名当正文输出；若紧跟花括号则渲染其内部内容保留公式主体
        let after = i + 1 + cmd.length;
        while (s[after] === " ") after += 1;
        if (s[after] === "{") {
          const g = readBracedIn(s, after);
          scan(g.inner, style);
          after = g.next;
        }
        i = after;
        continue;
      }
      addText(ch, { ...style, italic: style.subscript || style.superscript ? false : /[a-zA-Z]/.test(ch) });
      i += 1;
    }
  };
  scan(String(inputTex || "").replace(/^\$+|\$+$/g, "").trim());

  const merged = [];
  const keyOf = (o) => `${o.subscript ? 1 : 0}|${o.superscript ? 1 : 0}|${o.italic ? 1 : 0}|${o.bold ? 1 : 0}`;
  for (const p of parts) {
    if (!p.text) continue;
    const prev = merged[merged.length - 1];
    if (prev && keyOf(prev.options) === keyOf(p.options)) prev.text += p.text;
    else merged.push({ text: p.text, options: { ...p.options } });
  }
  return merged.length ? merged : [{ text: "", options: base }];
}

export async function exportPptx(layout, opts = {}) {
  const PptxGenJS = loadPptxGen();
  const pptx = new PptxGenJS();
  const scale = Number(opts.scale) || 1.25; // 默认放大到 1.25pt/px 便于在 PPT 里手改（16px 标签 ≈ 20pt）
  const b = visualBounds(layout);
  const padPx = 20;
  const topBandPx = layout.title ? 64 : 20; // 顶部专属标题带：主标题放在标题带内，防止 y 为负越出幻灯片页面
  const slideWpt = (b.w + padPx * 2) * scale, slideHpt = (b.h + padPx * 2 + topBandPx) * scale;
  pptx.defineLayout({ name: "FIG_SLIDE", width: cleanNum(slideWpt / 72), height: cleanNum(slideHpt / 72) });
  pptx.layout = "FIG_SLIDE";
  pptx.author = "feishu-board-studio";
  pptx.subject = "Paper architecture figure (editable native shapes)";
  pptx.title = layout.title || "Paper Figure";

  const slide = pptx.addSlide();
  slide.background = { color: "FFFFFF" };

  const X = (x) => ((x - b.minX + padPx) * scale) / 72; // 英寸
  const Y = (y) => ((y - b.minY + padPx + topBandPx) * scale) / 72;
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
    if (n.glyph) drawGlyphPptx(slide, SH, n, cs, X, Y, W, swPt, nameOpt);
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
    const textStartPx = n.glyph ? 62 : (n.hasExplicitIcon || (n.icon && n.icon !== "box") ? 42 : 14);
    const txX = X(n.x + textStartPx), txW = W(Math.max(24, n.w - textStartPx - 14 - (n.state || n.verdict || n.stackLabel || n.badge ? 24 : 0)));
    const second = n.math ? latexToUnicodeMath(n.math) : (n.kind === "tensor" ? (n.dims || n.note || "") : (n.note || ""));
    const compactH = n.h <= 64;
    const ly1 = compactH ? n.y + 3 : n.y + 8;
    const ly2 = compactH ? n.y + 27 : (n.y + n.h - 36);
    if (second) {
      slide.addText(richRunsForPptx(n.label || "", fsPt(n.kind === "tensor" ? 15 : 16), col, true), { ...nameOpt(`txt:${n.id}:l1`), x: txX, y: Y(ly1), w: txW, h: W(24), align: "left", valign: "middle", margin: 0, fontSize: fsPt(16) });
      const l2Content = n.math
        ? latexToPptxMathRuns(n.math, { fontSize: fsPt(14), color: ncol, bold: false })
        : (second.includes(" ") || n.note?.includes("$") ? richRunsForPptx(second, fsPt(14), ncol, false) : second);
      slide.addText(l2Content, { ...nameOpt(`txt:${n.id}:l2`), x: txX, y: Y(ly2), w: txW, h: W(26), align: "left", valign: "middle", margin: 0, fontSize: fsPt(14), color: ncol, fontFace: n.math ? "Cambria Math" : undefined });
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
    slide.addText(layout.title, { ...nameOpt("title"), x: X(b.minX), y: Y(b.minY - topBandPx + 8), w: W(b.w), h: W(36), fontSize: fsPt(20), bold: true, color: "0F172A", margin: 0, wrap: false, align: "left", valign: "middle" });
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

// 在 PPTX 中以原生小形状绘制卡片 glyph 小示意图（热力格/柱条/趋势折线/波形/网络示意均可直接编辑）
function drawGlyphPptx(slide, SH, n, cs, X, Y, W, swPt, nameOpt) {
  const gx = n.x + 12, gy = Math.round(n.y + (n.h - 36) / 2), side = 36;
  const strokeHex = cleanHex(cs.stroke);
  const tintCol = (amt) => {
    const h = cs.stroke.replace("#", "");
    const mix = (i) => { const v = parseInt(h.slice(i, i + 2), 16); return Math.round(v + (255 - v) * amt).toString(16).padStart(2, "0"); };
    return (mix(0) + mix(2) + mix(4)).toUpperCase();
  };
  if (n.glyph === "matrix-heat") {
    const vals = Array.isArray(n.glyphData) && n.glyphData.length ? n.glyphData.flat() : [0.2, 0.6, 0.3, 0.1, 0.5, 0.95, 0.55, 0.2, 0.3, 0.5, 0.85, 0.4, 0.15, 0.4, 0.5, 0.75];
    const cell = side / 4;
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const v = Math.max(0, Math.min(1, Number(vals[r * 4 + c]) || 0));
        slide.addShape(SH.rect, { ...nameOpt(`glyph:${n.id}:${r}:${c}`), x: X(gx + c * cell), y: Y(gy + r * cell), w: W(cell - 0.8), h: W(cell - 0.8), fill: { color: tintCol(1 - (0.14 + v * 0.86)) }, line: { color: "FFFFFF", width: 0.3 } });
      }
    }
  } else if (n.glyph === "bar-compare") {
    [0.42, 0.68, 0.93].forEach((r, i) => {
      const bh = r * (side - 4);
      slide.addShape(SH.rect, { ...nameOpt(`glyph:${n.id}:bar${i}`), x: X(gx + 2 + i * 11.5), y: Y(gy + side - bh), w: W(8.5), h: W(bh), fill: { color: i === 2 ? strokeHex : tintCol(0.45) }, line: { color: strokeHex, width: 0.4 } });
    });
  } else {
    // 通用趋势/波形折线与网络节点占位（原生折线与圆点）
    const pts = n.glyph === "trend-down"
      ? [[gx, gy + 4], [gx + 9, gy + 20], [gx + 18, gy + 28], [gx + 27, gy + 31], [gx + side, gy + 32]]
      : n.glyph === "signal-wave"
        ? [[gx, gy + 18], [gx + 7, gy + 16], [gx + 12, gy + 4], [gx + 18, gy + 30], [gx + 25, gy + 12], [gx + side, gy + 18]]
        : [[gx, gy + 31], [gx + 10, gy + 25], [gx + 20, gy + 13], [gx + side, gy + 4]];
    drawPolyLines(slide, SH, pts, X, Y, W, { color: strokeHex, width: swPt(1.6), dashType: "solid", arrow: false }, `glyph:${n.id}`);
  }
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
      out.push(...latexToPptxMathRuns(r.tex, { fontSize: sizePt, color: colorHex, bold }));
    } else {
      out.push({ text: r.text, options: { fontSize: sizePt, bold, color: colorHex } });
    }
  });
  return out.length ? out : [{ text: "", options: {} }];
}
