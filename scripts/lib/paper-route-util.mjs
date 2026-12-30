// paper-route-util.mjs — 学术论文布局引擎共享工具：避让盒、含母线碰撞硬约束的标签放置、画布边界预算
import { estWidth, segHitsRect } from "./geometry.mjs";
import { distToRectBorder, pathHitsNodes } from "./port-fix.mjs";
import { placeLabelsForEdges } from "./label-place.mjs";
import { richWidth } from "./math-tex.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { TENSOR_DEPTH } from "./styles/specs.mjs";

// 节点避让盒：包含 tensor 的 2.5D 顶面与右侧面外轮廓，以及 ×N 堆叠线下探 14px
export function effNodeBoxes(nodes) {
  return nodes.map((n) => {
    if (n.kind === "tensor") return { ...n, y: n.y - TENSOR_DEPTH.dy, h: n.h + TENSOR_DEPTH.dy + (n.stackLabel ? 14 : 0), w: n.w + TENSOR_DEPTH.dx };
    return { ...n, h: n.h + (n.stackLabel ? 14 : 0) };
  });
}

// 标签放置：写入精确富文本宽度 _labelW，并把公共母线 busBars 作为不可穿越伪折线合并进碰撞集参与 H1 硬约束
export function placePaperLabels(edges, nodes, zones, busBars = []) {
  for (const e of edges) {
    if (e.isBranch || !e.label) { e.labelBox = null; continue; }
    e._labelW = richWidth(e.label, 14);
    if (!e.labelBox || !e.labelBox.w) e.labelBox = null;
  }
  // 碰撞几何包含：所有连线（含无标签线与汇流无箭头支线）+ 所有母线；但只为有 label 且非 isBranch 的边生成标签
  const collisionGeo = [
    ...edges.map((e) => (e.isBranch || !e.label ? { ...e, label: "", labelBox: null } : e)),
    ...busBars.map((b, i) => ({ id: `__busbar_${i}`, points: b.points })),
  ];
  const eff = effNodeBoxes(nodes);
  const placed = placeLabelsForEdges(collisionGeo, eff, zones);
  for (const e of edges) {
    e.labelBox = (e.label && !e.isBranch) ? (placed.get(e.id) || null) : null;
  }
  return placed;
}

// 汇总论文布局的边界宽高（含 tensor 侧面/顶面、堆叠线、标签、自由文本；四边安全留白由 layout-diagram 统一归一）
export function finalizePaperLayout(ir, { engine, nodes, containers = [], edges = [], busBars = [], freeTexts = [], spineMeta = null, extraBounds = null }) {
  let maxRight = 0, maxBottom = 0;
  for (const n of nodes) {
    maxRight = Math.max(maxRight, n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0));
    maxBottom = Math.max(maxBottom, n.y + n.h + (n.stackLabel ? 14 : 0));
  }
  for (const c of containers) { maxRight = Math.max(maxRight, c.x + c.w); maxBottom = Math.max(maxBottom, c.y + c.h); }
  for (const e of edges) {
    for (const [x, y] of e.points || []) { maxRight = Math.max(maxRight, x); maxBottom = Math.max(maxBottom, y); }
    if (e.labelBox) { maxRight = Math.max(maxRight, e.labelBox.x + e.labelBox.w); maxBottom = Math.max(maxBottom, e.labelBox.y + e.labelBox.h); }
  }
  for (const ft of freeTexts) {
    const w = estWidth(ft.text || "", ft.size || 16) + 16;
    maxRight = Math.max(maxRight, ft.x + w);
    maxBottom = Math.max(maxBottom, ft.y + 6);
  }
  if (extraBounds) {
    maxRight = Math.max(maxRight, extraBounds.maxRight || 0);
    maxBottom = Math.max(maxBottom, extraBounds.maxBottom || 0);
  }
  const metrics = computeMetrics(nodes, edges.filter((e) => !e.isBranch), containers);
  const out = {
    kind: ir.kind,
    palette: ir.palette,
    style: ir.style,
    engine,
    nodes,
    containers,
    edges,
    busBars,
    freeTexts,
    metrics,
    score: scoreMetrics(metrics),
    width: Math.ceil((maxRight + 56) / 4) * 4,
    height: Math.ceil((maxBottom + 56) / 4) * 4,
  };
  if (spineMeta) out.spineMeta = spineMeta;
  return out;
}

