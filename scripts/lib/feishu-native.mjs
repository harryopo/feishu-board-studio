// feishu-native.mjs — 从 layout.json + 门禁通过的 SVG 编译飞书 OpenAPI 原生可编辑节点
// 核心目标：保住飞书画板的「原生可编辑」特性，同时保证写入飞书的视觉与本地门禁通过的预览一致。
// 契约依据（均经本机 @larksuite/whiteboard-cli 0.2.13 转换输出与源码实测核对）：
//   - composite_shape: { type } + style + 可选原生 text（框内主标题跟随卡片移动，双击即可改字）
//   - text_shape: { text: TextObj }，文字顶部 y ≈ 基线 baseline - font_size * 1.0724（与 whiteboard-cli 输出一致）
//   - connector:
//       · 折点字段名为 turning_points（复数），坐标为相对节点左上角 (x, y) 的偏移，节点 (x, y) = 折线包围盒 minX/minY
//       · 端点绑定：start/end.attached_object = { id, snap_to, position:{x,y} }（与同级 position 二选一），拖动卡片连线自动跟随
//       · 仅当端点几何落在卡片边框附近才绑定 attached_object；母线支线悬空端点与时序生命线消息使用精确绝对 position
//       · 原生三角箭头 arrow_style: "triangle_arrow"、原生连线文字 captions.data；同步输出官方 start_object / end_object
//   - svg: { svg_code }（viewBox 置首属性 + xmlns）；图标保留原 <g> 的 fill/stroke 防黑块，公式按精确 data-vb 换算 viewBox
// 约束：飞书画板唯一字体 Noto Sans SC、不支持 font-family 与文本混排；排版预设只调原生 Text 字段。
// 图层顺序：底层框/母线/生命线 → 流向连线 → 卡片 composite_shape → 图标/公式/文字覆盖层（文字永不被底框或线遮挡）。
import { getPaperCardStyle, getPaperEdgeVis, getPaperPalette, paperLegendGeom } from "./styles/render-paper.mjs";
import { getThemedSpec, getThemedNodeColors, LAYER_ARROW_COLORS } from "./styles/render-themed.mjs";
import { layerArrowPoints } from "./layer-arrows.mjs";
import { edgeVisual } from "./styles/specs.mjs";
import { texToPlain, renderMath, renderRich, hasLatexSourceLeak } from "./math-tex.mjs";
import { flattenMathGroupToSvg } from "./svg-flatten.mjs";
import { estWidth } from "./geometry.mjs";
import { resolveIcon } from "./icons.mjs";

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

const SAFE_OP = ["+", "⊕", "⊙", "×", "-", "C"];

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

// 零源码门禁分级：含公式痕迹（$、反斜杠宏、花括号）的文本走完整 hasLatexSourceLeak；
// IR 纯文本字段（标题/小注/连线 caption）里的下划线是蛇形命名字面量（如 mc_event），不是公式下标源码，
// 这类文本只检查硬源码标记（反斜杠宏、裸上标、宏名粘连），避免误把普通标识符整图拦截丢弃。
function nativeTextHasLeak(t) {
  if (/\$|\\[a-zA-Z]|\{|\}/.test(t)) return hasLatexSourceLeak(t);
  return /\\[a-zA-Z]{2,}/.test(t) || /\^[A-Za-z0-9]/.test(t)
    || /\b(frac|dfrac|tfrac|sqrt|tilde|hat|overline|widehat|mathcal|mathrm|mathbf|operatorname)\b/.test(t);
}

