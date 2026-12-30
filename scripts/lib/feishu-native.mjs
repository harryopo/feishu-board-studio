// feishu-native.mjs — 从 layout.json 直接编译飞书 OpenAPI 原生可编辑节点
// 核心目标：保住飞书画板的「可编辑」特性，而不是把 SVG 当纯视觉快照导入。
// 依据飞书 board/v1 数据结构（open.feishu.cn/document/docs/board-v1/data-structure）：
//   - composite_shape: 原生圆角矩形/菱形/梯形/立方体，text 字段是原生可编辑文本
//   - text_shape: 原生可编辑文本（标题/小注/图例）
//   - connector: 原生直角折线 + end.arrow_style="triangle_arrow" + captions 原生可编辑连线文字
//     + start/end.attached_object{id,snap_to,position} 端点绑定到卡片节点（移动卡片时连线自动跟随）
//   - svg: 图标与数学矢量轮廓作为独立可选中/可替换的 svg 节点（svg.svg_code）
// 约束：飞书画板不支持 font-family，也不支持文本混排；排版预设只调原生支持的
//       font_weight / italic / font_size / horizontal_align / vertical_align / text_color。
import { getPaperCardStyle, getPaperEdgeVis } from "./styles/render-paper.mjs";
import { texToPlain } from "./math-tex.mjs";

export const TYPOGRAPHY_PRESETS = {
  classic: {
    label: "经典层次（默认）",
    title: { font_weight: "bold", font_size: 17, italic: false },
    note: { font_weight: "regular", font_size: 14, italic: false },
    nodeMath: { font_weight: "regular", font_size: 16, italic: true },
    edge: { font_weight: "regular", font_size: 14, italic: false },
    container: { font_weight: "bold", font_size: 16, italic: false },
    legend: { font_weight: "regular", font_size: 14, italic: false },
  },
  academic: {
    label: "学术克制（变量斜体）",
    title: { font_weight: "bold", font_size: 16, italic: false },
    note: { font_weight: "regular", font_size: 14, italic: false },
    nodeMath: { font_weight: "regular", font_size: 16, italic: true },
    edge: { font_weight: "regular", font_size: 14, italic: true },
    container: { font_weight: "bold", font_size: 15, italic: false },
    legend: { font_weight: "regular", font_size: 14, italic: false },
  },
  compact: {
    label: "紧凑信息密度（全 14px 下限）",
    title: { font_weight: "bold", font_size: 14, italic: false },
    note: { font_weight: "regular", font_size: 14, italic: false },
    nodeMath: { font_weight: "regular", font_size: 14, italic: true },
    edge: { font_weight: "regular", font_size: 14, italic: false },
    container: { font_weight: "bold", font_size: 14, italic: false },
    legend: { font_weight: "regular", font_size: 14, italic: false },
  },
  presentation: {
    label: "汇报放大（远距可读）",
    title: { font_weight: "bold", font_size: 20, italic: false },
    note: { font_weight: "regular", font_size: 16, italic: false },
    nodeMath: { font_weight: "regular", font_size: 18, italic: true },
    edge: { font_weight: "bold", font_size: 16, italic: false },
    container: { font_weight: "bold", font_size: 18, italic: false },
    legend: { font_weight: "regular", font_size: 16, italic: false },
  },
};

function sanitizeId(raw, used) {
  let base = "n_" + String(raw || "x").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "n_x";
  if (used.has(base)) {
    let i = 2;
    while (used.has(`${base}_${i}`)) i += 1;
    base = `${base}_${i}`;
  }
  used.add(base);
  return base;
}

function plainText(s) {
  const raw = String(s == null ? "" : s);
  // 行内 $...$ 转纯文本（数学符号尽量可读，但不引入飞书无字形的 Unicode 下标）
  const replaced = raw.replace(/\$([^$]+)\$/g, (_, tex) => texToPlain(tex));
  return replaced
    .replace(/[₀₁₂₃₄₅₆₇₈₉ₙₜᵢ⁰ᵀ⊗∇∉⊂⊆∅∗⋆∘↔]/g, "")
    .trim();
}

