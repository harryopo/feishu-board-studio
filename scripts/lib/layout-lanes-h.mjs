// layout-lanes-h.mjs — 横向等大分区布局（Horizontal Equal-Box Stage Lanes，engine = "lanes-h"）
// 设计目标（视觉优先、横向左→右流向、极简清晰）：
//  1. 容器作站横向左→右排列（spine 写容器 id，如 ["c1","c2","c3"]），所有容器框严格等宽、等高、顶对齐、框间距相等
//  2. 所有非 tensor 卡片统一宽度与高度，同列卡片左右严格对齐；行槽以框中心对称网格排布，各站卡间距一致
//  3. 站内按有向边拓扑保序（如 dram→ecc→edac 从上到下），站内链垂直 0 弯直连
//  4. 跨站边分流：1 源多目标扇出用走廊竖直分配母线 + 水平支线；普通 1 对 1 边用最少弯直连布线器（chooseDirectOrtho）
//  5. 反馈边走上方单一水平走廊 + 左外侧干净竖通道 + 水平进左端口，标签居中挂在顶部横干线上方（不贴画布左外缘）
//  6. 科研忠实性：每条 IR 原边独立保留（不自动加边、不合并隐藏原边），标签与 style 原样保留
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { richWidth } from "./math-tex.mjs";
import { placePaperLabels, pathIsClean, cleanRoute } from "./paper-route-util.mjs";
import { chooseDirectOrtho, hasBadIntersections, effRightX } from "./direct-ortho-router.mjs";
import { canPlaceLabelOnPts } from "./label-place.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const snap4 = (v) => Math.round(v / 4) * 4;

function portLeft(n, fromY) {
  const py = Math.round(clamp(fromY, n.y + 12, n.y + n.h - 12));
  return [Math.round(n.x), py];
}
function portRight(n, fromY) {
  const py = Math.round(clamp(fromY, n.y + 12, n.y + n.h - 12));
  return [Math.round(effRightX(n)), py];
}
function portTop(n, fromX) {
  const lo = n.kind === "tensor" ? n.x + 14 : n.x + 14;
  const hi = n.kind === "tensor" ? n.x + n.w - 14 : n.x + n.w - 14;
  const ty = n.kind === "tensor" ? n.y - 14 : n.y;
  return [Math.round(clamp(fromX, lo, hi)), Math.round(ty)];
}

// 站内拓扑保序：有站内直接有向边时 u 排在 v 前；无直接边约束时按外部连接站序号/行序重心稳定微调
function orderStationMembers(members, stationIdx, stationOfNode) {
  const ids = new Set(members.map((m) => m.id));
  // 拓扑深度（Kahn 或松弛最长路）
  const depth = new Map(members.map((m) => [m.id, 0]));
  const edges = [];
  for (const m of members) {
    for (const e of (m._outEdges || [])) {
      if (ids.has(e.to)) edges.push([e.from, e.to]);
    }
  }
  if (edges.length) {
    for (let pass = 0; pass < members.length; pass += 1) {
      let changed = false;
      for (const [u, v] of edges) {
        if (depth.get(u) + 1 > depth.get(v)) { depth.set(v, depth.get(u) + 1); changed = true; }
      }
      if (!changed) break;
    }
  }
  return members
    .map((n, origIdx) => ({ n, origIdx }))
    .sort((a, b) => (depth.get(a.n.id) - depth.get(b.n.id)) || (a.origIdx - b.origIdx))
    .map((x) => x.n);
}

