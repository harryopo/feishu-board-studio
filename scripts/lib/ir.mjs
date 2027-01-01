// ir.mjs — 图中间表示（IR）规范化、节点尺寸预算、色板与风格常量
import { estWidth, snap4 } from "./geometry.mjs";
import { resolveStyleName, styleNodeSize, STYLE_NAMES } from "./styles/specs.mjs";
import { richWidth } from "./math-tex.mjs";
import { generateMonochromePalette } from "./styles/render-paper.mjs";
import { expandFormulaVerbsInIR } from "./formula-expand.mjs";
import { GLYPH_KINDS } from "./glyphs.mjs";
import { buildSemanticLegendItems } from "./semantic-color.mjs";

// 纯架构风色板：3 组淡彩分区（rect fill 共 6 种非白填充，稳过 semantic-fills ≤7）
export const PALETTES = {
  "tech-blue": {
    accent: "#3B7BE0", mainStroke: "#3B7BE0", auxStroke: "#7C8798",
    cardStroke: "#4E78D6", text: "#172033", note: "#6B778C", containerText: "#4B5C75",
    zones: [
      { fill: "#EEF4FD", stroke: "#CFE0F8", bar: "#3B7BE0" },
      { fill: "#EFF8F2", stroke: "#D2ECDA", bar: "#4FA572" },
      { fill: "#FCF7EC", stroke: "#F1E3C3", bar: "#C9953C" },
    ],
    pillFill: "#EEF4FD", decisionFill: "#FCF7EC", decisionStroke: "#C9953C",
  },
  "warm-amber": {
    accent: "#B87B24", mainStroke: "#B87B24", auxStroke: "#7C8798",
    cardStroke: "#C9953C", text: "#172033", note: "#6B778C", containerText: "#6B532B",
    zones: [
      { fill: "#FCF6EA", stroke: "#F1E2C2", bar: "#C9953C" },
      { fill: "#EEF4FD", stroke: "#CFE0F8", bar: "#3B7BE0" },
      { fill: "#EFF8F2", stroke: "#D2ECDA", bar: "#4FA572" },
    ],
    pillFill: "#FCF6EA", decisionFill: "#FCF6EA", decisionStroke: "#B87B24",
  },
  "graphite": {
    accent: "#3D4F65", mainStroke: "#3D4F65", auxStroke: "#8A94A2",
    cardStroke: "#5B6B84", text: "#172033", note: "#6B778C", containerText: "#4B5565",
    zones: [
      { fill: "#F2F5F9", stroke: "#D8E0EA", bar: "#3D4F65" },
      { fill: "#EEF4FD", stroke: "#CFE0F8", bar: "#3B7BE0" },
      { fill: "#F7F5F2", stroke: "#E5DFD5", bar: "#8B7B62" },
    ],
    pillFill: "#EEF2F7", decisionFill: "#FCF7EC", decisionStroke: "#C9953C",
  },
};

export const ZONE_BAR = ["#3B7BE0", "#4FA572", "#C9953C"]; // 兼容旧字段

// 纯架构风铁律禁词（命中即硬失败）
export const FORBIDDEN_TEXT = ["金句", "适用场景", "优势vs局限", "优势 vs 局限", "适用边界", "一句话总结", "核心启示", "示例演示", "局限性", "优势与局限"];

