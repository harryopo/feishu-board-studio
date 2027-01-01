// paper-critic.mjs — 学术论文插图确定性 Critic（吸收 PaperBanana/PaperVizAgent 两级决策 + FigGenie 16,105 张顶会语料阈值）
// 理论来源：
//  - PaperBananaBench 四维评价：Faithfulness / Readability 为 Tier 1 硬门槛（触红线即淘汰）；Conciseness / Aesthetics 为 Tier 2 排名依据。
//    PaperBanana 消融实验：Critic 3 轮迭代整体胜率 51.8→60.2，Stylist 规范贡献显著；本模块将其几何可计算部分做成 0 幻觉、可复现的本地评分。
//  - FigGenie（MIT）3,274 张 AI 顶会 Figure 1 统计阈值：会场 pt 宽度（NeurIPS/ICLR 396、ICML 486、CVPR 495、ACL 454、AAAI 504；
//    双栏单栏宽 CVPR 237 等）、高度中位 198pt（p95 317pt）、宽高比中位 2.24（p25 1.8 / p75 2.7）、node_budget、ai.bare（裸骨架）、
//    41% 好图被批“色彩/线型编码未在图中解释”、好图 60% 含虚线、anatomy 78% 含公式但不得堆砌正文长句。
// 约束：本评分器只读 layout 几何事实，不调用任何外部 API，毫秒级完成，评分单调可测。
import { polyCrossCount, estWidth } from "./geometry.mjs";
import { richWidth } from "./math-tex.mjs";

// mm -> pt 换算：1mm = 72/25.4 pt（Nature 期刊版心：单栏 89mm / 双栏 183mm / 常用 136mm）
export function mmToPt(mm) { return Number((Number(mm) * 72 / 25.4).toFixed(1)); }

export const NATURE_VENUE_MM = Object.freeze({ "nature-single": 89, "nature-double": 183, "nature-136": 136 });

export const VENUE_WIDTHS = {
  neurips: { textWidth: 396, columnWidth: null, template: "single-column" },
  iclr: { textWidth: 396, columnWidth: null, template: "single-column" },
  icml: { textWidth: 486, columnWidth: 234, template: "two-column" },
  cvpr: { textWidth: 495, columnWidth: 237, template: "two-column" },
  acl: { textWidth: 454, columnWidth: 219, template: "two-column" },
  aaai: { textWidth: 504, columnWidth: 239, template: "two-column" },
  // Word A4 正文版心宽度（页边距不同）：普通默认左右 3.18cm 版心 14.64cm≈415pt；2.5cm 边距版心 16cm≈454pt；窄页边距 1.27cm 版心 18.46cm≈523pt
  "word-a4": { textWidth: 415, columnWidth: null, template: "word" },
  "word-a4-25": { textWidth: 454, columnWidth: null, template: "word" },
  "word-a4-narrow": { textWidth: 523, columnWidth: null, template: "word" },
  // Nature 期刊 mm 版心（schematic-figure 路线：89/183/136mm，7pt 级小字目标，细描边淡彩分区带）
  "nature-single": { textWidth: mmToPt(89), columnWidth: null, template: "nature" },
  "nature-double": { textWidth: mmToPt(183), columnWidth: null, template: "nature" },
  "nature-136": { textWidth: mmToPt(136), columnWidth: null, template: "nature" },
};

// 各版心印刷标注字号达标线：顶会/Word 沿用 8.2pt；Nature mm 版心按期刊惯例放宽到 7.0pt（7pt 小字是该范式的设计目标而非缺陷）
const MIN_LABEL_PT = { "nature-single": 7.0, "nature-double": 7.0, "nature-136": 7.0 };
export function minLabelPtForVenue(venue) { return MIN_LABEL_PT[String(venue || "").toLowerCase()] || 8.2; }

// FigGenie style-thresholds.json `lint.node_budget`（q3 = p75 文本框预算，p90 = p95）
const NODE_BUDGET = {
  "stage-pipeline": { q3: 28, p90: 58 },
  "model-anatomy": { q3: 31, p90: 56 },
  "side-by-side-contrast": { q3: 26, p90: 59 },
  "worked-walkthrough": { q3: 24, p90: 68 },
  "concept-schematic": { q3: 13, p90: 31 },
  "scope-overview": { q3: 34, p90: 85 },
  "actor-interaction": { q3: 29, p90: 42 },
  "contribution-mosaic": { q3: 32, p90: 70 },
};

// 典型宽高比期望带（带内满分，超出按偏离程度扣分；纵向技术路线图等用户未指定时豁免宽幅惩罚）
function aspectBand(layout, paperKind, targetRatio, venue = "") {
  if (targetRatio && targetRatio > 0.2) return { ideal: targetRatio, lo: targetRatio * 0.78, hi: targetRatio * 1.22, explicit: true };
  // Word 单栏正文插图：参照高校论文规范常用 13.5x9cm（1.5:1）等尺寸，黄金宽高比 1.35~2.2
  if (String(venue).startsWith("word")) return { ideal: 1.75, lo: 1.35, hi: 2.2 };
  if (layout.engine === "serpentine-wrap") return { ideal: 1.85, lo: 1.3, hi: 2.8 };
  if (paperKind === "stage-pipeline") return { ideal: 2.3, lo: 1.55, hi: 3.2 };
  if (paperKind === "model-anatomy") {
    if (layout.engine === "seq2seq-cols") return { ideal: 1.5, lo: 0.95, hi: 2.8 };
    if (layout.direction === "DOWN") return { ideal: 1.5, lo: 0.6, hi: 2.9 };
    return { ideal: 2.1, lo: 1.25, hi: 3.1 };
  }
  if (layout.engine === "unet-sym") return { ideal: 1.2, lo: 0.8, hi: 2.1 };
  if (paperKind === "side-by-side-contrast" || layout.engine === "contrast-lanes") {
    const nLanes = layout.containers.filter((c) => c.laneIndex !== undefined || c.panel).length || 2;
    const ideal = nLanes <= 2 ? 2.4 : Math.max(2.4, nLanes * 1.15);
    return { ideal, lo: ideal * 0.68, hi: ideal * 1.32 };
  }
  if (paperKind === "concept-schematic") return { ideal: 2.0, lo: 1.0, hi: 3.2 };
  if (paperKind === "scope-overview" || paperKind === "contribution-mosaic" || layout.engine === "paper-grid") return { ideal: 1.8, lo: 1.05, hi: 2.8 };
  if (layout.direction === "DOWN") return { ideal: 1.0, lo: 0.4, hi: 2.4 };
  return { ideal: 2.2, lo: 1.35, hi: 3.2 };
}

