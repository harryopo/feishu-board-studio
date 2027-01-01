// layout-banded.mjs — 纯架构风「层带架构」领域布局器（同层同 y 一字排开 + 重心排序主干对齐 + 走廊车道正交路由）
// 适用：kind === "architecture" 且带 containers 的层带架构图（分层语义强于自由拓扑）
import { orthoSnap } from "./geometry.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { placeLabelsForEdges } from "./label-place.mjs";

export function layoutBanded(ir) {
  const nodeMap = new Map(ir.nodes.map((n) => [n.id, n]));
  // 1. 构建层带：按 IR containers 顺序；游离无容器节点归入与之连线最多的带或独立首带
  const bands = ir.containers.map((c) => ({ id: c.id, label: c.label, colorIndex: c.colorIndex, nodes: ir.nodes.filter((n) => n.container === c.id) }));
  const freeNodes = ir.nodes.filter((n) => !n.container);
  if (freeNodes.length) {
    if (!bands.length) {
      // 无容器纯分层：用 ELK/TALA 更合适，此处兜底为一带
      bands.push({ id: null, label: "", colorIndex: 0, nodes: freeNodes });
    } else {
      for (const n of freeNodes) {
        const counts = new Map();
        for (const e of ir.edges) {
          if (e.from !== n.id && e.to !== n.id) continue;
          const otherId = e.from === n.id ? e.to : e.from;
          const other = nodeMap.get(otherId);
          const b = other && bands.find((bd) => bd.id === other.container);
          if (b) counts.set(b.id, (counts.get(b.id) || 0) + 1);
        }
        let bestB = bands[0], bestC = -1;
        for (const [bid, c] of counts) if (c > bestC) { bestC = c; bestB = bands.find((b) => b.id === bid); }
        bestB.nodes.push(n);
      }
    }
  }
  const nonEmptyBands = bands.filter((b) => b.nodes.length > 0);

  const bandIndexOfNode = new Map();
  nonEmptyBands.forEach((b, bi) => b.nodes.forEach((n) => bandIndexOfNode.set(n.id, bi)));

  // 2. 同层 Barycenter 重心排序（减少跨层交叉）
  const orderInBand = new Map(); // nodeId -> 位置索引
  const recalcOrder = () => {
    for (const b of nonEmptyBands) b.nodes.forEach((n, i) => orderInBand.set(n.id, i));
  };
  recalcOrder();
  for (let iter = 0; iter < 3; iter += 1) {
    for (const b of nonEmptyBands) {
      const posScore = new Map();
      b.nodes.forEach((n, i) => {
        const nbPos = [];
        for (const e of ir.edges) {
          const otherId = e.from === n.id ? e.to : e.to === n.id ? e.from : null;
          if (!otherId) continue;
          const ob = bandIndexOfNode.get(otherId);
          if (ob != null && ob !== bandIndexOfNode.get(n.id)) {
            const obBand = nonEmptyBands[ob];
            const oi = obBand.nodes.findIndex((x) => x.id === otherId);
            nbPos.push(oi >= 0 ? oi : 0);
          }
        }
        posScore.set(n.id, nbPos.length ? nbPos.reduce((s, v) => s + v, 0) / nbPos.length : i);
      });
      // 稳定排序：重心相近时保持原顺序
      const sorted = [...b.nodes].sort((a, b2) => (posScore.get(a.id) - posScore.get(b2.id)) || (orderInBand.get(a.id) - orderInBand.get(b2.id)));
      b.nodes = sorted;
      b.nodes.forEach((n, i) => orderInBand.set(n.id, i));
    }
  }

  // 3. 初始水平布局（每带居中 + 主干对中松弛）
  const gapNode = ir.gapNode || 48;
  const rawBandW = (b) => b.nodes.reduce((s, n) => s + n.w, 0) + Math.max(0, b.nodes.length - 1) * gapNode;
  const contentW = Math.max(640, ...nonEmptyBands.map(rawBandW));

  const layoutRows = () => {
    const posX = new Map(), posY = new Map();
    let cursorY = 0;
    const rowInfo = [];
    nonEmptyBands.forEach((b, bi) => {
      const bw = rawBandW(b);
      const nodeH = Math.max(...b.nodes.map((n) => n.h));
      rowInfo.push({ band: b, y: cursorY, h: nodeH, w: bw, cb: 0, nc: 0 });
      const startX = Math.round((contentW - bw) / 2);
      let x = startX;
      for (const n of b.nodes) { posX.set(n.id, x); posY.set(n.id, cursorY); x += n.w + gapNode; }
      cursorY += nodeH + 120; // 初始层距，稍后按走廊高度精确收紧
    });
    // 主干对齐松弛：让每个节点的 x 向其跨带直连邻居的平均中心靠（保持带内不重叠且间距≥gapNode）
    for (let iter = 0; iter < 6; iter += 1) {
      for (const row of rowInfo) {
        for (const n of row.band.nodes) {
          const cx = posX.get(n.id) + n.w / 2;
          const nbXs = [];
          for (const e of ir.edges) {
            const otherId = e.from === n.id ? e.to : e.to === n.id ? e.from : null;
            if (!otherId || bandIndexOfNode.get(otherId) === bandIndexOfNode.get(n.id)) continue;
            if (e.style === "aux") continue; // 辅助回流不参与主干拉直
            const o = nodeMap.get(otherId);
            const ox = posX.get(otherId);
            if (ox != null) nbXs.push(ox + o.w / 2);
          }
          if (!nbXs.length) continue;
          const target = nbXs.reduce((s, v) => s + v, 0) / nbXs.length - n.w / 2;
          const nextX = Math.round(cx * 0.35 + (target + (n.w / 2 - cx)) * 0.0 + (target - (n.w / 2 - (posX.get(n.id) - (cx - n.w / 2)))) * 0); // 防手误，直接线性插值：
          void nextX;
          const desired = Math.round(posX.get(n.id) * 0.5 + target * 0.5);
          posX.set(n.id, desired);
        }
        // 约束投影：左到右保持最小间距，并向 contentW 居中回拉一点防止越偏越远
        const ns = row.band.nodes;
        for (let i = 1; i < ns.length; i += 1) {
          const prev = ns[i - 1], cur = ns[i];
          const minX = posX.get(prev.id) + prev.w + gapNode;
          if (posX.get(cur.id) < minX) posX.set(cur.id, minX);
        }
        for (let i = ns.length - 2; i >= 0; i -= 1) {
          const next = ns[i + 1], cur = ns[i];
          const maxX = posX.get(next.id) - cur.w - gapNode;
          if (posX.get(cur.id) > maxX) posX.set(cur.id, maxX);
        }
        posY.set(ns[0].id, row.y); // y 同步
        for (const n of ns) posY.set(n.id, row.y);
      }
    }
    return { posX, posY, rowInfo };
  };

  const { posX, posY } = layoutRows();

  // 4. 精确重算垂直间距（自适应走廊高度，走廊放在两容器之间的空白带）
  // 端口槽位分配：每条边在源底/目标顶分配独立 x 槽位
  const slotAssignments = assignSlots(ir, nonEmptyBands, nodeMap, bandIndexOfNode, posX, posY, true);
  // 计算每个相邻带间走廊所需车道数
  const lanesPerGap = new Map();
  for (const e of ir.edges) {
    const biA = bandIndexOfNode.get(e.from), biB = bandIndexOfNode.get(e.to);
    if (biA == null || biB == null) continue;
    const isOuter = e.style === "aux" || Math.abs(biB - biA) >= 2 || biB < biA;
    if (!isOuter && biB === biA + 1) {
      lanesPerGap.set(biA, (lanesPerGap.get(biA) || 0) + 1);
    }
  }

  // 重排所有行 y
  const rowY = new Array(nonEmptyBands.length).fill(0);
  let cy = 0;
  const rowMeta = [];
  for (let bi = 0; bi < nonEmptyBands.length; bi += 1) {
    const b = nonEmptyBands[bi];
    const h = Math.max(...b.nodes.map((n) => n.h));
    rowY[bi] = cy;
    rowMeta.push({ y: cy, h, lanes: lanesPerGap.get(bi) || 0 });
    const corridorH = (lanesPerGap.get(bi) || 0) > 0 ? 16 + (lanesPerGap.get(bi) || 0) * 14 : 8;
    const nextTopContainer = (cy + h + 32) + corridorH + 16; // CB=cy+h+20, 走廊区 [CB+8, CB+corridorH+?], NC=CB+corridorH+16
    cy = nextTopContainer + 48; // 下一带首节点顶 = 下容器顶 + 48（标题行安全间距）
  }

  // 生成节点坐标
  const outNodes = ir.nodes.map((n) => {
    const bi = bandIndexOfNode.get(n.id) ?? 0;
    return { ...n, x: Math.round(posX.get(n.id)), y: Math.round(rowY[bi]), w: n.w, h: n.h, _band: bi };
  });
  const laidMap = new Map(outNodes.map((n) => [n.id, n]));

  // 生成容器矩形
  const outContainers = [];
  nonEmptyBands.forEach((b, bi) => {
    if (!b.id) return;
    const kids = b.nodes.map((n) => laidMap.get(n.id)).filter(Boolean);
    if (!kids.length) return;
    const minX = Math.min(...kids.map((k) => k.x)), maxX = Math.max(...kids.map((k) => k.x + k.w));
    const maxH = Math.max(...kids.map((k) => k.h));
    const c = ir.containers.find((x) => x.id === b.id);
    outContainers.push({ ...c, colorIndex: b.colorIndex, x: minX - 32, y: rowY[bi] - 48, w: (maxX - minX) + 64, h: maxH + 48 + 32 });
  });

  // 5. 走廊车道分配与连线路由
  const laneUsed = new Map(); // bi -> Set of lane indexes
  const orderedEdges = [...ir.edges].sort((a, b) => {
    const ba = bandIndexOfNode.get(a.from), bb = bandIndexOfNode.get(b.from);
    if (ba !== bb) return (ba ?? 0) - (bb ?? 0);
    return (posX.get(a.from) ?? 0) - (posX.get(b.from) ?? 0);
  });
  // 外通道车道分配：左通道（回流/向上 aux）与右通道（跨多带向下）
  let leftLanes = 0, rightLanes = 0;
  const LEFT_BASE = 92, RIGHT_PAD = 92; // 画布最左外通道在 x=48 起
  const leftChannelCount = orderedEdges.filter((e) => {
    const ba = bandIndexOfNode.get(e.from), bb = bandIndexOfNode.get(e.to);
    return e.style === "aux" || (ba != null && bb != null && bb < ba);
  }).length;
  const rightChannelCount = orderedEdges.filter((e) => {
    const ba = bandIndexOfNode.get(e.from), bb = bandIndexOfNode.get(e.to);
    return e.style !== "aux" && ba != null && bb != null && bb - ba >= 2;
  }).length;
  const leftSpan = leftChannelCount ? 48 + leftChannelCount * 20 + 36 : 0; // 左侧外通道占用的 x 跨度

  // 如果存在左侧外通道，把整体图形右移，给左侧留出走廊空间（平移所有节点与容器）
  const globalShiftX = leftSpan > 0 ? Math.max(0, leftSpan - 40) : 0;
  for (const n of outNodes) n.x += globalShiftX;
  for (const c of outContainers) c.x += globalShiftX;

  // 先排走廊车道（相邻跨 1 层的正向边）
  for (const e of orderedEdges) {
    const ba = bandIndexOfNode.get(e.from), bb = bandIndexOfNode.get(e.to);
    if (e.style !== "aux" && ba != null && bb === ba + 1) {
      const used = laneUsed.get(ba) || new Set();
      let lane = 0; while (used.has(lane)) lane += 1;
      used.add(lane); laneUsed.set(ba, used);
      e._lane = lane;
    }
  }

  const outEdges = [];
  for (const e of orderedEdges) {
    const A = laidMap.get(e.from), B = laidMap.get(e.to);
    if (!A || !B) continue;
    const ba = bandIndexOfNode.get(e.from), bb = bandIndexOfNode.get(e.to);
    const ax = A.x + A.w / 2, ay = A.y + A.h / 2, bx = B.x + B.w / 2, by = B.y + B.h / 2;
    let points, tag;

    if (ba === bb) {
      // 同层带内连接
      if (A.x + A.w <= B.x) {
        const yLine = Math.min(A.y + A.h, B.y + B.h) - 44;
        points = [[A.x + A.w, Math.round(yLine)], [B.x, Math.round(yLine)]];
      } else if (B.x + B.w <= A.x) {
        const yLine = Math.min(A.y + A.h, B.y + B.h) - 44;
        points = [[A.x, Math.round(yLine)], [B.x + B.w, Math.round(yLine)]];
      } else {
        // 水平跨度内夹着别的卡 → 走上方短绕行
        const upY = A.y - 22;
        points = orthoSnap([[ax, A.y], [ax, upY], [bx, upY], [bx, B.y]], 2);
      }
      tag = "intra";
    } else if (e.style !== "aux" && bb === ba + 1) {
      // 相邻跨带正向主连线：走两容器之间走廊车道
      const slot = slotAssignments.get(e.id) || {};
      const sx = slot.sx != null ? slot.sx : Math.round(ax);
      const tx = slot.tx != null ? slot.tx : Math.round(bx);
      const upperContBottom = A.y + A.h + 32;
      const laneY = Math.round(upperContBottom + 8 + (e._lane || 0) * 14);
      if (Math.abs(sx - tx) <= 6) {
        points = [[Math.round((sx + tx) / 2), A.y + A.h], [Math.round((sx + tx) / 2), B.y]];
      } else {
        points = orthoSnap([[sx, A.y + A.h], [sx, laneY], [tx, laneY], [tx, B.y]], 2);
      }
      tag = "corridor";
    } else if (e.style === "aux" || bb < ba) {
      // 回流/辅助上行：走左侧外留白通道（车道 x 在 48 起，间隔 20px）
      const k = leftLanes++;
      const chX = Math.round(48 + k * 20);
      // 源左边缘出 → 左通道 → 目标左边缘入
      const sy = Math.round(A.y + Math.min(A.h - 20, 32 + (k % 2) * 14));
      const ty = Math.round(B.y + Math.min(B.h - 20, 32 + (k % 2) * 14));
      points = orthoSnap([[A.x, sy], [chX, sy], [chX, ty], [B.x, ty]], 2);
      tag = "outer-left";
    } else {
      // 跨多带向下：走右侧留白通道
      const k = rightLanes++;
      const curMaxRight = Math.max(...outContainers.map((c) => c.x + c.w), ...outNodes.map((n) => n.x + n.w));
      const chX = Math.round(curMaxRight + 28 + k * 20);
      const sy = Math.round(A.y + Math.min(A.h - 20, 32));
      const ty = Math.round(B.y + Math.min(B.h - 20, 32));
      points = orthoSnap([[A.x + A.w, sy], [chX, sy], [chX, ty], [B.x + B.w, ty]], 2);
      tag = "outer-right";
    }
    void tag;
    // 去共线/重复点后保留正交
    points = orthoSnap(points, 2);
    outEdges.push({ ...e, points, labelBox: e.labelBox || null });
  }

  // 6. 重算画布宽度（右侧外通道计入）与标签位置
  let maxRight = Math.max(...outContainers.map((c) => c.x + c.w), ...outNodes.map((n) => n.x + n.w));
  for (const e of outEdges) for (const [x] of e.points) maxRight = Math.max(maxRight, x);
  const labelMap = placeLabelsForEdges(outEdges, outNodes);
  for (const e of outEdges) e.labelBox = e.label ? labelMap.get(e.id) : null;
  for (const e of outEdges) {
    if (e.labelBox) maxRight = Math.max(maxRight, e.labelBox.x + e.labelBox.w);
  }

  const width = Math.ceil((maxRight + 56) / 4) * 4;
  const height = Math.ceil((Math.max(...outContainers.map((c) => c.y + c.h), ...outNodes.map((n) => n.y + n.h)) + 56) / 4) * 4;

  const cleanNodes = outNodes.map(({ _band, ...n }) => n);
  const metrics = computeMetrics(cleanNodes, outEdges, outContainers);
  return {
    kind: ir.kind,
    palette: ir.palette,
    engine: "banded",
    nodes: cleanNodes,
    containers: outContainers,
    edges: outEdges,
    metrics,
    score: scoreMetrics(metrics),
    meta: { contentW, leftChannelCount, rightChannelCount },
    width,
    height,
  };
}

