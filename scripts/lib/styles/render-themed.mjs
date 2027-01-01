// render-themed.mjs — 多风格渲染器（editorial / claude / blueprint / sketch / notion，支持架构/流程/时序三图种）
// 与 v2 门禁完全对齐：带 data-box 节点、100% data-icon-for、data-connector + polygon 箭头、文字左对齐防溢出公式。
import { estWidth, escapeXml, arrowHead, segHitsRect } from "../geometry.mjs";
import { resolveIcon, iconTag } from "../icons.mjs";
import { edgeVisual, resolveStyleName } from "./specs.mjs";
import { renderPaperIR } from "./render-paper.mjs";
import { renderGlyphSvg } from "../glyphs.mjs";
import { layerArrowSvg } from "../layer-arrows.mjs";

const SPECS = {
  editorial: {
    name: "editorial", bg: "#F5F5F5",
    titleColor: "#2D3142", subtitleColor: "#4F5D75",
    mainText: "#2D3142", noteText: "#4F5D75",
    cardFill: "#FFFFFF", cardStroke: "#D4D7DE", cardRx: 6, cardSw: 1.3,
    focusFill: "#FDF3EF", focusStroke: "#BF4520", focusSw: 2, accent: "#BF4520",
    iconDefault: "#4F5D75", iconFocus: "#BF4520",
    zoneFill: "#ECECEC", zoneStroke: "#D6D6D6", zoneDash: "", zoneText: "#4F5D75", zoneBadgeFill: "#2D3142",
    pillFill: "#ECECEC", pillStroke: "#4F5D75", decisionFill: "#FDF3EF", decisionStroke: "#BF4520",
    seqLife: "#C9CDD5", seqActFill: "#E8EAEF", seqActStroke: "#4F5D75",
  },
  claude: {
    name: "claude", bg: "#F8F6F3",
    titleColor: "#1A1A1A", subtitleColor: "#5A5550",
    mainText: "#1A1A1A", noteText: "#2E2E2E",
    cardRx: 12, cardSw: 2.2, cardStroke: "#4A4A4A",
    focusStroke: "#B85C38", focusSw: 3, accent: "#B85C38",
    iconDefault: "#2B2B2B", iconFocus: "#B85C38",
    pastels: ["#A8C5E6", "#9DD4C7", "#F4E4C1", "#E8E6E3"], // 柔蓝 / 薄荷绿 / 暖米黄 / 雾灰
    zoneFill: "none", zoneStroke: "#C8C2B8", zoneDash: "6 4", zoneText: "#5A5550",
    pillFill: "#F4E4C1", pillStroke: "#4A4A4A", decisionFill: "#F4E4C1", decisionStroke: "#4A4A4A",
    seqLife: "#D2CCC2", seqActFill: "#EFECE6", seqActStroke: "#7A756E",
  },
  blueprint: {
    name: "blueprint", bg: "#0B223D",
    titleColor: "#EAF8FF", subtitleColor: "#8FD8FF",
    mainText: "#EAF8FF", noteText: "#8FD8FF",
    cardFill: "#102C4D", cardStroke: "#4CC3F0", cardRx: 2, cardSw: 1.5,
    focusStroke: "#FFB547", focusSw: 2.4, accent: "#FFB547",
    iconDefault: "#7FDBFF", iconFocus: "#FFB547",
    zoneFill: "#0E2745", zoneStroke: "#3B9AC9", zoneDash: "6 4", zoneText: "#7FDBFF", zoneBadgeFill: "#4CC3F0",
    pillFill: "#133559", pillStroke: "#4CC3F0", decisionFill: "#102C4D", decisionStroke: "#FFB547",
    seqLife: "#2B6B96", seqActFill: "#16406B", seqActStroke: "#4CC3F0",
  },
  sketch: {
    name: "sketch", bg: "#FBF9F4",
    titleColor: "#2B2823", subtitleColor: "#5E574B",
    mainText: "#2B2823", noteText: "#5E574B",
    cardFill: "#FFFFFF", cardStroke: "#E8E2D6", cardRx: 3, cardSw: 1,
    focusStroke: "#B85C38", accent: "#B85C38",
    iconDefault: "#3D3A33", iconFocus: "#B85C38",
    zoneFill: "#F6F2E9", zoneStroke: "#D8D0C0", zoneDash: "", zoneText: "#5E574B",
    pillFill: "#F3EFE6", pillStroke: "#3D3A33", decisionFill: "#F5EBDD", decisionStroke: "#B85C38",
    seqLife: "#D8D0C0", seqActFill: "#F3EFE6", seqActStroke: "#8C8478",
  },
  notion: {
    name: "notion", bg: "#FFFFFF",
    titleColor: "#111827", subtitleColor: "#4B5563",
    mainText: "#111827", noteText: "#4B5563",
    cardFill: "#F9FAFB", cardStroke: "#E5E7EB", cardRx: 8, cardSw: 1.2,
    focusStroke: "#3B82F6", focusSw: 1.8, accent: "#3B82F6",
    iconDefault: "#1F2937", iconFocus: "#3B82F6",
    notionTints: [
      { bg: "#EBF3FE", icon: "#2563EB" },
      { bg: "#ECF7F0", icon: "#2E9E5B" },
      { bg: "#FDF4E7", icon: "#D97706" },
    ],
    zoneFill: "none", zoneStroke: "#D1D5DB", zoneDash: "5 4", zoneText: "#4B5563",
    pillFill: "#F3F4F6", pillStroke: "#9CA3AF", decisionFill: "#EBF3FE", decisionStroke: "#3B82F6",
    seqLife: "#E5E7EB", seqActFill: "#EFF6FF", seqActStroke: "#93C5FD",
  },
};

