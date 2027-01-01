#!/usr/bin/env node
// export-tikz.mjs — 出版级 LaTeX TikZ 导出与真实编译器 PDF 生成
// 方法论来源：FigGenie（MIT，按会场 pt 版心宽度作画、标签 6pt 物理下限、图例条带独立、公式不硬缩）+ TikZ/LaTeX 原生排版
// 关键保证：
//  1. 分段单调坐标重映射 mapX / mapY：节点本体区间与走廊留白分开伸缩，严格单调双射 → 正交性、容器包含、零交叉拓扑原样保持
//  2. 绝不把节点框压缩到文字宽度以下：fNode 恒 ≥ fNodeReq（在所有标签行宽 + 角标预留满足 pt 字号的约束下求最小伸缩比），
//     物理上节点总宽超过会场版心时如实给出实际 widthPt 与警告，不谎报不硬挤
//  3. 图例在独立 pt 空间排布并支持自动换行，放在顶部专属预留条带，绝不参与画布横向压缩，零重叠
//  4. 编译期用 TeX 原生 \setbox0=\hbox{...} 实测每条文字/公式行的精确 pt 宽度（不用估算公式），与节点框净宽比对输出 fitViolations
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { renderGlyphTikz } from "./lib/glyphs.mjs";
import { renderIconTikz } from "./lib/icon-tikz.mjs";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

import { estWidth } from "./lib/geometry.mjs";
import { measureMath } from "./lib/math-tex.mjs";
import { visualBounds, VENUE_WIDTHS } from "./lib/paper-critic.mjs";
import { tensorFacePolys, trapezoidVerts, paperLegendGeom, getPaperPalette, getPaperCardStyle, getPaperEdgeVis } from "./lib/styles/render-paper.mjs";
import { TENSOR_DEPTH } from "./lib/styles/specs.mjs";
import { firstJsonPositional } from "./lib/cli-util.mjs";
import { layerArrowPoints } from "./lib/layer-arrows.mjs";