function plainText(s) {
  const raw = String(s == null ? "" : s);
  let replaced = raw.replace(/\$([^$]+)\$/g, (_, tex) => texToPlain(tex));
  if (/\\[a-zA-Z]+/.test(replaced)) replaced = texToPlain(replaced);
  return replaced
    .replace(/[₀₁₂₃₄₅₆₇₈₉ₙₜᵢ⁰ᵀ⊗∇∉⊂⊆∅∗⋆∘↔]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

// 将一条 LaTeX 公式通过 MathJax 即时渲染为飞书原生矢量 svg 节点（不依赖外部传入 svgText，绝不回退为源码文本）
function buildMathVectorNode(key, idHandle, tex, leftX, baselineY, sizePx, color) {
  const r = renderMath(tex, { x: leftX, baselineY, sizePx, align: "left", color, dataAttrs: "" });
  if (!r.svg.startsWith("<g")) {
    // 仅当 MathJax 完全不可用时兜底为已清洗的纯文本（texToPlain 保证零宏名）
    return {
      type: "text_fallback",
      node: {
        id: idHandle, type: "text_shape",
        x: Math.round(leftX), y: Math.round(baselineY - sizePx * 1.2), width: Math.max(24, Math.ceil(r.width + 8)), height: 24, locked: false,
        text: textObj(plainText(tex), { font_weight: "regular", font_size: Math.max(14, Math.round(sizePx)), italic: true }, color, "left", "mid"),
      },
    };
  }
  const openEnd = r.svg.indexOf(">") + 1;
  const attrsStr = r.svg.slice(3, openEnd - 1);
  const inner = r.svg.slice(openEnd, r.svg.lastIndexOf("</g>"));
  const vb = (/data-vb="([-\d.\s]+)"/.exec(attrsStr) || [])[1];
  const vbParts = vb ? vb.trim().split(/\s+/).map(Number) : null;
  if (!vbParts || vbParts.length !== 4) return null;
  const flat = flattenMathGroupToSvg({
    innerHtml: inner,
    outerTransform: (/transform="([^"]+)"/.exec(attrsStr) || ["", ""])[1],
    viewBox: vbParts,
    defaultFill: color || "#1E293B",
  });
  if (!flat || !flat.pathCount) return null;
  void key;
  return { type: "svg_node", node: { id: idHandle, type: "svg", x: flat.x, y: flat.y, width: flat.width, height: flat.height, locked: false, svg: { svg_code: flat.svgCode } } };
}

// 将含 $...$ 行内公式的混排文本拆为「飞书原生可编辑纯文本段 + 矢量公式 svg 段」，按精确基线横向对齐
function pushRichLineNodes(text, opts) {
  const { baseKey, nId, boxX, boxW, baselineY, sizePx, color, fontWeight, align, preset } = opts;
  const r = renderRich(text, { x: 0, baselineY: 0, sizePx, weight: fontWeight, color, align: "left" });
  const runs = r.runs || [];
  const startX = align === "center" ? (boxX + (boxW - r.width) / 2) : align === "right" ? (boxX + boxW - r.width) : boxX;
  runs.forEach((run, idx) => {
    const segX = startX + run.x;
    if (run.type === "math") {
      const customMid = opts.mathIdBase ? `${opts.mathIdBase}_${idx}` : `mvec_${nId}_${idx}`;
      const mv = buildMathVectorNode(`${baseKey}_${idx}`, customMid, run.tex, segX, baselineY, sizePx, color);
      if (mv && mv.type === "svg_node") opts.mathMap.set(`${opts.mathMapKeyPrefix}_${idx}`, mv.node);
      else if (mv) opts.layerTop.push(mv.node);
    } else if (run.text && run.text.trim()) {
      opts.layerTop.push({
        id: sanitizeId(`${baseKey}_txt_${idx}`, opts.usedIds),
        type: "text_shape",
        x: Math.round(segX - 2), y: Math.round(baselineY - sizePx * 1.25),
        width: Math.max(14, Math.ceil(run.width + 12)), height: Math.max(22, Math.ceil(sizePx * 1.5)), locked: false,
        text: textObj(plainText(run.text), { ...preset, font_size: Math.max(14, Math.round(sizePx)), font_weight: Number(fontWeight) >= 600 ? "bold" : "regular", italic: false }, color, "left", "mid"),
      });
    }
  });
}

function textObj(content, preset, color, align = "center", valign = "mid") {
  return {
    text: String(content == null ? "" : content),
    font_weight: preset.font_weight === "bold" ? "bold" : "regular",
    font_size: Math.max(14, Math.round(preset.font_size)),
    italic: Boolean(preset.italic),
    underline: false,
    line_through: false,
    horizontal_align: align,
    vertical_align: valign,
    angle: 0,
    text_color: color || "#1E293B",
    text_color_type: 1,
    text_background_color_type: 0,
    theme_text_color_code: -1,
    theme_text_background_color_code: -1,
  };
}

function styleObj({ fill, stroke, borderStyle = "solid", borderWidth = "narrow", fillOpacity = 100, hFlip = false, noFill = false }) {
  if (noFill) {
    // 飞书后端实测：connector 连线禁止携带 fill_color 等填充字段（否则整批报 2890002），只输出描边属性
    return {
      border_color: stroke || "#8A97A6",
      border_color_type: 1,
      border_style: stroke && borderStyle !== "none" ? borderStyle : "none",
      border_width: borderWidth,
      border_opacity: 100,
    };
  }
  return {
    fill_color: fill || "#FFFFFF",
    fill_opacity: fillOpacity,
    fill_color_type: 1,
    border_color: stroke || "#8A97A6",
    border_color_type: 1,
    border_style: stroke && borderStyle !== "none" ? borderStyle : "none",
    border_width: borderWidth,
    border_opacity: 100,
    h_flip: Boolean(hFlip),
    v_flip: false,
  };
}

function shapeTypeFor(n) {
  if (n.kind === "decision") return "diamond";
  if (n.kind === "start" || n.kind === "end" || n.kind === "pill") return "round_rect2";
  if (n.kind === "op") return "ellipse";
  if (n.kind === "tensor") return "cube";
  if (n.kind === "trapezoid") return "trapezoid";
  return "round_rect";
}

function edgeBorderWidth(vis) {
  if (!vis || !vis.width) return "narrow";
  if (vis.width >= 2.8) return "medium";
  if (vis.width >= 1.5) return "narrow";
  return "extra_narrow";
}

function dashToBorderStyle(dash) {
  if (!dash) return "solid";
  return /^2/.test(String(dash)) ? "dot" : "dash";
}

function cleanPoly(pts) {
  const out = [];
  for (const p of pts || []) {
    const q = [Number(p[0]), Number(p[1])];
    if (!out.length || Math.abs(out[out.length - 1][0] - q[0]) > 0.5 || Math.abs(out[out.length - 1][1] - q[1]) > 0.5) out.push(q);
  }
  for (let i = out.length - 2; i >= 1; i -= 1) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    if ((Math.abs(a[0] - b[0]) <= 0.5 && Math.abs(b[0] - c[0]) <= 0.5) || (Math.abs(a[1] - b[1]) <= 0.5 && Math.abs(b[1] - c[1]) <= 0.5)) out.splice(i, 1);
  }
  return out;
}

