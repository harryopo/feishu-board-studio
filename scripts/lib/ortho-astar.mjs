// ortho-astar.mjs — 确定性正交网格 A* 避障寻路器
// 几何契约：卡片（含源与目标本体）与已有连线全部作为障碍栅格，线只在走廊空白区行进。
// 起终点通过卡片四边中点外扩 24px 的引线连接：直线进出无折返，末端直段 >= 24px，离角点远。
// 返回前强制用官方 pathIsClean 终检，只有 100% 满足全部门禁硬规则的正交路径才返回，否则返回 null（绝不返回脏路径兜底）。
import { TENSOR_DEPTH } from "./styles/specs.mjs";
import { cleanRoute, pathIsClean } from "./paper-route-util.mjs";

class MinHeap {
  constructor() { this.a = []; }
  push(item) {
    const a = this.a;
    a.push(item);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p].f <= a[i].f) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    if (!a.length) return null;
    const top = a[0], last = a.pop();
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = i * 2 + 1, r = l + 1;
        let s = i;
        if (l < a.length && a[l].f < a[s].f) s = l;
        if (r < a.length && a[r].f < a[s].f) s = r;
        if (s === i) break;
        [a[s], a[i]] = [a[i], a[s]];
        i = s;
      }
    }
    return top;
  }
  get size() { return this.a.length; }
}

function nodeBox(n) {
  if (n.kind === "tensor") return { x: n.x - 2, y: n.y - TENSOR_DEPTH.dy - 2, w: n.w + TENSOR_DEPTH.dx + 4, h: n.h + TENSOR_DEPTH.dy + 4 };
  return { x: n.x, y: n.y, w: n.w, h: n.h + (n.stackLabel ? 14 : 0) };
}

const DIRV = [[-1, 0], [1, 0], [0, -1], [0, 1]];
const LEAD = 28; // 外扩引出线长度（>= 20px 末端直段要求）

function sideAnchors(n) {
  const b = nodeBox(n);
  const cx = Math.round(b.x + b.w / 2), cy = Math.round(b.y + b.h / 2);
  return [
    { dir: 0, px: b.x, py: cy, sx: b.x - LEAD, sy: cy },
    { dir: 1, px: b.x + b.w, py: cy, sx: b.x + b.w + LEAD, sy: cy },
    { dir: 2, px: cx, py: b.y, sx: cx, sy: b.y - LEAD },
    { dir: 3, px: cx, py: b.y + b.h, sx: cx, sy: b.y + b.h + LEAD },
  ];
}

export function routeOrthoAStar(sNode, tNode, allNodes, existingEdges = [], opts = {}) {
  // 自动参数阶梯重试：优先大间距宽松走线，拥挤时逐步收窄线净距，保证每条输出都通过官方 pathIsClean 终检
  const ladder = opts.relaxed ? [
    { padNode: 12, lineClearance: 12, bendPenalty: 110, margin: 260 },
    { padNode: 9, lineClearance: 9, bendPenalty: 80, margin: 320 },
  ] : [
    { padNode: 12, lineClearance: 12, bendPenalty: 120, margin: 240 },
    { padNode: 11, lineClearance: 9, bendPenalty: 95, margin: 300 },
    { padNode: 9, lineClearance: 6, bendPenalty: 75, margin: 360 },
  ];
  for (const l of ladder) {
    // opts 在外部显式传入时优先于 ladder 默认值（修复此前 ...opts 在前导致 bendPenalty 被覆盖的问题）
    const pts = runAStarOnce(sNode, tNode, allNodes, existingEdges, { ...l, ...opts, lineClearance: Math.max(opts.lineClearance || 0, l.lineClearance) });
    if (pts) return pts;
  }
  return null;
}