// 在候选线段上为边标签寻找一个满足 H1/H2/H3/H5 的提示位（优先水平段上方）
export function hintAboveSegment(pts, labelW) {
  if (!pts || pts.length < 2) return null;
  const w = labelW + 20, h = 26;
  // 优先最长水平段，其次首段中点
  let best = null, bestLen = -1;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const dx = Math.abs(pts[i + 1][0] - pts[i][0]), dy = Math.abs(pts[i + 1][1] - pts[i][1]);
    if (dy < 1 && dx > bestLen) { bestLen = dx; best = [pts[i], pts[i + 1]]; }
  }
  const seg = best || [pts[0], pts[1]];
  const mx = (seg[0][0] + seg[1][0]) / 2, my = (seg[0][1] + seg[1][1]) / 2;
  return { x: Math.round(mx - w / 2), y: Math.round(my - 32), w, h };
}

// —— 确定性避障路径选择器（所有候选均已正交化，硬筛不碰非端点节点外轮廓/张量厚度、不穿自身、末端 ≥20、不叠线不擦近平行线）——
function overlapLen(a, b) {
  if (a[0][0] === a[1][0] && b[0][0] === b[1][0] && a[0][0] === b[0][0]) {
    return Math.min(Math.max(a[0][1], a[1][1]), Math.max(b[0][1], b[1][1])) - Math.max(Math.min(a[0][1], a[1][1]), Math.min(b[0][1], b[1][1]));
  }
  if (a[0][1] === a[1][1] && b[0][1] === b[1][1] && a[0][1] === b[0][1]) {
    return Math.min(Math.max(a[0][0], a[1][0]), Math.max(b[0][0], b[1][0])) - Math.max(Math.min(a[0][0], a[1][0]), Math.min(b[0][0], b[1][0]));
  }
  return 0;
}

function segParallelTooClose(a, b) {
  if (a[0][0] === a[1][0] && b[0][0] === b[1][0]) {
    const d = Math.abs(a[0][0] - b[0][0]);
    const ov = Math.min(Math.max(a[0][1], a[1][1]), Math.max(b[0][1], b[1][1])) - Math.max(Math.min(a[0][1], a[1][1]), Math.min(b[0][1], b[1][1]));
    return d >= 0.5 && d < 11 && ov > 24;
  }
  if (a[0][1] === a[1][1] && b[0][1] === b[1][1]) {
    const d = Math.abs(a[0][1] - b[0][1]);
    const ov = Math.min(Math.max(a[0][0], a[1][0]), Math.max(b[0][0], b[1][0])) - Math.max(Math.min(a[0][0], a[1][0]), Math.min(b[0][0], b[1][0]));
    return d >= 0.5 && d < 11 && ov > 24;
  }
  return false;
}

// 共线三连点无条件删中点 + 重复点去除（彻底消除越过后折返的共线尖刺）
export function cleanRoute(pts) {
  if (!pts) return [];
  let cur = [];
  for (const p of pts) {
    const q = [Math.round(p[0]), Math.round(p[1])];
    if (!cur.length || cur[cur.length - 1][0] !== q[0] || cur[cur.length - 1][1] !== q[1]) cur.push(q);
  }
  let changed = true;
  while (changed && cur.length > 2) {
    changed = false;
    for (let i = 1; i < cur.length - 1; i += 1) {
      const a = cur[i - 1], b = cur[i], c = cur[i + 1];
      if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) {
        cur.splice(i, 1); changed = true; break;
      }
    }
  }
  return cur;
}