function snapFromPoints(node, pt, fallback) {
  if (!node || !pt) return fallback || "left";
  const tol = 6;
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

function pointOnNodeBorder(node, pt, tol = 8) {
  if (!node || !pt) return false;
  const [x, y] = pt;
  if (x < node.x - tol || x > node.x + node.w + tol || y < node.y - tol || y > node.y + node.h + tol) return false;
  const d = Math.min(Math.abs(x - node.x), Math.abs(x - (node.x + node.w)), Math.abs(y - node.y), Math.abs(y - (node.y + node.h)));
  return d <= tol;
}

function buildConnectorNode({ id, pts, stroke, startNode, endNode, endArrow, captionLabel, preset, labelColor, dash, borderWidth, width }) {
  const clean = cleanPoly(pts);
  if (clean.length < 2) return null;
  const xs = clean.map((p) => p[0]), ys = clean.map((p) => p[1]);
  const x = Math.round(Math.min(...xs)), y = Math.round(Math.min(...ys));
  const widthBox = Math.max(1, Math.round(Math.max(...xs) - x));
  const heightBox = Math.max(1, Math.round(Math.max(...ys) - y));
  const turning = clean.slice(1, -1).map((p) => ({ x: Number((p[0] - x).toFixed(2)), y: Number((p[1] - y).toFixed(2)) }));
  const startPt = clean[0], endPt = clean[clean.length - 1];

  const startInfo = { arrow_style: "none" };
  const endInfo = { arrow_style: endArrow ? "triangle_arrow" : "none" };
  if (startNode && pointOnNodeBorder(startNode, startPt)) {
    const snap = snapFromPoints(startNode, startPt, "right");
    startInfo.attached_object = { id: startNode._nid, snap_to: snap, position: relativePos(startNode, startPt, snap) };
  } else {
    startInfo.position = { x: Math.round(startPt[0] * 100) / 100, y: Math.round(startPt[1] * 100) / 100 };
  }
  if (endNode && pointOnNodeBorder(endNode, endPt)) {
    const snap = snapFromPoints(endNode, endPt, "left");
    endInfo.attached_object = { id: endNode._nid, snap_to: snap, position: relativePos(endNode, endPt, snap) };
  } else {
    endInfo.position = { x: Math.round(endPt[0] * 100) / 100, y: Math.round(endPt[1] * 100) / 100 };
  }

  const conn = {
    start: startInfo,
    end: endInfo,
    shape: turning.length ? "right_angled_polyline" : "straight",
    caption_auto_direction: false,
    specified_coordinate: true,
  };
  if (turning.length) conn.turning_points = turning;
  if (startInfo.attached_object) conn.start_object = { ...startInfo.attached_object, position: { ...startInfo.attached_object.position } };
  if (endInfo.attached_object) conn.end_object = { ...endInfo.attached_object, position: { ...endInfo.attached_object.position } };

  const label = plainText(captionLabel);
  if (label) {
    conn.captions = { data: [textObj(label, preset.edge, labelColor || "#475569", "left", "top")] };
    conn.caption_position = 0.5;
  }

  return {
    id,
    type: "connector",
    x, y, width: widthBox, height: heightBox,
    locked: false,
    style: styleObj({ stroke, borderStyle: dashToBorderStyle(dash), borderWidth: borderWidth || edgeBorderWidth({ width }), noFill: true }),
    connector: conn,
  };
}

// verdict / state 角标原生节点：飞书画板原生形状没有勾 / 叉 / 星 / 雪花 / 火焰基元，
// 复用与图标、公式矢量同构的原生 svg 节点载体（type=svg + svg_code），几何与颜色严格对齐本地
// render-paper.pushCornerMarks；svg 不进入可编辑文本集合，不污染零源码门禁与文字可编辑性统计。
// 决策依据：飞书 OpenAPI 契约只有 composite_shape / text_shape / connector / svg 四类节点（见本文件头部契约注释），
// 不臆造任何原生字段；IconPark 图标解析失败时返回 null，由调用方计入 skippedCornerMarks 而不是编译崩溃。
function buildVerdictStateNode(n, mark, usedIds) {
  const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
  const bx = Math.round(n.x + n.w - (isPill ? 32 : 28));
  const by = isPill ? Math.round(n.y + n.h / 2 - 10) : Math.round(n.y + 8);
  if (mark === "good") {
    // 纯矢量折线勾（与本地一致，不用带圈底图标，避免误读为 ⊗ 算子）
    const svgCode = `<svg viewBox="0 0 20 20" width="18" height="18" xmlns="http://www.w3.org/2000/svg"><polyline points="2,10 7,15 17,3" fill="none" stroke="#15803D" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    return { kind: "verdict", node: { id: sanitizeId(`verdict_${n.id}`, usedIds), type: "svg", x: bx, y: by, width: 18, height: 18, locked: false, svg: { svg_code: svgCode } } };
  }
  if (mark === "bad") {
    const svgCode = `<svg viewBox="0 0 20 20" width="18" height="18" xmlns="http://www.w3.org/2000/svg"><polyline points="3,3 16,16" fill="none" stroke="#B91C1C" stroke-width="2.4" stroke-linecap="round"/><polyline points="16,3 3,16" fill="none" stroke="#B91C1C" stroke-width="2.4" stroke-linecap="round"/></svg>`;
    return { kind: "verdict", node: { id: sanitizeId(`verdict_${n.id}`, usedIds), type: "svg", x: bx, y: by, width: 18, height: 18, locked: false, svg: { svg_code: svgCode } } };
  }
  const iconMap = {
    star: { key: "star", color: "#B45309", box: 18, dx: 0, dy: 0, group: "verdict" },
    frozen: { key: "snowflake", color: "#475569", box: 17, dx: 1, dy: 1, group: "state" },
    trainable: { key: "fire", color: "#C2610C", box: 17, dx: 1, dy: 1, group: "state" },
  };
  const cfg = iconMap[mark];
  if (!cfg) return null;
  let ic;
  try {
    ic = resolveIcon(cfg.key, { color: cfg.color });
  } catch (e) {
    return null;
  }
  const svgCode = `<svg viewBox="0 0 ${ic.baseSize} ${ic.baseSize}" width="${cfg.box}" height="${cfg.box}" xmlns="http://www.w3.org/2000/svg">${ic.inner}</svg>`;
  return { kind: cfg.group, node: { id: sanitizeId(`${mark}_${n.id}`, usedIds), type: "svg", x: bx + cfg.dx, y: by + cfg.dy, width: cfg.box, height: cfg.box, locked: false, svg: { svg_code: svgCode } } };
}

function extractBlockGroups(svgText) {
  const out = [];
  if (!svgText) return out;
  const openRe = /<g\b[^>]*>/g;
  let m;
  while ((m = openRe.exec(svgText)) !== null) {
    const openTag = m[0];
    const isIcon = /data-icon-for="([^"]+)"/.test(openTag);
    const isMath = /\bdata-math="1"/.test(openTag) && /data-math-kind="block"/.test(openTag);
    if (!isIcon && !isMath) continue;
    let depth = 1, pos = openRe.lastIndex;
    while (depth > 0 && pos < svgText.length) {
      const nextOpen = svgText.indexOf("<g", pos);
      const nextClose = svgText.indexOf("</g>", pos);
      if (nextClose < 0) break;
      if (nextOpen >= 0 && nextOpen < nextClose) { depth += 1; pos = nextOpen + 2; }
      else { depth -= 1; pos = nextClose + 4; }
    }
    if (depth !== 0) break;
    const iconMatch = /data-icon-for="([^"]+)"/.exec(openTag);
    const fillAttrs = [];
    for (const k of ["fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin"]) {
      const am = new RegExp(`\\b${k}="([^"]*)"`).exec(openTag);
      if (am) fillAttrs.push(`${k}="${am[1]}"`);
    }
    out.push({
      kind: isIcon ? "icon" : "math",
      rawId: iconMatch ? iconMatch[1] : null,
      attrs: openTag,
      inner: svgText.slice(openRe.lastIndex, Math.max(openRe.lastIndex, pos - 4)),
      fillAttrStr: fillAttrs.length ? " " + fillAttrs.join(" ") : ' stroke="none"',
    });
    openRe.lastIndex = pos;
  }
  return out;
}

function parseTransform(tStr) {
  const tr = /translate\(\s*([-\d.eE]+)[,\s]+([-\d.eE]+)\s*\)/.exec(tStr || "");
  const sc = /scale\(\s*([-\d.eE]+)(?:[,\s]+([-\d.eE]+))?\s*\)/.exec(tStr || "");
  return {
    tx: tr ? Number(tr[1]) : 0,
    ty: tr ? Number(tr[2]) : 0,
    sx: sc ? Number(sc[1]) : 1,
    sy: sc ? (sc[2] != null ? Number(sc[2]) : Number(sc[1])) : 1,
  };
}