const f1 = (v) => (Math.round(v * 100) / 100).toFixed(2);
const cleanNum = (v) => Number(v.toFixed(2));
const mixHexTikz = (h1, h2, t) => {
  const p = (h) => { const s = String(h || "#000000").replace("#", ""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
  const a = p(h1), b = p(h2);
  return `#${a.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (b[i] - v) * t))).toString(16).padStart(2, "0")).join("")}`;
};

const GREEK_MATH = {
  "α": "\\alpha", "β": "\\beta", "γ": "\\gamma", "δ": "\\delta", "ε": "\\epsilon", "θ": "\\theta", "λ": "\\lambda", "μ": "\\mu",
  "π": "\\pi", "σ": "\\sigma", "φ": "\\phi", "ω": "\\omega", "Γ": "\\Gamma", "Δ": "\\Delta", "Θ": "\\Theta", "Λ": "\\Lambda", "Σ": "\\Sigma", "Ω": "\\Omega",
  "⊕": "\\oplus", "⊗": "\\otimes", "⊙": "\\odot", "×": "\\times", "÷": "\\div", "∑": "\\sum", "∏": "\\prod", "∞": "\\infty",
  "≈": "\\approx", "≠": "\\neq", "≤": "\\leq", "≥": "\\geq", "±": "\\pm", "√": "\\sqrt{}", "∂": "\\partial", "∈": "\\in", "∪": "\\cup", "∩": "\\cap", "→": "\\rightarrow",
  "−": "-", "✓": "\\checkmark", "✔": "\\checkmark", "✗": "\\times", "✘": "\\times", "★": "\\star",
};

// pdfLaTeX 文本模式下易报 Unicode 错误的排版字符 → LaTeX 原生排版宏（直接写宏不包 $）
const TEX_TEXT_MACROS = {
  "–": "--", "—": "---", "…": "\\dots{}", "“": "``", "”": "''", "‘": "`", "’": "'",
};

function escapeTextRun(s) {
  let out = "";
  for (const ch of String(s || "")) {
    if (TEX_TEXT_MACROS[ch]) out += TEX_TEXT_MACROS[ch];
    else if (GREEK_MATH[ch]) out += `$${GREEK_MATH[ch]}$`;
    else if (ch === "\\") out += "\\textbackslash{}";
    else if (ch === "%") out += "\\%";
    else if (ch === "&") out += "\\&";
    else if (ch === "_") out += "\\_";
    else if (ch === "#") out += "\\#";
    else if (ch === "{") out += "\\{";
    else if (ch === "}") out += "\\}";
    else if (ch === "~") out += "\\textasciitilde{}";
    else if (ch === "^") out += "\\textasciicircum{}";
    else if (ch === "<") out += "\\textless{}";
    else if (ch === ">") out += "\\textgreater{}";
    else out += ch;
  }
  return out;
}

export function richToTikz(input) {
  const s = String(input ?? "");
  if (!s.includes("$")) return escapeTextRun(s).trim();
  const re = /\$([^$]+)\$/g;
  let last = 0, m, out = "";
  while ((m = re.exec(s)) !== null) {
    out += escapeTextRun(s.slice(last, m.index));
    out += `$${m[1].trim()}$`;
    last = re.lastIndex;
  }
  out += escapeTextRun(s.slice(last));
  return out.replace(/[ \t]+/g, " ").trim();
}

function estRichPt(input, pt, bold) {
  const s = String(input || "");
  if (!s.includes("$")) return estWidth(s, pt) * (bold ? 1.03 : 1);
  let w = 0, last = 0, m;
  const re = /\$([^$]+)\$/g;
  while ((m = re.exec(s)) !== null) {
    w += estWidth(s.slice(last, m.index), pt) * (bold ? 1.03 : 1);
    w += measureMath(m[1], pt).w;
    last = re.lastIndex;
  }
  w += estWidth(s.slice(last), pt) * (bold ? 1.03 : 1);
  return w;
}

// 角标预留宽度（pt）：把 ×N / badge / verdict / state 与正文水平分离所需的右侧空间
function cornerReservePt(n, Pn) {
  if (n.stackLabel) return Math.max(12, estRichPt(n.stackLabel, Pn, true) + 4);
  if (n.badge) return Math.max(12, estRichPt(n.badge, Pn, true) + 4);
  if (n.verdict || n.state) return 10;
  return 0;
}

function nodeContentMetrics(n, P, Pn) {
  const lineH = (text, pt) => {
    let h = pt * 1.24;
    const re = /\$([^$]+)\$/g; let m;
    while ((m = re.exec(text || "")) !== null) h = Math.max(h, measureMath(m[1], pt).h);
    return h;
  };
  const cr = n.kind === "op" || n.kind === "tokens" ? 0 : cornerReservePt(n, Pn);
  const labelPtW = n.label ? estRichPt(n.label, P, true) : 0;
  const sub = n.kind === "tensor" ? (n.dims || n.note || "") : (n.math ? "" : (n.note || ""));
  const subW = n.math ? measureMath(n.math, Pn).w : (sub ? estRichPt(sub, Pn, false) : 0);
  if (n.kind === "op") {
    const opSize = P + 2;
    return { reqW: opSize * 1.3 + 4, reqH: Math.max(15, opSize * 1.3 + 4), l1H: P * 1.24, l2H: 0, hasL2: false, cr: 0 };
  }
  if (n.kind === "tokens") {
    const toks = n.tokens && n.tokens.length ? n.tokens : [];
    const maxTokW = Math.max(0, ...toks.map((t) => estRichPt(t, Pn, false)));
    return { reqW: Math.max(20, toks.length * (maxTokW + 5)), reqH: Pn * 1.24 + 5, l1H: Pn * 1.24, l2H: 0, hasL2: false, cr: 0 };
  }
  const l1H = lineH(n.label || "", P);
  const l2H = n.math ? measureMath(n.math, Pn).h : (sub ? lineH(sub, Pn) : 0);
  const hasL2 = Boolean(n.math || sub);
  const slantPad = n.kind === "trapezoid" ? 8 : 0;
  const textReqW = Math.max(labelPtW, subW) + 8 + cr + slantPad;
  const hasLeftVisual = Boolean(n.glyph || n.hasExplicitIcon || (n.icon && n.icon !== "box" && n.icon !== "none"));
  const glyphAdj = hasLeftVisual ? Math.max(0.4, 1 - 48 / Math.max(64, n.w)) : 1;
  return {
    reqW: textReqW / glyphAdj + (hasLeftVisual ? 2 : 0),
    reqH: l1H + l2H + (hasL2 ? 3.2 : 0) + (n.kind === "trapezoid" ? 12 : 6),
    l1H, l2H, hasL2, cr,
  };
}

// —— 分段单调一维映射器 ——
function tikzBodyUpgradeArrows(tikzBody) {
  return String(tikzBody).replace(/>=\s*stealth\b/g, ">=Stealth");
}

function buildPiecewiseMap(minV, maxV, extraPoints, spans, fNode, fGap, factorFn = null) {
  const set = new Set([cleanNum(minV), cleanNum(maxV)]);
  for (const sp of spans) { set.add(cleanNum(sp.s)); set.add(cleanNum(sp.e)); }
  for (const p of extraPoints) { if (p >= minV && p <= maxV) set.add(cleanNum(p)); }
  const bp = [...set].filter((v) => v >= minV - 0.02 && v <= maxV + 0.02).sort((a, b) => a - b);
  if (bp.length < 2) { bp.push(bp[0] + 1); }
  const isNode = [];
  for (let i = 0; i < bp.length - 1; i += 1) {
    const mid = (bp[i] + bp[i + 1]) / 2;
    isNode.push(spans.some((sp) => sp.s - 0.01 <= mid && mid <= sp.e + 0.01));
  }
  const factors = isNode.map((n, i) => Math.max(0.0001, factorFn ? factorFn(isNode[i], bp[i], bp[i + 1], i) : (n ? fNode : fGap)));
  const cum = [0];
  for (let i = 0; i < factors.length; i += 1) cum.push(cum[i] + (bp[i + 1] - bp[i]) * factors[i]);
  const totalMapped = cum[cum.length - 1];
  const map = (v) => {
    if (v <= bp[0]) return 0;
    if (v >= bp[bp.length - 1]) return totalMapped;
    let lo = 0, hi = bp.length - 2;
    while (lo < hi) { const m = (lo + hi + 1) >> 1; if (bp[m] <= v) lo = m; else hi = m - 1; }
    return cum[lo] + (v - bp[lo]) * factors[lo];
  };
  return { map, totalMapped };
}

function computeGapStats(spans, minV, maxV) {
  const ints = spans.map((s) => [s.s, s.e]).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [s, e] of ints) {
    if (!merged.length || s > merged[merged.length - 1][1] + 0.5) merged.push([s, e]);
    else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
  }
  let minRun = maxV - minV, cursor = minV;
  for (const [s, e] of merged) { if (s - cursor > 0.5) minRun = Math.min(minRun, s - cursor); cursor = Math.max(cursor, e); }
  if (maxV - cursor > 0.5) minRun = Math.min(minRun, maxV - cursor);
  const nodePxSum = merged.reduce((s, [a, c]) => s + (c - a), 0);
  return { nodePxSum, gapPxSum: Math.max(0, (maxV - minV) - nodePxSum), minRun: Math.max(1, minRun) };
}

export function exportTikZ(layout, opts = {}) {
  const rawVenue = (opts.venue || "neurips").toLowerCase();
  const venue = rawVenue === "word" ? "word-a4" : rawVenue;
  const vInfo = VENUE_WIDTHS[venue] || VENUE_WIDTHS.neurips;
  const column = opts.column || "double";
  const targetW = Number(opts.widthPt) || (column === "single" ? (vInfo.columnWidth || 237) : vInfo.textWidth);
  const theme = layout.paperTheme || "neurips";
  const pal = getPaperPalette(theme, layout.customPalette);
  const nodes = layout.nodes || [], containers = layout.containers || [], edges = layout.edges || [];

  const b = visualBounds(layout);
  const minX0 = b.minX - 20, maxX0 = b.maxX + 20, minY0 = b.minY - 20, maxY0 = b.maxY + 20;

  const extraX = [], extraY = [];
  for (const n of nodes) {
    if (n.kind === "tensor") { extraY.push(n.y - TENSOR_DEPTH.dy); extraX.push(n.x + n.w + TENSOR_DEPTH.dx); }
    if (n.stackLabel) extraY.push(n.y + n.h + 14);
  }
  for (const c of containers) { extraX.push(c.x, c.x + c.w); extraY.push(c.y, c.y + c.h); }
  for (const e of edges) for (const [x, y] of e.points || []) { extraX.push(x); extraY.push(y); }
  for (const ft of layout.freeTexts || []) { extraY.push(ft.y - (ft.size || 16), ft.y + 4); }

  const spansX = nodes.map((n) => ({ s: n.x, e: n.x + n.w }));
  const spansY = nodes.map((n) => ({ s: n.y, e: n.y + n.h }));
  const gapX = computeGapStats(spansX, minX0, maxX0);
  const desiredP = Math.max(6, Number(opts.fontSizePt) || (venue.startsWith("word") ? 9.5 : 7.5));
  const warnings = [];

  const boostMap = opts.minNodeWidthPt || {};
  const reqWOf = (n, p, pn) => {
    const m = nodeContentMetrics(n, p, pn);
    return Math.max(m.reqW, boostMap[n.id] || 0);
  };

  // 自适应选择字号 P ∈ [6, desiredP]，绝不在 ≥6pt 下挤压节点宽度低于 reqW
  let P = 6, Pn = 6, fNode = 1, fGap = 0.3;
  if (opts.fixedFontPt) {
    P = Math.max(6, Number(opts.fixedFontPt)); Pn = Math.max(6, P - 1);
    let reqF = 0.05;
    for (const n of nodes) reqF = Math.max(reqF, reqWOf(n, P, Pn) / Math.max(1, n.w));
    reqF = Math.min(reqF, 4.0);
    const fGapBudget = gapX.gapPxSum > 0.5 ? (targetW - gapX.nodePxSum * reqF) / gapX.gapPxSum : reqF;
    fNode = reqF;
    fGap = fGapBudget > 0.04 ? Math.max(0.04, fGapBudget) : 0.04;
    if (fGapBudget <= 0.04) {
      // 节点所需总宽已超过目标版心：保持节点文字不溢出，真实宽度由 mapXObj.totalMapped 如实返回
      fGap = 0.06;
    }
  } else {
  for (let candP = desiredP; candP >= 5.99; candP -= 0.25) {
    const candPn = Math.max(6, candP - 1);
    let reqF = 0.05;
    for (const n of nodes) reqF = Math.max(reqF, reqWOf(n, candP, candPn) / Math.max(1, n.w));
    reqF = Math.min(reqF, 3.0);
    // 走廊希望保留 ≥12pt 最小净宽（fGap ≥ 12/minRun，且不超过 fNode 的 0.95 避免走廊虚胖）
    const fGapDesiredMin = Math.min(reqF * 0.95, Math.max(0.08, 12 / gapX.minRun));
    const fGapBudget = gapX.gapPxSum > 0.5 ? (targetW - gapX.nodePxSum * reqF) / gapX.gapPxSum : reqF;
    if (fGapBudget >= fGapDesiredMin || candP <= 6.01) {
      P = candP <= 6.01 ? 6 : candP; Pn = Math.max(6, P - 1);
      fNode = reqF;
      if (fGapBudget >= fGapDesiredMin && fGapBudget > 0.05) {
        fGap = fGapBudget;
      } else {
        // 即使 6pt 也超版心：保留极窄但非零走廊（因子 0.03），保证文字绝不超框且总宽尽量接近最小物理需求并如实给出 widthPt
        fGap = Math.max(0.03, Math.min(fGapDesiredMin, fGapBudget > 0 ? fGapBudget : 0.03));
      }
      if (candP <= 6.01 && fGapBudget < fGapDesiredMin) {
        warnings.push("在 6pt 标签下限下模块总宽仍超过目标版心宽度：导出器保证框内文字不溢出、按真实所需宽度输出（widthPt 略大于 venue 宽度），建议拆两行流水线或减少同排模块数");
      }
      break;
    }
  }
  }
  const Pe = Math.max(6, P - 1);
  const mapXObj = buildPiecewiseMap(minX0, maxX0, extraX, spansX, fNode, fGap);
  const diagramWPt = mapXObj.totalMapped;

  // Y 映射
  const spansYWithReq = spansY.map((sp, i) => ({ ...sp, reqH: nodeContentMetrics(nodes[i], P, Pn).reqH }));
  let fNodeY = 0.05;
  for (const sp of spansYWithReq) fNodeY = Math.max(fNodeY, sp.reqH / Math.max(1, sp.e - sp.s));
  // 收集所有水平连线段的 y 坐标（用于保证含水平平行线的走廊映射后净距 ≥ 标签字高 + 7pt）
  const horizYs = [];
  for (const e of edges) {
    const pts = e.points || [];
    for (let i = 0; i < pts.length - 1; i += 1) if (Math.abs(pts[i + 1][1] - pts[i][1]) < 1 && Math.abs(pts[i + 1][0] - pts[i][0]) > 4) horizYs.push(pts[i][1]);
  }
  // 先求非节点连续区间 run 列表并算出每个 run 的目标因子
  const yProbe = buildPiecewiseMap(minY0, maxY0, extraY, spansY, 1, 1);
  // 直接从 spansY 重建原子区间边界
  const bset = new Set([cleanNum(minY0), cleanNum(maxY0), ...spansY.flatMap((sp) => [cleanNum(sp.s), cleanNum(sp.e)]), ...extraY.filter((v) => v >= minY0 && v <= maxY0).map(cleanNum)]);
  const bpY = [...bset].filter((v) => v >= minY0 - 0.02 && v <= maxY0 + 0.02).sort((a, b) => a - b);
  const factorBySpanIdx = new Map();
  let rStart = -1;
  const closeRun = (endIdxExclusive) => {
    if (rStart < 0 || endIdxExclusive <= rStart) return;
    const runY0 = bpY[rStart], runY1 = bpY[endIdxExclusive];
    const runPx = Math.max(1, runY1 - runY0);
    const inRun = [...new Set(horizYs.map((y) => cleanNum(y)).filter((y) => y > runY0 + 0.5 && y < runY1 - 0.5))].sort((a, b) => a - b);
    let runFactor;
    if (inRun.length >= 2) {
      let minSep = Infinity;
      for (let k = 1; k < inRun.length; k += 1) minSep = Math.min(minSep, inRun[k] - inRun[k - 1]);
      runFactor = Math.max((Pe + 7) / Math.max(4, minSep), Math.min(fNodeY, 14 / runPx));
    } else {
      // 纯竖向绕行走廊：压到约 16pt（最短不低于 11pt）
      runFactor = Math.min(fNodeY, Math.max(11 / runPx, 16 / runPx));
      const touchesContainerHeader = containers.some((c) => c.y >= runY0 - 1 && c.y <= runY1);
      if (touchesContainerHeader) runFactor = Math.max(runFactor, (P + 14) / runPx);
    }
    if (containers.some((c) => c.y >= runY0 - 1 && c.y <= runY1)) runFactor = Math.max(runFactor, (P + 14) / runPx);
    for (let i = rStart; i < endIdxExclusive; i += 1) factorBySpanIdx.set(i, Math.max(0.05, runFactor));
    rStart = -1;
  };
  for (let i = 0; i < bpY.length - 1; i += 1) {
    const mid = (bpY[i] + bpY[i + 1]) / 2;
    const inNode = spansY.some((sp) => sp.s - 0.01 <= mid && mid <= sp.e + 0.01);
    if (inNode) { if (rStart >= 0) closeRun(i); }
    else if (rStart < 0) rStart = i;
  }
  if (rStart >= 0) closeRun(bpY.length - 1);
  void yProbe;
  // labelBox 纵向带也加保护：若原子区间落在某个 labelBox 内，给足标签字高因子（覆盖上面的 run 值）
  const labelProtect = new Map();
  for (const e of edges) {
    if (!e.labelBox || e.isBranch || !e.label) continue;
    const lb = e.labelBox;
    for (let i = 0; i < bpY.length - 1; i += 1) {
      const mid = (bpY[i] + bpY[i + 1]) / 2;
      if (mid >= lb.y && mid <= lb.y + lb.h) labelProtect.set(i, Math.max(fNodeY * 0.85, (Pe + 6) / Math.max(4, bpY[i + 1] - bpY[i])));
    }
  }
  // 容器标题专属带（zone header band）精确最小映射高度保障：
  // closeRun 仅按整个非节点 run 总长设 (P+14)/runPx，若容器顶边 c.y 上方合并了不属于本容器的走廊段，
  // [c.y, minChildTop] 实际分到的映射高度会被稀释到不足以容纳标题（导致标题压进首卡）。
  // 此处对每个含标题容器单独核算 [c.y, minChildTop] 的当前映射高度，不足部分均匀补到该段的非节点原子段上（不拉伸节点高度）。
  const zoneHeaderMinPt = Math.max(6, P) * 1.5 + 8;
  for (const c of containers) {
    const title = (c.tag ? `${c.tag} ${c.label}` : c.label || "").trim();
    if (!title) continue;
    const children = nodes.filter((n) => (n.container || "") === c.id || (n.x >= c.x && n.x + n.w <= c.x + c.w + 1 && n.y >= c.y && n.y + n.h <= c.y + c.h + 1));
    const minChildTop = children.length ? Math.min(...children.map((n) => n.y)) : (c.y + 40);
    if (minChildTop <= c.y + 0.5) continue;
    let curMapped = 0;
    const parts = [];
    for (let i = 0; i < bpY.length - 1; i += 1) {
      const ov = Math.min(bpY[i + 1], minChildTop) - Math.max(bpY[i], c.y);
      if (ov <= 0) continue;
      const mid = (bpY[i] + bpY[i + 1]) / 2;
      const isN = spansY.some((sp) => sp.s - 0.01 <= mid && mid <= sp.e + 0.01);
      const f = isN ? fNodeY : Math.max(factorBySpanIdx.get(i) || 0.2, labelProtect.get(i) || 0);
      curMapped += ov * f;
      parts.push({ i, isN, ov });
    }
    if (curMapped >= zoneHeaderMinPt) continue;
    const nonNodeOv = parts.filter((p) => !p.isN).reduce((acc, p) => acc + p.ov, 0);
    if (nonNodeOv <= 0) continue;
    const extraNeeded = zoneHeaderMinPt - curMapped;
    const deltaF = extraNeeded / nonNodeOv;
    for (const p of parts) {
      if (p.isN) continue;
      const curF = Math.max(factorBySpanIdx.get(p.i) || 0.2, labelProtect.get(p.i) || 0);
      const newF = curF + deltaF;
      factorBySpanIdx.set(p.i, Math.max(factorBySpanIdx.get(p.i) || 0, newF));
      if (labelProtect.has(p.i)) labelProtect.set(p.i, Math.max(labelProtect.get(p.i), newF));
    }
  }
  // 层级大箭头保护：给每对带层间大箭头的容器间隙至少留 18pt 映射高度，避免大箭头在导出时被压成细扁楔形
  if (Array.isArray(layout.layerArrows) && layout.layerArrows.length) {
    const wantGapPt = 18;
    for (const a of layout.layerArrows) {
      const ca = containers.find((c) => c.id === a.from);
      const cb = containers.find((c) => c.id === a.to);
      if (!ca || !cb) continue;
      const gTop = ca.y + ca.h, gBot = cb.y;
      if (gBot <= gTop) continue;
      let curMapped = 0;
      const parts = [];
      for (let i = 0; i < bpY.length - 1; i += 1) {
        const ov = Math.min(bpY[i + 1], gBot) - Math.max(bpY[i], gTop);
        if (ov <= 0) continue;
        const mid = (bpY[i] + bpY[i + 1]) / 2;
        const isN = spansY.some((sp) => sp.s - 0.01 <= mid && mid <= sp.e + 0.01);
        const f = isN ? fNodeY : Math.max(factorBySpanIdx.get(i) || 0.2, labelProtect.get(i) || 0);
        curMapped += ov * f;
        parts.push({ i, isN, ov });
      }
      if (curMapped >= wantGapPt) continue;
      const nonNodeOv = parts.filter((p) => !p.isN).reduce((acc, p) => acc + p.ov, 0);
      if (nonNodeOv <= 0) continue;
      const deltaF = (wantGapPt - curMapped) / nonNodeOv;
      for (const p of parts) {
        if (p.isN) continue;
        const curF = Math.max(factorBySpanIdx.get(p.i) || 0.2, labelProtect.get(p.i) || 0);
        factorBySpanIdx.set(p.i, Math.max(factorBySpanIdx.get(p.i) || 0, curF + deltaF));
      }
    }
  }
  const mapYObj = buildPiecewiseMap(minY0, maxY0, extraY, spansY, fNodeY, fNodeY, (isNode, lo, hi, idx) => {
    if (isNode) return fNodeY;
    return Math.max(factorBySpanIdx.get(idx) || 0.2, labelProtect.get(idx) || 0);
  });
  const diagramHPt = mapYObj.totalMapped;

  // —— 独立 pt 排版图例（自动换行，顶部专属条带，不参与画布压缩）——
  const legendGeom = paperLegendGeom(layout);
  const legendItemsPt = legendGeom.map((g) => {
    const textW = estRichPt(g.label, Pe, false);
    const swW = g.swatchKind === "rect" ? 10 : 13;
    const itemW = swW + 3.5 + textW;
    return { g, itemW, textW, swW };
  });
  const legendRows = [];
  let curRow = [], curX = 4, legendMaxRowW = 0;
  const legendMaxW = Math.max(160, diagramWPt - 4);
  for (const it of legendItemsPt) {
    const need = (curRow.length ? 12 : 0) + it.itemW;
    if (curRow.length && curX + need > legendMaxW) {
      legendRows.push({ items: curRow, w: curX });
      legendMaxRowW = Math.max(legendMaxRowW, curX);
      curRow = []; curX = 4;
    }
    it.xPt = curX + (curRow.length ? 12 : 0);
    curX = it.xPt + it.itemW;
    curRow.push(it);
  }
  if (curRow.length) { legendRows.push({ items: curRow, w: curX }); legendMaxRowW = Math.max(legendMaxRowW, curX); }
  const legendBandHpt = legendRows.length ? (legendRows.length * 12 + 12) : 0;
  const titleBandH = layout.title ? 14 : 0;
  const totalWP = Math.max(diagramWPt, legendMaxRowW);
  const totalHP = 4 + diagramHPt + legendBandHpt + titleBandH;

  const X = (x) => cleanNum(mapXObj.map(x));
  const Y = (y) => cleanNum(4 + (diagramHPt - mapYObj.map(y)));

  const colorMap = new Map();
  const colName = (hex) => {
    const h = String(hex || "#334155").toUpperCase();
    if (!colorMap.has(h)) colorMap.set(h, `fbsC${colorMap.size + 1}`);
    return colorMap.get(h);
  };
  const rawBody = [];
  const draw = (s) => rawBody.push(`  ${s}`);
  const polylineTikz = (pts, stroke, optsStr) => {
    const d = pts.map(([x, y]) => `(${f1(x)}pt,${f1(y)}pt)`).join(" -- ");
    draw(`\\draw[${optsStr}, draw=${stroke}] ${d};`);
  };
  const fitChecks = [];
  const addFit = (nodeId, part, maxW, content, pt, bold, boxW) => {
    fitChecks.push({ idx: fitChecks.length, nodeId, part, maxWidthPt: cleanNum(maxW), currentBoxWidthPt: cleanNum(boxW != null ? boxW : maxW), content, pt, bold });
  };

  // 1) 容器面板
  for (const c of containers) {
    const ci = (c.colorIndex || 0) % 4;
    const strokeHex = pal.zoneStrokes[ci % pal.zoneStrokes.length];
    const x0 = X(c.x), x1 = X(c.x + c.w), yB = Y(c.y + c.h), yT = Y(c.y);
    const dashOpt = c.panel || c.square ? "" : ", dash pattern=on 2.4pt off 2pt";
    draw(`\\draw[fill=white, draw=${colName(strokeHex)}, line width=0.5pt, rounded corners=2pt${dashOpt}] (${f1(x0)}pt,${f1(yB)}pt) rectangle (${f1(x1)}pt,${f1(yT)}pt);`);
    const title = c.tag ? `${c.tag} ${c.label}` : c.label;
    if (title && title.trim()) {
      const tx = x0 + 3, ty = Y(c.y) - (P + 1.2);
      const cp = Math.max(6, P);
      draw(`\\node[inner sep=0.3pt, anchor=west, text=${colName(pal.zoneTexts[ci % pal.zoneTexts.length])}] at (${f1(tx)}pt,${f1(ty)}pt) {\\fontsize{${f1(cp)}}{${f1(cp + 1.4)}}\\selectfont\\bfseries ${richToTikz(title)}};`);
      addFit(c.id, "zone", (x1 - x0) - 8, `\\bfseries ${richToTikz(title)}`, cp, true);
    }
  }

  // 1.5) 层级间大/粗/宽箭头（混合连线模式）：在映射后的容器间隙里按 pt 空间重画，避免 mapY 压缩变扁
  for (const a of (layout.layerArrows || [])) {
    const tb = (pal.tints && pal.tints.blue) || { fill: "#F3F4F6", stroke: "#475569" };
    const arrowFill = mixHexTikz(tb.fill, tb.stroke, 0.12);
    const ca = containers.find((c) => c.id === a.from);
    const cb = containers.find((c) => c.id === a.to);
    if (ca && cb) {
      const yHigh = Y(ca.y + ca.h);
      const yLow = Y(cb.y);
      const gapPt = yHigh - yLow;
      if (gapPt > 6) {
        const cx = X(a.x);
        const zoneWpt = X(ca.x + ca.w) - X(ca.x);
        const headW = Math.min(zoneWpt * 0.105, 52);
        const shaftW = headW * 0.38;
        const hPt = gapPt - 4;
        const headH = hPt * 0.42;
        const yTop = yHigh - 2, yTip = yTop - hPt, yShaftBot = yTop - (hPt - headH);
        const pts = [
          [cx - shaftW / 2, yTop], [cx + shaftW / 2, yTop],
          [cx + shaftW / 2, yShaftBot], [cx + headW / 2, yShaftBot],
          [cx, yTip], [cx - headW / 2, yShaftBot], [cx - shaftW / 2, yShaftBot],
        ];
        const d = pts.map(([x, y]) => `(${f1(x)}pt,${f1(y)}pt)`).join(" -- ");
        draw(`\\draw[fill=${colName(arrowFill)}, draw=${colName(tb.stroke)}, line width=0.5pt, line join=round] ${d} -- cycle;`);
      }
      continue;
    }
    const pts = layerArrowPoints(a).map(([x, y]) => `(${f1(X(x))}pt,${f1(Y(y))}pt)`).join(" -- ");
    draw(`\\draw[fill=${colName(arrowFill)}, draw=${colName(tb.stroke)}, line width=0.6pt, line join=round] ${pts} -- cycle;`);
  }

  // 2) 节点下层张量面与堆叠线
  for (const n of nodes) {
    const cs = getPaperCardStyle(n, layout);
    if (n.kind === "tensor") {
      const fp = tensorFacePolys(n, cs);
      for (const face of [fp.top, fp.side]) {
        const d = face.pts.map(([x, y]) => `(${f1(X(x))}pt,${f1(Y(y))}pt)`).join(" -- ");
        draw(`\\draw[fill=${colName(face.fill)}, draw=${colName(cs.stroke)}, line width=0.5pt] ${d} -- cycle;`);
      }
      if (n.stackLabel) {
        for (const dd of [6, 12]) draw(`\\draw[draw=${colName(cs.stroke)}, line width=0.45pt] (${f1(X(n.x + 8))}pt,${f1(Y(n.y + n.h + dd))}pt) -- (${f1(X(n.x + n.w - 4))}pt,${f1(Y(n.y + n.h + dd))}pt);`);
      }
    } else if (n.stackLabel) {
      for (const dd of [6, 12]) draw(`\\draw[draw=${colName(cs.stroke)}, line width=0.45pt] (${f1(X(n.x + 6))}pt,${f1(Y(n.y + n.h + dd))}pt) -- (${f1(X(n.x + n.w + dd))}pt,${f1(Y(n.y + n.h + dd))}pt) -- (${f1(X(n.x + n.w + dd))}pt,${f1(Y(n.y + 6))}pt);`);
    }
  }

  // 3) 公共母线
  for (const bb of layout.busBars || []) {
    const pts = bb.points.map(([x, y]) => [X(x), Y(y)]);
    polylineTikz(pts, colName("#475569"), "line width=0.6pt, -");
  }

  // 4) 连线与箭头
  for (const e of edges) {
    const vis = getPaperEdgeVis(e, theme);
    const pts = (e.points || []).map(([x, y]) => [X(x), Y(y)]);
    if (pts.length < 2) continue;
    const dashOpt = vis.dash ? (e.style === "grad" ? ", dash pattern=on 1.2pt off 1.6pt" : ", dash pattern=on 2.3pt off 1.9pt") : "";
    const arrowOpt = e.isBranch ? "-" : "->, >=stealth";
    polylineTikz(pts, colName(vis.stroke), `${arrowOpt}, line width=0.52pt${dashOpt}`);
  }

  // 5) 节点主体与标签
  const crOf = (n) => (n.kind === "op" || n.kind === "tokens" ? 0 : cornerReservePt(n, Pn));

  for (const n of nodes) {
    const cs = getPaperCardStyle(n, layout);
    const x0 = X(n.x), x1 = X(n.x + n.w), yB = Y(n.y + n.h), yT = Y(n.y);
    const wPt = x1 - x0, hPt = yT - yB;
    const cr = crOf(n);
    const cx = cleanNum((x0 + x1) / 2 - cr / 2), cy = cleanNum((yB + yT) / 2);
    const fillC = colName(cs.fill), strokeC = colName(cs.stroke), txtC = colName(cs.labelColor);
    const sw = n.focus ? 0.75 : 0.55;
    // 左侧图形区（glyph 小示意图或显式 IconPark 图标）：预留 44px，文字区净宽相应收窄并右移，保证 fitChecks 与 TeX 测宽一致
    const glyphBoxPx = 30;
    const hasExplicitIcon = Boolean(n.hasExplicitIcon || (!n.glyph && n.icon && n.icon !== "box" && n.icon !== "none"));
    const hasLeftVisual = Boolean(n.glyph) || hasExplicitIcon;
    const glyphReservePt = hasLeftVisual ? (glyphBoxPx + 14) * (wPt / Math.max(1, n.w)) : 0;
    const textBoxW = Math.max(20, wPt - glyphReservePt);
    const availW = Math.max(6, textBoxW - cr - 4); // 标签可用净宽（扣除角标与左右内边距）

    const emitTwoLineNode = (extraSlantShift = 0) => {
      const tx = cx + extraSlantShift + (glyphReservePt ? glyphReservePt / 2 : 0);
      const boxWNow = textBoxW;
      if (n.math) {
        draw(`\\node[inner sep=0pt, align=center, text=${txtC}] at (${f1(tx)}pt,${f1(cy)}pt) {\\fontsize{${f1(P)}}{${f1(P + 1.4)}}\\selectfont\\bfseries ${richToTikz(n.label || "")}\\\\ {\\fontsize{${f1(Pn)}}{${f1(Pn + 1.4)}}\\selectfont $${n.math}$}};`);
        addFit(n.id, "l1", availW, `\\bfseries ${richToTikz(n.label || "")}`, P, true, boxWNow);
        addFit(n.id, "l2", availW, `$${n.math}$`, Pn, false, boxWNow);
      } else {
        const sub = n.kind === "tensor" ? (n.dims || n.note || "") : (n.note || "");
        if (sub) {
          draw(`\\node[inner sep=0pt, align=center, text=${txtC}] at (${f1(tx)}pt,${f1(cy)}pt) {\\fontsize{${f1(P)}}{${f1(P + 1.4)}}\\selectfont\\bfseries ${richToTikz(n.label || "")}\\\\ {\\fontsize{${f1(Pn)}}{${f1(Pn + 1.4)}}\\selectfont ${richToTikz(sub)}}};`);
          addFit(n.id, "l1", availW, `\\bfseries ${richToTikz(n.label || "")}`, P, true, boxWNow);
          addFit(n.id, "l2", availW, richToTikz(sub), Pn, false, boxWNow);
        } else {
          draw(`\\node[inner sep=0pt, align=center, text=${txtC}] at (${f1(tx)}pt,${f1(cy)}pt) {\\fontsize{${f1(P)}}{${f1(P + 1.4)}}\\selectfont\\bfseries ${richToTikz(n.label || "")}};`);
          addFit(n.id, "l1", availW, `\\bfseries ${richToTikz(n.label || "")}`, P, true, boxWNow);
        }
      }
    };

    if (n.kind === "op") {
      const r = cleanNum(Math.min(wPt, hPt) / 2);
      draw(`\\draw[fill=white, draw=${colName("#334155")}, line width=0.65pt] (${f1(cx)}pt,${f1(cy)}pt) circle (${f1(r)}pt);`);
      const sym = n.symbol || n.label || "+";
      const mapOp = { "⊕": "\\oplus", "⊗": "\\otimes", "⊙": "\\odot", "×": "\\times", "C": "\\mathrm{C}" };
      const symTex = sym.startsWith("\\") ? sym : (mapOp[sym] || sym);
      draw(`\\node[inner sep=0pt, anchor=center] at (${f1(cx)}pt,${f1(cy)}pt) {\\fontsize{${f1(P + 2)}}{${f1(P + 3)}}\\selectfont $${symTex}$};`);
      continue;
    }
    if (n.kind === "tensor") {
      draw(`\\draw[fill=${fillC}, draw=${strokeC}, line width=${f1(sw)}pt] (${f1(x0)}pt,${f1(yB)}pt) rectangle (${f1(x1)}pt,${f1(yT)}pt);`);
      emitTwoLineNode();
    } else if (n.kind === "tokens") {
      const toks = n.tokens && n.tokens.length ? n.tokens : [];
      draw(`\\draw[fill=${fillC}, draw=${strokeC}, line width=0.5pt] (${f1(x0)}pt,${f1(yB)}pt) rectangle (${f1(x1)}pt,${f1(yT)}pt);`);
      const cellWpx = toks.length ? n.w / toks.length : n.w;
      for (let k = 1; k < toks.length; k += 1) {
        const kx = X(n.x + k * cellWpx);
        draw(`\\draw[draw=${strokeC}, line width=0.4pt] (${f1(kx)}pt,${f1(yB + 1.2)}pt) -- (${f1(kx)}pt,${f1(yT - 1.2)}pt);`);
      }
      toks.forEach((t, k) => {
        const tcx = X(n.x + (k + 0.5) * cellWpx);
        draw(`\\node[inner sep=0pt, anchor=center, text=${txtC}] at (${f1(tcx)}pt,${f1(cy)}pt) {\\fontsize{${f1(Pn)}}{${f1(Pn + 1.2)}}\\selectfont ${richToTikz(t)}};`);
        addFit(`${n.id}[${k}]`, "tok", (wPt / toks.length) - 3, richToTikz(t), Pn, false, wPt / toks.length);
      });
    } else if (n.kind === "trapezoid") {
      const verts = trapezoidVerts(n);
      const d = verts.map(([vx, vy]) => `(${f1(X(vx))}pt,${f1(Y(vy))}pt)`).join(" -- ");
      draw(`\\draw[fill=${fillC}, draw=${strokeC}, line width=${f1(sw)}pt] ${d} -- cycle;`);
      emitTwoLineNode();
    } else {
      const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
      const rr = isPill ? hPt / 2 : 2.2;
      draw(`\\draw[fill=${fillC}, draw=${strokeC}, line width=${f1(sw)}pt, rounded corners=${f1(rr)}pt] (${f1(x0)}pt,${f1(yB)}pt) rectangle (${f1(x1)}pt,${f1(yT)}pt);`);
      if (n.glyph) {
        const gx0 = X(n.x + 9), gyT = Y(n.y + (n.h - glyphBoxPx) / 2);
        const gw = X(n.x + 9 + glyphBoxPx) - gx0;
        draw(renderGlyphTikz(n.glyph, gx0, gyT, gw, gw, colName, cs.stroke, cs.fill, { glyphData: n.glyphData }));
      } else if (hasExplicitIcon) {
        const iconBoxPx = 22;
        const ix0 = X(n.x + 14), iyT = Y(n.y + (n.h - iconBoxPx) / 2);
        const iw = X(n.x + 14 + iconBoxPx) - ix0;
        draw(renderIconTikz(n.icon, ix0, iyT, iw, iw, colName, cs.stroke));
      }
      emitTwoLineNode();
    }

    // 角标矢量/短标签绘制（右上角，与左侧正文水平分离）
    const cmRight = x1 - 2.5;
    if (n.stackLabel || n.badge) {
      const txt = n.stackLabel || n.badge;
      draw(`\\node[inner sep=0pt, anchor=east, text=${colName(cs.noteColor)}] at (${f1(cmRight)}pt,${f1(yT - Math.min(4.2, hPt * 0.24))}pt) {\\fontsize{${f1(Pn)}}{${f1(Pn + 1)}}\\selectfont\\bfseries ${richToTikz(txt)}};`);
    } else if (n.verdict === "good") {
      draw(`\\draw[draw=${colName("#15803D")}, line width=0.8pt] (${f1(cmRight - 5)}pt,${f1(yT - 4)}pt) -- (${f1(cmRight - 3.5)}pt,${f1(yT - 5.6)}pt) -- (${f1(cmRight - 0.5)}pt,${f1(yT - 1.6)}pt);`);
    } else if (n.verdict === "bad") {
      draw(`\\draw[draw=${colName("#B91C1C")}, line width=0.8pt] (${f1(cmRight - 4.5)}pt,${f1(yT - 2)}pt) -- (${f1(cmRight - 1)}pt,${f1(yT - 5.5)}pt);`);
      draw(`\\draw[draw=${colName("#B91C1C")}, line width=0.8pt] (${f1(cmRight - 1)}pt,${f1(yT - 2)}pt) -- (${f1(cmRight - 4.5)}pt,${f1(yT - 5.5)}pt);`);
    } else if (n.verdict === "star") {
      drawFlame(draw, cmRight - 2.5, yT - 4, colName("#B45309"));
    } else if (n.state === "frozen") {
      drawSnowflake(draw, cmRight - 2.8, yT - 4.2, 2.4, colName("#475569"));
    } else if (n.state === "trainable") {
      drawFlame(draw, cmRight - 2.8, yT - 4, colName("#C2610C"));
    }
  }

  // 6) 边标签
  for (const e of edges) {
    if (!e.label || !e.labelBox || e.isBranch) continue;
    const vis = getPaperEdgeVis(e, theme);
    const lb = e.labelBox;
    // 纯水平直连边标签以两端连线的几何中点居中，避免碰撞避让后的 labelBox 偏移导致紧贴单侧卡片框线
    const pts = e.points || [];
    const isHorizStraight = pts.length === 2 && Math.abs(pts[0][1] - pts[1][1]) < 1;
    const lx = isHorizStraight ? X((pts[0][0] + pts[1][0]) / 2) : X(lb.x + lb.w / 2);
    const ly = isHorizStraight ? (Y(pts[0][1]) + 4.2) : Y(lb.y + lb.h / 2 - 1);
    draw(`\\node[inner sep=0.3pt, align=center, text=${colName(vis.labelColor)}] at (${f1(lx)}pt,${f1(ly)}pt) {\\fontsize{${f1(Pe)}}{${f1(Pe + 1.2)}}\\selectfont ${richToTikz(e.label)}};`);
  }

  // 7) 自由注记与图内标题
  for (const ft of layout.freeTexts || []) {
    const sizePt = Math.max(6, (ft.size || 16) * (P / 16));
    const anch = ft.align === "center" ? "" : "anchor=west, ";
    draw(`\\node[inner sep=0.3pt, ${anch}align=${ft.align === "center" ? "center" : "left"}, text=${colName(ft.color || "#334155")}] at (${f1(X(ft.x))}pt,${f1(Y(ft.y - (ft.size || 16) * 0.4))}pt) {\\fontsize{${f1(sizePt)}}{${f1(sizePt + 1.5)}}\\selectfont${ft.bold !== false ? "\\bfseries " : ""}${richToTikz(ft.text)}};`);
  }
  if (layout.title) draw(`\\node[inner sep=0pt, anchor=west, text=${colName("#0F172A")}] at (4pt,${f1(totalHP - 6.5)}pt) {\\fontsize{9}{11}\\selectfont\\bfseries ${richToTikz(layout.title)}};`);

  // 8) 独立图例带绘制
  legendRows.forEach((row, ri) => {
    const rowY = totalHP - titleBandH - 8 - ri * 12;
    for (const it of row.items) {
      const { g } = it;
      const lx = it.xPt, swEnd = lx + it.swW;
      if (g.swatchKind === "line") {
        const dashOpt = g.dash ? ", dash pattern=on 2.3pt off 1.9pt" : "";
        draw(`\\draw[draw=${colName(g.stroke)}, line width=0.6pt${dashOpt}] (${f1(lx)}pt,${f1(rowY)}pt) -- (${f1(swEnd)}pt,${f1(rowY)}pt);`);
      } else if (g.swatchKind === "rect") {
        draw(`\\draw[fill=${colName(g.fill)}, draw=${colName(g.strokeCol)}, line width=0.45pt, rounded corners=0.8pt] (${f1(lx)}pt,${f1(rowY - 2.6)}pt) rectangle (${f1(swEnd)}pt,${f1(rowY + 2.6)}pt);`);
      } else if (g.item.icon === "snowflake") {
        drawSnowflake(draw, (lx + swEnd) / 2, rowY, 2.8, colName(g.strokeCol || "#475569"));
      } else if (g.item.icon === "fire") {
        drawFlame(draw, (lx + swEnd) / 2, rowY, colName(g.strokeCol || "#C2610C"));
      }
      const textX = swEnd + 3.5;
      draw(`\\node[inner sep=0.3pt, anchor=west, text=${colName("#334155")}] at (${f1(textX)}pt,${f1(rowY)}pt) {\\fontsize{${f1(Pe)}}{${f1(Pe + 1.2)}}\\selectfont ${richToTikz(g.label)}};`);
    }
  });

  const colorDefs = [...colorMap.entries()].map(([hex, name]) => `  \\definecolor{${name}}{HTML}{${hex.replace("#", "")}}`);
  const cjkInFig = /[\u3000-\u9FFF]/.test(JSON.stringify(nodes.map((n) => n.label || "") + containers.map((c) => c.label || "")));
  const tikzBlock = [
    `\\begin{tikzpicture}[x=1pt,y=1pt,baseline=0pt,line cap=round,line join=round]`,
    `  \\useasboundingbox (0pt,0pt) rectangle (${f1(totalWP)}pt,${f1(totalHP)}pt);`,
    ...rawBody,
    `\\end{tikzpicture}`,
  ].join("\n");

  const snippet = [
    `% feishu-board-studio paper TikZ (${f1(totalWP)}pt x ${f1(totalHP)}pt, labels ${P}pt / notes ${Pn}pt)`,
    `% Preamble: \\usepackage{tikz}, \\usepackage{amsmath}, \\usepackage{amssymb}` + (cjkInFig ? " (CJK inside -> xelatex with ctex/xeCJK)" : ""),
    `\\begingroup`,
    ...colorDefs,
    tikzBlock,
    `\\endgroup`,
    ``,
  ].join("\n");

  // 容器标题与容器内水平重叠卡片之间的最小垂直净距自检（>0 表示无重叠，单位 pt）
  const zoneHeaderClearances = [];
  for (const c of containers) {
    const title = (c.tag ? `${c.tag} ${c.label}` : c.label || "").trim();
    if (!title) continue;
    const cp = Math.max(6, P);
    const txPt = X(c.x) + 3;
    const titleRightPt = txPt + estWidth(title, cp) * 1.15;
    const titleBottomY = Y(c.y) - (P + 1.2) - (0.62 * (cp + 1.4) + 0.6);
    const children = nodes.filter((n) => {
      const inside = (n.container || "") === c.id || (n.x >= c.x && n.x + n.w <= c.x + c.w + 1 && n.y >= c.y && n.y + n.h <= c.y + c.h + 1);
      if (!inside) return false;
      return X(n.x + n.w) > txPt && X(n.x) < titleRightPt;
    });
    let minClear = zoneHeaderMinPt;
    for (const n of children) minClear = Math.min(minClear, titleBottomY - Y(n.y));
    zoneHeaderClearances.push({ containerId: c.id, minClearancePt: cleanNum(minClear), headerBandPt: cleanNum(Y(c.y) - (children.length ? Y(Math.min(...children.map((n) => n.y))) : 0)) });
  }

  return {
    zoneHeaderClearances,
    tex: snippet,
    widthPt: cleanNum(totalWP),
    heightPt: cleanNum(totalHP),
    diagramWidthPt: cleanNum(diagramWPt),
    diagramHeightPt: cleanNum(diagramHPt),
    labelPt: P, notePt: Pn, edgeLabelPt: Pe,
    minFontPt: Math.min(P, Pn, Pe),
    venue, column, requestedWidthPt: cleanNum(targetW),
    fitChecks,
    warnings,
  };
}

function drawSnowflake(draw, cx, cy, r, colorName) {
  for (const deg of [0, 60, 120]) {
    const rad = (deg * Math.PI) / 180, dx = Math.cos(rad) * r, dy = Math.sin(rad) * r;
    draw(`\\draw[draw=${colorName}, line width=0.45pt] (${f1(cx - dx)}pt,${f1(cy - dy)}pt) -- (${f1(cx + dx)}pt,${f1(cy + dy)}pt);`);
  }
}
function drawFlame(draw, cx, cy, colorName) {
  draw(`\\fill[fill=${colorName}] (${f1(cx)}pt,${f1(cy + 3.2)}pt) .. controls (${f1(cx + 3.0)}pt,${f1(cy + 0.5)}pt) and (${f1(cx + 2.4)}pt,${f1(cy - 2.6)}pt) .. (${f1(cx)}pt,${f1(cy - 2.6)}pt) .. controls (${f1(cx - 2.4)}pt,${f1(cy - 2.6)}pt) and (${f1(cx - 3.0)}pt,${f1(cy + 0.5)}pt) .. cycle;`);
}

// —— 本机 LaTeX / rungs / Ghostscript 探测（带缓存） ——
let toolCache = null;
export function findLatexTools() {
  if (toolCache) return toolCache;
  const extraBins = [
    process.env.TINYTEX_BIN || "",
    process.env.TEXLIVE_BIN || "",
    "/usr/bin", "/usr/local/bin", "/opt/homebrew/bin",
    path.join(os.homedir(), "AppData", "Roaming", "TinyTeX", "bin", "windows"),
    path.join(os.homedir(), "TinyTeX", "bin", "windows"),
    path.join(os.homedir(), "Library", "TinyTeX", "bin", "universal-darwin"),
  ].filter(Boolean);
  const dirs = [...new Set([...(process.env.PATH || "").split(path.delimiter), ...extraBins])];
  const findBin = (name) => {
    const ext = process.platform === "win32" ? ".exe" : "";
    for (const d of dirs) {
      const p = path.join(d, name + ext);
      if (fs.existsSync(p)) {
        try { execFileSync(p, ["--version"], { stdio: "ignore", timeout: 8000 }); return p; } catch { /* next */ }
      }
    }
    try { execFileSync(name, ["--version"], { stdio: "ignore", timeout: 8000 }); return name; } catch { return null; }
  };
  const pdflatex = findBin("pdflatex");
  const xelatex = findBin("xelatex");
  const binDir = (xelatex || pdflatex) ? path.dirname(xelatex || pdflatex) : null;
  // 优先 TeX Live 官方包装器 rungs（自带 GS_LIB 路径），否则找 gswin64c/gs 并推导 Resource/Init 与 lib
  let rungs = binDir ? [path.join(binDir, "rungs.exe"), path.join(binDir, "rungs")].find((p) => fs.existsSync(p)) || null : null;
  if (!rungs) rungs = findBin("rungs");
  let gs = null, gsInitDirs = [];
  if (!rungs) {
    gs = findBin("gswin64c") || findBin("gs");
    if (gs && gs.includes(path.sep)) {
      const tlgsRoot = path.resolve(path.dirname(gs), "..");
      for (const rel of ["Resource/Init", "lib", "Resource/Font", "Resource/Encoding"]) {
        const d = path.resolve(tlgsRoot, rel);
        if (fs.existsSync(d)) gsInitDirs.push(d);
      }
    }
  }
  toolCache = { pdflatex, xelatex, rungs, gs, gsInitDirs, binDir };
  return toolCache;
}

export function renderPdfPreviewPng(pdfPath, pngPath, dpi = 180) {
  const tools = findLatexTools();
  const env = { ...process.env, PATH: `${tools.binDir || ""}${path.delimiter}${process.env.PATH || ""}` };
  const resArg = `-r${Number(dpi) || 180}`;
  try {
    if (tools.rungs) {
      execFileSync(tools.rungs, ["-q", "-dSAFER", "-dBATCH", "-dNOPAUSE", "-sDEVICE=png16m", resArg, "-dTextAlphaBits=4", "-dGraphicsAlphaBits=4", `-sOutputFile=${pngPath}`, pdfPath], { stdio: "ignore", timeout: 45000, env });
    } else if (tools.gs) {
      const gsArgs = [...(tools.gsInitDirs.length ? [`-I${tools.gsInitDirs.join(";")}`] : []), "-dSAFER", "-dBATCH", "-dNOPAUSE", "-sDEVICE=png16m", resArg, "-dTextAlphaBits=4", "-dGraphicsAlphaBits=4", `-sOutputFile=${pngPath}`, pdfPath];
      const e2 = { ...env };
      if (tools.gsInitDirs.length) e2.GS_LIB = tools.gsInitDirs.join(path.delimiter);
      execFileSync(tools.gs, gsArgs, { stdio: "ignore", timeout: 45000, env: e2 });
    } else return null;
    if (fs.existsSync(pngPath) && fs.statSync(pngPath).size > 500) return pngPath;
    return null;
  } catch { return null; }
}

// LaTeX 字体预设（仅作用于独立 PDF wrapper preamble；figure.tex 片段不带硬编码字体，\input{} 到论文时自动跟随正文模板字体）
// 学术衬线预设 academic 吸纳 harryopo-latex 的 XITS + XITS Math 配套 Times 风格字体体系：
// 西文 XITS（Times 风格衬线）+ 数学 XITS Math + 中文宋体（SimSun，自动假粗体），用 \IfFontExistsTF 做跨平台自动回退，不写死 Path 路径。
export function buildLatexFontLines(fontFamily = "academic", hasCJK = false, fontOpts = {}) {
  const bundledFontDir = path.resolve(__dirname, "..", "assets", "fonts", "paperdraw").replace(/\\/g, "/");
  const bDir = bundledFontDir.endsWith("/") ? bundledFontDir : bundledFontDir + "/";
  const lexendLines = (cjkName = "SimSun") => [
    "\\usepackage{fontspec}",
    `\\IfFileExists{${bDir}Lexend-Regular.ttf}{\\setmainfont[Path={${bDir}}, UprightFont={Lexend-Regular.ttf}, BoldFont={Lexend-Bold.ttf}, ItalicFont={Lexend-Regular.ttf}, ItalicFeatures={FakeSlant=0.16}, Ligatures=TeX]{Lexend}}{\\IfFontExistsTF{Lexend}{\\setmainfont{Lexend}[Ligatures=TeX]}{\\setmainfont{TeX Gyre Heros}[Ligatures=TeX]}}`,
    hasCJK ? `\\IfFontExistsTF{${cjkName}}{\\setCJKmainfont{${cjkName}}[AutoFakeBold=2.2]}{}` : "",
  ].filter(Boolean);
  const robotoSerifLines = (cjkName = "SimSun") => [
    "\\usepackage{fontspec}",
    `\\IfFileExists{${bDir}RobotoSerif-Regular.ttf}{\\setmainfont[Path={${bDir}}, UprightFont={RobotoSerif-Regular.ttf}, BoldFont={RobotoSerif-Bold.ttf}, ItalicFont={RobotoSerif-Italic.ttf}, BoldItalicFont={RobotoSerif-BoldItalic.ttf}, Ligatures=TeX]{Roboto Serif}}{\\IfFontExistsTF{Roboto Serif}{\\setmainfont{Roboto Serif}[Ligatures=TeX]}{\\setmainfont{TeX Gyre Termes}[Ligatures=TeX]}}`,
    hasCJK ? `\\IfFontExistsTF{${cjkName}}{\\setCJKmainfont{${cjkName}}[AutoFakeBold=2.2]}{}` : "",
  ].filter(Boolean);

  // 用户完全自定义字体：支持 fontFamily 直接传对象 { latin, cjk, math }（键别名 en/zh/western/chinese），或通过 fontOpts.fontLatin / fontCjk 指定
  const custom = (fontFamily && typeof fontFamily === "object")
    ? fontFamily
    : ((fontOpts.fontLatin || fontOpts.fontCjk) ? { latin: fontOpts.fontLatin, cjk: fontOpts.fontCjk } : null);
  if (custom) {
    const lat = String(custom.latin || custom.en || custom.western || "Times New Roman").replace(/[{}]/g, "").trim() || "Times New Roman";
    const cjkName = String(custom.cjk || custom.zh || custom.chinese || "SimSun").replace(/[{}]/g, "").trim() || "SimSun";
    const mathMode = String(custom.math || "default").toLowerCase();
    const xitsMath = mathMode === "xits" ? `\\usepackage{unicode-math}\n\\IfFontExistsTF{XITSMath-Regular.otf}{\\setmathfont{XITSMath-Regular.otf}}{}` : null;
    if (lat.toLowerCase() === "lexend") return { requiresXeTeX: true, lines: [...lexendLines(cjkName), ...(xitsMath ? xitsMath.split("\n") : [])] };
    if (lat.toLowerCase() === "roboto serif" || lat.toLowerCase() === "robotoserif") return { requiresXeTeX: true, lines: [...robotoSerifLines(cjkName), ...(xitsMath ? xitsMath.split("\n") : [])] };
    const lines = ["\\usepackage{fontspec}"];
    if (mathMode === "xits") lines.push("\\usepackage{unicode-math}", "\\IfFontExistsTF{XITSMath-Regular.otf}{\\setmathfont{XITSMath-Regular.otf}}{}");
    lines.push(
      `\\IfFontExistsTF{${lat}}{\\setmainfont{${lat}}[Ligatures=TeX]}{\\IfFontExistsTF{Times New Roman}{\\setmainfont{Times New Roman}[Ligatures=TeX]}{\\setmainfont{Latin Modern Roman}}}`,
      "\\IfFontExistsTF{Arial}{\\setsansfont{Arial}}{}",
    );
    if (hasCJK) {
      lines.push(`\\IfFontExistsTF{${cjkName}}{\\setCJKmainfont{${cjkName}}[AutoFakeBold=2.2]}{\\IfFontExistsTF{SimSun}{\\setCJKmainfont{SimSun}[AutoFakeBold=2]}{}}`);
    }
    return { requiresXeTeX: true, lines };
  }
  const kind = String(fontFamily || "academic").toLowerCase();
  if (kind === "lexend") return { requiresXeTeX: true, lines: lexendLines("SimSun") };
  if (kind === "roboto-serif" || kind === "robotoserif") return { requiresXeTeX: true, lines: robotoSerifLines("SimSun") };
  if (kind === "sans" || kind === "helvet") {
    // xelatex 下 xeCJK 会加载 fontspec，老式 helvet 宏包对 EU1 编码不生效，须用 \setsansfont；中文同步设为无衬线黑体
    // 注意：当西文 familydefault 切到 \sfdefault 时，xeCJK 查找 \CJKsfdefault（由 \setCJKsansfont 定义），缺省会回退宋体！
    return {
      requiresXeTeX: true,
      lines: [
        "\\usepackage{fontspec}",
        "\\IfFontExistsTF{Arial}{\\setsansfont{Arial}[Ligatures=TeX]}{\\IfFontExistsTF{Helvetica Neue}{\\setsansfont{Helvetica Neue}}{\\setsansfont{TeX Gyre Heros}}}",
        "\\renewcommand{\\familydefault}{\\sfdefault}",
        hasCJK ? "\\IfFontExistsTF{Microsoft YaHei}{\\setCJKsansfont{Microsoft YaHei}[AutoFakeBold=2]\\setCJKmainfont{Microsoft YaHei}[AutoFakeBold=2]}{\\IfFontExistsTF{Noto Sans CJK SC}{\\setCJKsansfont{Noto Sans CJK SC}\\setCJKmainfont{Noto Sans CJK SC}}{}}" : "",
      ].filter(Boolean),
    };
  }
  if (kind === "document" || kind === "cm") {
    return { requiresXeTeX: false, lines: [] };
  }
  if (kind === "times") {
    return {
      requiresXeTeX: true,
      lines: [
        "\\usepackage{fontspec}",
        "\\IfFontExistsTF{Times New Roman}{\\setmainfont{Times New Roman}[Ligatures=TeX]}{\\setmainfont{TeX Gyre Termes}}",
        hasCJK ? "\\IfFontExistsTF{SimSun}{\\setCJKmainfont{SimSun}[AutoFakeBold=2.5]}{\\IfFontExistsTF{Noto Serif CJK SC}{\\setCJKmainfont{Noto Serif CJK SC}}{}}" : "",
      ].filter(Boolean),
    };
  }
  // campus：国内高校论文/基金模板高频搭配「中文黑体（微软雅黑）+ 西文 Times New Roman」+ 标准 LaTeX 数学字体
  if (kind === "campus") {
    return {
      requiresXeTeX: true,
      lines: [
        "\\usepackage{fontspec}",
        "\\IfFontExistsTF{Times New Roman}{\\setmainfont{Times New Roman}[Ligatures=TeX]}{\\setmainfont{TeX Gyre Termes}}",
        hasCJK ? "\\IfFontExistsTF{Microsoft YaHei}{\\setCJKmainfont{Microsoft YaHei}[AutoFakeBold=2]}{\\IfFontExistsTF{SimHei}{\\setCJKmainfont{SimHei}}{}}" : "",
      ].filter(Boolean),
    };
  }
  // 默认 academic（论文衬线：XITS + XITSMath + 宋体；unicode-math 在 amsmath 之后加载）
  return {
    requiresXeTeX: true,
    lines: [
      "\\usepackage{fontspec}",
      "\\usepackage{unicode-math}",
      "\\IfFontExistsTF{XITS-Regular.otf}{\\setmainfont{XITS}[Extension=.otf,UprightFont=*-Regular,BoldFont=*-Bold,ItalicFont=*-Italic,BoldItalicFont=*-BoldItalic]\\IfFontExistsTF{XITSMath-Regular.otf}{\\setmathfont{XITSMath-Regular.otf}}{}}{\\IfFontExistsTF{Times New Roman}{\\setmainfont{Times New Roman}[Ligatures=TeX]}{\\setmainfont{TeX Gyre Termes}}}",
      hasCJK ? "\\IfFontExistsTF{SimSun}{\\setCJKmainfont{SimSun}[AutoFakeBold=2.5]}{\\IfFontExistsTF{Noto Serif CJK SC}{\\setCJKmainfont{Noto Serif CJK SC}}{}}" : "",
    ].filter(Boolean),
  };
}

function hintForLatexError(msg) {
  const m = String(msg || "");
  if (/Undefined control sequence/i.test(m)) return "未定义的命令：检查宏包是否已在 preamble 加载（如 \\mathbb 需 amssymb），或命令名拼写错误。";
  if (/Missing \$ inserted/i.test(m)) return "数学模式下标/符号出现在文本模式：检查 $...$ 是否配对，或文本中的下划线 _ 是否写成 \\_。";
  if (/Runaway argument/i.test(m)) return "宏参数失控：检查花括号 { } 是否成对闭合、\\node 内容是否有未转义换行。";
  if (/File .* not found|Package .* not found/i.test(m)) return "缺少 LaTeX 宏包或文件：可用 tlmgr install <包名> 安装缺失包。";
  if (/Font .* not found|Cannot find font/i.test(m)) return "指定字体未找到：检查系统/TeX 字体名，或切换到通用字体预设。";
  if (/Overfull/i.test(m)) return "行宽超出盒子：缩短该节点标签或增大对应框宽。";
  return "对照 sourceLine 与上下文检查该行 TikZ 语法（坐标括号、分号、选项方括号是否闭合）。";
}

// 解析 LaTeX -file-line-error 日志为结构化诊断列表（含行号、错误信息、出错源码行、修复提示），吸纳编译诊断闭环最佳实践
export function parseLatexCompileLog(logText, fallbackLines = []) {
  const text = String(logText || "");
  const lines = text.split(/\r?\n/);
  const out = [];
  const pushDiag = (lineNo, message, rawIdx) => {
    const key = `${lineNo}:${message}`;
    if (out.some((d) => `${d.line}:${d.message}` === key)) return;
    let sourceLine = lineNo > 0 && fallbackLines[lineNo - 1] != null ? fallbackLines[lineNo - 1].trim() : "";
    if (!sourceLine && rawIdx != null) {
      for (let k = rawIdx + 1; k < Math.min(lines.length, rawIdx + 10); k += 1) {
        const t = lines[k].trim();
        if (t && !t.startsWith("<") && !/^\d+$/.test(t)) { sourceLine = t; break; }
      }
    }
    out.push({ line: lineNo || null, message: message.trim(), sourceLine: sourceLine.slice(0, 200), hint: hintForLatexError(message) });
  };
  for (let i = 0; i < lines.length; i += 1) {
    const mFile = /(?:^|[\\/])main\.tex:(\d+):\s*(.+)$/i.exec(lines[i]);
    if (mFile) {
      pushDiag(Number(mFile[1]), mFile[2], i);
      continue;
    }
    if (/^!\s+/.test(lines[i])) {
      const msg = lines[i].replace(/^!\s+/, "");
      let ln = 0;
      for (let k = i + 1; k < Math.min(lines.length, i + 30); k += 1) {
        const ml = /^l\.(\d+)/.exec(lines[k].trim());
        if (ml) { ln = Number(ml[1]); break; }
      }
      pushDiag(ln, msg, i);
    }
  }
  return out.slice(0, 20);
}

export function parseOverfullLog(logText) {
  const out = [];
  for (const line of String(logText || "").split(/\r?\n/)) {
    const m = /Overfull \\hbox \(([\d.]+)pt\) too wide/.exec(line);
    if (!m) continue;
    const lm = /lines? (\d+)(?:--(\d+))?/.exec(line);
    const s = lm ? Number(lm[1]) : null;
    out.push({ widthPt: Number(m[1]), startLine: s, endLine: lm ? Number(lm[2] || lm[1]) : null });
  }
  return out;
}

// 包装为精确尺寸独立 PDF 编译；并用 TeX \setbox\hbox 实测每个标签行宽度验证框内不溢出
export function compileTikzToPdf(texSnippet, pdfTargetPath, opts = {}) {
  const tools = findLatexTools();
  const hasCJK = /[\u3000-\u9FFF]/.test(texSnippet);
  const fontCfg = buildLatexFontLines(opts.fontFamily || "academic", hasCJK, { fontLatin: opts.fontLatin, fontCjk: opts.fontCjk });
  // fontspec/unicode-math 只能在 XeTeX/LuaTeX 下运行：学术衬线预设优先用 xelatex（无 xelatex 时才回退 pdflatex 且不加载 fontspec）
  const wantXe = Boolean(fontCfg.requiresXeTeX || hasCJK);
  const engine = wantXe ? (tools.xelatex || tools.pdflatex) : (tools.pdflatex || tools.xelatex);
  if (!engine) return { ok: false, skipped: true, reason: "本机未检测到 pdflatex / xelatex（安装 TinyTeX / TeX Live / MiKTeX 后可自动编译出版级 PDF）", engine: null };
  const useXeEngine = path.basename(engine).toLowerCase().includes("xelatex");
  const familyLines = useXeEngine ? fontCfg.lines : "\\usepackage{helvet}\\renewcommand{\\familydefault}{\\sfdefault}";

  const fitChecks = opts.fitChecks || [];
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-tex-build-"));
  try {
    const tikzStart = texSnippet.indexOf("\\begin{tikzpicture}");
    const tikzEnd = texSnippet.lastIndexOf("\\end{tikzpicture}");
    const rawTikz = tikzStart >= 0 && tikzEnd > tikzStart ? texSnippet.slice(tikzStart, tikzEnd + "\\end{tikzpicture}".length) : texSnippet;
    // 仅在独立 PDF wrapper 中升级箭头为 arrows.meta 的锐利 Stealth（figure.tex 片段保持不依赖额外库的写法，保证 \\input{} 安全）
    const tikzBody = tikzBodyUpgradeArrows(rawTikz);
    const colorLines = texSnippet.split("\n").filter((l) => l.trim().startsWith("\\definecolor{")).join("\n");
    const bbM = rawTikz.match(/\\useasboundingbox\s*\(0pt,0pt\)\s*rectangle\s*\(([\d.]+)pt,([\d.]+)pt\)/);
    const wPt = bbM ? Number(bbM[1]) : 396, hPt = bbM ? Number(bbM[2]) : 198;

    const measureLines = fitChecks.map((fc) =>
      `\\setbox0=\\hbox{\\fontsize{${f1(fc.pt)}}{${f1(fc.pt + 1.5)}}\\selectfont ${fc.content}}\\typeout{FBS_W:${fc.idx}:\\the\\wd0}`
    );
    const wrapper = [
      "\\RequirePackage{fix-cm}",
      "\\documentclass[10pt]{article}",
      `\\usepackage[paperwidth=${f1(wPt)}pt,paperheight=${f1(hPt)}pt,margin=0pt]{geometry}`,
      "\\usepackage{tikz}",
      "\\usetikzlibrary{arrows.meta}",
      "\\usepackage{amsmath,amssymb}",
      hasCJK ? "\\usepackage{xeCJK}" : "",
      ...familyLines,
      "\\setlength{\\parindent}{0pt}",
      "\\setlength{\\topskip}{0pt}",
      "\\pagestyle{empty}",
      "\\begin{document}%",
      colorLines,
      "\\setbox0=\\hbox{\\fontsize{9}{11}\\selectfont Probe}\\typeout{FBS_MAINFONT:\\fontname\\font}",
      ...measureLines,
      "\\noindent",
      tikzBody + "%",
      "\\end{document}",
      "",
    ].filter(Boolean).join("\n");
    fs.writeFileSync(path.join(workDir, "main.tex"), wrapper, "utf8");
    const wrapperLines = wrapper.split("\n");
    const args = ["-interaction=nonstopmode", "-halt-on-error", "-file-line-error", "main.tex"];
    const env = { ...process.env, PATH: `${tools.binDir}${path.delimiter}${process.env.PATH || ""}` };
    let logOut = "";
    try {
      logOut = execFileSync(engine, args, { cwd: workDir, env, encoding: "utf8", timeout: opts.timeoutMs || 90000, stdio: ["ignore", "pipe", "pipe"] });
    } catch (e) {
      const logFile = path.join(workDir, "main.log");
      const logText = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8") : String(e.stdout || "");
      const diagnostics = parseLatexCompileLog(logText, wrapperLines);
      const first = diagnostics[0];
      const summary = first ? `第 ${first.line || "?"} 行 [${first.message}] ${first.hint}` : logText.slice(-360);
      return { ok: false, skipped: false, engine: path.basename(engine), fontFamily: opts.fontFamily || "academic", diagnostics, reason: `LaTeX 编译失败：${summary}` };
    }
    const logFile = path.join(workDir, "main.log");
    const logText = fs.existsSync(logFile) ? fs.readFileSync(logFile, "utf8") : String(logOut || "");
    const overfullDetails = parseOverfullLog(logText);
    const overfulls = [...logText.matchAll(/Overfull \\hbox \(([\d.]+)pt\) too wide/g)].map((m) => Number(m[1]));
    const mfMatch = logText.match(/FBS_MAINFONT:([^\r\n]+)/);
    const resolvedMainFont = mfMatch ? mfMatch[1].trim() : null;
    const pageM = logText.match(/Output written on [^\s]+ \((\d+) pages?/);
    const measured = new Map();
    for (const m of logText.matchAll(/FBS_W:(\d+):([\d.]+)pt/g)) measured.set(Number(m[1]), Number(m[2]));
    const fitViolations = [];
    for (const fc of fitChecks) {
      const w = measured.get(fc.idx);
      if (w != null && w > fc.maxWidthPt + 0.5) {
        fitViolations.push({ nodeId: fc.nodeId, part: fc.part, actualPt: cleanNum(w), maxPt: cleanNum(fc.maxWidthPt), currentBoxWidthPt: fc.currentBoxWidthPt });
      }
    }
    const pdfProduced = path.join(workDir, "main.pdf");
    if (!fs.existsSync(pdfProduced) || fs.statSync(pdfProduced).size < 200) {
      return { ok: false, skipped: false, engine: path.basename(engine), reason: "LaTeX 未产出有效 PDF" };
    }
    fs.mkdirSync(path.dirname(pdfTargetPath), { recursive: true });
    fs.copyFileSync(pdfProduced, pdfTargetPath);

    let previewPngPath = null;
    if (opts.previewPng) previewPngPath = renderPdfPreviewPng(pdfProduced, pdfTargetPath.replace(/\.pdf$/i, "-preview.png"));

    return {
      ok: true, skipped: false, engine: path.basename(engine), fontFamily: opts.fontFamily || "academic", resolvedMainFont, overfullDetails, pdfPath: pdfTargetPath, previewPngPath,
      widthPt: cleanNum(wPt), heightPt: cleanNum(hPt), pages: pageM ? Number(pageM[1]) : 1,
      overfullCount: overfulls.length, maxOverfullPt: overfulls.length ? Math.max(...overfulls) : 0,
      fitCheckedCount: measured.size, fitViolations,
    };
  } finally {
    try { fs.rmSync(workDir, { recursive: true, force: true }); } catch { /* 忽略临时目录清理失败 */ }
  }
}

// CLI
if (process.argv[1] && process.argv[1].endsWith("export-tikz.mjs")) {
  const args = process.argv.slice(2);
  const input = firstJsonPositional(args);
  if (!input || args.includes("--help")) {
    console.log("Usage: node export-tikz.mjs <layout.json> [--out figure.tex] [--venue neurips|cvpr|...] [--column double|single] [--compile]");
    process.exit(input ? 0 : 2);
  }
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const layout = JSON.parse(fs.readFileSync(path.resolve(input), "utf8"));
  const outPath = path.resolve(opt("--out", path.join(path.dirname(path.resolve(input)), "figure.tex")));
  const res = exportTikZ(layout, { venue: opt("--venue", "neurips"), column: opt("--column", "double"), fontSizePt: Number(opt("--font-pt", 7.5)) });
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, res.tex, "utf8");
  let comp = null;
  if (args.includes("--compile")) comp = compileTikzToPdf(res.tex, outPath.replace(/\.tex$/i, ".pdf"), { previewPng: true, fitChecks: res.fitChecks });
  console.log(JSON.stringify({ ok: true, texPath: outPath, widthPt: res.widthPt, heightPt: res.heightPt, labelPt: res.labelPt, minFontPt: res.minFontPt, warnings: res.warnings, compile: comp }, null, 2));
}