export function visualBounds(layout) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const incX = (v) => { if (Number.isFinite(v)) minX = Math.min(minX, v); };
  const incXMax = (v) => { if (Number.isFinite(v)) maxX = Math.max(maxX, v); };
  const incY = (v) => { if (Number.isFinite(v)) minY = Math.min(minY, v); };
  const incYMax = (v) => { if (Number.isFinite(v)) maxY = Math.max(maxY, v); };
  for (const n of layout.nodes) {
    incX(n.x); incY(n.y - (n.kind === "tensor" ? 7 : 0));
    incXMax(n.x + n.w + (n.kind === "tensor" ? 7 : 0));
    incYMax(n.y + n.h + (n.stackLabel ? 14 : 0));
  }
  for (const c of layout.containers || []) { incX(c.x); incY(c.y); incXMax(c.x + c.w); incYMax(c.y + c.h); }
  for (const e of layout.edges || []) {
    for (const [x, y] of e.points || []) { incX(x); incY(y); incXMax(x); incYMax(y); }
    if (e.labelBox) { incX(e.labelBox.x); incY(e.labelBox.y); incXMax(e.labelBox.x + e.labelBox.w); incYMax(e.labelBox.y + e.labelBox.h); }
  }
  for (const ft of layout.freeTexts || []) {
    const w = richWidth(ft.text || "", ft.size || 16, ft.bold !== false);
    const left = ft.align === "center" ? ft.x - w / 2 : ft.x;
    incX(left); incXMax(left + w); incY(ft.y - (ft.size || 16)); incYMax(ft.y + 6);
  }
  // 图例位于全图内容上方，计入整体视觉边界（准确评估含图例的宽高比与印刷高度）
  if (layout.legend && layout.legend.length) {
    const ly = Math.max(layout.title ? 88 : 68, Math.round(minY - 44));
    incY(ly - 18); incYMax(ly + 4);
    incX(56);
  }
  if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: layout.width || 1000, maxY: layout.height || 500, w: layout.width || 1000, h: layout.height || 500 };
  return { minX, minY, maxX, maxY, w: Math.max(1, maxX - minX), h: Math.max(1, maxY - minY) };
}

// 估计一句文案的词数当量（英文按空格分词，中文约 2 字=1 词）；剔除 $...$ 数学段单独按 token 计 1
function wordEquivalent(label) {
  const s = String(label || "").replace(/\$[^$]+\$/g, " math ");
  const latinWords = (s.replace(/[一-龥]/g, " ").match(/[A-Za-z0-9_]+/g) || []).length;
  const cjkChars = (s.match(/[一-龥]/g) || []).length;
  return latinWords + Math.ceil(cjkChars / 2);
}

// —— 元素级证据溯源审计（吸收 Agent2Figure FigureSpec 的 explicit / derived / missing 三档）——
// 论文方法图最常见的错误不是几何，而是“模块瞎编、连线反了”。本审计只读 IR 与 layout 的 id 映射，
// 不渲染也不调用外部 VLM；strict 策略下任何未给出处（missing / 未标注）的元素构成 Tier 1 硬否决。
export function evidenceAudit(layout, ir = {}, options = {}) {
  const policy = options.evidencePolicy || ir.evidencePolicy || null;
  const irNodes = new Map((ir.nodes || []).map((n) => [String(n.id), n]));
  const irEdges = new Map((ir.edges || []).map((e) => [String(e.id), e]));
  const items = [];
  const counts = { explicit: 0, derived: 0, missing: 0, unannotated: 0 };
  const sources = new Set();
  const add = (kind, id, meta, fallbackLabel) => {
    // 证据只认当前 IR 声明（不回退读 layout 可能残留的上一版元数据）：未声明即 unannotated
    const ev = meta && meta.evidence ? String(meta.evidence) : null;
    const source = meta && meta.source ? String(meta.source) : null;
    const bucket = ev === "explicit" || ev === "derived" || ev === "missing" ? ev : "unannotated";
    counts[bucket] += 1;
    if (source) sources.add(source);
    items.push({ kind, id, label: (meta && meta.label) || fallbackLabel || "", evidence: ev || "unannotated", source });
  };
  for (const n of layout.nodes || []) add("node", String(n.id), irNodes.get(String(n.id)), n.label);
  for (const e of (layout.edges || []).filter((e) => !e.isBranch)) add("edge", String(e.id), irEdges.get(String(e.id)), e.label);
  const total = items.length;
  const grounded = counts.explicit + counts.derived;
  const missingish = counts.missing + counts.unannotated;
  const strictViolations = items.filter((it) => it.evidence === "missing" || it.evidence === "unannotated");
  return {
    policy: policy || "report",
    total,
    explicit: counts.explicit,
    derived: counts.derived,
    missing: counts.missing,
    unannotated: counts.unannotated,
    coverage: total ? Number((grounded / total).toFixed(3)) : 1,
    uniqueSources: [...sources].sort(),
    strictViolations: strictViolations.map((it) => ({ kind: it.kind, id: it.id, evidence: it.evidence })),
    items,
  };
}