function compileSvgOverlays(svgText, nativeIdByRaw) {
  const groups = extractBlockGroups(svgText);
  const iconNodes = [];
  const mathByNodeId = new Map();
  let iconCount = 0, mathCount = 0;

  for (const g of groups) {
    if (g.kind === "icon") {
      const nid = nativeIdByRaw.get(String(g.rawId));
      if (!nid) continue;
      const { tx, ty, sx, sy } = parseTransform(g.attrs);
      const baseSize = Number((/data-icon-base="(\d+)"/.exec(g.attrs) || [])[1] || 48);
      const w = Math.max(4, Math.round(baseSize * sx));
      const h = Math.max(4, Math.round(baseSize * sy));
      iconCount += 1;
      iconNodes.push({
        id: `svg_${nid}`,
        type: "svg",
        x: Math.round(tx), y: Math.round(ty), width: w, height: h,
        locked: false,
        svg: { svg_code: `<svg viewBox="0 0 ${baseSize} ${baseSize}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><g${g.fillAttrStr}>${g.inner}</g></svg>` },
      });
    } else {
      const mFor = /data-math-for="([^"]+)"/.exec(g.attrs);
      if (!mFor || mathByNodeId.has(mFor[1])) continue;
      const vb = (/data-vb="([-\d.\s]+)"/.exec(g.attrs) || [])[1];
      const vbParts = vb ? vb.trim().split(/\s+/).map(Number) : null;
      if (!vbParts || vbParts.length !== 4 || !vbParts.every(Number.isFinite)) continue;
      const defFillM = /\bfill="([^"]+)"/.exec(g.attrs);
      const flat = flattenMathGroupToSvg({
        innerHtml: g.inner,
        outerTransform: (/transform="([^"]+)"/.exec(g.attrs) || ["", ""])[1],
        viewBox: vbParts,
        defaultFill: (defFillM && defFillM[1]) || "#1E293B",
      });
      if (!flat || !flat.pathCount) continue;
      mathCount += 1;
      mathByNodeId.set(mFor[1], {
        id: `math_${nativeIdByRaw.get(mFor[1]) || "n"}`,
        type: "svg",
        x: flat.x, y: flat.y, width: flat.width, height: flat.height,
        locked: false,
        svg: { svg_code: flat.svgCode },
      });
    }
  }
  return { iconNodes, mathByNodeId, iconCount, mathCount };
}

function notePlacement(n, style) {
  if (style === "claude") return { x: n.x + 10, y: Math.round(n.y + n.h - 30), w: Math.max(40, n.w - 20), align: "center" };
  if (style === "editorial") return { x: n.x + 16, y: Math.round(n.y + n.h - 34), w: Math.max(40, n.w - 32), align: "left" };
  if (style === "notion") return { x: n.x + 70, y: Math.round(n.y + n.h - 32), w: Math.max(40, n.w - 80), align: "left" };
  if (style === "paper") {
    const hasIcon = Boolean(n.glyph || n.hasExplicitIcon || (n.icon && n.icon !== "box"));
    const tx = n.kind === "trapezoid"
      ? (n.x + (n.taper === "left" ? 44 : 16) + (hasIcon ? 26 : 0))
      : (n.glyph ? n.x + 62 : hasIcon ? n.x + 44 : n.x + 16);
    const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
    // 药丸高度紧凑，小注放在下半行（顶部 n.y + h/2 - 1）；普通卡片小注放在 y + 39
    const ny = isPill ? Math.round(n.y + Math.round(n.h / 2) - 1) : Math.round(n.y + 39);
    return { x: Math.round(tx), y: ny, w: Math.max(40, Math.round(n.x + n.w - tx - 10)), align: n.glyph || isPill ? "left" : "left" };
  }
  return { x: Math.round(n.x + 68), y: Math.round(n.y + 64 - 15), w: Math.max(40, Math.round(n.w - 80)), align: "left" };
}