function textObj(content, preset, color, align = "center") {
  return {
    text: String(content || ""),
    font_weight: preset.font_weight,
    font_size: Math.max(14, Math.round(preset.font_size)),
    italic: Boolean(preset.italic),
    underline: false,
    line_through: false,
    horizontal_align: align,
    vertical_align: "mid",
    angle: 0,
    text_color: color || "#1E293B",
    text_color_type: 1,
    text_background_color_type: 0,
    theme_text_color_code: -1,
    theme_text_background_color_code: -1,
  };
}

function styleObj({ fill, stroke, borderStyle = "solid", borderWidth = "narrow", hFlip = false }) {
  return {
    fill_color: fill || "#FFFFFF",
    fill_opacity: 100,
    border_color: stroke || "#8A97A6",
    border_style: borderStyle,
    border_width: borderWidth,
    border_opacity: 100,
    h_flip: hFlip,
    v_flip: false,
    theme_fill_color_code: -1,
    theme_border_color_code: -1,
  };
}

function shapeTypeFor(n, style) {
  if (n.kind === "decision") return "diamond";
  if (n.kind === "start" || n.kind === "end" || n.kind === "pill") return "round_rect2";
  if (n.kind === "op") return "ellipse";
  if (n.kind === "tensor") return "cube";
  if (n.kind === "trapezoid") return "trapezoid";
  if (n.kind === "tokens") return "round_rect";
  return style === "paper" ? "round_rect" : "round_rect";
}

function genericStyle(layout) {
  const p = layout.palette || {};
  return {
    fill: "#FFFFFF",
    stroke: p.cardStroke || p.accent || "#4E78D6",
    labelColor: p.text || "#172033",
    noteColor: p.note || "#6B778C",
    zoneFill: (p.zones && p.zones[0] && p.zones[0].fill) || "#EEF4FD",
    zoneStroke: (p.zones && p.zones[0] && p.zones[0].stroke) || "#CFE0F8",
    zoneText: p.containerText || "#4B5C75",
    mainStroke: p.mainStroke || p.accent || "#3B7BE0",
    auxStroke: p.auxStroke || "#7C8798",
  };
}

function edgeBorderWidth(vis) {
  if (!vis || !vis.width) return "narrow";
  if (vis.width >= 1.9) return "medium";
  if (vis.width >= 1.6) return "narrow";
  return "extra_narrow";
}

function dashToBorderStyle(dash) {
  if (!dash) return "solid";
  return /^2/.test(String(dash)) ? "dot" : "dash";
}

function nodeByRawId(layout) {
  const map = new Map();
  for (const n of layout.nodes || []) map.set(String(n.id), n);
  return map;
}

function snapFromPoints(node, pt, fallback) {
  if (!node || !pt) return fallback || "left";
  const tol = 4;
  if (Math.abs(pt[1] - node.y) <= tol) return "top";
  if (Math.abs(pt[1] - (node.y + node.h)) <= tol) return "bottom";
  if (Math.abs(pt[0] - node.x) <= tol) return "left";
  if (Math.abs(pt[0] - (node.x + node.w)) <= tol) return "right";
  const dxL = Math.abs(pt[0] - node.x), dxR = Math.abs(pt[0] - (node.x + node.w));
  const dyT = Math.abs(pt[1] - node.y), dyB = Math.abs(pt[1] - (node.y + node.h));
  const m = Math.min(dxL, dxR, dyT, dyB);
  if (m === dxL) return "left";
  if (m === dxR) return "right";
  if (m === dyT) return "top";
  return "bottom";
}

function relativePos(node, pt, snap) {
  if (!node) return { x: 0.5, y: 0.5 };
  let x = (pt[0] - node.x) / Math.max(1, node.w);
  let y = (pt[1] - node.y) / Math.max(1, node.h);
  if (snap === "left") x = 0;
  if (snap === "right") x = 1;
  if (snap === "top") y = 0;
  if (snap === "bottom") y = 1;
  return { x: Math.max(0, Math.min(1, Number(x.toFixed(4)))), y: Math.max(0, Math.min(1, Number(y.toFixed(4)))) };
}