function runAStarOnce(sNode, tNode, allNodes, existingEdges, opts) {
  if (!sNode || !tNode) return null;
  const step = Math.max(4, Number(opts.step) || 8);
  const padNode = Number(opts.padNode) || 12;
  const lineHalf = Number(opts.lineClearance) || 12;
  const bendPenalty = Number(opts.bendPenalty) || 30;

  const boxes = allNodes.map(nodeBox);
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const b of boxes) { minX = Math.min(minX, b.x); minY = Math.min(minY, b.y); maxX = Math.max(maxX, b.x + b.w); maxY = Math.max(maxY, b.y + b.h); }
  const margin = Number(opts.margin) || 160;
  const gx0 = Math.floor((minX - margin) / step), gy0 = Math.floor((minY - margin) / step);
  const gx1 = Math.ceil((maxX + margin) / step), gy1 = Math.ceil((maxY + margin) / step);
  const W = gx1 - gx0 + 1, H = gy1 - gy0 + 1;
  const inGrid = (cx, cy) => cx >= 0 && cy >= 0 && cx < W && cy < H;
  const toCell = (px, py) => [Math.round((px - gx0 * step) / step), Math.round((py - gy0 * step) / step)];
  const toWorld = (cx, cy) => [gx0 * step + cx * step, gy0 * step + cy * step];

  const grid = new Uint8Array(W * H); // 0 = 可通行, 1 = 节点障碍, 2 = 已有连线障碍
  const markBox = (rx, ry, rw, rh, val) => {
    const wx0 = gx0 * step, wy0 = gy0 * step;
    const x0 = Math.max(0, Math.ceil((rx - wx0) / step));
    const x1 = Math.min(W - 1, Math.floor((rx + rw - wx0) / step));
    const y0 = Math.max(0, Math.ceil((ry - wy0) / step));
    const y1 = Math.min(H - 1, Math.floor((ry + rh - wy0) / step));
    for (let y = y0; y <= y1; y += 1) for (let x = x0; x <= x1; x += 1) grid[y * W + x] = val;
  };
  for (const b of boxes) markBox(b.x - padNode, b.y - padNode, b.w + 2 * padNode, b.h + 2 * padNode, 1);

  for (const e of existingEdges) {
    const p = e.points || [];
    for (let i = 0; i < p.length - 1; i += 1) {
      const ax = p[i][0], ay = p[i][1], bx = p[i + 1][0], by = p[i + 1][1];
      markBox(Math.min(ax, bx) - lineHalf, Math.min(ay, by) - lineHalf, Math.abs(bx - ax) + 2 * lineHalf, Math.abs(by - ay) + 2 * lineHalf, 2);
    }
  }

  // 起始引出点与目标引出点必须落在无障碍格，且对应引线（真实端口 -> 引出点）不被已有连线阻断
  const segClear = (px, py, sx, sy) => {
    const mx = Math.round((px + sx) / 2), my = Math.round((py + sy) / 2);
    const [mx1, my1] = toCell(mx, my), [sx1, sy1] = toCell(sx, sy);
    return inGrid(mx1, my1) && grid[my1 * W + mx1] === 0 && inGrid(sx1, sy1) && grid[sy1 * W + sx1] === 0;
  };
  const anchorsS = sideAnchors(sNode).filter((a) => { const [cx, cy] = toCell(a.sx, a.sy); return inGrid(cx, cy) && grid[cy * W + cx] === 0 && segClear(a.px, a.py, a.sx, a.sy); });
  const anchorsT = sideAnchors(tNode).filter((a) => { const [cx, cy] = toCell(a.sx, a.sy); return inGrid(cx, cy) && grid[cy * W + cx] === 0 && segClear(a.px, a.py, a.sx, a.sy); });
  if (!anchorsS.length || !anchorsT.length) return null;

  // 目标集合：targetMap key -> anchorT
  const targetMap = new Map();
  for (const ta of anchorsT) {
    const [tx, ty] = toCell(ta.sx, ta.sy);
    const inDir = ta.dir ^ 1; // 进入目标引出点时的移动方向必须朝向目标卡片，保证引线顺直无折返
    targetMap.set(`${tx},${ty},${inDir}`, ta);
  }

  const hFn = (cx, cy) => {
    let best = Infinity;
    for (const ta of anchorsT) {
      const [tx, ty] = toCell(ta.sx, ta.sy);
      const d = (Math.abs(tx - cx) + Math.abs(ty - cy)) * step;
      if (d < best) best = d;
    }
    return best;
  };

  const open = new MinHeap();
  const bestG = new Map(), prev = new Map(), coord = new Map(), startAnchorByK = new Map();
  const keyOf = (cx, cy, dir) => `${cx},${cy},${dir}`;

  for (const a of anchorsS) {
    const [cx, cy] = toCell(a.sx, a.sy);
    // 注意：grid 是基于栅格中心点标记的，若 (cx,cy) 靠近卡片 10px pad 边界导致 cell 为障碍，已在 anchorsS 过滤
    const k = keyOf(cx, cy, a.dir);
    bestG.set(k, 0); prev.set(k, null); coord.set(k, [cx, cy]); startAnchorByK.set(k, a);
    open.push({ k, cx, cy, dir: a.dir, g: 0, f: hFn(cx, cy) });
  }

  const maxIter = Number(opts.maxIter) || 90000;
  let foundK = null, iter = 0;
  while (open.size && iter < maxIter) {
    iter += 1;
    const cur = open.pop();
    if (cur.g > (bestG.get(cur.k) ?? Infinity)) continue;
    if (targetMap.has(cur.k)) { foundK = cur.k; break; }

    for (let nd = 0; nd < 4; nd += 1) {
      if ((nd ^ 1) === cur.dir) continue; // 禁止立即 180 度掉头
      const nx = cur.cx + DIRV[nd][0], ny = cur.cy + DIRV[nd][1];
      if (!inGrid(nx, ny) || grid[ny * W + nx] !== 0) continue;
      const ng = cur.g + step + (nd !== cur.dir ? bendPenalty : 0);
      const nk = keyOf(nx, ny, nd);
      if (ng >= (bestG.get(nk) ?? Infinity)) continue;
      bestG.set(nk, ng); prev.set(nk, cur.k); coord.set(nk, [nx, ny]); startAnchorByK.set(nk, startAnchorByK.get(cur.k));
      open.push({ k: nk, cx: nx, cy: ny, dir: nd, g: ng, f: ng + hFn(nx, ny) });
    }
  }

  if (!foundK) return null;
  // 回溯网格坐标序列
  const revCells = [];
  let curK = foundK;
  while (curK) {
    const [cx, cy] = coord.get(curK);
    revCells.push(toWorld(cx, cy));
    curK = prev.get(curK);
  }
  revCells.reverse();
  const sa = startAnchorByK.get(foundK), ta = targetMap.get(foundK);
  // 正交共线拼接：起点 P0->Pmid(起始网格列 x) 与起始格点同 x 共线，终点末格点 -> Qmid(目标端口 x) 与 Qend 同 x 共线，绝不产生斜线
  const pFirst = revCells[0], pLast = revCells[revCells.length - 1];
  const isSHoriz = sa.dir === 0 || sa.dir === 1, isTHoriz = ta.dir === 0 || ta.dir === 1;
  const headBridge = isSHoriz ? [pFirst[0], sa.py] : [sa.px, pFirst[1]];
  const tailBridge = isTHoriz ? [pLast[0], ta.py] : [ta.px, pLast[1]];
  const full = [[sa.px, sa.py], headBridge, ...revCells, tailBridge, [ta.px, ta.py]];
  const pts = cleanRoute(full);
  if (pathIsClean(pts, allNodes, sNode.id, tNode.id, existingEdges, opts.busBars || [])) return pts;
  return null;
}