export function layoutHorizontalLanes(ir) {
  const nodeById = new Map(ir.nodes.map((n) => [n.id, n]));
  const contById = new Map(ir.containers.map((c) => [c.id, c]));
  const outEdgesByNode = new Map(ir.nodes.map((n) => [n.id, []]));
  for (const e of ir.edges) if (outEdgesByNode.has(e.from)) outEdgesByNode.get(e.from).push(e);
  const nodesWithEdges = ir.nodes.map((n) => ({ ...n, _outEdges: outEdgesByNode.get(n.id) || [] }));

  let spineKeys = Array.isArray(ir.spine) ? ir.spine.filter(Boolean) : [];
  if (!spineKeys.length || !spineKeys.some((k) => contById.has(k))) {
    spineKeys = ir.containers.map((c) => c.id);
  }

  const stations = [], inSpine = new Set();
  for (const key of spineKeys) {
    if (contById.has(key)) {
      const members = nodesWithEdges.filter((n) => n.container === key);
      if (!members.length) continue;
      members.forEach((n) => inSpine.add(n.id));
      stations.push({ key, isGroup: true, container: contById.get(key), nodes: members });
    } else if (nodeById.has(key)) {
      const rawN = nodeById.get(key);
      if (inSpine.has(rawN.id)) continue;
      inSpine.add(rawN.id);
      const withE = nodesWithEdges.find((x) => x.id === rawN.id) || rawN;
      stations.push({ key, isGroup: false, container: null, nodes: [withE] });
    }
  }
  const sideNodes = nodesWithEdges.filter((n) => !inSpine.has(n.id));

  const stationOfNode = new Map();
  stations.forEach((st, si) => st.nodes.forEach((n) => stationOfNode.set(n.id, si)));
  // 排序每站内部成员：拓扑流向优先
  stations.forEach((st) => { st.nodes = orderStationMembers(st.nodes, 0, stationOfNode); });

  // 统一卡片尺寸（非 tensor 全图等宽等高；默认紧凑卡宽避免空白内边距撑大图宽压低印刷字号）
  const plainNodes = ir.nodes.filter((n) => n.kind !== "tensor");
  const naturalMaxW = Math.max(168, ...plainNodes.map((n) => n.w));
  const cardW = snap4(clamp(ir.cardWidth || Math.min(naturalMaxW, 216), 200, naturalMaxW));
  const cardH = snap4(Math.max(64, ...plainNodes.map((n) => n.h)));

  // 统一容器框参数：等宽、等高、上下内边距对称且满足 score-layout 规范（左右≥30、顶≥48、底≥30）
  const padX = 30, boxPadY = 50;
  const boxW = snap4(Math.max(cardW + padX * 2, ...stations.map((st) => st.isGroup ? 0 : cardW + 48)));
  const maxM = Math.max(1, ...stations.map((st) => st.nodes.length));
  const intraGap = Math.round(clamp(ir.gapNode || 48, 36, 88));
  const pitchY = cardH + intraGap;
  const contentH = maxM * cardH + (maxM - 1) * intraGap;
  const boxH = snap4(contentH + boxPadY * 2);
  const stageGap = Math.round(clamp(ir.gapLayer || 68, 60, 130));

  const hasLegend = Array.isArray(ir.legend) && ir.legend.length > 0;
  // 为顶部反馈走廊与标题图例预留上方空间（layout-diagram 会再按标题图例精确归一平移）
  const boxTopY = 132;
  const startBoxX = 104; // 预留左侧外通道 + 画布留白

  const outNodes = [], outContainers = [], nodePos = new Map(), boxRects = [];
  stations.forEach((st, si) => {
    const bx = snap4(startBoxX + si * (boxW + stageGap));
    const by = boxTopY;
    const boxCY = by + boxH / 2;
    const m = st.nodes.length;
    if (st.isGroup && st.container) {
      outContainers.push({
        ...st.container,
        x: bx, y: by, w: boxW, h: boxH,
        _group: true,
      });
      boxRects.push({ x: bx, y: by, w: boxW, h: boxH, id: st.container.id, label: st.container.label || st.container.title || "" });
    }
    st.nodes.forEach((n, j) => {
      const cy = Math.round(boxCY + (j - (m - 1) / 2) * pitchY);
      const w = n.kind === "tensor" ? n.w : cardW;
      const h = n.kind === "tensor" ? n.h : cardH;
      const x = Math.round(bx + (boxW - w) / 2);
      const y = Math.round(cy - h / 2);
      const laid = { ...n, x, y, w, h };
      // 框内非起止流程的普通输入胶囊统一为同宽等高圆角卡；简洁纯文字卡避免图标挤压主副标题与角标并放大印刷字号
      if (!ir.keepPill && laid.kind === "pill") delete laid.kind;
      if (ir.cleanTextCards !== false) {
        delete laid.glyph; delete laid.hasExplicitIcon; delete laid.icon;
      }
      delete laid._outEdges;
      outNodes.push(laid);
      nodePos.set(n.id, laid);
    });
  });

  // 侧挂节点放在底部外侧区（若存在），按关联目标尽量靠近
  if (sideNodes.length) {
    let sx = startBoxX;
    const sy = boxTopY + boxH + 96;
    for (const sn of sideNodes) {
      const w = sn.kind === "tensor" ? sn.w : cardW, h = sn.kind === "tensor" ? sn.h : cardH;
      const laid = { ...sn, x: snap4(sx), y: snap4(sy), w, h };
      delete laid._outEdges;
      outNodes.push(laid);
      nodePos.set(sn.id, laid);
      sx += w + 48;
    }
  }

  // 容器标题文字障碍盒（供布线器硬筛避障，绝不压容器标题）
  const titleObstacles = boxRects.map((c) => ({
    id: `__title_${c.id}`,
    x: c.x + 8,
    y: c.y + 6,
    w: Math.min(c.w - 16, richWidth(c.label || "", 14, true) + 24),
    h: 28,
  }));

  // 边分类
  const adjMap = new Map(), intraEdges = [], feedbackEdges = [], skipEdges = [], sideEdges = [];
  for (const e of ir.edges) {
    const si = stationOfNode.get(e.from), ti = stationOfNode.get(e.to);
    if (si === undefined || ti === undefined) { sideEdges.push(e); continue; }
    if (ti === si) intraEdges.push(e);
    else if (ti < si) feedbackEdges.push(e);
    else if (ti > si + 1) skipEdges.push(e);
    else {
      if (!adjMap.has(si)) adjMap.set(si, []);
      adjMap.get(si).push(e);
    }
  }

  const outEdges = [], busBars = [];
  const effNodesForClean = () => outNodes.map((n) => n.kind === "tensor" ? { ...n, y: n.y - 14, h: n.h + 14 } : n);
  const cleanAll = effNodesForClean();

  // 1) 相邻站边：同源扇出走走廊竖直分配母线，其余 1 对 1 走最少弯直连（每条原边独立保留）
  for (const [si, group] of [...adjMap.entries()].sort((a, b) => a[0] - b[0])) {
    const bySource = new Map();
    for (const e of group) {
      if (!bySource.has(e.from)) bySource.set(e.from, []);
      bySource.get(e.from).push(e);
    }
    const leftBox = outContainers[si] || { x: nodePos.get(group[0].from).x - 24, w: 200 };
    const rightBox = outContainers[si + 1] || { x: nodePos.get(group[group.length - 1].to).x - 24, w: 200 };
    // 竖直分配母线位于两个外框边界正中间，远离框虚线
    const busX = Math.round((leftBox.x + leftBox.w + rightBox.x) / 2);

    const fanSources = new Set([...bySource.entries()].filter(([, list]) => list.length >= 2).map(([id]) => id));
    // 先布扇出母线组
    for (const [fromId, list] of [...bySource.entries()].filter(([, l]) => l.length >= 2)) {
      const s0 = nodePos.get(fromId);
      const sy = Math.round(s0.y + s0.h / 2);
      const startFeed = portRight(s0, sy);
      const targetsY = list.map((e) => Math.round(nodePos.get(e.to).y + nodePos.get(e.to).h / 2));
      const minY = Math.min(sy, ...targetsY), maxY = Math.max(sy, ...targetsY);
      busBars.push({ points: [startFeed, [busX, sy]], kind: "feed" });
      busBars.push({ points: [[busX, minY], [busX, maxY]], kind: "bus" });
      for (const e of list) {
        const t = nodePos.get(e.to);
        const ty = Math.round(t.y + t.h / 2);
        outEdges.push({ ...e, points: [[busX, ty], [Math.round(t.x), ty]], fromBus: true, labelBox: null });
      }
    }
    // 再布独立跨站边（含 1 对 1 与多源单目标）：统一 chooseDirectOrtho 最少弯 + 标签预检 + 母线避障
    for (const [fromId, list] of bySource) {
      if (fanSources.has(fromId)) continue;
      for (const e of list) {
        const s = nodePos.get(e.from), t = nodePos.get(e.to);
        const scy = Math.round(s.y + s.h / 2), tcy = Math.round(t.y + t.h / 2);
        const sR = effRightX(s);
        const mx = Math.round((sR + t.x) / 2);
        const preferred = [
          [[sR, scy], [t.x, tcy]],
          [[sR, scy], [mx, scy], [mx, tcy], [t.x, tcy]],
        ];
        const labelW = e.label ? richWidth(e.label, 14) : 0;
        const pts = chooseDirectOrtho(s, t, cleanAll, outEdges, busBars, {
          preferred,
          label: Boolean(e.label),
          labelWidth: labelW,
          extraObstacles: titleObstacles,
          allowMerge: false,
          corridorGap: 18,
        });
        if (pts) outEdges.push({ ...e, points: pts, labelBox: null });
      }
    }
  }

  // 2) 站内边：垂直 0 弯直连优先，标签预检保证「校验」等字放得下
  for (const e of intraEdges) {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const scx = Math.round(s.x + s.w / 2), tcx = Math.round(t.x + t.w / 2);
    const down = t.y > s.y;
    const preferred = [down ? [[scx, s.y + s.h], [tcx, t.y]] : [[scx, s.y], [tcx, t.y + t.h]]];
    const labelW = e.label ? richWidth(e.label, 14) : 0;
    const pts = chooseDirectOrtho(s, t, cleanAll, outEdges, busBars, {
      preferred,
      label: Boolean(e.label),
      labelWidth: labelW,
      extraObstacles: titleObstacles,
      allowMerge: false,
    });
    if (pts) outEdges.push({ ...e, points: pts, labelBox: null });
  }

  // 3) 向前跨站跳跃与侧挂边：最少弯正交布线
  for (const e of [...skipEdges, ...sideEdges]) {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    if (!s || !t) continue;
    const labelW = e.label ? richWidth(e.label, 14) : 0;
    const pts = chooseDirectOrtho(s, t, cleanAll, outEdges, busBars, {
      label: Boolean(e.label),
      labelWidth: labelW,
      extraObstacles: titleObstacles,
      allowMerge: false,
    });
    if (pts) outEdges.push({ ...e, points: pts, labelBox: null });
  }

  // 4) 反馈边：上方单一水平外走廊（或下方备选）干净回路，标签挂在长横干线上方居中
  const minBoxTop = Math.min(...outContainers.map((c) => c.y), ...outNodes.map((n) => n.y));
  const maxBoxBottom = Math.max(...outContainers.map((c) => c.y + c.h), ...outNodes.map((n) => n.y + n.h));
  const minBoxLeft = Math.min(...outContainers.map((c) => c.x), ...outNodes.map((n) => n.x));
  feedbackEdges.forEach((e, k) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const scx = Math.round(s.x + s.w / 2), scy = Math.round(s.y + s.h / 2);
    const tcy = Math.round(t.y + t.h / 2);
    const labelW = e.label ? richWidth(e.label, 14) : 0;
    const preferred = [];
    // 顶走廊：源顶偏右（避标题）→ 顶水平长干线 → 左外竖通道 → 水平进目标左端口（3 弯标准 Π 形）
    for (const xRatio of [0.68, 0.5, 0.36]) {
      const pTopS = portTop(s, s.x + s.w * xRatio);
      const pLeftT = portLeft(t, tcy);
      for (const offY of [34, 48]) {
        const laneY = Math.round(minBoxTop - offY - k * 34);
        const chX = Math.round(minBoxLeft - 28 - k * 22);
        preferred.push([pTopS, [pTopS[0], laneY], [chX, laneY], [chX, pLeftT[1]], pLeftT]);
      }
    }
    // 底走廊备选：源底 → 底干线 → 左外通道 → 目标左端口
    for (const offY of [34, 52]) {
      const laneY = Math.round(maxBoxBottom + offY + k * 34);
      const chX = Math.round(minBoxLeft - 28 - k * 22);
      const pBotS = [Math.round(s.x + s.w * 0.5), Math.round(s.y + s.h)];
      const pLeftT = portLeft(t, tcy);
      preferred.push([pBotS, [pBotS[0], laneY], [chX, laneY], [chX, pLeftT[1]], pLeftT]);
    }
    void scx; void scy;
    const pts = chooseDirectOrtho(s, t, cleanAll, outEdges, busBars, {
      preferred,
      label: Boolean(e.label),
      labelWidth: labelW,
      extraObstacles: titleObstacles,
      allowMerge: false,
      earlyAcceptBelow: 5200,
    });
    if (pts) {
      const cleaned = cleanRoute(pts);
      const withHint = { ...e, points: cleaned, labelBox: null, _isFeedback: true };
      if (e.label) {
        // 优先把提示位放在最长水平段上方居中（即顶/底外走廊正上方）
        let bestSeg = null, bestLen = 0;
        for (let i = 0; i < cleaned.length - 1; i += 1) {
          const L = Math.abs(cleaned[i + 1][0] - cleaned[i][0]);
          if (Math.abs(cleaned[i + 1][1] - cleaned[i][1]) < 1 && L > bestLen) { bestLen = L; bestSeg = [cleaned[i], cleaned[i + 1]]; }
        }
        if (bestSeg && bestLen >= labelW + 24) {
          const mx = (bestSeg[0][0] + bestSeg[1][0]) / 2, ly = bestSeg[0][1];
          withHint.labelBox = { x: Math.round(mx - labelW / 2 - 10), y: Math.round(ly - 32), w: Math.round(labelW + 20), h: 26 };
        }
      }
      outEdges.push(withHint);
    }
  });

  // 兜底：任何未成功布出的原边用通用直连兜底（交四重门禁严格把关，不静默漏边）
  const present = new Set(outEdges.map((e) => e.id));
  for (const e of ir.edges) {
    if (!present.has(e.id)) {
      const s = nodePos.get(e.from), t = nodePos.get(e.to);
      if (s && t) outEdges.push({ ...e, points: [portRight(s, s.y + s.h / 2), portLeft(t, t.y + t.h / 2)], labelBox: null });
    }
  }

  // 标签统一放置（带母线避障）
  for (const e of outEdges) {
    if (e.label) e._labelW = richWidth(e.label, 14);
  }
  const placedMap = placePaperLabels(outEdges, cleanAll, outContainers, busBars);
  for (const e of outEdges) {
    e.labelBox = (e.label && !e.isBranch) ? (placedMap.get(e.id) || null) : null;
  }

  const mainEdges = outEdges.filter((e) => !e.isBranch);
  const metrics = computeMetrics(outNodes, mainEdges, outContainers);
  const allRight = [
    ...outNodes.map((n) => n.x + n.w + (n.kind === "tensor" ? 10 : 0)),
    ...outContainers.map((c) => c.x + c.w),
    ...outEdges.flatMap((e) => e.points.map((p) => p[0])),
    ...(busBars || []).flatMap((b) => b.points.map((p) => p[0])),
    ...outEdges.filter((e) => e.labelBox).map((e) => e.labelBox.x + e.labelBox.w),
  ];
  const allBottom = [
    ...outNodes.map((n) => n.y + n.h),
    ...outContainers.map((c) => c.y + c.h),
    ...outEdges.flatMap((e) => e.points.map((p) => p[1])),
    ...outEdges.filter((e) => e.labelBox).map((e) => e.labelBox.y + e.labelBox.h),
  ];
  const width = Math.ceil((Math.max(...allRight) + 44) / 4) * 4;
  const height = Math.ceil((Math.max(...allBottom) + 44) / 4) * 4;

  return {
    kind: ir.kind, palette: ir.palette, style: ir.style,
    engine: "lanes-h",
    nodes: outNodes, containers: outContainers, edges: outEdges, busBars, freeTexts: [],
    spineMeta: { horizontalLanes: true, equalBox: true, boxW, boxH, stages: stations.map((s) => s.key) },
    metrics, score: scoreMetrics(metrics),
    width, height,
  };
}