// —— SciFig-Eval 确定性感知启发式审计（layout 级可计算子集）——
// 参考 SciFig（2026）SciFig-Eval 的确定性启发式：画布利用率、留白均衡、数据墨水比、对齐一致性、无重叠、
// 色相克制、字号一致性；WCAG 对比度由 verify-geometry 的渲染级门禁负责，此处不重复也不伪造测量值。
function clamp(v, lo = 0, hi = 10) { return Math.max(lo, Math.min(hi, v)); }
function hexHue(hex) {
  const m = /^#?([0-9a-f]{6})$/i.exec(String(hex || ""));
  if (!m) return null;
  const v = parseInt(m[1], 16);
  const r = ((v >> 16) & 255) / 255, g = ((v >> 8) & 255) / 255, b = (v & 255) / 255;
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
  if (d < 0.04) return null;
  let h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return ((h * 60) + 360) % 360;
}
export function perceptualAudit(layout, options = {}) {
  const b = visualBounds(layout);
  const nodes = layout.nodes || [];
  const edges = (layout.edges || []).filter((e) => !e.isBranch);
  const nodeArea = nodes.reduce((s, n) => s + n.w * n.h, 0);
  const canvas = Math.max(1, b.w * b.h);
  let wireLen = 0;
  for (const e of edges) {
    for (let i = 1; i < (e.points || []).length; i += 1) wireLen += Math.hypot(e.points[i][0] - e.points[i - 1][0], e.points[i][1] - e.points[i - 1][1]);
  }
  const fillRatio = nodeArea / canvas;
  const inkRatio = (nodeArea + wireLen * 2) / canvas;

  // 4×3 网格留白均衡：各格被节点覆盖面积占比的标准差
  const cols = 4, rows = 3, cells = new Array(cols * rows).fill(0);
  for (const n of nodes) {
    const x0 = Math.max(0, Math.min(cols - 1, Math.floor(((n.x - b.minX) / b.w) * cols)));
    const x1 = Math.max(0, Math.min(cols - 1, Math.floor(((n.x + n.w - b.minX) / b.w) * cols)));
    const y0 = Math.max(0, Math.min(rows - 1, Math.floor(((n.y - b.minY) / b.h) * rows)));
    const y1 = Math.max(0, Math.min(rows - 1, Math.floor(((n.y + n.h - b.minY) / b.h) * rows)));
    const cellArea = (b.w / cols) * (b.h / rows);
    const cw = b.w / cols, ch = b.h / rows;
    for (let gy = y0; gy <= y1; gy += 1) {
      for (let gx = x0; gx <= x1; gx += 1) {
        const ix0 = Math.max(n.x, b.minX + gx * cw), ix1 = Math.min(n.x + n.w, b.minX + (gx + 1) * cw);
        const iy0 = Math.max(n.y, b.minY + gy * ch), iy1 = Math.min(n.y + n.h, b.minY + (gy + 1) * ch);
        cells[gy * cols + gx] += Math.max(0, ix1 - ix0) * Math.max(0, iy1 - iy0) / Math.max(1, cellArea);
      }
    }
  }
  const meanCell = cells.reduce((s, v) => s + v, 0) / cells.length;
  const stdCell = Math.sqrt(cells.reduce((s, v) => s + (v - meanCell) ** 2, 0) / cells.length);

  // 对齐率
  let aligned = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    const a = nodes[i];
    for (let j = 0; j < nodes.length; j += 1) {
      if (i === j) continue;
      const c = nodes[j];
      if (Math.abs((a.y + a.h / 2) - (c.y + c.h / 2)) <= 3 || Math.abs((a.x + a.w / 2) - (c.x + c.w / 2)) <= 3) { aligned += 1; break; }
    }
  }
  const alignedRatio = nodes.length ? aligned / nodes.length : 1;
  const overlaps = ((layout.metrics && layout.metrics.nodeOverlaps) || 0) + ((layout.metrics && layout.metrics.crossNodeHits) || 0);

  // 色相和谐：有显式颜色时用 Matsuda 近似（主色相数 ≤3 且避开互斥补色对）；否则按 colorRole 种类克制度评分
  let colorHarmony;
  if (Array.isArray(options.colors) && options.colors.length) {
    const hues = options.colors.map(hexHue).filter((h) => h != null);
    const distinct = new Set(hues.map((h) => Math.round(h / 30))).size;
    let complementaryPenalty = 0;
    for (let i = 0; i < hues.length; i += 1) for (let j = i + 1; j < hues.length; j += 1) {
      const d = Math.abs(hues[i] - hues[j]) % 360;
      if (d > 155 && d < 205) complementaryPenalty += 1;
    }
    colorHarmony = Number(clamp(10 - Math.max(0, distinct - 3) * 2 - Math.min(4, complementaryPenalty)).toFixed(1));
  } else {
    const roleCount = new Set(nodes.map((n) => n.colorRole).filter(Boolean)).size;
    colorHarmony = Number(clamp(10 - Math.max(0, roleCount - 3) * 1.5).toFixed(1));
  }

  // 字号一致性：仅当调用方提供实测字号数组时才计算（不臆造测量值）
  let typographyConsistency = null;
  if (Array.isArray(options.fontSizes) && options.fontSizes.length > 1) {
    const m = options.fontSizes.reduce((s, v) => s + v, 0) / options.fontSizes.length;
    const sd = Math.sqrt(options.fontSizes.reduce((s, v) => s + (v - m) ** 2, 0) / options.fontSizes.length);
    typographyConsistency = Number(clamp(10 * (1 - Math.min(1, sd / Math.max(1, m) / 0.35))).toFixed(1));
  }

  const scores = {
    canvasUtilization: Number(clamp(10 * Math.min(1, fillRatio / 0.22) - Math.max(0, fillRatio - 0.55) * 12).toFixed(1)),
    whitespaceBalance: Number(clamp(10 * (1 - Math.min(1, stdCell / 0.35))).toFixed(1)),
    inkEconomy: Number(clamp(10 - Math.max(0, 0.06 - inkRatio) * 55 - Math.max(0, inkRatio - 0.5) * 18).toFixed(1)),
    alignmentUniformity: Number(clamp(alignedRatio * 10).toFixed(1)),
    overlapFree: overlaps === 0 ? 10 : Number(clamp(10 - overlaps * 5).toFixed(1)),
    colorHarmony,
    typographyConsistency,
    wcagContrast: null,
  };
  const measured = Object.values(scores).filter((v) => v != null);
  return {
    protocol: "SciFig-Eval deterministic heuristics (layout-level subset)",
    scores,
    overall: Number((measured.reduce((s, v) => s + v, 0) / Math.max(1, measured.length)).toFixed(1)),
    raw: { fillRatio: Number(fillRatio.toFixed(3)), inkRatio: Number(inkRatio.toFixed(3)), whitespaceStd: Number(stdCell.toFixed(3)), alignedRatio: Number(alignedRatio.toFixed(3)), overlaps },
    delegated: { wcagContrast: "verify-geometry.mjs 渲染级 WCAG 门禁", typographyConsistency: options.fontSizes ? null : "未提供实测字号数组时不臆造" },
  };
}

