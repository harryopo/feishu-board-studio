// port-fix.mjs — 连线端点正交后处理：菱形走四顶点标准端口，异常边自动换端口消穿线/消脱钩
import { segHitsRect, orthoSnap } from "./geometry.mjs";

// 生成节点标准候选端口（位置与向外单位法线）
export function nodePorts(n) {
  if (n.kind === "decision") {
    const cx = Math.round(n.x + n.w / 2), cy = Math.round(n.y + n.h / 2);
    return [
      { pos: [cx, n.y], dir: [0, -1], name: "N" },
      { pos: [n.x + n.w, cy], dir: [1, 0], name: "E" },
      { pos: [cx, n.y + n.h], dir: [0, 1], name: "S" },
      { pos: [n.x, cy], dir: [-1, 0], name: "W" },
    ];
  }
  const cx = Math.round(n.x + n.w / 2), cy = Math.round(n.y + n.h / 2);
  // 矩形：四条边中点（避开左色条与文字区，标准出点）
  return [
    { pos: [cx, n.y], dir: [0, -1], name: "N" },
    { pos: [n.x + n.w, cy], dir: [1, 0], name: "E" },
    { pos: [cx, n.y + n.h], dir: [0, 1], name: "S" },
    { pos: [n.x, cy], dir: [-1, 0], name: "W" },
  ];
}

// 在保持端口法线出/入的前提下，连接 P0 与 P1 生成候选正交折线
function orthogonalPathsBetween(p0, d0, p1, d1, lead = 28) {
  const a = [p0[0] + d0[0] * lead, p0[1] + d0[1] * lead];
  const b = [p1[0] - d1[0] * lead, p1[1] - d1[1] * lead];
  const heads = [p0, a], tails = [b, p1];
  const paths = [];
  // 1) a -> b 直连或单折点（L 形）
  if (a[0] === b[0] || a[1] === b[1]) paths.push([...heads, ...tails]);
  const l1 = [a, [b[0], a[1]], b];
  const l2 = [a, [a[0], b[1]], b];
  paths.push([...heads, ...l1.slice(1), ...tails]);
  paths.push([...heads, ...l2.slice(1), ...tails]);
  // 2) 双折点（Z/U 形：先沿 d0 继续走一段到中线，再垂直/水平过渡）
  if (d0[0] !== 0) { // d0 水平，先水平到 (a.x + d0.x*extra, a.y) 再转到 b
    for (const off of [32, 64]) {
      const m1 = [a[0] + d0[0] * off, a[1]];
      const m2 = [m1[0], b[1]];
      paths.push([...heads, m1, m2, b, ...tails.slice(1)]);
    }
  } else { // d0 垂直
    for (const off of [32, 64]) {
      const m1 = [a[0], a[1] + d0[1] * off];
      const m2 = [b[0], m1[1]];
      paths.push([...heads, m1, m2, b, ...tails.slice(1)]);
    }
  }
  return paths.map((p) => orthoSnap(p, 2)).filter((p) => p.length >= 2);
}

function countBends(pts) {
  let b = 0;
  for (let i = 1; i < pts.length - 1; i += 1) {
    const a = pts[i - 1], m = pts[i], c = pts[i + 1];
    if (!((a[0] === m[0] && m[0] === c[0]) || (a[1] === m[1] && m[1] === c[1]))) b += 1;
  }
  return b;
}

export function pathLength(pts) {
  let L = 0;
  for (let i = 0; i < pts.length - 1; i += 1) L += Math.hypot(pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]);
  return L;
}

