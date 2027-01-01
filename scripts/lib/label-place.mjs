// label-place.mjs — 连线标签统一放置（Hard-Filter 硬约束一票否决 + Soft-Rank 贴合度排序）
// 硬约束与 verify-geometry.mjs 门禁完全对齐：
//  H1 内框与所有折线段（自身及其他边）不相交
//  H2 与所有节点卡片外扩 8px 区域不重叠
//  H3 不骑跨/贴近分区容器四边线（包络边缘距容器线 ≥13px）
//  H4 不与其他已放标签重叠
//  H5 包络边缘距所属折线 ≤48px（标签归属清晰，不孤儿化）
// 找不到完全合格位置时返回 null（交由上层换布局/扩大间距，绝不输出违规标签）。
import { segHitsRect } from "./geometry.mjs";

function estTextW(t) {
  return Math.ceil(Array.from(t || "").reduce((s, ch) => s + (/[\u2E80-\u9FFF]/.test(ch) ? 14 : 9.2), 0));
}

export function placeLabelsForEdges(edges, nodes, zones = []) {
  const placed = [];
  const list = edges.filter((e) => e.label && e.points && e.points.length >= 2);
  list.sort((a, b) => (a.labelBox && !b.labelBox ? -1 : !a.labelBox && b.labelBox ? 1 : 0));
  const result = new Map();

  for (const e of list) {
    const tw = e._labelW ? Math.ceil(e._labelW) : estTextW(e.label);
    const w = tw + 20, h = 26;
    const orig = e.labelBox
      ? { x: e.labelBox.x + (e.labelBox.w - w) / 2, y: e.labelBox.y + (e.labelBox.h - h) / 2, w, h }
      : midAnchor(e.points, w, h);

    const candidates = genCandidates(e.points, orig, w, h);
    const valid = [];
    for (const c of candidates) {
      if (isHardValid(c, e, nodes, edges, zones, placed)) valid.push(c);
    }
    let chosen = null;
    if (valid.length) {
      chosen = valid.sort((a, b) => softScore(a, orig, e.points) - softScore(b, orig, e.points))[0];
    }
    result.set(e.id, chosen);
    if (chosen) placed.push(chosen);
  }
  return result;
}

function midAnchor(pts, w, h) {
  let best = [pts[0], pts[1]], bestLen = 0;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const L = Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
    if (L > bestLen) { bestLen = L; best = [pts[i], pts[i + 1]]; }
  }
  const mx = (best[0][0] + best[1][0]) / 2, my = (best[0][1] + best[1][1]) / 2;
  return { x: mx - w / 2, y: my - h / 2, w, h };
}

function genCandidates(pts, orig, w, h) {
  const out = [];
  const push = (x, y) => out.push({ x: Math.round(x), y: Math.round(y), w, h });
  push(orig.x, orig.y);

  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 20) continue;
    const isVert = Math.abs(b[0] - a[0]) < 1;
    const isHoriz = Math.abs(b[1] - a[1]) < 1;
    // 加密水平采样步长至 ~8px（防 17px 级窄走廊窗口被 22px 步长跨过漏解）
    const steps = Math.min(110, Math.max(18, Math.ceil(len / 8)));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps;
      const px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
      if (isHoriz) {
        for (const dy of [-34, -50, 10, 26, -64, 42, -80, 58]) push(px - w / 2, py + dy);
      } else if (isVert) {
        for (const dx of [12, 28, -w - 12, -w - 28, 44, -w - 44]) push(px + dx, py - h / 2);
      } else {
        for (const d of [-24, 24, -48, 48]) push(px - w / 2 + d, py - h - 8);
      }
    }
  }
  return out;
}