// 平衡 <g>...</g> 提取：MathJax 公式组深度嵌套，非贪婪正则会在第一个 </g> 截断导致公式残缺
function extractBalancedGroups(svgText) {
  const out = [];
  const re = /<g\s+([^>]*data-icon-for="([^"]+)"[^>]*)>/g;
  let m;
  while ((m = re.exec(svgText)) !== null) {
    let depth = 1, pos = re.lastIndex;
    while (depth > 0 && pos < svgText.length) {
      const nextOpen = svgText.indexOf("<g", pos);
      const nextClose = svgText.indexOf("</g>", pos);
      if (nextClose < 0) break;
      if (nextOpen >= 0 && nextOpen < nextClose) { depth += 1; pos = nextOpen + 2; }
      else { depth -= 1; pos = nextClose + 4; }
    }
    out.push({ attrs: m[1], rawId: m[2], inner: svgText.slice(re.lastIndex, Math.max(re.lastIndex, pos - 4)) });
    re.lastIndex = pos;
  }
  return out;
}

function extractSvgOverlays(svgText, nativeIdByRaw) {
  const out = [];
  if (!svgText) return out;
  for (const { attrs, rawId, inner } of extractBalancedGroups(svgText)) {
    const nid = nativeIdByRaw.get(rawId);
    if (!nid) continue;
    const tr = /translate\(\s*([-\d.]+)[,\s]+([-\d.]+)\s*\)/.exec(attrs);
    const sc = /scale\(\s*([-\d.]+)(?:[,\s]+([-\d.]+))?\s*\)/.exec(attrs);
    const tx = tr ? Number(tr[1]) : 0, ty = tr ? Number(tr[2]) : 0;
    const sx = sc ? Number(sc[1]) : 1, sy = sc ? (sc[2] ? Number(sc[2]) : sx) : 1;
    const w = Math.max(4, Math.round(48 * sx));
    const h = Math.max(4, Math.round(48 * sy));
    out.push({
      id: `svg_${nid}`,
      type: "svg",
      x: Math.round(tx), y: Math.round(ty), width: w, height: h,
      svg: { svg_code: `<svg viewBox="0 0 48 48" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg">${inner}</svg>` },
    });
  }
  return out;
}