const VALID_KINDS = new Set(["card", "process", "start", "end", "pill", "decision", "focus", "service", "db", "queue", "op", "tensor", "trapezoid", "tokens"]);
const VALID_EVIDENCE = new Set(["explicit", "derived", "missing"]);
const VALID_EVIDENCE_POLICIES = new Set(["strict", "report"]);
const VALID_PAPER_THEMES = [
  "neurips", "office", "state", "verdict", "grayscale", "nature", "science", "jama", "okabe-ito",
  "mono-blue", "mono-teal", "mono-violet", "custom-mono",
  "ink-carmine", "midnight-copper", "forest-ochre", "slate-ultramarine", "earth-wine", "charcoal-vermilion",
  "nature-schematic",
];
const DUOTONE_THEME_NAMES = new Set(["ink-carmine", "midnight-copper", "forest-ochre", "slate-ultramarine", "earth-wine", "charcoal-vermilion"]);
const SEMANTIC_LEGEND_THEMES = new Set(["nature", "science", "jama", "okabe-ito", ...DUOTONE_THEME_NAMES]);
const PAPER_THEME_ALIASES = {
  "office-pastel": "office", "frozen-trainable": "state", "verdict-contrast": "verdict",
  "npg": "nature", "nature-npg": "nature", "自然": "nature", "自然色": "nature", "Nature": "nature",
  "aaas": "science", "science-aaas": "science", "科技蓝红": "science", "Science": "science",
  "bw": "grayscale", "black-white": "grayscale", "黑白灰": "grayscale",
  "mono": "mono-blue", "monochrome": "mono-blue", "单色": "mono-blue", "单色蓝": "mono-blue", "单色青": "mono-teal",
  "colorblind": "okabe-ito", "色盲友好": "okabe-ito",
  "墨黑胭脂": "ink-carmine", "ink-black": "ink-carmine",
  "自然示意风": "nature-schematic",
  "午夜蓝铜": "midnight-copper", "午夜蓝": "midnight-copper",
  "森林绿": "forest-ochre", "森林绿赭石": "forest-ochre",
  "群青板岩": "slate-ultramarine", "群青": "slate-ultramarine",
  "土棕酒红": "earth-wine", "土棕": "earth-wine",
  "炭灰朱砂": "charcoal-vermilion",
};

export function normalizeTokens(rawTokens) {
  const list = Array.isArray(rawTokens) ? rawTokens.map((t) => String(t)) : [];
  const src = list.length ? list : ["x1", "x2", "…", "xn"];
  if (src.length > 9) return [...src.slice(0, 4), "…", ...src.slice(-4)];
  return src;
}
const PALETTE_KEYS = Object.keys(PALETTES);