function isHardValid(r, selfEdge, nodes, edges, zones, placed) {
  for (const n of nodes) {
    const box = { x: n.x - 8, y: n.y - 8, w: n.w + 16, h: n.h + 16 };
    if (rectOverlap(r, box, 0)) return false;
  }
  for (const z of zones || []) {
    const xOv = r.x < z.x + z.w - 2 && (r.x + r.w) > z.x + 2;
    if (xOv) {
      for (const line of [z.y, z.y + z.h]) {
        const above = (r.y + r.h) <= (line - 13), below = r.y >= (line + 13);
        if (!above && !below) return false;
      }
    }
    const yOv = r.y < z.y + z.h - 2 && (r.y + r.h) > z.y + 2;
    if (yOv) {
      for (const line of [z.x, z.x + z.w]) {
        const left = (r.x + r.w) <= (line - 12), right = r.x >= (line + 12);
        if (!left && !right) return false;
      }
    }
  }
  for (const p of placed) {
    if (rectOverlap(r, p, 4)) return false;
  }
  const innerR = { x: r.x + 4, y: r.y + 3, w: Math.max(4, r.w - 8), h: Math.max(4, r.h - 6) };
  let minDistOwn = Infinity;
  for (const e of edges) {
    const pts = e.points || [];
    for (let i = 0; i < pts.length - 1; i += 1) {
      if (segHitsRect(pts[i], pts[i + 1], innerR, 0)) return false;
      if (e.id === selfEdge.id) minDistOwn = Math.min(minDistOwn, distRectToSeg(innerR, pts[i], pts[i + 1]));
    }
  }
  if (minDistOwn > 40) return false;
  return true;
}

// 供布线器预检单条候选路径能否真实放下标签（与 placeLabelsForEdges 同一套 H1~H5 硬约束，命中即返回）
export function canPlaceLabelOnPts(pts, labelW, allNodes, existingEdges = [], busBars = [], zones = []) {
  if (!pts || pts.length < 2 || !(labelW > 0)) return true;
  const w = Math.ceil(labelW) + 20, h = 26;
  const orig = midAnchor(pts, w, h);
  const selfEdge = { id: "__self_label_check", points: pts };
  const collisionEdges = [selfEdge];
  for (const e of existingEdges) if (e && e.points && e.points.length >= 2) collisionEdges.push(e);
  for (const b of busBars || []) if (b && b.points && b.points.length >= 2) collisionEdges.push({ id: "__bus", points: b.points });

  const tryBox = (x, y) => isHardValid({ x: Math.round(x), y: Math.round(y), w, h }, selfEdge, allNodes, collisionEdges, zones, []);
  if (tryBox(orig.x, orig.y)) return true;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i], b = pts[i + 1];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (len < 20) continue;
    const isVert = Math.abs(b[0] - a[0]) < 1, isHoriz = Math.abs(b[1] - a[1]) < 1;
    const steps = Math.min(28, Math.max(8, Math.ceil(len / 10)));
    for (let s = 0; s <= steps; s += 1) {
      const t = s / steps, px = a[0] + (b[0] - a[0]) * t, py = a[1] + (b[1] - a[1]) * t;
      if (isHoriz) {
        for (const dy of [-34, -50, 10, 26, -64, 42]) if (tryBox(px - w / 2, py + dy)) return true;
      } else if (isVert) {
        for (const dx of [12, 28, -w - 12, -w - 28, 44, -w - 44]) if (tryBox(px + dx, py - h / 2)) return true;
      }
    }
  }
  return false;
}

function softScore(c, orig, ownPts) {
  const dc = Math.hypot(c.x - orig.x, c.y - orig.y);
  const dOwn = distRectMin(c, ownPts);
  const distPenalty = dOwn < 10 ? (10 - dOwn) * 3 : Math.max(0, dOwn - 24) * 2;
  return dc + distPenalty;
}

function distRectMin(r, pts) {
  let m = Infinity;
  for (let i = 0; i < pts.length - 1; i += 1) m = Math.min(m, distRectToSeg(r, pts[i], pts[i + 1]));
  return m;
}

function rectOverlap(a, b, gap) {
  return a.x - gap < b.x + b.w && a.x + a.w + gap > b.x && a.y - gap < b.y + b.h && a.y + a.h + gap > b.y;
}

function distRectToSeg(r, a, b) {
  if (segHitsRect(a, b, r, 0)) return 0;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) / 16));
  let best = Infinity;
  for (let s = 0; s <= steps; s += 1) {
    const px = a[0] + dx * (s / steps), py = a[1] + dy * (s / steps);
    const ox = Math.max(r.x - px, 0, px - (r.x + r.w));
    const oy = Math.max(r.y - py, 0, py - (r.y + r.h));
    const d = Math.hypot(ox, oy);
    if (d < best) best = d;
  }
  return best;
}