export function compileFeishuNative(layout, options = {}) {
  if (!layout || !Array.isArray(layout.nodes)) throw new Error("compileFeishuNative 需要有效的 layout 对象");
  const presetName = options.typographyPreset || "classic";
  const preset = TYPOGRAPHY_PRESETS[presetName] || TYPOGRAPHY_PRESETS.classic;
  const style = layout.style || "pure-arch";
  const isPaper = style === "paper";
  const isPure = style === "pure-arch";
  const isSeq = layout.kind === "sequence";
  const theme = layout.paperTheme || "neurips";
  const paperPal = getPaperPalette(theme, layout.customPalette);
  const themedSpec = !isPaper && !isPure ? getThemedSpec(style) : null;
  const P = layout.palette || { accent: "#3B7BE0", mainStroke: "#3B7BE0", auxStroke: "#7C8798", cardStroke: "#4E78D6", text: "#172033", note: "#6B778C", containerText: "#4B5C75", zones: [{ fill: "#EEF4FD", stroke: "#CFE0F8", bar: "#3B7BE0" }], pillFill: "#EEF4FD", decisionFill: "#FCF7EC", decisionStroke: "#C9953C" };

  const usedIds = new Set();
  const nativeIdByRaw = new Map();
  const nodeByRaw = new Map();
  for (const n of layout.nodes) {
    const nid = sanitizeId(n.id, usedIds);
    nativeIdByRaw.set(String(n.id), nid);
    nodeByRaw.set(String(n.id), n);
  }
  // 给节点附上原生 id 用于 attached_object 绑定（不污染原对象时写入副本）
  const cardNodes = layout.nodes.map((n) => ({ ...n, _nid: nativeIdByRaw.get(String(n.id)) }));

  const paletteMain = isPaper ? "#334155" : (isPure ? P.mainStroke : (themedSpec && edgeVisual({ style: "main" }, themedSpec, layout) && edgeVisual({ style: "main" }, themedSpec, layout).stroke)) || "#3B7BE0";
  const overlays = compileSvgOverlays(options.svgText || "", nativeIdByRaw);

  const layerBase = [];   // 底层框/母线/生命线/激活条
  // 深色画布风格（如 blueprint 深海蓝 #0B223D）：飞书画板默认白底，若不铺整张画布底色，
  // 专为深底设计的浅色标题/副标题/连线标签（如 #EAF8FF / #8FD8FF）落在白底上会近乎隐形。
  // 在最底层 layerBase 首位铺一张与本地 SVG 画布尺寸一致的原生底色框（边框与底色同色不显外框）。
  if (themedSpec && themedSpec.bg) {
    const hex = String(themedSpec.bg).replace("#", "");
    const r = parseInt(hex.slice(0, 2), 16) / 255, g = parseInt(hex.slice(2, 4), 16) / 255, b = parseInt(hex.slice(4, 6), 16) / 255;
    const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (Number.isFinite(lum) && lum < 0.35) {
      const cw = Math.max(200, Math.round(layout.width || 1200));
      const ch = Math.max(200, Math.round(layout.height || 800));
      layerBase.push({
        id: sanitizeId("canvas_bg", usedIds), type: "composite_shape",
        x: 0, y: 0, width: cw, height: ch, locked: false,
        composite_shape: { type: "rect" },
        text: textObj("", preset.note, "#FFFFFF", "center", "mid"),
        style: styleObj({ fill: themedSpec.bg, stroke: themedSpec.bg, borderWidth: "extra_narrow" }),
      });
    }
  }
  const layerEdges = [];  // 流向连线
  const layerCards = [];  // 卡片 composite_shape
  const layerTop = [];    // 覆盖层：图标、公式、小注、容器标题、图例、主副标题、自由文本

  // —— layerBase ——
  if (isSeq && layout.sequence) {
    const S = layout.sequence;
    const headBottom = layout.nodes.length ? Math.min(...layout.nodes.map((n) => n.y + n.h)) : 216;
    for (const [i, ll] of (S.lifelines || []).entries()) {
      layerBase.push(buildConnectorNode({
        id: sanitizeId(`life_${i}`, usedIds), pts: [[ll.x, headBottom], [ll.x, S.lifeBottom]],
        stroke: (themedSpec && themedSpec.seqLife) || "#C9CFD8", startNode: null, endNode: null,
        endArrow: false, captionLabel: "", preset, dash: "6 6", borderWidth: "extra_narrow",
      }));
    }
    for (const [i, l] of (S.loops || []).entries()) {
      layerBase.push({
        id: sanitizeId(`loop_box_${i}`, usedIds), type: "composite_shape",
        x: Math.round(l.x1), y: Math.round(l.y1), width: Math.max(20, Math.round(l.x2 - l.x1)), height: Math.max(20, Math.round(l.y2 - l.y1)), locked: false,
        composite_shape: { type: "rect" },
        style: styleObj({ fill: "#FFFFFF", fillOpacity: 0, stroke: paletteMain, borderStyle: "solid", borderWidth: "extra_narrow" }),
      });
    }
  }

  for (const c of (layout.containers || [])) {
    let fill, stroke, bStyle, fillOpacity = 100, titleColor;
    if (isPaper) {
      const ci = (c.colorIndex || 0) % 4;
      fill = c.fill || "#FFFFFF";
      stroke = (paperPal.zoneStrokes && paperPal.zoneStrokes[ci]) || "#94A3B8";
      bStyle = c.panel ? "solid" : "dash";
      titleColor = (paperPal.zoneTexts && paperPal.zoneTexts[ci]) || "#475569";
    } else if (isPure) {
      const zones = P.zones || [{ fill: "#EEF4FD", stroke: "#CFE0F8" }];
      const z = zones[((c.colorIndex || 0) % zones.length + zones.length) % zones.length];
      fill = z.fill; stroke = z.stroke; bStyle = "solid";
      titleColor = P.containerText || "#4B5C75";
    } else {
      fill = themedSpec.zoneFill; stroke = themedSpec.zoneStroke; bStyle = themedSpec.zoneDash ? "dash" : "solid";
      fillOpacity = themedSpec.zoneFill === "none" ? 0 : 100;
      titleColor = themedSpec.zoneText;
    }
    layerBase.push({
      id: sanitizeId(`zone_${c.id || 0}`, usedIds), type: "composite_shape",
      x: Math.round(c.x), y: Math.round(c.y), width: Math.max(4, Math.round(c.w)), height: Math.max(4, Math.round(c.h)), locked: false,
      composite_shape: { type: "round_rect" },
      style: styleObj({ fill, stroke, borderStyle: bStyle, borderWidth: "extra_narrow", fillOpacity }),
    });
    const title = `${c.tag ? c.tag + " " : ""}${c.label || ""}`.trim();
    if (title) {
      layerTop.push({
        id: sanitizeId(`zone_title_${c.id || 0}`, usedIds), type: "text_shape",
        x: Math.round(c.x + 14), y: Math.round(c.y + 10), width: Math.max(80, Math.round(c.w - 28)), height: 28, locked: false,
        text: textObj(plainText(title), preset.container, titleColor, "left", "mid"),
      });
    }
  }

  if (isSeq && layout.sequence) {
    const S = layout.sequence;
    for (const [i, a] of (S.activations || []).entries()) {
      layerBase.push({
        id: sanitizeId(`act_${i}`, usedIds), type: "composite_shape",
        x: Math.round(a.cx - 4), y: Math.round(a.y1), width: 8, height: Math.max(12, Math.round(a.y2 - a.y1)), locked: false,
        composite_shape: { type: "rect" },
        style: styleObj({ fill: (themedSpec && themedSpec.seqActFill) || "#E3EDFB", stroke: (themedSpec && themedSpec.seqActStroke) || "#4E78D6", borderWidth: "extra_narrow" }),
      });
    }
    for (const [i, l] of (S.loops || []).entries()) {
      const tabW = Math.max(80, Math.round(l.tabW || 140));
      layerBase.push({
        id: sanitizeId(`loop_tab_${i}`, usedIds), type: "composite_shape",
        x: Math.round(l.x1), y: Math.round(l.y1), width: tabW, height: 30, locked: false,
        composite_shape: { type: "rect" },
        style: styleObj({ fill: "#3B7BE0", borderStyle: "none" }),
      });
      layerTop.push({
        id: sanitizeId(`loop_label_${i}`, usedIds), type: "text_shape",
        x: Math.round(l.x1 + 12), y: Math.round(l.y1 + 3), width: tabW - 16, height: 24, locked: false,
        text: textObj(plainText(l.label), preset.container, "#FFFFFF", "left", "mid"),
      });
    }
  }

  let busCount = 0;
  let badgeCount = 0, verdictCount = 0, stateCount = 0, skippedCornerMarks = 0;
  for (const b of (layout.busBars || [])) {
    const cn = buildConnectorNode({
      id: sanitizeId(`bus_${busCount}`, usedIds), pts: b.points, stroke: paletteMain,
      startNode: null, endNode: null, endArrow: false, captionLabel: "",
      preset, dash: "", borderWidth: "narrow", width: 2.2,
    });
    if (cn) { layerBase.push(cn); busCount += 1; }
  }

  // —— 层级间大/粗/宽箭头（混合连线模式）：用原生 svg 节点保形 ——
  let layerArrowCount = 0;
  for (const a of (layout.layerArrows || [])) {
    let fill = "#E4E7EC", stroke = "#4F5D75";
    if (isPaper) {
      const pal = getPaperPalette(theme, layout.customPalette);
      const tb = (pal.tints && pal.tints.blue) || { fill: "#F3F4F6", stroke: "#475569" };
      const pp = (h) => { const s = String(h || "#000000").replace("#", ""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
      const pa = pp(tb.fill), pb = pp(tb.stroke);
      fill = `#${pa.map((v, i) => Math.max(0, Math.min(255, Math.round(v + (pb[i] - v) * 0.12))).toString(16).padStart(2, "0")).join("")}`;
      stroke = tb.stroke;
    } else if (isPure) {
      fill = "#EEF4FE"; stroke = P.mainStroke || "#3B7BE0";
    } else {
      const ac = LAYER_ARROW_COLORS[style] || LAYER_ARROW_COLORS.editorial;
      fill = ac.fill; stroke = ac.stroke;
    }
    const pts = layerArrowPoints(a);
    const minX = Math.min(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1]));
    const w = Math.round(Math.max(...pts.map((p) => p[0])) - minX);
    const h = Math.round(Math.max(...pts.map((p) => p[1])) - minY);
    const ptsStr = pts.map(([px, py]) => `${Math.round(px - minX)},${Math.round(py - minY)}`).join(" ");
    const svgCode = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" xmlns="http://www.w3.org/2000/svg"><polygon points="${ptsStr}" fill="${fill}" stroke="${stroke}" stroke-width="1.1" stroke-linejoin="round"/></svg>`;
    layerBase.push({
      id: sanitizeId(`layer_arrow_${layerArrowCount}`, usedIds), type: "svg",
      x: Math.round(minX), y: Math.round(minY), width: w, height: h, locked: false,
      svg: { svg_code: svgCode },
    });
    layerArrowCount += 1;
  }

  // —— layerEdges ——
  for (const e of (layout.edges || [])) {
    const pts = cleanPoly(e.points);
    if (pts.length < 2) continue;
    let stroke, labelColor, dash, vis;
    if (isPaper) {
      const pv = getPaperEdgeVis(e, theme);
      stroke = pv.stroke; labelColor = pv.labelColor; dash = pv.dash || ""; vis = pv;
    } else if (isPure) {
      const isMain = e.style === "main";
      stroke = isMain ? P.mainStroke : P.auxStroke;
      labelColor = isMain ? "#1D4ED8" : "#475569";
      dash = isMain ? "" : "5 4";
      vis = { width: isMain ? 2.2 : 1.8 };
    } else {
      const ev = edgeVisual(e, themedSpec, layout) || { stroke: themedSpec.iconDefault, width: 1.8, dash: "", labelColor: themedSpec.noteText };
      stroke = ev.stroke; labelColor = ev.labelColor || themedSpec.noteText; dash = ev.dash || ""; vis = ev;
    }
    const fromNode = isSeq ? null : cardNodes.find((n) => pointOnNodeBorder(n, pts[0])) || null;
    const toNode = isSeq ? null : cardNodes.find((n) => pointOnNodeBorder(n, pts[pts.length - 1])) || null;
    layerEdges.push(buildConnectorNode({
      id: sanitizeId(`edge_${e.id}`, usedIds), pts, stroke,
      startNode: fromNode, endNode: toNode,
      endArrow: !e.isBranch, captionLabel: e.isBranch ? "" : e.label,
      preset, labelColor, dash, borderWidth: edgeBorderWidth(vis), width: vis.width,
    }));
  }

  // —— layerCards + layerTop（卡片附属小注/公式）——
  const mathNodesToAppend = new Map();
  for (const n of cardNodes) {
    const nid = n._nid;
    let cs, labelColor, noteColor;
    if (isPaper) {
      cs = getPaperCardStyle(n, layout);
      labelColor = cs.labelColor || "#1E293B";
      noteColor = cs.noteColor || "#475569";
    } else if (isPure) {
      const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
      cs = {
        fill: n.kind === "decision" ? P.decisionFill : (isPill ? P.pillFill : "#FFFFFF"),
        stroke: n.kind === "decision" ? P.decisionStroke : (n.focus ? P.mainStroke : P.cardStroke),
        sw: n.focus ? 2.4 : (isPill ? 2 : 1.8),
      };
      labelColor = P.text || "#172033";
      noteColor = P.note || "#6B778C";
    } else {
      const nc = getThemedNodeColors(n, layout);
      cs = { fill: nc.fill, stroke: nc.stroke, sw: nc.sw || 1.4 };
      labelColor = themedSpec.mainText;
      noteColor = themedSpec.noteText;
    }

    const isOp = n.kind === "op";
    const opSymbol = isOp ? plainText(n.symbol || n.label || "+") : "";
    // op 是否矢量由本地渲染器是否实际产出 block 公式组决定（与本地预览严格一致，如 ⊗ 用原版矢量而非降级 ×）
    const opBlockSvg = isOp ? overlays.mathByNodeId.get(String(n.id)) : null;
    const mathSvg = n.math ? overlays.mathByNodeId.get(String(n.id)) : opBlockSvg;
    const isOpVector = isOp && Boolean(opBlockSvg);

    let inlineText = "";
    let labelRichNeeded = false;
    const isPillKind = n.kind === "start" || n.kind === "end" || n.kind === "pill" || n.kind === "decision";
    const hasSubNote = Boolean(n.note || n.math);
    // 带 glyph 的卡片、药丸双行注释、或标题含行内公式时：标题用顶层精确文本/矢量覆盖，避免画板整框居中压图或与第二行重叠
    const titleAsOverlay = !isOp && n.kind !== "tokens" && (Boolean(n.glyph) || (isPillKind && hasSubNote) || /\$|\\[a-zA-Z]/.test(String(n.label || "")));
    if (isOp) inlineText = isOpVector && mathSvg ? "" : (opSymbol || "×");
    else if (n.kind === "tokens") inlineText = "";
    else if (titleAsOverlay) { inlineText = ""; labelRichNeeded = true; }
    else inlineText = plainText(n.label);

    const hasBottomLayer = Boolean((n.note || n.math)) && !isOp && n.kind !== "tokens" && !isSeq && !isPillKind;
    const tp = isOp ? { ...preset.title, font_size: Math.max(preset.title.font_size, 18) } : preset.title;

    layerCards.push({
      id: nid, type: "composite_shape",
      x: Math.round(n.x), y: Math.round(n.y), width: Math.max(4, Math.round(n.w)), height: Math.max(4, Math.round(n.h)), locked: false,
      composite_shape: { type: shapeTypeFor(n) },
      text: textObj(inlineText, tp, labelColor, "center", hasBottomLayer ? "top" : "mid"),
      style: styleObj({
        fill: cs.fill, stroke: cs.stroke,
        borderWidth: (cs.sw || 1.4) >= 2.4 ? "medium" : "narrow",
        hFlip: n.kind === "trapezoid" && n.taper === "left",
      }),
    });

    // 主标题以顶层覆盖时：精确定位在文字区（避开左侧 glyph/图标），含公式段自动用矢量公式
    if (labelRichNeeded) {
      const tx = n.kind === "trapezoid"
        ? (n.x + (n.taper === "left" ? 44 : 16) + (n.hasExplicitIcon ? 26 : 0))
        : (n.glyph ? n.x + 62 : (n.hasExplicitIcon ? n.x + 44 : n.x + 16));
      const hasBot = hasSubNote && !isPillKind;
      const bx = Math.round(tx);
      const bw = Math.max(40, Math.round(n.x + n.w - bx - 12));
      const bLine = isPillKind
        ? (hasSubNote ? Math.round(n.y + Math.round(n.h / 2) - 3) : Math.round(n.y + n.h / 2 + 5))
        : (hasBot ? Math.round(n.y + 28) : Math.round(n.y + n.h / 2 + 5));
      pushRichLineNodes(n.label, {
        baseKey: `lbl_${n.id}`, nId: String(n.id), boxX: bx, boxW: bw, baselineY: bLine, sizePx: 16,
        color: labelColor, fontWeight: 600, align: (hasBot || style === "paper") ? "left" : "center",
        preset: preset.title, mathMap: mathNodesToAppend, mathMapKeyPrefix: `lmath_${nid}`, layerTop, usedIds,
      });
    }

    if (n.kind === "tokens" && Array.isArray(n.tokens) && n.tokens.length) {
      const toks = n.tokens;
      const cellW = n.w / toks.length;
      for (let k = 1; k < toks.length; k += 1) {
        const lx = Math.round(n.x + k * cellW);
        layerTop.push(buildConnectorNode({
          id: sanitizeId(`token_sep_${n.id}_${k}`, usedIds), pts: [[lx, n.y + 3], [lx, n.y + n.h - 3]],
          stroke: cs.stroke, startNode: null, endNode: null, endArrow: false, captionLabel: "",
          preset, dash: "", borderWidth: "extra_narrow", width: 1,
        }));
      }
      toks.forEach((t, k) => {
        if (/\$|\\[a-zA-Z]/.test(String(t))) {
          const cx0 = n.x + k * cellW;
          pushRichLineNodes(t, {
            baseKey: `tok_${n.id}_${k}`, nId: `${n.id}_${k}`, boxX: cx0, boxW: cellW, baselineY: Math.round(n.y + n.h / 2 + 5), sizePx: 14,
            color: labelColor, fontWeight: 600, align: "center", preset: preset.title, mathMap: mathNodesToAppend, mathMapKeyPrefix: `tmath_${nid}_${k}`, layerTop, usedIds,
            mathIdBase: `tok_vec_${n.id}_${k}`,
          });
        } else {
          layerTop.push({
            id: sanitizeId(`token_txt_${n.id}_${k}`, usedIds), type: "text_shape",
            x: Math.round(n.x + k * cellW), y: Math.round(n.y), width: Math.max(12, Math.round(cellW)), height: Math.max(20, Math.round(n.h)), locked: false,
            text: textObj(plainText(t), preset.title, labelColor, "center", "mid"),
          });
        }
      });
    }

    if (!isOp && n.note && !n.math) {
      const np = notePlacement(n, style);
      if (/\$|\\[a-zA-Z]/.test(String(n.note))) {
        // 含行内公式的小注：纯文本保留可编辑原生文字，公式渲染为矢量 svg 节点（真分式/真下标，零源码）
        pushRichLineNodes(n.note, {
          baseKey: `note_${n.id}`, nId: String(n.id), boxX: np.x, boxW: np.w, baselineY: Math.round(np.y + 17), sizePx: 14,
          color: noteColor, fontWeight: 400, align: np.align || "left", preset: preset.note, mathMap: mathNodesToAppend, mathMapKeyPrefix: `nmath_${nid}`, layerTop, usedIds,
        });
      } else {
        layerTop.push({
          id: sanitizeId(`note_${n.id}`, usedIds), type: "text_shape",
          x: np.x, y: np.y, width: np.w, height: 24, locked: false,
          text: textObj(plainText(n.note), preset.note, noteColor, np.align, "mid"),
        });
      }
    }

    if (mathSvg) {
      mathNodesToAppend.set(nid, mathSvg);
    } else if (n.math && !isOp) {
      // 即使外部未传入 svgText，也现场用 MathJax 将独立 math 编译为矢量 svg 节点（彻底杜绝 frac 源码文本）
      const tx = n.kind === "trapezoid" ? (n.x + 16) : (n.hasExplicitIcon || n.glyph ? n.x + 62 : n.x + 16);
      const baseLine = Math.round(n.y + n.h - 16);
      const mv = buildMathVectorNode(`math_${n.id}`, `mvec_auto_${nid}`, n.math, tx, baseLine, 14, noteColor);
      if (mv && mv.type === "svg_node") mathNodesToAppend.set(nid, mv.node);
      else if (mv) layerTop.push(mv.node);
    } else if (isOpVector && !mathSvg) {
      const card = layerCards.find((x) => x.id === nid);
      if (card && card.text && !card.text.text) card.text.text = opSymbol || "×";
    }

    // 右上角角标链（与 render-paper.pushCornerMarks 同一优先级：verdict/state > badge > stackLabel，一张卡只出一种）
    if (n.verdict || n.state) {
      const vs = buildVerdictStateNode(n, n.verdict || n.state, usedIds);
      if (vs) {
        layerTop.push(vs.node);
        if (vs.kind === "verdict") verdictCount += 1;
        else stateCount += 1;
      } else {
        skippedCornerMarks += 1;
      }
    } else if (n.badge) {
      // 口径对齐 paper 渲染器：font-size 14 / font-weight 700 / fill=noteColor / 右对齐 / 右侧留 12px；
      // y：pill 沿垂直中线、普通卡顶部第二行。badge 是纯文本角标，走原生 text_shape 保持可双击改字。
      const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
      const bw = Math.round(estWidth(n.badge, 14));
      const boxW = Math.max(28, bw + 10);
      const bx = Math.max(n.x + 10, Math.round(n.x + n.w - 12 - boxW));
      const by = isPill ? Math.round(n.y + n.h / 2 - 6) : Math.round(n.y + 8);
      layerTop.push({
        id: sanitizeId(`badge_${n.id}`, usedIds), type: "text_shape",
        x: bx, y: by, width: boxW, height: 22, locked: false,
        text: textObj(plainText(n.badge), { ...preset.note, font_weight: "bold", font_size: 14 }, noteColor, "right", "mid"),
      });
      badgeCount += 1;
    } else if (n.stackLabel) {
      layerTop.push({
        id: sanitizeId(`stack_${n.id}`, usedIds), type: "text_shape",
        x: Math.round(n.x + n.w - 54), y: Math.round(n.y + 4), width: 50, height: 22, locked: false,
        text: textObj(plainText(n.stackLabel), preset.note, noteColor, "right", "mid"),
      });
    }
  }

  // —— layerTop：图标与公式矢量、图例、主副标题、自由文本 ——
  for (const s of overlays.iconNodes) {
    if (!usedIds.has(s.id)) { usedIds.add(s.id); layerTop.push(s); }
  }
  for (const s of mathNodesToAppend.values()) {
    if (!usedIds.has(s.id)) { usedIds.add(s.id); layerTop.push(s); }
  }

  let legendCount = 0;
  for (const g of (layout.legend && layout.legend.length ? paperLegendGeom(layout) : [])) {
    if (g.swatchKind === "line") {
      layerTop.push(buildConnectorNode({
        id: sanitizeId(`legend_line_${legendCount}`, usedIds), pts: [[g.x, g.ly - 5], [g.x + g.swatchW, g.ly - 5]],
        stroke: g.stroke, startNode: null, endNode: null, endArrow: false, captionLabel: "",
        preset, dash: g.dash || "", borderWidth: "narrow", width: g.lineWidth || 1.8,
      }));
    } else {
      layerTop.push({
        id: sanitizeId(`legend_sw_${legendCount}`, usedIds), type: "composite_shape",
        x: Math.round(g.x), y: Math.round(g.ly - 15), width: 24, height: 16, locked: false,
        composite_shape: { type: "round_rect" },
        style: styleObj({ fill: g.fill || "#E6F1FD", stroke: g.strokeCol || g.stroke, borderWidth: "extra_narrow" }),
      });
    }
    layerTop.push({
      id: sanitizeId(`legend_txt_${legendCount}`, usedIds), type: "text_shape",
      x: Math.round(g.x + g.swatchW + 6), y: Math.round(g.ly - 16), width: Math.max(40, Math.round(g.tw + 24)), height: 24, locked: false,
      text: textObj(plainText(g.label), preset.legend, isPaper ? "#334155" : (P.note || "#475569"), "left", "mid"),
    });
    legendCount += 1;
  }

  const labelColor = isPaper ? "#0F172A" : (isPure ? (P.text || "#172033") : (themedSpec.titleColor || "#1E293B"));
  const subColor = isPure ? "#475569" : (isPaper ? "#475569" : (themedSpec.subtitleColor || "#475569"));
  const canvasW = layout.width || 1200;
  if (layout.title) {
    layerTop.push({
      id: sanitizeId("doc_title", usedIds), type: "text_shape",
      x: isPaper ? 56 : Math.round(canvasW * 0.06), y: isPaper ? 14 : 30, width: Math.round(canvasW * 0.88), height: 38, locked: false,
      text: textObj(plainText(layout.title), { ...preset.title, font_size: Math.max(22, preset.title.font_size + 5) }, labelColor, isPaper ? "left" : "center", "mid"),
    });
  }
  if (layout.subtitle) {
    layerTop.push({
      id: sanitizeId("doc_subtitle", usedIds), type: "text_shape",
      x: isPaper ? 56 : Math.round(canvasW * 0.08), y: isPaper ? 58 : 74, width: Math.round(canvasW * 0.84), height: 26, locked: false,
      text: textObj(plainText(layout.subtitle), preset.legend, subColor, isPaper ? "left" : "center", "mid"),
    });
  }
  for (const ft of (layout.freeTexts || [])) {
    const size = Math.max(14, Math.round(ft.size || 16));
    const align = ft.align === "center" ? "center" : (ft.align === "right" ? "right" : "left");
    const approxW = Math.max(80, Math.round(String(ft.text || "").length * size * 0.75) + 24);
    const x = align === "center" ? Math.round(ft.x - approxW / 2) : (align === "right" ? Math.round(ft.x - approxW) : Math.round(ft.x));
    layerTop.push({
      id: sanitizeId(`free_${layerTop.length}`, usedIds), type: "text_shape",
      x, y: Math.round(ft.y - size * 1.0724), width: approxW, height: Math.max(24, Math.round(size * 1.32)), locked: false,
      text: textObj(plainText(ft.text), { font_weight: ft.bold === false ? "regular" : "bold", font_size: size, italic: false }, ft.color || "#334155", align, "top"),
    });
  }

  const assembled = [...layerBase.filter(Boolean), ...layerCards, ...layerEdges.filter(Boolean), ...layerTop.filter(Boolean)];
  // 飞书后端实测契约：客户端提交的节点 id 只有带冒号的临时占位格式（官方 o001:n / a001:n / c001:n / d001:n）才会被识别为同批句柄，
  // 后端建节点后自动把连线 attached_object.id 中的临时句柄重映射为真实卡片 id。不带冒号的 id（如 n_web）会被当作已存在的系统 id 查找而报 node_id 不存在。
  const localIds = assembled.map((n) => String(n.id));
  const idMap = new Map();
  let seqO = 0, seqA = 0, seqC = 0, seqD = 0;
  const flowIndices = [];
  const layerEdgeSet = new Set(layerEdges.filter(Boolean));
  assembled.forEach((n, i) => {
    let h;
    if (n.type === "composite_shape") h = `o001:${++seqO}`;
    else if (n.type === "text_shape") h = `a001:${++seqA}`;
    else if (n.type === "connector") h = `c001:${++seqC}`;
    else if (n.type === "svg") h = `d001:${++seqD}`;
    else h = `o001:${++seqO}`;
    idMap.set(String(n.id), h);
    n.id = h;
    if (layerEdgeSet.has(n)) flowIndices.push(i);
  });
  const remapObj = (obj) => { if (obj && typeof obj.id === "string" && idMap.has(obj.id)) obj.id = idMap.get(obj.id); };
  for (const n of assembled) {
    if (n.type !== "connector" || !n.connector) continue;
    const c = n.connector;
    for (const side of ["start", "end"]) if (c[side] && c[side].attached_object) remapObj(c[side].attached_object);
    remapObj(c.start_object);
    remapObj(c.end_object);
  }
  const nodes = assembled;
  // 零源码硬保证：所有原生可编辑文本（卡片文字、覆盖文本、连线 caption）都不得残留 LaTeX 宏源码或源码花括号
  const leaked = [];
  for (const nd of nodes) {
    const texts = [];
    if (nd.text && nd.text.text) texts.push(nd.text.text);
    if (nd.connector && nd.connector.captions && Array.isArray(nd.connector.captions.data)) {
      for (const cd of nd.connector.captions.data) texts.push(cd.text || "");
    }
    for (const t of texts) if (nativeTextHasLeak(t)) leaked.push({ id: localIds[nodes.indexOf(nd)] || nd.id, text: t });
  }
  if (leaked.length) {
    throw new Error("飞书原生编译零源码门禁拦截：以下原生文本仍含 LaTeX 源码残留 -> " + JSON.stringify(leaked.slice(0, 5)));
  }
  const connectors = nodes.filter((n) => n.type === "connector");
  const flowConnectors = flowIndices.map((i) => nodes[i]);
  let boundEndpoints = 0;
  for (const c of connectors) {
    if (c.connector && c.connector.start && c.connector.start.attached_object) boundEndpoints += 1;
    if (c.connector && c.connector.end && c.connector.end.attached_object) boundEndpoints += 1;
  }
  const textEditable = nodes.filter((n) => (n.text && n.text.text) || (n.connector && n.connector.captions && n.connector.captions.data && n.connector.captions.data.length)).length;

  return {
    nodes,
    meta: {
      compiler: "feishu-native v2.9",
      typographyPreset: presetName,
      typographyFields: ["font_weight", "italic", "font_size", "horizontal_align", "vertical_align", "text_color"],
      fontFamilySupportedByFeishu: false,
      idProtocol: "coloned-temp-handle (backend remaps attached_object ids to created node ids)",
      localIds,
      flowConnectorIndices: flowIndices,
      totalNodes: nodes.length,
      compositeShapes: nodes.filter((n) => n.type === "composite_shape").length,
      textShapes: nodes.filter((n) => n.type === "text_shape").length,
      connectors: connectors.length,
      flowConnectors: flowConnectors.length,
      busBarConnectors: busCount,
      boundEndpoints,
      arrowConnectors: connectors.filter((c) => c.connector.end.arrow_style !== "none").length,
      svgNodes: overlays.iconCount + mathNodesToAppend.size + verdictCount + stateCount,
      iconSvgs: overlays.iconCount,
      mathVectorSvgs: mathNodesToAppend.size,
      badgeNodes: badgeCount,
      verdictSvgs: verdictCount,
      stateSvgs: stateCount,
      skippedCornerMarks,
      editableTextNodes: textEditable,
      editableRatio: Number((textEditable / Math.max(1, nodes.length)).toFixed(3)),
    },
  };
}
