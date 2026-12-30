// ir.mjs — 图中间表示（IR）规范化、节点尺寸预算、色板与风格常量
import { estWidth, snap4 } from "./geometry.mjs";
import { resolveStyleName, styleNodeSize, STYLE_NAMES } from "./styles/specs.mjs";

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

const VALID_KINDS = new Set(["card", "process", "start", "end", "pill", "decision", "focus", "service", "db", "queue", "op"]);
const PALETTE_KEYS = Object.keys(PALETTES);

export function normalizeIR(raw) {
  const errors = [];
  if (!raw || typeof raw !== "object") throw new Error("IR 必须是 JSON 对象");
  const kind = raw.kind || "architecture";
  if (!["architecture", "flowchart", "sequence"].includes(kind)) errors.push(`未知 kind: ${kind}`);
  const styleName = resolveStyleName(raw.style || (raw.palette && !PALETTES[raw.palette] && STYLE_NAMES.includes(raw.palette) ? raw.palette : undefined));
  const themeName = PALETTES[raw.palette] ? raw.palette : "tech-blue";
  if (raw.style && !STYLE_NAMES.includes(raw.style)) errors.push(`未知 style: ${raw.style}（可选 ${STYLE_NAMES.join("/")}）`);

  const nodes = (raw.nodes || []).map((n, i) => {
    const id = String(n.id || `n${i + 1}`);
    const nk = n.kind || (kind === "flowchart" ? "process" : "card");
    if (!VALID_KINDS.has(nk)) errors.push(`节点 ${id} 未知 kind: ${nk}`);
    const label = String(n.label || n.name || (nk === "op" ? (n.symbol || "+") : "")).trim();
    if (!label) errors.push(`节点 ${id} 缺少 label`);
    const note = n.note != null ? String(n.note).slice(0, 24) : "";
    if (note && estWidth(note, 14) / 14 > 14.5) errors.push(`节点 ${id} 小注过宽（超过约 14 个汉字宽）：${note}`);
    return {
      id, label, note,
      icon: n.icon || "box",
      kind: nk === "service" || nk === "db" || nk === "queue" ? "card" : nk,
      container: n.container || n.zone || null,
      focus: Boolean(n.focus),
      colorRole: n.colorRole || null,
      num: n.num != null ? String(n.num) : null,
      stackLabel: n.stack ? String(n.stack) : (n.repeat ? ("×" + n.repeat) : (n.stackLabel ? String(n.stackLabel) : null)),
      symbol: n.symbol ? String(n.symbol) : null,
      colorRole: n.colorRole || null,
      rawIconColor: n.iconColor || null,
    };
  });

  const nodeIds = new Set();
  for (const n of nodes) {
    if (nodeIds.has(n.id)) errors.push(`节点 id 重复: ${n.id}`);
    nodeIds.add(n.id);
  }

  const containers = (raw.containers || raw.zones || []).map((c, i) => ({
    id: String(c.id || `c${i + 1}`),
    label: String(c.label || c.name || `分区 ${i + 1}`),
    tab: c.tab ? String(c.tab) : null,
    badge: c.badge !== false,
    colorIndex: Number.isInteger(c.colorIndex) ? c.colorIndex : i,
  }));
  const containerIds = new Set();
  for (const c of containers) {
    if (containerIds.has(c.id)) errors.push(`容器 id 重复: ${c.id}`);
    containerIds.add(c.id);
  }
  for (const n of nodes) {
    if (n.container && !containerIds.has(n.container)) errors.push(`节点 ${n.id} 引用了不存在的容器 ${n.container}`);
  }

  const edges = (raw.edges || raw.messages || []).map((e, i) => ({
    id: String(e.id || `e${i + 1}`),
    from: String(e.from || ""),
    to: String(e.to || ""),
    label: e.label ? String(e.label) : "",
    style: e.style === "link" ? "link" : (e.style === "aux" || e.style === "dashed" || e.dashed ? "aux" : "main"),
    fromPort: e.fromPort || null,
    toPort: e.toPort || null,
  }));
  for (const e of edges) {
    if (!nodeIds.has(e.from)) errors.push(`边 ${e.id} from 不存在: ${e.from}`);
    if (!nodeIds.has(e.to)) errors.push(`边 ${e.id} to 不存在: ${e.to}`);
  }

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

    const rawDir = (raw.direction ? raw.direction.toUpperCase() : (styleName === "editorial" || (styleName === "paper" && !ir.containers) ? "RIGHT" : "DOWN"));
  const direction = ["RIGHT", "DOWN", "UP"].includes(rawDir) ? rawDir : "DOWN";
  const palette = { ...PALETTES[themeName], ...(raw.accent ? { accent: raw.accent } : {}) };

  // 尺寸预算（全部 4 的倍数，4px 网格纪律）
  for (const n of nodes) {
    const dims = styleNodeSize(n, styleName, kind);
    n.w = n.width || dims.w;
    n.h = n.height || dims.h;
    n.w = snap4(n.w); n.h = snap4(n.h);
  }

  return {
    style: styleName,
    layoutMode: raw.layout === "spine" ? "spine" : (raw.layout || null),
    legend: Array.isArray(raw.legend) ? raw.legend : null,
    paperTheme: raw.paperTheme || "neurips",
    spine: Array.isArray(raw.spine) ? raw.spine.map(String) : [],
    kind,
    title: raw.title || "",
    subtitle: raw.subtitle || "",
    direction,
    paletteName: themeName,
    palette,
    engine: raw.engine || "elk",
    gapLayer: raw.gapLayer || (kind === "flowchart" ? 76 : 72),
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