export function compileFeishuNative(layout, options = {}) {
  if (!layout || !Array.isArray(layout.nodes)) throw new Error("compileFeishuNative 需要有效的 layout 对象");
  const presetName = options.typographyPreset || "classic";
  const preset = TYPOGRAPHY_PRESETS[presetName] || TYPOGRAPHY_PRESETS.classic;
  const style = layout.style || "paper";
  const isPaper = style === "paper";
  const theme = layout.paperTheme || "neurips";
  const G = genericStyle(layout);
  const usedIds = new Set();
  const nativeId = new Map();
  for (const n of layout.nodes) nativeId.set(String(n.id), sanitizeId(n.id, usedIds));
  const nativeByRaw = new Map([...nativeId].map(([k, v]) => [k, v]));
  const nodeMap = nodeByRawId(layout);
  const nodes = [];

  // 1. 容器分区（底层可编辑矩形 + 原生标题文本，不用不可自定义的 section）
  (layout.containers || []).forEach((c, i) => {
    const id = sanitizeId(`zone_${c.id || i}`, usedIds);
    const fill = (isPaper && getPaperCardStyle({ colorRole: null, container: null }, { ...layout, paperTheme: theme }).fill) || G.zoneFill;
    const stroke = (isPaper && (getPaperCardStyle({ colorRole: null, container: null }, { ...layout, paperTheme: theme }).stroke)) || G.zoneStroke;
    nodes.push({
      id, type: "composite_shape",
      x: Math.round(c.x), y: Math.round(c.y),
      width: Math.round(c.w), height: Math.round(c.h),
      locked: false, z_index: 0,
      composite_shape: { type: "rect" },
      style: styleObj({ fill, stroke, borderStyle: c.panel ? "solid" : "dash", borderWidth: "extra_narrow" }),
    });
    const title = `${c.tag ? c.tag + " " : ""}${c.label || ""}`.trim();
    if (title) {
      nodes.push({
        id: sanitizeId(`zone_title_${c.id || i}`, usedIds),
        type: "text_shape",
        x: Math.round(c.x + 14), y: Math.round(c.y + 8),
        width: Math.max(60, Math.round((c.w || 200) - 28)), height: 28,
        locked: false, z_index: 3,
        text: textObj(title, preset.container, G.zoneText, "left"),
      });
    }
  });

  // 2. 节点卡片：原生形状 + 原生可编辑文字（标题 / 小注 / 数学纯文本 / tokens）
  for (const n of layout.nodes) {
    const nid = nativeId.get(String(n.id));
    const cs = isPaper ? getPaperCardStyle(n, layout) : { fill: G.fill, stroke: G.stroke, sw: n.focus ? 2 : 1.4, labelColor: G.labelColor, noteColor: G.noteColor };
    const parts = [];
    if (n.label) parts.push(plainText(n.label));
    if (n.note) parts.push(plainText(n.note));
    if (n.math) parts.push(plainText(texToPlain(n.math)));
    if (Array.isArray(n.tokens) && n.tokens.length) parts.push(n.tokens.map(plainText).join("  "));
    if (n.stackLabel) parts.push(n.stackLabel);
    const isMathPrimary = !n.label && Boolean(n.math);
    const tp = isMathPrimary ? preset.nodeMath : preset.title;
    nodes.push({
      id: nid, type: "composite_shape",
      x: Math.round(n.x), y: Math.round(n.y),
      width: Math.round(n.w), height: Math.round(n.h),
      locked: false, z_index: 2,
      composite_shape: { type: shapeTypeFor(n, style) },
      text: textObj(parts.join("\n"), tp, cs.labelColor, "center"),
      style: styleObj({
        fill: cs.fill, stroke: cs.stroke,
        borderWidth: cs.sw >= 1.9 ? "medium" : (cs.sw >= 1.5 ? "narrow" : "extra_narrow"),
        hFlip: n.kind === "trapezoid" && n.taper === "left",
      }),
    });
  }

  // 3. 连线：原生 connector + 端点附着绑定 + 原生三角箭头 + 原生可编辑 captions
  let boundCount = 0;
  for (const e of layout.edges || []) {
    const pts = e.points || [];
    if (pts.length < 2) continue;
    const vis = isPaper ? getPaperEdgeVis(e, theme) : {
      stroke: e.style === "aux" || e.style === "grad" ? G.auxStroke : G.mainStroke,
      width: 1.6, dash: (e.style === "aux" || e.style === "grad") ? "5 4" : "",
      labelColor: G.noteColor,
    };
    const fromNode = nodeMap.get(String(e.from));
    const toNode = nodeMap.get(String(e.to));
    const startPt = pts[0], endPt = pts[pts.length - 1];
    const startSnap = snapFromPoints(fromNode, startPt, "right");
    const endSnap = snapFromPoints(toNode, endPt, "left");
    // 官方契约：start/end 的 position 与 attached_object 二选一；绑定卡片后移动节点连线自动跟随
    const startInfo = { arrow_style: "none" };
    const endInfo = { arrow_style: e.isBranch ? "none" : "triangle_arrow" };
    if (fromNode && nativeId.has(String(e.from))) {
      startInfo.attached_object = { id: nativeId.get(String(e.from)), snap_to: startSnap, position: relativePos(fromNode, startPt, startSnap) };
      boundCount += 1;
    } else {
      startInfo.position = { x: startPt[0], y: startPt[1] };
    }
    if (toNode && nativeId.has(String(e.to))) {
      endInfo.attached_object = { id: nativeId.get(String(e.to)), snap_to: endSnap, position: relativePos(toNode, endPt, endSnap) };
      boundCount += 1;
    } else {
      endInfo.position = { x: endPt[0], y: endPt[1] };
    }
    const turning = pts.slice(1, -1).map((p) => ({ x: Number((p[0] - startPt[0]).toFixed(2)), y: Number((p[1] - startPt[1]).toFixed(2)) }));
    const cn = {
      id: sanitizeId(`edge_${e.id}`, usedIds),
      type: "connector",
      x: Math.round(Math.min(startPt[0], endPt[0], ...pts.map((p) => p[0]))),
      y: Math.round(Math.min(startPt[1], endPt[1], ...pts.map((p) => p[1]))),
      width: Math.max(1, Math.round(Math.max(startPt[0], endPt[0], ...pts.map((p) => p[0])) - Math.min(startPt[0], endPt[0], ...pts.map((p) => p[0])))),
      height: Math.max(1, Math.round(Math.max(startPt[1], endPt[1], ...pts.map((p) => p[1])) - Math.min(startPt[1], endPt[1], ...pts.map((p) => p[1])))),
      locked: false, z_index: 1,
      style: styleObj({
        fill: "#FFFFFF", stroke: vis.stroke,
        borderStyle: dashToBorderStyle(vis.dash), borderWidth: edgeBorderWidth(vis),
      }),
      connector: {
        start: startInfo, end: endInfo,
        shape: turning.length ? "right_angled_polyline" : "straight",
        turning_point: turning,
        specified_coordinate: true,
        caption_auto_direction: false,
      },
    };
    const label = plainText(e.label);
    if (label) cn.connector.captions = { data: [textObj(label, preset.edge, vis.labelColor || G.noteColor, "center")] };
    nodes.push(cn);
  }

  // 4. 图例与自由文本（原生 text_shape）
  (layout.legend || []).forEach((l, i) => {
    const x = Number((layout.legendGeom && layout.legendGeom[i] && layout.legendGeom[i].x) || 56);
    const y = Number((layout.legendGeom && layout.legendGeom[i] && layout.legendGeom[i].y) || 36);
    nodes.push({
      id: sanitizeId(`legend_${i}`, usedIds), type: "text_shape",
      x: Math.round(x), y: Math.round(y), width: 160, height: 24,
      locked: false, z_index: 3,
      text: textObj(plainText(l.label), preset.legend, G.noteColor, "left"),
    });
  });
  (layout.freeTexts || []).forEach((ft, i) => {
    nodes.push({
      id: sanitizeId(`free_${i}`, usedIds), type: "text_shape",
      x: Math.round(ft.x), y: Math.round(ft.y - (ft.size || 16)),
      width: 260, height: Math.max(24, Math.round((ft.size || 16) * 1.6)),
      locked: false, z_index: 3,
      text: textObj(plainText(ft.text), preset.title, G.labelColor, ft.align === "center" ? "center" : "left"),
    });
  });

  // 5. 图标与数学矢量轮廓：作为独立可选中的 svg 节点附加（有 SVG 源时）
  const svgNodes = options.svgText ? extractSvgOverlays(options.svgText, nativeByRaw) : [];
  for (const s of svgNodes) {
    if (!usedIds.has(s.id)) { usedIds.add(s.id); nodes.push(s); }
  }

  const textEditable = nodes.filter((n) => (n.text && n.text.text) || (n.connector && n.connector.captions)).length;
  const connectors = nodes.filter((n) => n.type === "connector");
  return {
    nodes,
    meta: {
      compiler: "feishu-native v2.8",
      typographyPreset: presetName,
      typographyFields: ["font_weight", "italic", "font_size", "horizontal_align", "vertical_align", "text_color"],
      fontFamilySupportedByFeishu: false,
      totalNodes: nodes.length,
      compositeShapes: nodes.filter((n) => n.type === "composite_shape").length,
      textShapes: nodes.filter((n) => n.type === "text_shape").length,
      connectors: connectors.length,
      boundEndpoints: boundCount,
      arrowConnectors: connectors.filter((c) => c.connector.end.arrow_style !== "none").length,
      svgNodes: svgNodes.length,
      editableTextNodes: textEditable,
      editableRatio: Number((textEditable / Math.max(1, nodes.length)).toFixed(3)),
    },
  };
}
