// score-layout.mjs — 布局几何代价与量化指标（用于 ELK 多候选自动寻优 + QA 报告）
import { segHitsRect, polyCrossCount } from "./geometry.mjs";

export function computeMetrics(nodes, edges, containers = []) {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  let nodeOverlaps = 0;
  const nodeOverlapPairs = [];
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i], b = nodes[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 0 && oy > 0) { nodeOverlaps += 1; nodeOverlapPairs.push([a.id, b.id]); }
    }
  }

  const polys = [];
  let crossNodeHits = 0;
  const crossNodeList = [];
  let totalBends = 0, maxBends = 0, totalLength = 0;
  let lineCrossNodeList = [];
  for (const e of edges) {
    const pts = e.points || [];
    const segs = Math.max(0, pts.length - 1);
    const bends = Math.max(0, segs - 1);
    totalBends += bends;
    maxBends = Math.max(maxBends, bends);
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
      totalLength += Math.hypot(x2 - x1, y2 - y1);
      for (const n of nodes) {
        if (n.id === e.from || n.id === e.to) continue;
        if (segHitsRect(pts[i], pts[i + 1], n, 3)) {
          crossNodeHits += 1;
          crossNodeList.push({ edge: e.id, node: n.id });
        }
      }
    }
    polys.push({ id: e.id, from: e.from, to: e.to, pts });
  }
  const cc = polyCrossCount(polys);

  // 跨层上行线（DOWN 方向下终点 y 明显小于起点 y 的主线）
  let upEdges = 0;
  for (const e of edges) {
    const a = nodeMap.get(e.from), b = nodeMap.get(e.to);
    if (!a || !b || !e.points.length) continue;
    if (b.y + b.h < a.y - 40 && e.style !== "aux") upEdges += 1;
  }

  // 容器内边距不足（顶部标题区 44px，其余三边 30px）
  let paddingViolations = 0;
  for (const c of containers) {
    const kids = nodes.filter((n) => n.container === c.id);
    for (const k of kids) {
      if (k.x - c.x < 30 || (c.x + c.w) - (k.x + k.w) < 30 || k.y - c.y < 48 || (c.y + c.h) - (k.y + k.h) < 30) paddingViolations += 1;
    }
  }

  // 标签落进节点卡片（含文字）碰撞数：寻优时必须重罚，防止线好看但标签压卡
  let labelNodeHits = 0;
  for (const e of edges) {
    if (!e.labelBox) continue;
    const r = { x: e.labelBox.x + 2, y: e.labelBox.y + 2, w: Math.max(1, e.labelBox.w - 4), h: Math.max(1, e.labelBox.h - 4) };
    for (const n of nodes) {
      const ox = Math.min(r.x + r.w, n.x + n.w) - Math.max(r.x, n.x);
      const oy = Math.min(r.y + r.h, n.y + n.h) - Math.max(r.y, n.y);
      if (ox > 0 && oy > 0) labelNodeHits += 1;
    }
  }

  return {
    labelNodeHits,
    nodeOverlaps, nodeOverlapPairs,
    crossNodeHits, crossNodeList: crossNodeList.slice(0, 20),
    crossings: cc.count, crossingPairs: cc.pairs,
    totalBends, maxBends, upEdges, paddingViolations,
    totalLength: Math.round(totalLength),
  };
}

export function scoreMetrics(m) {
  return m.labelNodeHits * 4000 + m.nodeOverlaps * 10000
    + m.crossNodeHits * 3000
    + m.paddingViolations * 1500
    + m.crossings * 120
    + m.totalBends * 8
    + m.upEdges * 15
    + m.totalLength * 0.02;
}

// 线条简洁度综合分：Critic 主观分扣除「交叉 + 高弯折(>2 弯/线) + 累计弯折」惩罚。
// 防止静态卡片对称但连线来回拐的候选（如 11 弯蛇皮线）靠 Critic 高分压过少弯直连版。
export function lineCleanScore(cand) {
  const m = (cand && cand.layout && cand.layout.metrics) || {};
  const cross = Number(m.crossings || 0), maxB = Number(m.maxBends || 0), totB = Number(m.totalBends || 0);
  const base = (cand && cand.critic) ? cand.critic.tier2.total : 0;
  return base - (cross * 30 + Math.max(0, maxB - 2) * 12 + totB * 1.5);
}