export function normalizeIR(rawInput) {
  const errors = [];
  if (!rawInput || typeof rawInput !== "object") throw new Error("IR 必须是 JSON 对象");
  // 公式里的操作动词展开：节点声明 formula 或 expandFormula:true 时，预先把动词拆成图形算子子图
  const raw = expandFormulaVerbsInIR(rawInput);
  const kind = raw.kind || "architecture";
  if (!["architecture", "flowchart", "sequence"].includes(kind)) errors.push(`未知 kind: ${kind}`);
  const styleName = resolveStyleName(raw.style || (raw.palette && !PALETTES[raw.palette] && STYLE_NAMES.includes(raw.palette) ? raw.palette : undefined));
  const themeName = PALETTES[raw.palette] ? raw.palette : "tech-blue";
  if (raw.style && !STYLE_NAMES.includes(raw.style)) errors.push(`未知 style: ${raw.style}（可选 ${STYLE_NAMES.join("/")}）`);

  const nodes = (raw.nodes || []).map((n, i) => {
    const id = String(n.id || `n${i + 1}`);
    const nk = n.kind || (kind === "flowchart" ? "process" : "card");
    if (!VALID_KINDS.has(nk)) errors.push(`节点 ${id} 未知 kind: ${nk}`);
    const label = String(n.label || n.name || (nk === "op" ? (n.symbol || "+") : (nk === "tensor" ? (n.dims || "Tensor") : (nk === "tokens" ? "" : "")))).trim();
    if (!label && nk !== "tokens") errors.push(`节点 ${id} 缺少 label`);
    const note = n.note != null ? String(n.note).slice(0, 48) : (nk === "tensor" && n.dims ? String(n.dims).slice(0, 48) : "");
    const noteW = richWidth(note, 14) / 14;
    if (note && noteW > (styleName === "paper" ? 20 : 14.5)) errors.push(`节点 ${id} 小注过宽（超过约 ${styleName === "paper" ? "20" : "14"} 个汉字宽，请精简）：${note}`);
    const rawTaper = String(n.taper || n.direction || "right").toLowerCase();
    const taper = ["left", "widen", "expand"].includes(rawTaper) ? "left" : "right";
    if (n.evidence != null && !VALID_EVIDENCE.has(n.evidence)) errors.push(`节点 ${id} 未知 evidence: ${n.evidence}（可选 explicit/derived/missing）`);
    const glyph = n.glyph && GLYPH_KINDS.includes(String(n.glyph)) ? String(n.glyph) : null;
    return {
      id, label, note,
      evidence: n.evidence || null,
      source: n.source != null ? String(n.source).slice(0, 120) : null,
      dims: n.dims != null ? String(n.dims).slice(0, 32) : (nk === "tensor" ? note : ""),
      tokens: nk === "tokens" ? normalizeTokens(n.tokens) : null,
      icon: n.icon ? String(n.icon) : "box",
      hasExplicitIcon: Boolean(n.icon && n.icon !== "none" && !glyph),
      glyph,
      glyphData: Array.isArray(n.glyphData) ? n.glyphData : null,
      illustrate: Boolean(n.illustrate),
      illustrationPrompt: n.illustrationPrompt ? String(n.illustrationPrompt).slice(0, 400) : null,
      image: n.image ? String(n.image) : null,
      kind: nk === "service" || nk === "db" || nk === "queue" ? "card" : nk,
      taper,
      container: n.container || n.zone || null,
      focus: Boolean(n.focus),
      colorRole: n.colorRole || null,
      state: ["frozen", "trainable"].includes(n.state) ? n.state : null,
      verdict: ["good", "bad", "star"].includes(n.verdict) ? n.verdict : null,
      badge: n.badge != null ? String(n.badge).slice(0, 10) : null,
      math: n.math != null ? String(n.math) : null,
      num: n.num != null ? String(n.num) : null,
      stackLabel: n.stack != null && n.stack !== "" ? (/^[0-9]+$/.test(String(n.stack)) ? ("×" + n.stack) : String(n.stack)) : (n.repeat ? ("×" + n.repeat) : (n.stackLabel ? String(n.stackLabel) : null)),
      symbol: n.symbol ? String(n.symbol) : null,
      rawIconColor: n.iconColor || null,
      fill: n.fill || null,
      stroke: n.stroke || null,
      radius: n.radius != null && Number.isFinite(Number(n.radius)) ? Number(n.radius) : null,
      width: n.width != null && Number.isFinite(Number(n.width)) ? Number(n.width) : null,
      height: n.height != null && Number.isFinite(Number(n.height)) ? Number(n.height) : null,
    };
  });

  const nodeIds = new Set();
  for (const n of nodes) {
    if (nodeIds.has(n.id)) errors.push(`节点 id 重复: ${n.id}`);
    nodeIds.add(n.id);
  }

  const containers = (raw.containers || raw.zones || []).map((c, i) => ({
    id: String(c.id || `c${i + 1}`),
    label: c.label != null ? String(c.label) : String(c.name || `分区 ${i + 1}`),
    tag: c.tag != null ? String(c.tag) : (c.panelLabel != null ? String(c.panelLabel) : null),
    panel: Boolean(c.panel),
    fill: c.fill || null,
    stroke: c.stroke || null,
    tab: c.tab ? String(c.tab) : null,
    badge: c.badge !== false,
    colorIndex: Number.isInteger(c.colorIndex) ? c.colorIndex : i,
    parent: c.parent ? String(c.parent) : null,
    dir: c.dir ? String(c.dir) : (c.direction ? String(c.direction) : null),
    children: Array.isArray(c.children) ? c.children.map(String) : null,
    gap: c.gap != null && Number.isFinite(Number(c.gap)) ? Number(c.gap) : null,
    pad: c.pad != null && Number.isFinite(Number(c.pad)) ? Number(c.pad) : null,
    header: c.header != null && Number.isFinite(Number(c.header)) ? Number(c.header) : null,
    aside: c.aside != null ? String(c.aside) : null,
    number: c.number != null ? String(c.number) : null,
    dashed: c.dashed === undefined ? null : Boolean(c.dashed),
    radius: c.radius != null && Number.isFinite(Number(c.radius)) ? Number(c.radius) : null,
    width: c.width != null && Number.isFinite(Number(c.width)) ? Number(c.width) : null,
    height: c.height != null && Number.isFinite(Number(c.height)) ? Number(c.height) : null,
    stretch: c.stretch === undefined ? null : Boolean(c.stretch),
    weight: c.weight != null && Number.isFinite(Number(c.weight)) ? Number(c.weight) : null,
  }));
  const containerIds = new Set();
  for (const c of containers) {
    if (containerIds.has(c.id)) errors.push(`容器 id 重复: ${c.id}`);
    containerIds.add(c.id);
  }
  for (const c of containers) {
    if (c.parent && !containerIds.has(c.parent)) errors.push(`容器 ${c.id} 引用了不存在的父容器 ${c.parent}`);
    if (c.parent === c.id) errors.push(`容器 ${c.id} 的 parent 不能是自身`);
    if (c.children) {
      for (const cid of c.children) {
        if (!containerIds.has(cid) && !nodes.some((n) => n.id === cid)) errors.push(`容器 ${c.id} 的 children 引用了不存在的 ${cid}`);
      }
    }
  }
  for (const n of nodes) {
    if (n.container && !containerIds.has(n.container)) errors.push(`节点 ${n.id} 引用了不存在的容器 ${n.container}`);
  }

  const edges = (raw.edges || raw.messages || []).map((e, i) => ({
    id: String(e.id || `e${i + 1}`),
    from: String(e.from || ""),
    to: String(e.to || ""),
    label: e.label ? String(e.label) : "",
    evidence: e.evidence || null,
    source: e.source != null ? String(e.source).slice(0, 120) : null,
    style: e.style === "link" ? "link" : ((e.style === "grad" || e.style === "gradient" || e.style === "loss") ? "grad" : (e.style === "aux" || e.style === "dashed" || e.style === "skip" || e.dashed ? "aux" : "main")),
    fromPort: e.fromPort || null,
    toPort: e.toPort || null,
  }));
  for (const e of edges) {
    if (!nodeIds.has(e.from)) errors.push(`边 ${e.id} from 不存在: ${e.from}`);
    if (!nodeIds.has(e.to)) errors.push(`边 ${e.id} to 不存在: ${e.to}`);
    if (e.evidence != null && !VALID_EVIDENCE.has(e.evidence)) errors.push(`边 ${e.id} 未知 evidence: ${e.evidence}（可选 explicit/derived/missing）`);
  }
  if (raw.evidencePolicy != null && !VALID_EVIDENCE_POLICIES.has(raw.evidencePolicy)) errors.push(`未知 evidencePolicy: ${raw.evidencePolicy}（可选 strict/report）`);

  const loops = (raw.loops || []).map((l, i) => ({
    label: String(l.label || `loop ${i + 1}`),
    from: l.from != null ? (typeof l.from === "number" ? l.from : String(l.from)) : 0,
    to: l.to != null ? (typeof l.to === "number" ? l.to : String(l.to)) : Math.max(0, edges.length - 1),
    color: l.color || null,
  }));

  if (kind !== "sequence" && containers.length === 0 && kind === "architecture") {
    // 无容器也可画（纯扁平分层架构），仅警告由 layout 处理
  }

  if (errors.length) {
    const err = new Error(`IR 校验失败：\n- ${errors.join("\n- ")}`);
    err.irErrors = errors;
    throw err;
  }

  const rawDir = (raw.direction ? String(raw.direction).toUpperCase() : (styleName === "editorial" || (styleName === "paper" && containers.length === 0) ? "RIGHT" : "DOWN"));
  const direction = ["RIGHT", "DOWN", "UP"].includes(rawDir) ? rawDir : "DOWN";
  const palette = { ...PALETTES[themeName], ...(raw.accent ? { accent: raw.accent } : {}) };

  // 尺寸预算（全部 4 的倍数，4px 网格纪律）；显式 width/height 优先保留（向后兼容），缺省走风格预算
  for (const n of nodes) {
    const dims = styleNodeSize(n, styleName, kind);
    const explicitW = n.width != null && Number.isFinite(Number(n.width));
    const explicitH = n.height != null && Number.isFinite(Number(n.height));
    n.w = explicitW ? snap4(Number(n.width)) : dims.w;
    n.h = explicitH ? snap4(Number(n.height)) : dims.h;
    n.width = n.w;
    n.height = n.h;
  }

  const rawTheme = raw.paperTheme || raw.paperPalette || "neurips";
  const mappedTheme = PAPER_THEME_ALIASES[rawTheme] || rawTheme;
  // 支持任意主色自定义明度梯度：raw.themeColor 或直接把 paperTheme 写成 "#RRGGBB"
  const hexFromTheme = (typeof rawTheme === "string" && /^#?[0-9a-fA-F]{6}$/.test(rawTheme.trim())) ? rawTheme.trim() : null;
  const rawHex = raw.themeColor != null ? String(raw.themeColor).trim() : hexFromTheme;
  const normHex = (s) => { let h = String(s || "").trim(); if (!h.startsWith("#")) h = "#" + h; return /^#[0-9a-fA-F]{6}$/.test(h) ? h.toUpperCase() : null; };
  const themeColor = rawHex ? normHex(rawHex) : null;
  const customPalette = themeColor ? generateMonochromePalette(themeColor) : null;
  const paperTheme = themeColor ? "custom-mono" : (VALID_PAPER_THEMES.includes(mappedTheme) ? mappedTheme : "neurips");

  const legend = (styleName === "paper" && !Array.isArray(raw.legend)) ? buildAutoLegend(nodes, edges, paperTheme, Boolean(raw.title && /[一-龥]/.test(raw.title))) : (Array.isArray(raw.legend) ? raw.legend : null);

  return {
    style: styleName,
    layoutMode: raw.layout === "spine" ? "spine" : (raw.layout || null),
    canvasWidth: raw.canvasWidth != null && Number.isFinite(Number(raw.canvasWidth)) ? Number(raw.canvasWidth) : null,
    layerArrows: raw.layerArrows === true ? true : (Array.isArray(raw.layerArrows) ? raw.layerArrows : null),
    wrapCols: raw.wrapCols ? Number(raw.wrapCols) : null,
    legend,
    paperTheme,
    themeColor,
    customPalette,
    fontFamily: raw.fontFamily || null,
    paperKind: raw.paperKind || null,
    venue: raw.venue || "neurips",
    column: raw.column === "single" ? "single" : "double",
    targetRatio: raw.targetRatio ? Number(raw.targetRatio) : null,
    allowAutoEdges: raw.allowAutoEdges !== undefined ? Boolean(raw.allowAutoEdges) : styleName !== "paper",
    allowTransitiveReduction: raw.allowTransitiveReduction === undefined ? null : Boolean(raw.allowTransitiveReduction),
    compact: raw.compact === true,
    // lanes-h 布局开关：默认简洁纯文字卡；显式 false 时保留 glyph / IconPark 图标（v2.15.2 修复 normalizeIR 丢字段）
    cleanTextCards: raw.cleanTextCards !== false,
    cardWidth: Number.isFinite(Number(raw.cardWidth)) ? Number(raw.cardWidth) : null,
    keepPill: raw.keepPill === true,
    evidencePolicy: raw.evidencePolicy || null,
    uLeft: Array.isArray(raw.uLeft) ? raw.uLeft.map(String) : null,
    uRight: Array.isArray(raw.uRight) ? raw.uRight.map(String) : null,
    uBottleneck: raw.uBottleneck != null ? String(raw.uBottleneck) : null,
    uLabels: Array.isArray(raw.uLabels) ? raw.uLabels.map(String) : (Array.isArray(raw.colLabels) ? raw.colLabels.map(String) : null),
    columns: raw.columns && typeof raw.columns === "object" ? {
      left: Array.isArray(raw.columns.left) ? raw.columns.left.map(String) : [],
      right: Array.isArray(raw.columns.right) ? raw.columns.right.map(String) : [],
    } : null,
    flow: raw.flow === "down" ? "down" : "up",
    lanes: Array.isArray(raw.lanes) ? raw.lanes.map((lane) => (Array.isArray(lane) ? lane.map(String) : (lane && Array.isArray(lane.nodes) ? lane.nodes.map(String) : []))) : null,
    gridCols: raw.gridCols ? Math.max(1, Math.floor(Number(raw.gridCols))) : null,
    spine: Array.isArray(raw.spine) ? raw.spine.map(String) : [],
    kind,
    title: raw.title || "",
    subtitle: raw.subtitle || "",
    direction,
    paletteName: themeName,
    palette,
    engine: raw.engine || "auto",
    gapLayer: raw.gapLayer || (styleName === "paper" ? 76 : (kind === "flowchart" ? 76 : 72)),
    gapNode: raw.gapNode || 48,
    notes: raw.notes || null,
    participants: kind === "sequence" ? nodes : null,
    nodes,
    containers: kind === "sequence" ? [] : containers,
    edges,
    loops: kind === "sequence" ? loops : [],
    dense: nodes.length > 12,
  };
}

function nodeWidth(n, kind) {
  if (kind === "sequence") return 208;
  if (n.kind === "decision") return 248;
  if (n.kind === "start" || n.kind === "end" || n.kind === "pill") {
    const textW = estWidth(n.label, 17);
    return snap4(Math.max(220, textW + 120));
  }
  // 卡片：图标 36 + 左右留白 + 文字区（validate-diagram 公式需留右侧 ≥18px）
  const titleW = estWidth(n.label, 17);
  const noteW = n.note ? estWidth(n.note, 14) : 0;
  const textW = Math.max(titleW, noteW);
  return snap4(Math.max(256, Math.min(380, textW + 104)));
}

function nodeHeight(n, kind) {
  if (kind === "sequence") return 68;
  if (n.kind === "decision") return 148;
  if (n.kind === "start" || n.kind === "end" || n.kind === "pill") return 64;
  return n.note ? 88 : 72;
}

// Auto-Legend（paper 范式）：当用户未提供 legend 时，根据 IR 实际使用的编码自动生成 ≤4 项精炼图例
// 颜色不在此硬编码，用 role 交给渲染器从当前 paperTheme 色板精确解析，保证色板一致
function buildAutoLegend(nodes, edges, paperTheme = "neurips", hasTitleCJK = false) {
  const hasCJK = hasTitleCJK || nodes.filter((n) => /[一-龥]/.test(`${n.label || ""} ${n.note || ""}`)).length > Math.max(1, nodes.length * 0.25);
  // 去 AI 味语义色板：图例按「颜色代表的语义角色」自动解释颜色含义（颜色与图例严格一一对应）
  if (SEMANTIC_LEGEND_THEMES.has(paperTheme)) {
    return buildSemanticLegendItems(nodes, edges, hasCJK);
  }
  const hasFocus = nodes.some((n) => n.focus);
  const hasFrozen = nodes.some((n) => n.state === "frozen");
  const hasTrainable = nodes.some((n) => n.state === "trainable");
  const hasAux = edges.some((e) => e.style === "aux");
  const hasGrad = edges.some((e) => e.style === "grad");
  const items = [];
  if (hasFrozen) items.push({ label: "Frozen", icon: "snowflake", stroke: "#475569" });
  if (hasTrainable) items.push({ label: "Trainable", icon: "fire", stroke: "#C2610C" });
  if (hasFocus && items.length < 3) items.push({ label: hasCJK ? "核心创新模块" : "Proposed / novel", role: "focus" });
  if (hasGrad && items.length < 4) items.push({ label: hasCJK ? "梯度 / 监督流" : "Gradient / loss", role: "grad" });
  if (hasAux && items.length < 4) items.push({ label: hasCJK ? "辅助 / 跳跃连接" : "Aux / skip flow", role: "aux" });
  return items.length >= 2 ? items : (items.length === 1 && (hasFrozen || hasTrainable) ? [...items, { label: hasCJK ? "前向数据流" : "Forward flow", role: "main" }] : (items.length ? items : null));
}