export function pathIsClean(rawPts, nodes, fromId, toId, existingEdges = [], busBars = []) {
  const pts = cleanRoute(rawPts);
  if (!pts || pts.length < 2) return false;
  const eff = effNodeBoxes(nodes);
  if (pathHitsNodes(pts, nodes, fromId, toId)) return false;
  const segs = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i], b = pts[i + 1];
    if (a[0] !== b[0] && a[1] !== b[1]) return false; // 非正交
    if (a[0] === b[0] && a[1] === b[1]) continue;
    segs.push([a, b]);
    for (const n of eff) {
      if (n.id === fromId || n.id === toId) continue;
      if (segHitsRect(a, b, n, -6)) return false; // 与非端点节点外扩 6px 相交
    }
  }
  if (!segs.length) return false;
  // 贴边/端口/穿身口径必须用未充气的真实卡片矩形（与 verify-geometry 的 data-box 完全一致）；充气盒仅用于避让非端点节点装饰
  const sNode = nodes.find((n) => n.id === fromId), tNode = nodes.find((n) => n.id === toId);
  if (sNode) {
    const d0 = distToRectBorder(pts[0], sNode);
    if (d0 > 8 || d0 < -10) return false;
  }
  if (tNode) {
    const tipPt = pts[pts.length - 1];
    const dTip = distToRectBorder(tipPt, tNode);
    if (dTip > 8 || dTip < -10) return false; // 箭头尖端必须落在目标边框上（不允许悬空在目标之外）
  }
  // 首段与末段的内部采样点（避开端点本身 4px 邻域）不得进入源/目标矩形内部身体
  const insideInterior = (px, py, n) => px > n.x + 3 && px < n.x + n.w - 3 && py > n.y + 3 && py < n.y + n.h - 3;
  if (sNode) {
    const [ax, ay] = segs[0][0], [bx, by] = segs[0][1];
    for (const f of [0.25, 0.5, 0.75]) {
      const px = ax + (bx - ax) * f, py = ay + (by - ay) * f;
      if (Math.hypot(px - ax, py - ay) > 5 && insideInterior(px, py, sNode)) return false;
    }
  }
  if (tNode) {
    const [ax, ay] = segs[segs.length - 1][0], [bx, by] = segs[segs.length - 1][1];
    for (const f of [0.25, 0.5, 0.75]) {
      const px = ax + (bx - ax) * f, py = ay + (by - ay) * f;
      if (Math.hypot(bx - px, by - py) > 5 && insideInterior(px, py, tNode)) return false;
    }
  }
  for (const [pt, nd] of [[pts[0], sNode], [pts[pts.length - 1], tNode]]) {
    if (!nd) continue;
    const corners = [[nd.x, nd.y], [nd.x + nd.w, nd.y], [nd.x, nd.y + nd.h], [nd.x + nd.w, nd.y + nd.h]];
    if (Math.min(...corners.map(([cx, cy]) => Math.hypot(pt[0] - cx, pt[1] - cy))) < 12) return false;
  }
  // 末端直段 ≥20px
  const lastSeg = segs[segs.length - 1];
  if (Math.hypot(lastSeg[1][0] - lastSeg[0][0], lastSeg[1][1] - lastSeg[0][1]) < 20) return false;
  // 中间折点不得落入自身源/目标内缩框（防斜切穿身或反折入身）
  for (let k = 1; k < pts.length - 1; k += 1) {
    const [px, py] = pts[k];
    for (const n of eff) {
      if (n.id !== fromId && n.id !== toId) continue;
      if (px > n.x + 2 && px < n.x + n.w - 2 && py > n.y + 2 && py < n.y + n.h - 2) return false;
    }
  }
  // 与已有连线/母线叠压或平行过近检查（排除同一 from/to 在共享节点边界的天然短邻接？overlapping-segments 对任何两条 connectors 都查 >4px，故严格查）
  const allSegs = [];
  for (const e of existingEdges) {
    const p = e.points || [];
    for (let i = 0; i < p.length - 1; i += 1) allSegs.push([p[i], p[i + 1]]);
  }
  for (const b of busBars) {
    const p = b.points || [];
    for (let i = 0; i < p.length - 1; i += 1) allSegs.push([p[i], p[i + 1]]);
  }
  for (const sa of segs) {
    for (const sb of allSegs) {
      if (overlapLen(sa, sb) > 4) return false;
      if (segParallelTooClose(sa, sb)) return false;
    }
  }
  return true;
}

export function pickCleanPath(candidates, nodes, fromId, toId, existingEdges = [], busBars = []) {
  for (const raw of candidates) {
    const pts = cleanRoute(raw);
    if (pathIsClean(pts, nodes, fromId, toId, existingEdges, busBars)) return pts;
  }
  return candidates.length ? cleanRoute(candidates[0]) : null;
}