// 源底/目标顶均匀分配端口 x（同一张卡多条出线时避免叠在一条竖线上）
function assignSlots(ir, bands, nodeMap, bandIndexOfNode, posX, posY, initial) {
  void bands; void posY;
  const outMap = new Map();
  const groupBy = new Map();
  for (const e of ir.edges) {
    const ba = bandIndexOfNode.get(e.from), bb = bandIndexOfNode.get(e.to);
    if (e.style !== "aux" && ba != null && bb === ba + 1) {
      const k1 = `out:${e.from}`, k2 = `in:${e.to}`;
      if (!groupBy.has(k1)) groupBy.set(k1, []);
      if (!groupBy.has(k2)) groupBy.set(k2, []);
      groupBy.get(k1).push({ e, side: "s" });
      groupBy.get(k2).push({ e, side: "t" });
    }
  }
  for (const [k, list] of groupBy) {
    const n = nodeMap.get(k.slice(k.indexOf(":") + 1));
    // 按对端 x 排序分配槽位（减少交叉）
    list.sort((a, b) => {
      const ta = a.side === "s" ? a.e.to : a.e.from, tb = b.side === "s" ? b.e.to : b.e.from;
      const na = nodeMap.get(ta), nb = nodeMap.get(tb);
      return ((posX.get(ta) ?? 0) + na.w / 2) - ((posX.get(tb) ?? 0) + nb.w / 2);
    });
    const count = list.length;
    list.forEach(({ e, side }, i) => {
      const x = Math.round(posX.get(n.id) + ((i + 1) / (count + 1)) * n.w);
      const cur = outMap.get(e.id) || {};
      if (side === "s") cur.sx = x; else cur.tx = x;
      outMap.set(e.id, cur);
    });
  }
  void initial;
  return outMap;
}