// 折线是否穿过任意节点内部（内缩 inset），excludeIds 为允许接触的端点 id（对源/目标只放行极短的首末段）
export function pathHitsNodes(pts, nodes, fromId, toId) {
  for (const n of nodes) {
    const isOwn = n.id === fromId || n.id === toId;
    const inner = { x: n.x + 3, y: n.y + 3, w: Math.max(2, n.w - 6), h: Math.max(2, n.h - 6) };
    if (isOwn) {
      // 自身节点：非首末段的线段不得进入内部
      for (let i = 0; i < pts.length - 1; i += 1) {
        if (i === 0 || i === pts.length - 2) continue;
        if (segHitsRect(pts[i], pts[i + 1], inner, 0)) return true;
      }
      // 中间折点（除首尾两点本身外）不得落在自身节点内缩框内（抓斜切穿身的长线段）
      for (let k = 1; k < pts.length - 1; k += 1) {
        const [px, py] = pts[k];
        // 菱形用斜边内缩判定，矩形用内缩框判定
        if (n.kind === "decision") {
          const cx = n.x + n.w / 2, cy = n.y + n.h / 2, hw = n.w / 2 - 4, hh = n.h / 2 - 4;
          if (Math.abs(px - cx) / hw + Math.abs(py - cy) / hh < 0.96) return true;
        } else if (px > inner.x && px < inner.x + inner.w && py > inner.y && py < inner.y + inner.h) {
          return true;
        }
      }
      // 首段/末段本身也不得横穿自身核心（首段除起点外其余部分须快速离开核心：采样线段 25%/50% 处不得深陷核心 20px 内）
      for (const seg of [ [pts[0], pts[1]], [pts[pts.length - 2], pts[pts.length - 1]] ]) {
        for (const f of [0.3, 0.55, 0.8]) {
          const px = seg[0][0] + (seg[1][0] - seg[0][0]) * f;
          const py = seg[0][1] + (seg[1][1] - seg[0][1]) * f;
          if (n.kind === "decision") {
            const cx = n.x + n.w / 2, cy = n.y + n.h / 2, hw = n.w / 2 - 6, hh = n.h / 2 - 6;
            if (Math.abs(px - cx) / hw + Math.abs(py - cy) / hh < 0.88) return true;
          } else if (px > n.x + 20 && px < n.x + n.w - 20 && py > n.y + 18 && py < n.y + n.h - 18) {
            return true;
          }
        }
      }
    } else {
      for (let i = 0; i < pts.length - 1; i += 1) {
        if (segHitsRect(pts[i], pts[i + 1], inner, 0)) return true;
      }
    }
  }
  return false;
}

export function refineEdgeEndpoints(edges, nodes) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  for (const e of edges) {
    const s = nodeMap.get(e.from), t = nodeMap.get(e.to);
    if (!s || !t) continue;
    const origPts = e.points.map((p) => [Math.round(p[0]), Math.round(p[1])]);
    const isDiamond = s.kind === "decision" || t.kind === "decision";
    const origBad = pathHitsNodes(origPts, nodes, e.from, e.to) || !isEndpointNear(origPts, s, t);

    if (!origBad) {
      e.points = origPts; // 布局器给出的干净路径原样保留，绝不二次扭曲
      continue;
    }

    // 候选端口集合：菱形限 4 顶点；若边异常则矩形也开放 4 边中点
    const sPorts = nodePorts(s);
    const tPorts = nodePorts(t);
    // 排序优先贴近原始起终点的端口
    const s0 = origPts[0], t0 = origPts[origPts.length - 1];
    sPorts.sort((a, b) => dist(a.pos, s0) - dist(b.pos, s0));
    tPorts.sort((a, b) => dist(a.pos, t0) - dist(b.pos, t0));

    let best = null, bestScore = Infinity;
    const maxS = isDiamond ? 4 : 4, maxT = isDiamond ? 4 : 4;
    for (const sp of sPorts.slice(0, maxS)) {
      for (const tp of tPorts.slice(0, maxT)) {
        const paths = orthogonalPathsBetween(sp.pos, sp.dir, tp.pos, tp.dir, isDiamond ? 24 : 28);
        for (const p of paths) {
          if (p.length < 2 || pathHitsNodes(p, nodes, e.from, e.to)) continue;
          // 不能碰到任何非关联容器的装饰（节点外卡由上面节点检测覆盖）
          const score = countBends(p) * 24 + pathLength(p) * 0.12 + dist(p[0], s0) * 0.3 + dist(p[p.length - 1], t0) * 0.3;
          if (score < bestScore) { bestScore = score; best = p; }
        }
      }
    }
    e.points = best || origPts;
  }
  return edges;
}

function isEndpointNear(pts, s, t) {
  return distToRectBorder(pts[0], s) <= 6 && distToRectBorder(pts[pts.length - 1], t) <= 6;
}

export function distToRectBorder(p, r) {
  const inX = p[0] >= r.x && p[0] <= r.x + r.w;
  const inY = p[1] >= r.y && p[1] <= r.y + r.h;
  if (inX && inY) {
    // 在矩形内部：取到最近边的距离为负（表示陷入内部）
    return -Math.min(p[0] - r.x, r.x + r.w - p[0], p[1] - r.y, r.y + r.h - p[1]);
  }
  const dx = Math.max(r.x - p[0], 0, p[0] - (r.x + r.w));
  const dy = Math.max(r.y - p[1], 0, p[1] - (r.y + r.h));
  return Math.hypot(dx, dy);
}

function dist(a, b) { return Math.hypot(a[0] - b[0], a[1] - b[1]); }