export function critiquePaperLayout(layout, options = {}) {
  const ir = options.ir || {};
  const paperKind = ir.paperKind || options.paperKind || null;
  const rawVenue = (options.venue || ir.venue || "neurips").toLowerCase();
  const venue = rawVenue === "word" ? "word-a4" : rawVenue;
  const vInfo = VENUE_WIDTHS[venue] || VENUE_WIDTHS.neurips;
  const column = options.column || ir.column || "double";
  const targetWidthPt = Number(options.widthPt || ir.widthPt) || (column === "single" ? (vInfo.columnWidth || 237) : vInfo.textWidth);
  const nodes = layout.nodes || [];
  const edges = (layout.edges || []).filter((e) => !e.isBranch);
  const allEdgesForCross = (layout.edges || []).filter((e) => !e.isBranch);
  const containers = layout.containers || [];

  // —— 基础几何指标 ——
  const polys = allEdgesForCross.map((e) => ({ id: e.id, from: e.from, to: e.to, pts: e.points || [] }));
  const crossRes = polyCrossCount(polys);
  const crossings = typeof crossRes === "object" ? crossRes.count : Number(crossRes || 0);
  let totalBends = 0, maxBends = 0, totalLen = 0, excessLen = 0;
  for (const e of edges) {
    const pts = e.points || [];
    if (pts.length < 2) continue;
    const bends = Math.max(0, pts.length - 2);
    totalBends += bends;
    maxBends = Math.max(maxBends, bends);
    let len = 0;
    for (let i = 0; i < pts.length - 1; i += 1) len += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    const manhattan = Math.abs(pts[pts.length - 1][0] - pts[0][0]) + Math.abs(pts[pts.length - 1][1] - pts[0][1]);
    totalLen += len;
    excessLen += Math.max(0, len - manhattan);
  }
  const nConn = Math.max(1, edges.length);
  const avgBends = totalBends / nConn;
  const excessPerEdge = excessLen / nConn;

  const b = visualBounds(layout);
  const aspect = b.w / Math.max(1, b.h);
  const scalePt = targetWidthPt / b.w;
  const printH = b.h * scalePt;

  // 对齐率：与其它至少一个节点共享行中心 y 或列中心 x（±3px）的节点比例
  let alignedCount = 0;
  for (let i = 0; i < nodes.length; i += 1) {
    const a = nodes[i];
    let ok = false;
    for (let j = 0; j < nodes.length; j += 1) {
      if (i === j) continue;
      const c = nodes[j];
      if (Math.abs((a.y + a.h / 2) - (c.y + c.h / 2)) <= 3 || Math.abs((a.x + a.w / 2) - (c.x + c.w / 2)) <= 3) { ok = true; break; }
    }
    if (ok) alignedCount += 1;
  }
  const alignedRatio = nodes.length ? alignedCount / nodes.length : 1;

  // 质心偏移（版面左右/上下轻重失衡）与面积填充率
  const meanCx = nodes.reduce((s, n) => s + n.x + n.w / 2, 0) / Math.max(1, nodes.length);
  const meanCy = nodes.reduce((s, n) => s + n.y + n.h / 2, 0) / Math.max(1, nodes.length);
  const midX = (b.minX + b.maxX) / 2, midY = (b.minY + b.maxY) / 2;
  const imbalance = Math.hypot((meanCx - midX) / b.w, (meanCy - midY) / b.h);
  const nodeArea = nodes.reduce((s, n) => s + n.w * n.h, 0);
  const fillRatio = nodeArea / Math.max(1, b.w * b.h);

  // 文本密度与长句检查（Conciseness 红线：方框塞 >15 词整句是 PaperBanana 明确否决项）
  const overloaded = [];
  let labelChars = 0;
  for (const n of nodes) {
    if (n.kind === "tokens" || n.kind === "op") continue;
    const text = `${n.label || ""} ${n.note || ""}`;
    const w = wordEquivalent(text);
    labelChars += n.label && !n.label.startsWith("$") ? estWidth(n.label.replace(/\$[^$]+\$/g, "m"), 16) : 0;
    if (w > 12) overloaded.push({ id: n.id, words: w });
  }
  const avgLabelW = nodes.length ? labelChars / Math.max(1, nodes.filter((n) => n.kind !== "tokens" && n.kind !== "op").length) : 0;

  const focusCount = nodes.filter((n) => n.focus || n._effectiveFocus).length;
  const stateNodes = nodes.filter((n) => n.state);
  const hasFrozen = nodes.some((n) => n.state === "frozen"), hasTrainable = nodes.some((n) => n.state === "trainable");
  const hasDashedArrow = (layout.edges || []).some((e) => e.style === "aux" || e.style === "grad" || e.isBranch === true);
  const hasAux = (layout.edges || []).some((e) => e.style === "aux");
  const hasGrad = (layout.edges || []).some((e) => e.style === "grad");
  const hasLink = (layout.edges || []).some((e) => e.style === "link");
  const legend = Array.isArray(layout.legend) ? layout.legend : [];
  const hasLegend = legend.length > 0;
  const legendHasLine = legend.some((l) => l.dashed !== undefined || l.lineStyle || l.swatch === "line" || l.line || ["aux", "grad", "main"].includes(l.role));
  const legendHasState = legend.some((l) => l.icon === "snowflake" || l.icon === "fire" || /freez|frozen|trainable|冻结|训练/i.test(l.label || ""));
  const legendHasGrad = legend.some((l) => /grad|loss|梯度|损失|监督/i.test(l.label || "") || l.color === "#B45309");
  const hasMathFormula = nodes.some((n) => n.math || (n.label && n.label.includes("$")) || (n.note && n.note.includes("$"))) || edges.some((e) => e.label && e.label.includes("$"));
  const evAudit = evidenceAudit(layout, ir, options);

  const metrics = {
    nodes: nodes.length,
    connectors: edges.length,
    edgesInIR: Array.isArray(ir.edges) ? ir.edges.length : edges.length,
    textRunsEstimate: nodes.reduce((s, n) => s + (n.label ? 1 : 0) + (n.note || n.math ? 1 : 0), 0) + edges.filter((e) => e.label).length + containers.length + legend.length + (layout.freeTexts || []).length,
    totalBends, avgBends: Number(avgBends.toFixed(2)), maxBends,
    crossings,
    totalWireLength: Math.round(totalLen),
    excessLengthPerEdge: Math.round(excessPerEdge),
    aspectRatio: Number(aspect.toFixed(2)),
    printWidthPt: Math.round(targetWidthPt),
    printHeightPt: Math.round(printH),
    alignedRatio: Number(alignedRatio.toFixed(3)),
    imbalance: Number(imbalance.toFixed(3)),
    fillRatio: Number(fillRatio.toFixed(3)),
    focusCount, hasLegend, hasDashedArrow, hasMathFormula,
    evidenceCoverage: evAudit.coverage,
    evidenceExplicit: evAudit.explicit,
    evidenceDerived: evAudit.derived,
    evidenceMissing: evAudit.missing + evAudit.unannotated,
  };

  const suggestions = [];
  const strengths = [];

  // ==================== TIER 1：忠实度 + 可读性硬门槛 ====================
  const tier1Vetoes = [];
  if (crossings >= 4) tier1Vetoes.push({ check: "readability-spaghetti", message: `连线交叉达 ${crossings} 处（≥4），读者难以追踪数据流（PaperBanana 可读性红线“意面线”）——改用主干总线/脊柱布局或拆分面板` });
  if (avgLabelW > 250) {
    // 不直接一票否决（门禁已查实际溢出），仅超长平均标签记软提示；真正硬否决由下方节点长句红线负责
  }
  const severeSentenceNodes = overloaded.filter((o) => o.words > 15);
  // 布局内部自相矛盾硬指标（来自 layout.metrics）：节点重叠、线穿非端点节点
  if (layout.metrics) {
    if ((layout.metrics.nodeOverlaps || 0) > 0) tier1Vetoes.push({ check: "layout-node-overlap", message: `布局存在 ${layout.metrics.nodeOverlaps} 处节点重叠` });
    if ((layout.metrics.crossNodeHits || 0) > 0) tier1Vetoes.push({ check: "layout-line-crosses-node", message: `存在 ${layout.metrics.crossNodeHits} 处连线穿过非端点模块` });
  }
  if (evAudit.policy === "strict" && evAudit.strictViolations.length) {
    const sample = evAudit.strictViolations.slice(0, 5).map((v) => `${v.kind}:${v.id}`).join(", ");
    tier1Vetoes.push({
      check: "evidence-missing",
      message: `evidencePolicy:"strict" 要求每个节点与连线都有原文出处，当前有 ${evAudit.strictViolations.length} 个元素为 missing/未标注（如 ${sample}）——补齐 evidence:"explicit"|"derived" 与 source:"§x.x / Eq.(n)"（Agent2Figure 防幻觉契约）`,
    });
  }
  const tier1Passed = tier1Vetoes.length === 0;

  if (evAudit.policy !== "strict" && evAudit.missing + evAudit.unannotated > 0) {
    suggestions.push(`证据溯源覆盖 ${Math.round(evAudit.coverage * 100)}%（explicit ${evAudit.explicit} / derived ${evAudit.derived} / 未溯源 ${evAudit.missing + evAudit.unannotated}）：为关键模块与边补 evidence 与 source，投稿前可切 evidencePolicy:"strict" 强制全量溯源`);
  }

  // ==================== TIER 2：简洁性 (35) + 美观度 (65) ====================
  // A. 简洁性（35）
  let concWord = 14, concBrief = 9, concBudget = 12;
  concWord -= Math.min(14, overloaded.length * 4 + severeSentenceNodes.length * 4);
  if (severeSentenceNodes.length) suggestions.push(`模块 ${severeSentenceNodes.map((o) => o.id).join(", ")} 超过 15 词长句红线（PaperBanana 简洁性否决项）：提炼成 2~5 词短语，正文解释移入图注`);
  if (overloaded.length) suggestions.push(`精简 ${overloaded.length} 个文字偏多的模块（如 ${overloaded.slice(0, 3).map((o) => o.id).join(", ")}）：模块名用短语（≤6 词或 ≤10 汉字），长解释放图注 caption，不在框内写句子`);
  if (avgLabelW > 170) { concBrief -= 5; suggestions.push("模块标题普遍偏长（平均像素宽 >170）：改用学术短名（如 Multi-Head Attention → MHA 首次图例注明、Projector / Fusion）"); }
  else if (avgLabelW > 135) { concBrief -= 2; }
  concBrief = Math.max(0, concBrief);

  const budget = paperKind && NODE_BUDGET[paperKind] ? NODE_BUDGET[paperKind] : { q3: 28, p90: 56 };
  if (nodes.length > budget.p90) {
    concBudget -= 6;
    suggestions.push(`模块数 ${nodes.length} 超过该图种好图 p90 预算（${budget.p90}，FigGenie）：用 repeat/×N 概括重复块或拆为“总览 + 局部放大 inset”两张面板`);
  } else if (nodes.length > budget.q3) concBudget -= 2;
  // 裸骨架检查（FigGenie ai.bare：全宽图文本项过少在差图占 32%、好图仅 9%——但技术路线图/极简概念图豁免）
  const isRoadmapOrConcept = paperKind === "concept-schematic" || (layout.direction === "DOWN" && layout.engine === "spine-bus");
  if (!isRoadmapOrConcept && nodes.length <= 5 && metrics.textRunsEstimate <= 16) {
    concBudget -= 4;
    suggestions.push("画面内容偏‘裸骨架’（FigGenie：文本项 ≤20 在差图占 32%、好图仅 9%）：补充真实输入/输出名称、关键张量维度 dims、核心模块数学表达 math 或中间产物边标签，而非只靠三五个大框");
  }
  const conciseness = Math.max(0, Math.min(35, concWord + concBrief + Math.max(0, concBudget)));

  // B. 美观度（65）：走线 24 + 比例与印刷尺寸 16 + 对齐平衡 12 + 编码与视觉层级 13
  let aesRoute = 24;
  aesRoute -= Math.min(10, Math.max(0, avgBends - 0.5) * 3.2);
  aesRoute -= Math.min(5, edges.filter((e) => Math.max(0, (e.points || []).length - 2) >= 4).length * 2);
  aesRoute -= Math.min(4, excessPerEdge / 45);
  aesRoute -= Math.min(20, crossings * 7); // 交叉重罚（跨线越少越高分）
  if (crossings === 0 && avgBends <= 1.0) strengths.push(`连线秩序好：0 交叉，平均每边 ${metrics.avgBends} 个弯折`);
  aesRoute = Math.max(0, aesRoute);

  let aesAspect = 16;
  const band = aspectBand(layout, paperKind, options.targetRatio || ir.targetRatio, venue);
  const ideal = band.ideal;
  if (aspect < band.lo) {
    const dev = (band.lo - aspect) / Math.max(0.3, ideal);
    aesAspect -= Math.min(10, dev * 22);
    if (dev > 0.12) suggestions.push(`图幅偏窄高（宽高比 ${metrics.aspectRatio}，期望约 ${ideal}）：若是横向流水线可收紧 layer 间距（gapLayer 调小 8%~16%）、减少竖向换行或改为横向脊柱 layout:"spine", direction:"RIGHT"`);
  } else if (aspect > band.hi) {
    const dev = (aspect - band.hi) / Math.max(0.3, ideal);
    aesAspect -= Math.min(10, dev * 22);
    if (dev > 0.12) suggestions.push(`图幅过宽扁（宽高比 ${metrics.aspectRatio}，期望约 ${ideal}）：在 ${targetWidthPt}pt 版心宽度下字体会被缩得很小——建议拆成两行流水线（上下 stage-pipeline 链）、增大层内纵向并行或改纵向布局`);
  } else {
    strengths.push(`宽高比 ${metrics.aspectRatio} 落在该类顶会图常见区间`);
  }
  if (venue.startsWith("word")) {
    if (printH < 120) {
      aesAspect -= 4;
      suggestions.push(`按 Word 版心宽 ${targetWidthPt}pt（约 ${(targetWidthPt * 0.03528).toFixed(2)}cm）折算图高仅约 ${metrics.printHeightPt}pt（约 ${(metrics.printHeightPt * 0.03528).toFixed(1)}cm），插入 Word 后文字会偏小：建议用 layout:"serpentine" 蛇形折行减少每行节点数`);
    } else if (printH > 360) {
      aesAspect -= Math.min(6, (printH - 340) / 40);
      suggestions.push(`按 Word 版心宽折算图高约 ${(metrics.printHeightPt * 0.03528).toFixed(1)}cm（超过单页正文高度的 45%）：建议减少行数或改用横向紧凑排布，避免一张图占大半页`);
    } else {
      strengths.push(`按 Word 版心宽 ${(targetWidthPt * 0.03528).toFixed(1)}cm 折算印刷尺寸约 ${(targetWidthPt * 0.03528).toFixed(1)}x${(metrics.printHeightPt * 0.03528).toFixed(1)}cm，插入 Word 后比例与高度适中`);
    }
  } else if (printH < 105) {
    aesAspect -= 4;
    suggestions.push(`按 ${targetWidthPt}pt 版心宽度折算印刷高度仅约 ${metrics.printHeightPt}pt（顶会常见 126~317pt）：当前画布过扁会迫使印刷字号过小，建议压缩横向空白或分为两行/双阶段带`);
  } else if (printH > 345 && column !== "single") {
    aesAspect -= Math.min(7, (printH - 330) / 35);
    suggestions.push(`按 ${targetWidthPt}pt 版心宽度折算印刷高度约 ${metrics.printHeightPt}pt（超过好图 p95≈317pt）：可适度压缩层间距让整图更紧凑`);
  } else if (printH >= 110 && printH <= 330) {
    strengths.push(`按 ${venue.toUpperCase()} ${targetWidthPt}pt 版心折算印刷高度约 ${metrics.printHeightPt}pt，符合好图 110~330pt 区间`);
  }
  // v2.11 实测印刷字号门禁（由构建器调用 exportTikZ 纯几何测算后传入）：直接惩罚「像素比例好看但印出来字只有 6~7pt」的候选
  // Nature mm 版心达标线 7.0pt（期刊惯例），其余版心 8.2pt
  const estLabelPt = Number(options.estimatedLabelPt || ir.estimatedLabelPt) || null;
  const minLabelPt = minLabelPtForVenue(venue);
  if (estLabelPt != null) {
    if (estLabelPt < minLabelPt) {
      const pen = Math.min(14, (minLabelPt - estLabelPt) * 6.0);
      aesAspect = Math.max(0, aesAspect - pen);
      suggestions.unshift(`按目标版心实测折算图内标注字号仅约 ${estLabelPt}pt（<${minLabelPt}pt 印刷阅读偏小）：建议减少单行卡片数（用 layout:"serpentine" 蛇形折成 3 列多行或 2 列）以放大物理字号`);
    } else {
      strengths.push(`按目标版心折算图内标注字号约 ${estLabelPt}pt（>=${minLabelPt}pt 印刷清晰可读）`);
    }
  }
  aesAspect = Math.max(0, aesAspect);

  let aesAlign = 12;
  aesAlign -= (1 - alignedRatio) * 7;
  aesAlign -= Math.min(5, Math.max(0, imbalance - 0.05) * 30);
  if (fillRatio < 0.035 && nodes.length >= 4) {
    aesAlign -= 2;
    suggestions.push("模块占画布面积比例偏低（<3.5%，留白空洞大）：收紧容器内边距与走廊宽度，让小内容别漂在大框里（FigGenie ‘small content in a big frame’）");
  }
  if (alignedRatio >= 0.85) strengths.push(`节点行列对齐率高（${Math.round(alignedRatio * 100)}%）`);
  aesAlign = Math.max(0, aesAlign);

  let aesSem = 13;
  if (focusCount === 0) { aesSem -= 1.5; suggestions.push("可用 focus: true 标出 1 个核心创新模块（FigGenie：47% 好图用唯一强强调色突出贡献，让读者 5 秒内找到重点）"); }
  else if (focusCount <= 2) strengths.push(`强调色克制（${focusCount} 个焦点模块），符合“浅色底 + 一处强强调”学术惯例`);
  const shapeKinds = new Set(nodes.map((n) => n.kind === "card" || n.kind === "process" ? "card" : n.kind));
  if (shapeKinds.size > 5) { aesSem -= 3; suggestions.push("形状种类超过 5 种（shape zoo 风险）：只保留有明确语义区分的形状（如模块圆角块 + tensor 立体块 + ⊕ 圆算子），同义不同形会让读者困惑"); }

  // 编码解释完备性（FigGenie：41% 好图第一被批缺点 = 颜色/线型编码没有图例或首次标签解释）
  let codeExplained = true;
  if ((hasAux || hasGrad || hasLink) && !legendHasLine) {
    // 有辅助/彩色线但图例无线条样例——检查是否有直接边标签解释这些虚线
    const auxEdges = (layout.edges || []).filter((e) => e.style === "aux" || e.style === "grad" || e.style === "link");
    const labeledAux = auxEdges.filter((e) => e.label && e.label.length > 0).length;
    if (labeledAux < Math.ceil(auxEdges.length * 0.5)) {
      codeExplained = false;
      aesSem -= 4;
      suggestions.push("图中有虚线/彩色辅助流，但图例没有对应线型说明且多数辅助线无文字标签（FigGenie 统计 41% 好图被批‘编码未解释’）：给辅助线加 label（如 skip / gradient）或在 legend 加 { label:'Skip', dashed:true, swatch:'line' }");
    }
  }
  if ((hasFrozen || hasTrainable) && !legendHasState) {
    codeExplained = false;
    aesSem -= 2.5;
    suggestions.push("使用了冻结/训练状态标记（雪花/火焰或蓝灰配色），建议在 legend 补充 { label:'Frozen', icon:'snowflake' } 与 { label:'Trainable', icon:'fire' } 或在图注首处说明（蓝/灰在语料中含义分裂，必须给 key 或图形标记）");
  }
  if (hasAux && hasGrad && !(legendHasGrad && legend.some((l) => /skip|shortcut|aux|残差|跳跃|辅助/i.test(l.label || "")))) {
    aesSem -= 1.5;
    suggestions.push("同时使用了残差虚线与梯度虚线两种线型：确保图例分别解释二者含义，避免读者混淆（NeurIPS 风格指南：一张图一种虚线一种含义）");
  }
  if (codeExplained && (hasDashedArrow || stateNodes.length || focusCount)) strengths.push("线型/状态编码有图例或直接标签支撑，读者无需猜含义");
  if (hasMathFormula && paperKind === "model-anatomy") strengths.push("含 LaTeX 数学表达（anatomy 类好图 78% 带公式，变量衬线斜体）");

  // 去 AI 味审查（参考 PaperDraw STANDARDS / kinds guide 的「Prohibited: conspicuous AI habits」，给温和建议不硬扣分）
  const allNodeText = nodes.map((n) => `${n.label || ""} ${n.note || ""}`);
  void allNodeText;
  const middleDotExact = nodes.filter((n) => (`${n.label || ""} ${n.note || ""}`).includes(" · "));
  const iconNodesCount = nodes.filter((n) => n.kind !== "op" && n.kind !== "tokens" && Boolean(n.hasExplicitIcon || (n.icon && n.icon !== "box"))).length;
  const nonOpTotal = Math.max(1, nodes.filter((n) => n.kind !== "op").length);
  const iconRatio = Number((iconNodesCount / nonOpTotal).toFixed(3));
  const genericIconHeavy = nodes.filter((n) => /robot|robotic|齿轮|setting|magnify|search|放大镜/.test(String(n.icon || "")) && n.hasExplicitIcon).length;
  const aiStyleNotes = [];
  if (middleDotExact.length) {
    aiStyleNotes.push(`检测到 ${middleDotExact.length} 处「 · 」中点分隔排版（PaperDraw 列明为典型 AI 习惯）：建议改成空格、换行或更凝练的短语`);
  }
  if (iconRatio > 0.45) {
    aiStyleNotes.push(`图标覆盖率偏高（${Math.round(iconRatio * 100)}% 模块带图标；PaperDraw 建议克制图标、FigGenie 统计 66% 模型图无图标）：保留核心 1~2 个图标，其余用 glyph 小示意图或纯模块表达`);
  }
  if (genericIconHeavy >= 2) {
    aiStyleNotes.push(`检测到 ${genericIconHeavy} 个泛用图标（机器人/齿轮/放大镜等 AI 高频套路图标）：尽量换成能说明本方法机制的专用结构小图`);
  }
  const verbInFormulaNodes = nodes.filter((n) => n.math && /(Concat|Linear|Conv|Softmax|softmax|Pool|LayerNorm|Attention|Norm)\s*\(/i.test(n.math) && !n.glyph).length;
  if (verbInFormulaNodes) {
    aiStyleNotes.push(`有 ${verbInFormulaNodes} 个模块把多个操作动词（如 Concat/Softmax/Linear）只写在 math 公式字符串里：建议用节点 \`formula\` 字段（或 \`expandFormula: true\`）把操作动词展开画成真实算子/模块图形节点`);
  }
  if (aiStyleNotes.length) {
    for (const noteTxt of aiStyleNotes.slice(0, 2)) {
      if (suggestions.length < 12) suggestions.push(`去 AI 味建议：${noteTxt}`);
    }
  }
  aesSem = Math.max(0, aesSem);

  const aesthetics = Number(Math.max(0, aesRoute + aesAspect + aesAlign + aesSem).toFixed(1));
  const total = tier1Passed ? Number((conciseness + aesthetics).toFixed(1)) : 0;
  const perceptual = perceptualAudit(layout, options);

  // 投稿前 100% 原尺寸自检视清单（FigGenie §6 + PaperBanana Veto 规则融合，供 Agent ViewImage 目检逐项打勾）
  const visualReviewChecklist = [
    "5 秒焦点测试：读者能否在 5 秒内找到你的核心贡献模块？它是否是唯一/最醒目的强调色（而不是到处都鲜艳）？",
    "印刷可读测试：把 PNG 缩到会场版心宽度（NeurIPS/ICLR 396pt ≈ 13.4cm；CVPR 495pt ≈ 17.5cm）想象或预览，标注是否仍能辨认、线条是否断成虚影？",
    "编码自解释测试：每个颜色、虚线/实线、雪花/火焰、⊕/⊗ 符号的含义是否都能在图内图例、直接标签或紧邻公式中找到，而不只靠图注正文？",
    "忠实性测试：每条箭头方向是否与方法数据流一致？是否有布局器自动添加的多余连线（paper 默认 0 自动补线）或漏画的关键残差/监督连接？",
    "关系显式测试：凡是读者需要知道的依赖关系，是否都画了箭头/连线，而不是只靠位置靠近或同名暗示？",
    "对比同语法测试（若为对比图）：Baseline 与 Ours 是否同一语法、列严格对齐、prior 在前 ours 在后，差异只出现在高亮模块？",
    "文本精炼测试：没有任何方框塞完整段落句子（>15 词），没有公式堆砌淹没问题概念？",
    "灰度与栅格测试：整体灰度下流程是否仍清晰？图内数学变量是否清晰为衬线斜体、无豆腐块/乱码？",
  ];

  return {
    ok: tier1Passed,
    framework: "PaperVizAgent two-tier (Faithfulness+Readability -> Conciseness+Aesthetics) + FigGenie measured bands",
    venue, column, targetWidthPt,
    tier1: {
      passed: tier1Passed,
      vetoes: tier1Vetoes,
      faithfulnessPolicy: "布局引擎 1:1 保留 IR 节点与边；paper 默认禁止自动补边（allowAutoEdges=false）与传递约简删边，杜绝虚构或暗删连接",
      evidencePolicy: evAudit.policy,
    },
    tier2: {
      total,
    conciseness: Number(Math.min(35, conciseness).toFixed(1)),
    concisenessMax: 35,
      aesthetics,
      aestheticsMax: 65,
      breakdown: {
        routing: Number(aesRoute.toFixed(1)),
        aspectAndPrintSize: Number(aesAspect.toFixed(1)),
        alignmentAndBalance: Number(aesAlign.toFixed(1)),
        semanticEncoding: Number(aesSem.toFixed(1)),
      },
    },
    metrics,
    evidenceAudit: { ...evAudit, items: evAudit.items.slice(0, 40), totalItems: evAudit.total },
    perceptualAudit: perceptual,
    strengths,
    concisenessRedFlags: severeSentenceNodes.map((o) => ({ nodeId: o.id, words: o.words })),
    aiStyleAudit: { middleDotCount: middleDotExact.length, iconRatio, genericIconCount: genericIconHeavy, notes: aiStyleNotes },
    suggestions: suggestions.slice(0, 12),
    visualReviewChecklist,
  };
}

// 为候选布局生成可比分数（未过 Tier 1 给 -1 分数确保任何过 Tier 1 候选优先于未过候选）
export function scoreCandidateLayout(layout, options = {}) {
  const c = critiquePaperLayout(layout, options);
  return { critique: c, score: c.tier1.passed ? c.tier2.total : -1 };
}