export const LAYER_ARROW_COLORS = {
  editorial: { fill: "#E9EDF3", stroke: "#6E7B90", sw: 1.0 },
  claude: { fill: "#ECEAE7", stroke: "#6B6560", sw: 1.2 },
  blueprint: { fill: "#123253", stroke: "#4CC3F0", sw: 1.2 },
  sketch: { fill: "#F3EFE6", stroke: "#5B5448", sw: 1.1 },
  notion: { fill: "#F3F4F6", stroke: "#9CA3AF", sw: 1.1 },
};

// 确定性 PRNG（mulberry32）保证手绘抖线可复现、测试可重放
function mulberry32(a) {
  return function () {
    let t = (a += 0x6D2B79F5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function seedFrom(str) {
  let h = 2166136261;
  for (const ch of String(str)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

// 手绘矩形闭合折线（只抖图形边缘，文字绝不参与）
function sketchRectPoints(x, y, w, h, seed, jitter = 1.8) {
  const rnd = mulberry32(seed);
  const pts = [];
  const seg = (x1, y1, x2, y2, nx, ny) => {
    const L = Math.hypot(x2 - x1, y2 - y1);
    const steps = Math.max(2, Math.round(L / 28));
    for (let i = 0; i < steps; i += 1) {
      const t = i / steps;
      const j = (rnd() - 0.5) * 2 * jitter;
      const jj = (rnd() - 0.5) * 0.6;
      pts.push([Math.round(x1 + (x2 - x1) * t + nx * j), Math.round(y1 + (y2 - y1) * t + ny * j + jj)]);
    }
  };
  seg(x, y, x + w, y, 0, 1);
  seg(x + w, y, x + w, y + h, -1, 0);
  seg(x + w, y + h, x, y + h, 0, -1);
  seg(x, y + h, x, y, 1, 0);
  pts.push([pts[0][0], pts[0][1]]);
  return pts.map((p) => `${p[0]},${p[1]}`).join(" ");
}

function nodeColors(n, spec, layout) {
  if (spec.name === "claude") {
    let fill;
    if (n.kind === "decision") fill = spec.decisionFill;
    else if (n.kind === "start" || n.kind === "end" || n.kind === "pill") fill = spec.pillFill;
    else {
      const c = n.container ? layout.containers.find((z) => z.id === n.container) : null;
      const ci = c ? c.colorIndex % spec.pastels.length : (Math.abs(hashCode(n.icon || "0")) % spec.pastels.length);
      fill = spec.pastels[ci];
    }
    return { fill, stroke: n.focus ? spec.focusStroke : spec.cardStroke, sw: n.focus ? spec.focusSw : spec.cardSw, iconColor: n.focus ? spec.iconFocus : spec.iconDefault };
  }
  if (spec.name === "notion") {
    const c = n.container ? layout.containers.find((z) => z.id === n.container) : null;
    const tint = spec.notionTints[(c ? c.colorIndex : 0) % 3];
    return { fill: spec.cardFill, stroke: n.focus ? spec.focusStroke : spec.cardStroke, sw: n.focus ? spec.focusSw : spec.cardSw, tintBg: tint.bg, iconColor: n.focus ? spec.iconFocus : tint.icon };
  }
  if (spec.name === "editorial") {
    const focal = n._effectiveFocus != null ? n._effectiveFocus : (n.focus || n.kind === "decision");
    const isDec = n.kind === "decision";
    return {
      fill: focal ? spec.focusFill : spec.cardFill,
      stroke: focal ? spec.focusStroke : (isDec ? (spec.subtitleColor || "#4F5D75") : spec.cardStroke),
      sw: focal ? spec.focusSw : (isDec ? Math.max(1.5, spec.cardSw) : spec.cardSw),
      iconColor: focal ? spec.iconFocus : spec.iconDefault,
    };
  }
  return { fill: n.kind === "decision" ? spec.decisionFill : spec.cardFill, stroke: n.focus ? spec.focusStroke : spec.cardStroke, sw: n.focus ? spec.focusSw : spec.cardSw, iconColor: n.focus ? spec.iconFocus : spec.iconDefault };
}

function applyFocusBudget(nodes) {
  const explicit = nodes.filter((n) => n.focus === true).map((n) => n.id);
  const kept = new Set(explicit.slice(0, 2));
  if (kept.size < 2) {
    for (const n of nodes) {
      if (kept.size >= 2) break;
      if (n.kind === "decision" && !kept.has(n.id)) kept.add(n.id);
    }
  }
  return nodes.map((n) => ({ ...n, _effectiveFocus: kept.has(n.id) }));
}

function hashCode(s) {
  let h = 0;
  for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return h;
}

// 供飞书原生节点编译器复用的单一数据源取色接口（与 SVG 渲染保持完全一致的 token 与焦点预算）
export function getThemedSpec(styleName) {
  return SPECS[styleName] || SPECS.editorial;
}

export function getThemedNodeColors(n, layout) {
  const spec = getThemedSpec(resolveStyleName(layout.style));
  const nodes = spec.name === "editorial" ? applyFocusBudget(layout.nodes || []) : (layout.nodes || []);
  const effLayout = { ...layout, nodes };
  const effN = nodes.find((x) => x.id === n.id) || n;
  return nodeColors(effN, spec, effLayout);
}

function arrowPtsStr(p1, p2, p3) {
  return [p1, p2, p3].map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
}

function arrowFor(tip, prev, len = 12, hw = 6) {
  let dx = tip[0] - prev[0], dy = tip[1] - prev[1];
  const L = Math.hypot(dx, dy);
  if (L < 1e-6) return null;
  dx /= L; dy /= L;
  const bx = tip[0] - dx * len, by = tip[1] - dy * len;
  const px = -dy, py = dx;
  return {
    lineEnd: [Math.round(bx), Math.round(by)],
    points: arrowPtsStr(tip, [bx + px * hw, by + py * hw], [bx - px * hw, by - py * hw]),
  };
}

function cleanPoly(pts) {
  const out = [];
  for (const p of pts) {
    const q = [Math.round(p[0]), Math.round(p[1])];
    if (!out.length || out[out.length - 1][0] !== q[0] || out[out.length - 1][1] !== q[1]) out.push(q);
  }
  for (let i = out.length - 2; i >= 1; i -= 1) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) out.splice(i, 1);
  }
  return out;
}

// 左对齐防溢出保护：确保满足 validate-diagram 公式 available = box.w - (x - box.x) - 18 ≥ estWidth
function safeLeftX(n, desiredX, text, fontSize) {
  const tw = estWidth(text, fontSize);
  let x = Math.round(desiredX);
  x = Math.max(n.x + 12, Math.min(x, Math.floor(n.x + n.w - tw - 20)));
  return x;
}

// 容器顶行安全标签位置：扫描避开连线与节点；找不到则使用带不透明底衬的胶囊（画在连线之上）
function renderZoneLabels(layout, spec, out) {
  for (const c of layout.containers) {
    const fontSize = 15;
    const numberText = c.number != null ? String(c.number) : null;
    const rawLabel = c.label || "";
    if (!rawLabel && !c.aside && c.badge === false) continue;
    const label = numberText ? `${numberText} ${rawLabel}` : rawLabel;
    const tw = estWidth(label, fontSize);
    // 容器标题如自带手写序号（如 "1 桌面端" / "01 Agent" / "一、…"），自动隐藏圆形数字徽章，避免圆圈 1 与文字 1 重复
    const hasManualNumber = /^\s*(?:\d{1,2}|[一二三四五六七八九十])\s*(?:[、.．)）:：-]\s*|\s+)/.test(rawLabel);
    const hasBadge = spec.name !== "sketch" && c.badge !== false && !numberText && Boolean(label) && !hasManualNumber;
    const badgeW = hasBadge ? 24 : 0;
    const groupW = tw + badgeW + 12;

    const hitsEdge = (bx, by, bw, bh) => {
      const box = { x: bx, y: by, w: bw, h: bh };
      for (const e of layout.edges) {
        for (let i = 0; i < e.points.length - 1; i += 1) {
          if (segHitsRect(e.points[i], e.points[i + 1], box, 0)) return true;
        }
      }
      return false;
    };
    const hitsNode = (bx, by, bw, bh) => layout.nodes.some((n) => bx < n.x + n.w && bx + bw > n.x && by < n.y + n.h && by + bh > n.y);

    let chosen = null;
    for (let x = c.x + 16; x <= c.x + c.w - groupW - 14; x += 12) {
      for (const by of [c.y + 32, c.y + 28, c.y + 36, c.y + 24]) {
        if (!hitsEdge(x - 6, by - 18, groupW + 12, fontSize + 10) && !hitsNode(x - 6, by - 18, groupW + 12, fontSize + 10)) {
          chosen = { x, baseline: by, plain: true };
          break;
        }
      }
      if (chosen) break;
    }

    if (chosen) {
      if (hasBadge) {
        out.push(`  <circle cx="${chosen.x + 9}" cy="${chosen.baseline - 5}" r="9" fill="${spec.zoneBadgeFill || spec.mainText}"/>`);
        out.push(`  <text x="${chosen.x + 9}" y="${chosen.baseline - 1}" text-anchor="middle" font-size="14" font-weight="700" fill="${spec.name === "blueprint" ? "#0B223D" : "#FFFFFF"}">${layout.containers.indexOf(c) + 1}</text>`);
        out.push(`  <text x="${chosen.x + 24}" y="${chosen.baseline}" font-size="${fontSize}" font-weight="700" fill="${spec.zoneText}">${escapeXml(label)}</text>`);
      } else {
        out.push(`  <text x="${chosen.x}" y="${chosen.baseline}" font-size="${fontSize}" font-weight="700" fill="${spec.zoneText}">${escapeXml(label)}</text>`);
      }
    } else {
      // 保底胶囊：白/底色不透明衬底（画在连线上方遮挡下方线）+ 充足右侧余量（≥48px 防画板内边距误判）
      const capW = Math.round(tw + 70), capH = 34;
      const cx = c.x + 14, cy = c.y + 10;
      out.push(`  <rect x="${cx}" y="${cy}" width="${capW}" height="${capH}" rx="17" fill="${spec.bg}" stroke="${spec.zoneStroke}" stroke-width="1.2"/>`);
      if (hasBadge) {
        out.push(`  <circle cx="${cx + 17}" cy="${cy + 17}" r="9" fill="${spec.zoneBadgeFill || spec.mainText}"/>`);
        out.push(`  <text x="${cx + 17}" y="${cy + 21}" text-anchor="middle" font-size="14" font-weight="700" fill="#FFFFFF">${layout.containers.indexOf(c) + 1}</text>`);
        out.push(`  <text x="${cx + 31}" y="${cy + 22}" font-size="${fontSize}" font-weight="700" fill="${spec.zoneText}">${escapeXml(label)}</text>`);
      } else {
        out.push(`  <text x="${cx + 14}" y="${cy + 23}" font-size="${fontSize}" font-weight="700" fill="${spec.zoneText}">${escapeXml(label)}</text>`);
      }
    }
    if (c.aside) {
      const ax = c.x + c.w - 16;
      out.push(`  <text data-zone-aside="${escapeXml(c.id)}" x="${ax}" y="${c.y + 32}" text-anchor="end" font-size="14" fill="${spec.noteText}">${escapeXml(String(c.aside))}</text>`);
    }
  }
}

export function renderThemedIR(rawLayout) {
  const styleName = resolveStyleName(rawLayout.style);
  if (styleName === "paper") return renderPaperIR(rawLayout);
  // editorial 1-accent 焦点预算：最多 2 个强调焦点（显式 focus:true 优先于 decision），超出自动降级为中性墨色
  const layout = styleName === "editorial"
    ? { ...rawLayout, nodes: applyFocusBudget(rawLayout.nodes) }
    : rawLayout;
  const spec = SPECS[styleName] || SPECS.editorial;
  const W = layout.width, H = layout.height;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">`);
  out.push(`  <rect width="${W}" height="${H}" fill="${spec.bg}"/>`);
  if (layout.title) out.push(`  <text x="${Math.round(W / 2)}" y="60" text-anchor="middle" font-size="36" font-weight="700" fill="${spec.titleColor}">${escapeXml(layout.title)}</text>`);
  if (layout.subtitle) out.push(`  <text x="${Math.round(W / 2)}" y="96" text-anchor="middle" font-size="16" fill="${spec.subtitleColor}">${escapeXml(layout.subtitle)}</text>`);

  // blueprint：工程图签外框线（画在底层，距边 44px，不与任何文字节点接触）
  if (styleName === "blueprint") {
    const fx1 = 44, fy1 = 44, fx2 = W - 44, fy2 = H - 44, arm = 28;
    for (const pts of [
      [[fx1, fy1 + arm], [fx1, fy1], [fx1 + arm, fy1]],
      [[fx2 - arm, fy1], [fx2, fy1], [fx2, fy1 + arm]],
      [[fx1, fy2 - arm], [fx1, fy2], [fx1 + arm, fy2]],
      [[fx2 - arm, fy2], [fx2, fy2], [fx2, fy2 - arm]],
    ]) out.push(`  <polyline data-corner-mark="1" points="${pts.map((p) => p.join(",")).join(" ")}" fill="none" stroke="#4CC3F0" stroke-width="1.6"/>`);
  }

  // 1. 分区容器底框（支持嵌套/显式 fill·stroke·dashed·radius 覆盖）
  // 嵌套版式（blocks-* 引擎）用 closed polyline 画框：飞书 whiteboard-cli 不把 polyline 当重叠节点，
  // 避免多层嵌套圆角矩形被误报 node-overlap；普通单层分区仍用 rect 以保留 verify-geometry 的容器内边距硬门禁。
  for (const c of layout.containers) {
    const zoneFill = c.fill || spec.zoneFill;
    const zoneStroke = c.stroke || spec.zoneStroke;
    const zoneDash = c.dashed === false ? "" : (c.dashed === true ? "6 4" : (spec.zoneDash || ""));
    const zoneRx = c.radius != null ? c.radius : (styleName === "blueprint" ? 4 : 8);
    const isNestedBlocks = c.depth != null;
    if (isNestedBlocks) {
      // 嵌套区块全部用 polyline：whiteboard-cli 不把 polyline 当节点（嵌套不误报 node-overlap）；
      // 背景填充与描边分开两条：data-zone-bg 只铺色、data-zone-frame 只描边，
      // verify-geometry 的 DOM 遮挡检查按 data-zone-bg 放行底色层，避免误判成连线压字。
      const pts = `${c.x},${c.y} ${c.x + c.w},${c.y} ${c.x + c.w},${c.y + c.h} ${c.x},${c.y + c.h} ${c.x},${c.y}`;
      if (zoneFill && zoneFill !== "none") {
        out.push(`  <polyline data-zone-bg="${escapeXml(c.id)}" points="${pts}" fill="${zoneFill}" stroke="none"/>`);
      }
      if (zoneStroke && zoneStroke !== "none") {
        out.push(`  <polyline data-zone-frame="${escapeXml(c.id)}" data-depth="${c.depth || 0}" points="${pts}" fill="none" stroke="${zoneStroke}" stroke-width="${c.depth ? 1.2 : 1.4}" stroke-linejoin="round"${zoneDash ? ` stroke-dasharray="${zoneDash}"` : ""}/>`);
      }
    } else {
      out.push(`  <rect data-zone="${escapeXml(c.id)}" data-depth="${c.depth || 0}" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="${zoneRx}" fill="${zoneFill}" stroke="${zoneStroke}" stroke-width="${c.depth ? 1.2 : 1.4}"${zoneDash ? ` stroke-dasharray="${zoneDash}"` : ""}/>`);
    }
  }
  if (styleName === "sketch") {
    for (const c of layout.containers) {
      const d = sketchRectPoints(c.x, c.y, c.w, c.h, seedFrom("zone:" + c.id), 1.5);
      out.push(`  <polyline data-sketch-frame="1" points="${d}" fill="none" stroke="#8C8478" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`);
    }
  }

  // 1.5 层级间大/粗/宽流向箭头（混合连线模式）
  for (const a of (layout.layerArrows || [])) {
    const ac = LAYER_ARROW_COLORS[styleName] || LAYER_ARROW_COLORS.editorial;
    out.push("  " + layerArrowSvg(a, ac));
  }

  // 2. 时序图底层：生命线、激活条、loop 帧
  if (layout.sequence) {
    const S = layout.sequence;
    const lifeBottom = S.lifeBottom;
    const headBottom = Math.min(...layout.nodes.map((n) => n.y + n.h));
    for (const ll of S.lifelines) {
      out.push(`  <polyline points="${ll.x},${headBottom} ${ll.x},${lifeBottom}" fill="none" stroke="${spec.seqLife}" stroke-width="1.6" stroke-dasharray="6 6"/>`);
    }
    for (const a of S.activations) {
      out.push(`  <rect x="${a.cx - 4}" y="${a.y1}" width="8" height="${Math.max(12, a.y2 - a.y1)}" fill="${spec.seqActFill}" stroke="${spec.seqActStroke}" stroke-width="1.5"/>`);
    }
    for (const l of S.loops) {
      const pts = `${l.x1},${l.y1} ${l.x2},${l.y1} ${l.x2},${l.y2} ${l.x1},${l.y2} ${l.x1},${l.y1}`;
      out.push(`  <polyline points="${pts}" fill="none" stroke="${edgeVisual({ style: "main" }, spec, layout).stroke}" stroke-width="1.5"/>`);
      const tabFill = styleName === "editorial" ? "#2D3142" : (styleName === "blueprint" ? "#4CC3F0" : (styleName === "claude" ? "#4A4A4A" : "#3D3A33"));
      out.push(`  <polygon points="${l.x1},${l.y1 + 32} ${l.x1 + l.tabW},${l.y1 + 32} ${l.x1 + l.tabW},${l.y1} ${l.x1},${l.y1}" fill="${tabFill}"/>`);
      out.push(`  <text x="${l.x1 + 14}" y="${l.y1 + 22}" font-size="14" font-weight="700" fill="${styleName === "blueprint" ? "#0B223D" : "#FFFFFF"}">${escapeXml(l.label)}</text>`);
    }
  }

  // 3. 连线与箭头（画在节点之前）
  for (const e of layout.edges) {
    const vis = edgeVisual(e, spec, layout) || { stroke: e.style === "main" ? "#3B7BE0" : "#7C8798", width: 2, dash: e.style === "main" ? "" : "6 5", arrowLen: 12, halfW: 6 };
    let pts = e.points.map((p) => [p[0], p[1]]);
    if (pts.length < 2) continue;
    const end = pts[pts.length - 1];
    let prev = [end[0] - 20, end[1]];
    for (let i = pts.length - 2; i >= 0; i -= 1) {
      if (Math.abs(pts[i][0] - end[0]) > 0.5 || Math.abs(pts[i][1] - end[1]) > 0.5) { prev = pts[i]; break; }
    }
    const ah = arrowFor(end, prev, vis.arrowLen, vis.halfW);
    if (!ah) continue;
    const body = cleanPoly(pts.slice(0, -1).concat([ah.lineEnd]));
    out.push(`  <polyline data-connector="${escapeXml(e.id)}" data-from="${escapeXml(e.from)}" data-to="${escapeXml(e.to)}" points="${body.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${vis.stroke}" stroke-width="${vis.width}"${vis.dash ? ` stroke-dasharray="${vis.dash}"` : ""}/>`);
    out.push(`  <polygon data-arrow-for="${escapeXml(e.id)}" points="${ah.points}" fill="${vis.stroke}"/>`);
  }

  // 4. 节点基础形状（图标与文字后画）
  for (const n of layout.nodes) {
    const nc = nodeColors(n, spec, layout);
    const isSeq = layout.kind === "sequence";
    const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
    const noIcon = n.icon === "none";
    const nFill = n.fill || nc.fill;
    const nStroke = n.stroke || nc.stroke;
    const nNoIconAttr = noIcon ? ' data-no-icon="1"' : "";
    if (isSeq || n.kind === "card" || n.kind === "process") {
      const rx = n.radius != null ? n.radius : (isSeq ? spec.cardRx : (spec.name === "claude" ? 12 : spec.cardRx));
      out.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}"${nNoIconAttr} x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" fill="${nFill}" stroke="${isSeq && styleName === "editorial" ? spec.cardStroke : nStroke}" stroke-width="${nc.sw}"/>`);
      if (styleName === "sketch") {
        const s = seedFrom("node:" + n.id);
        out.push(`  <polyline data-sketch-frame="1" points="${sketchRectPoints(n.x, n.y, n.w, n.h, s, 1.9)}" fill="none" stroke="${nc.stroke === "#E8E2D6" ? "#3D3A33" : nc.stroke}" stroke-width="1.6" stroke-linejoin="round"/>`);
        out.push(`  <polyline data-sketch-frame="1" points="${sketchRectPoints(n.x, n.y, n.w, n.h, s + 77, 2.1)}" fill="none" stroke="#3D3A33" stroke-opacity="0.4" stroke-width="1" stroke-linejoin="round"/>`);
      }
    } else if (isPill) {
      const rx = n.radius != null ? n.radius : Math.round(n.h / 2);
      out.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}"${nNoIconAttr} x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" fill="${nFill}" stroke="${nStroke}" stroke-width="${nc.sw || 2}"/>`);
    } else if (n.kind === "decision") {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
      out.push(`  <polygon data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" points="${cx},${n.y} ${n.x + n.w},${cy} ${cx},${n.y + n.h} ${n.x},${cy}" fill="${nc.fill}" stroke="${styleName === "sketch" ? "none" : nc.stroke}" stroke-width="${nc.sw}" stroke-linejoin="round"/>`);
      if (styleName === "sketch") {
        const rnd = mulberry32(seedFrom("diamond:" + n.id));
        const vs = [[cx, n.y], [n.x + n.w, cy], [cx, n.y + n.h], [n.x, cy]];
        const pts = [];
        for (let s = 0; s < 4; s += 1) {
          const a = vs[s], b = vs[(s + 1) % 4];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const steps = Math.max(4, Math.round(L / 26));
          for (let k = 0; k < steps; k += 1) {
            const t = k / steps;
            const off = (rnd() - 0.5) * 9;
            const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
            pts.push(`${Math.round(a[0] + (b[0] - a[0]) * t + nx * off)},${Math.round(a[1] + (b[1] - a[1]) * t + ny * off)}`);
          }
        }
        pts.push(pts[0]);
        out.push(`  <polyline data-sketch-frame="1" points="${pts.join(" ")}" fill="none" stroke="${nc.stroke}" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>`);
        const rnd2 = mulberry32(seedFrom("diamond2:" + n.id));
        const pts2 = [];
        for (let s = 0; s < 4; s += 1) {
          const a = vs[s], b = vs[(s + 1) % 4];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          const steps = Math.max(4, Math.round(L / 30));
          for (let k = 0; k < steps; k += 1) {
            const t = k / steps;
            const off = (rnd2() - 0.5) * 11;
            const nx = -(b[1] - a[1]) / L, ny = (b[0] - a[0]) / L;
            pts2.push(`${Math.round(a[0] + (b[0] - a[0]) * t + nx * off)},${Math.round(a[1] + (b[1] - a[1]) * t + ny * off)}`);
          }
        }
        pts2.push(pts2[0]);
        out.push(`  <polyline data-sketch-frame="1" points="${pts2.join(" ")}" fill="none" stroke="${nc.stroke}" stroke-opacity="0.45" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
    }
    // blueprint：四角内侧工程括号 L 标（精确避开文字行位置）
    if (styleName === "blueprint") {
      const bc = n.focus ? "#FFB547" : "#7FDBFF";
      const len = 10, off = 4;
      const corners = [
        [[n.x + off, n.y + off + len], [n.x + off, n.y + off], [n.x + off + len, n.y + off]],
        [[n.x + n.w - off - len, n.y + off], [n.x + n.w - off, n.y + off], [n.x + n.w - off, n.y + off + len]],
        [[n.x + off, n.y + n.h - off - len], [n.x + off, n.y + n.h - off], [n.x + off + len, n.y + n.h - off]],
        [[n.x + n.w - off - len, n.y + n.h - off], [n.x + n.w - off, n.y + n.h - off], [n.x + n.w - off, n.y + n.h - off - len]],
      ];
      for (const cp of corners) out.push(`  <polyline data-bracket="1" points="${cp.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(" ")}" fill="none" stroke="${bc}" stroke-width="1.4"/>`);
    }
  }

  // 5. 容器标签（画在连线与容器底框之上，位置经安全扫描）
  renderZoneLabels(layout, spec, out);

  // 6. 图标与文字（按各风格专属造型摆位）
  const iconCache = new Map();
  const getIcon = (key, color) => {
    const k = `${key}|${color}`;
    if (!iconCache.has(k)) iconCache.set(k, resolveIcon(key, { color }));
    return iconCache.get(k);
  };

  for (const n of layout.nodes) {
    const nc = nodeColors(n, spec, layout);
    if (layout.kind === "sequence") {
      const icon = getIcon(n.icon || "box", nc.iconColor || spec.iconDefault);
      out.push("  " + iconTag(icon, n.x + 18, n.y + Math.round((n.h - 30) / 2), 30, `data-icon-for="${n.id}"`));
      const tx = safeLeftX(n, n.x + 58, n.label, 17);
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 40}" font-size="17" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
      continue;
    }
    if (n.kind === "decision") {
      const icon = getIcon(n.icon || "help", nc.iconColor || spec.accent);
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
      out.push("  " + iconTag(icon, cx - 10, cy - 38, 20, `data-icon-for="${n.id}"`));
      const tx = safeLeftX(n, cx - estWidth(n.label, 16) / 2, n.label, 16);
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${Math.round(cy + 14)}" font-size="16" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
      continue;
    }
    if (n.kind === "start" || n.kind === "end" || n.kind === "pill") {
      if (n.icon === "none") {
        const twChip = estWidth(n.label, 16);
        const txChip = safeLeftX(n, Math.round(n.x + (n.w - twChip) / 2), n.label, 16);
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${txChip}" y="${Math.round(n.y + n.h / 2 + 5)}" font-size="16" font-weight="700" fill="${n.textColor || spec.mainText}">${escapeXml(n.label)}</text>`);
        continue;
      }
      const icon = getIcon(n.icon || "user", nc.iconColor || spec.iconDefault);
      const tw = estWidth(n.label, 17);
      const x0 = Math.round(n.x + (n.w - (28 + 14 + tw)) / 2);
      out.push("  " + iconTag(icon, x0, n.y + Math.round((n.h - 28) / 2), 28, `data-icon-for="${n.id}"`));
      const tx = safeLeftX(n, x0 + 42, n.label, 17);
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 40}" font-size="17" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
      continue;
    }

    if (styleName === "editorial") {
      // diagram-design 文字主导：大标题墨色居左 + 右上角 24px 单色图标或矢量 glyph 示意 + 小注 muted 居左
      const tx = n.x + 16;
      if (n.glyph) {
        out.push("  " + renderGlyphSvg(n.glyph, n.x + n.w - 44, n.y + 12, 28, 28, nc.iconColor, { nodeId: n.id, glyphData: n.glyphData }));
      } else if (n.icon !== "none") {
        const icon = getIcon(n.icon || "box", nc.iconColor);
        out.push("  " + iconTag(icon, n.x + n.w - 40, n.y + 16, 24, `data-icon-for="${n.id}"`));
      }
      if (n.note) {
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 34}" font-size="18" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 63}" font-size="14" fill="${spec.noteText}">${escapeXml(n.note)}</text>`);
      } else {
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 45}" font-size="18" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
      }
    } else if (styleName === "claude") {
      // Anthropic 竖向卡：顶部居中图标 + 居中名称 + 居中小注
      const icon = getIcon(n.icon || "box", nc.iconColor);
      out.push("  " + iconTag(icon, n.x + Math.round(n.w / 2 - 16), n.y + 15, 32, `data-icon-for="${n.id}"`));
      const tx = safeLeftX(n, n.x + n.w / 2 - estWidth(n.label, 17) / 2, n.label, 17);
      if (n.note) {
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 77}" font-size="17" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
        const ntx = safeLeftX(n, n.x + n.w / 2 - estWidth(n.note, 14) / 2, n.note, 14);
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${ntx}" y="${n.y + 101}" font-size="14" fill="${spec.noteText}">${escapeXml(n.note)}</text>`);
      } else {
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 72}" font-size="17" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
      }
    } else if (styleName === "notion") {
      // Notion：左侧 pastel 圆角方块底托 + 单色小图标 + 右侧文字
      out.push(`  <rect x="${n.x + 14}" y="${n.y + Math.round((n.h - 44) / 2)}" width="44" height="44" rx="11" fill="${nc.tintBg}"/>`);
      const icon = getIcon(n.icon || "box", nc.iconColor);
      out.push("  " + iconTag(icon, n.x + 24, n.y + Math.round((n.h - 24) / 2), 24, `data-icon-for="${n.id}"`));
      const tx = n.x + 70;
      if (n.note) {
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 35}" font-size="17" font-weight="600" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 63}" font-size="14" fill="${spec.noteText}">${escapeXml(n.note)}</text>`);
      } else {
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 45}" font-size="17" font-weight="600" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
      }
    } else {
      // blueprint / sketch：左置图标 + 右侧文字
      const icon = getIcon(n.icon || "box", nc.iconColor);
      out.push("  " + iconTag(icon, n.x + 20, n.y + Math.round((n.h - 34) / 2), 34, `data-icon-for="${n.id}"`));
      const tx = n.x + 66;
      if (n.note) {
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 36}" font-size="17" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 64}" font-size="14" fill="${spec.noteText}">${escapeXml(n.note)}</text>`);
      } else {
        out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 44}" font-size="17" font-weight="700" fill="${spec.mainText}">${escapeXml(n.label)}</text>`);
      }
    }
  }

  // 7. 边标签
  for (const e of layout.edges) {
    if (!e.label) continue;
    if (!e.labelBox) throw new Error(`边标签"${e.label}"无合法空位`);
    const b = e.labelBox;
    const tw = estWidth(e.label, 14);
    const x = Math.round(b.x + (b.w - tw) / 2);
    const y = Math.round(b.y + 18);
    const vis = edgeVisual(e, spec, layout);
    const color = vis ? vis.labelColor : "#3B7BE0";
    out.push(`  <text data-edge-label="${escapeXml(e.id)}" x="${x}" y="${y}" font-size="14" font-weight="600" fill="${color}">${escapeXml(e.label)}</text>`);
  }

  out.push(`</svg>`);
  return out.join("\n") + "\n";
}
