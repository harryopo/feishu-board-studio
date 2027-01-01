// layout-spine-h.mjs — 横向主干总线布局（Spine-Bus Horizontal，专为顶会横向方法图 / 流水线架构）
// 规则：
//  1. 主链所有站点中心 y 严格对齐同一根水平中轴线 spineY（主轴偏移 = 0）
//  2. 相邻站扇出与汇流用垂直母线：支线独立不重叠，箭头只在进卡处
//  3. 向前跨站跳跃（残差 skip / bypass）走上方水平旁路车道，向后反馈走下方水平反馈车道；
//     车道步距 40px，标签放在本车道上方 32px（位于上一条车道下方 15px、本车道上方 10px 的净空带内，多车道绝不穿字）
//  4. 科研忠实性（Faithfulness）：ir.allowAutoEdges === false（paper 范式默认）时，绝不自动补画 IR 未声明的相邻站连线
import { orthoSnap } from "./geometry.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { richWidth } from "./math-tex.mjs";
import { placePaperLabels, pickCleanPath, pathIsClean } from "./paper-route-util.mjs";
import { routeOrthoAStar } from "./ortho-astar.mjs";
import { TENSOR_DEPTH, compactCardSizes } from "./styles/specs.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// 端口计算：普通卡取四边内安全点；tensor 块取 2.5D 外轮廓（顶面上移 dy、右侧面外伸 dx，dx=7 ≤ 8px 贴边门禁窗口）
export function portLeft(n, fromY) {
  const py = Math.round(clamp(fromY, n.y + 14, n.y + n.h - 14));
  return [n.x, py];
}
export function portRight(n, fromY) {
  if (n.kind === "tensor") {
    const py = Math.round(clamp(fromY, n.y - TENSOR_DEPTH.dy + 14, n.y + n.h - TENSOR_DEPTH.dy - 14));
    return [n.x + n.w + TENSOR_DEPTH.dx, py];
  }
  const py = Math.round(clamp(fromY, n.y + 14, n.y + n.h - 14));
  return [n.x + n.w, py];
}
export function portTop(n, fromX) {
  const py = n.kind === "tensor" ? n.y - TENSOR_DEPTH.dy : n.y;
  const lo = n.kind === "tensor" ? n.x + TENSOR_DEPTH.dx + 14 : n.x + 14;
  const hi = n.kind === "tensor" ? n.x + n.w + TENSOR_DEPTH.dx - 14 : n.x + n.w - 14;
  return [Math.round(clamp(fromX, lo, hi)), py];
}
export function portBottom(n, fromX) {
  return [Math.round(clamp(fromX, n.x + 14, n.x + n.w - 14)), n.y + n.h];
}

export function layoutSpineHorizontal(ir) {
  const nodeById = new Map(ir.nodes.map((n) => [n.id, n]));
  const contById = new Map(ir.containers.map((c) => [c.id, c]));

  let spineKeys = Array.isArray(ir.spine) ? ir.spine.filter(Boolean) : [];
  if (!spineKeys.length) spineKeys = ir.containers.length ? ir.containers.map((c) => c.id) : ir.nodes.map((n) => n.id);

  const stations = [];
  const inSpine = new Set();
  for (const key of spineKeys) {
    if (contById.has(key)) {
      const members = ir.nodes.filter((n) => n.container === key);
      if (!members.length) continue;
      members.forEach((n) => inSpine.add(n.id));
      stations.push({ key, isGroup: true, container: contById.get(key), nodes: members });
    } else if (nodeById.has(key)) {
      const n = nodeById.get(key);
      if (inSpine.has(key)) continue;
      inSpine.add(key);
      stations.push({ key, isGroup: false, container: null, nodes: [n] });
    }
  }
  // 未列入 spine 的侧挂节点：不打散主轴相邻站（避免主链被迫绕旁路），统一放到其连接目标的下方留白区，用短垂直/正交线汇入或引出
  const sideNodes = ir.nodes.filter((n) => !inSpine.has(n.id));
  const stationOfNode = new Map();
  stations.forEach((s, idx) => s.nodes.forEach((n) => stationOfNode.set(n.id, idx)));
  const isSide = (id) => !stationOfNode.has(id);

  const compact = ir.compact === true;
  // compact：纯文字卡去掉 glyph/左侧图标占位；卡片宽度按导出器同口径 reqW_ref 等比例批算（全局同一 K）
  if (compact) {
    const sizes = compactCardSizes(ir.nodes);
    ir.nodes.forEach((n, i) => {
      const size = sizes[i];
      n.w = size.w;
      n.h = size.h;
      n.width = size.w;
      n.height = size.h;
      delete n.glyph;
      delete n.hasExplicitIcon;
      delete n.icon;
    });
  }

  const isPaper = ir.style === "paper";
  const scaleL = isPaper ? (ir.gapLayer || 76) / 76 : (ir.gapLayer || 72) / 72;
  const scaleN = (ir.gapNode || 48) / 48;
  const ROW_GAP = Math.round((isPaper ? (compact ? 36 : 56) : 52) * Math.min(scaleN, 1.3));
  const LANE_STEP = 40; // 多车道安全间距（配合 laneY-32 标签包络：上净空 15px、下净空 10px）
  const hasLegend = Array.isArray(ir.legend) && ir.legend.length > 0;
  const laneBaseY = hasLegend ? 152 : 104;

  // 相邻站边标签包络需求：确保走廊宽度能同时容纳标签包络（w+20）与两侧节点各 8px 避让，杜绝 unplaced-label
  const stIndexTmp = new Map();
  stations.forEach((s, idx) => s.nodes.forEach((n) => stIndexTmp.set(n.id, idx)));
  const baseStageGap = Math.round((isPaper ? (compact ? 40 : 96) : 136) * scaleL);
  // 逐对走廊独立宽度：只有长标签所在的相邻站之间加宽走廊，其余保持紧凑默认站距（避免一个词把全图撑扁）。
  // 若任一站是带容器框的站，容器框会从两侧伸入走廊（默认 34px、compact 12px），标签包络须落在两框之间且离框线 ≥12px（H3 与门禁同源）。
  const overhang = compact ? 12 : 34;
  const overhangOf = (idx) => (stations[idx] && stations[idx].isGroup ? overhang : 0);
  const pairMinGapPx = new Map();
  for (const e of ir.edges) {
    const si = stIndexTmp.get(e.from), ti = stIndexTmp.get(e.to);
    if (si === undefined || ti === undefined || ti !== si + 1 || !e.label) continue;
    const envW = richWidth(e.label, 14) + 20;
    const needGap = envW + overhangOf(si) + overhangOf(ti) + (compact ? 20 : 48); // 两侧边距留足采样命中窗口，标签不压卡片
    pairMinGapPx.set(si, Math.max(pairMinGapPx.get(si) || 0, needGap));
  }
  const gapWidthAfter = (si) => Math.max(baseStageGap, pairMinGapPx.get(si) || 0);

  // 预分类边以计算旁路/反馈车道数量
  const preSkip = [], preFb = [];
  for (const e of ir.edges) {
    const si = stationOfNode.get(e.from), ti = stationOfNode.get(e.to);
    if (si === undefined || ti === undefined) continue;
    if (ti < si) preFb.push(e);
    else if (ti > si + 1) preSkip.push(e);
  }

  const heights = stations.map((s) => s.nodes.reduce((sum, n) => sum + n.h, 0) + (s.nodes.length - 1) * ROW_GAP);
  const maxH = Math.max(160, ...heights);
  const maxSkipLaneY = preSkip.length ? (laneBaseY + (preSkip.length - 1) * LANE_STEP) : (hasLegend ? 84 : 0);
  const padBelowSkip = (stations.some((s) => s.isGroup) ? 52 : 0) + 28;
  // spineY：有旁路车道时保证最下一条旁路在容器顶上方 ≥28px（无容器单站时直接到节点顶 28px，不多留空容器边距）
  const spineY = preSkip.length
    ? Math.round(maxH / 2 + maxSkipLaneY + padBelowSkip)
    : Math.round(maxH / 2 + (hasLegend ? 120 : 84));

  const outNodes = [], outContainers = [], nodePos = new Map();
  const cPadX = compact ? 30 : 34;
  const cPadTop = compact ? 48 : 52;
  const cPadBottom = compact ? 30 : 34;
  let cursorX = compact ? 24 : 64;
  stations.forEach((st, si) => {
    const totalH = heights[si];
    const stW = Math.max(...st.nodes.map((n) => n.w));
    let y = Math.round(spineY - totalH / 2);
    st.nodes.forEach((n) => {
      const x = Math.round(cursorX + (stW - n.w) / 2);
      const laid = { ...n, x, y: Math.round(y), w: n.w, h: n.h };
      outNodes.push(laid);
      nodePos.set(n.id, laid);
      y += n.h + ROW_GAP;
    });
    st.x = cursorX; st.y = Math.round(spineY - totalH / 2); st.w = stW; st.h = totalH; st.cy = spineY;
    if (st.isGroup && st.container) {
      outContainers.push({
        ...st.container,
        x: Math.round(cursorX - cPadX),
        y: Math.round(st.y - cPadTop),
        w: Math.round(stW + cPadX * 2),
        h: Math.round(totalH + cPadTop + cPadBottom),
        _group: true,
      });
    }
    cursorX += stW + gapWidthAfter(si);
  });

  // 侧挂节点放置到目标节点下方主链外留白区（矩形装箱避让其它侧挂，保持与目标同一中轴 x 以便纯垂直直连）
  const mainBottom = Math.max(...outNodes.map((n) => n.y + n.h), ...outContainers.map((c) => c.y + c.h));
  const sideBoxes = [];
  sideNodes.forEach((sn, idx) => {
    const rel = ir.edges.find((e) => (e.from === sn.id && stationOfNode.has(e.to)) || (e.to === sn.id && stationOfNode.has(e.from)));
    const tNode = rel ? nodePos.get(rel.from === sn.id ? rel.to : rel.from) : null;
    const desiredCx = tNode ? tNode.x + tNode.w / 2 : Math.round(120 + idx * (sn.w + 80));
    const x = Math.round(desiredCx - sn.w / 2);
    let y = Math.round(mainBottom + (compact ? 48 : 76));
    const overlapsAny = (yy) => sideBoxes.some((b) => x < b.x + b.w + 24 && x + sn.w + 24 > b.x && yy < b.y + b.h + 24 && yy + sn.h + 24 > b.y);
    while (overlapsAny(y)) y += sn.h + 28;
    const laid = { ...sn, x, y, w: sn.w, h: sn.h };
    outNodes.push(laid); nodePos.set(sn.id, laid);
    sideBoxes.push({ x: laid.x, y: laid.y, w: sn.w, h: sn.h });
  });

  // 分类边
  const adjGroups = new Map(), skipForwardEdges = [], feedbackEdges = [], intraEdges = [], sideEdges = [];
  for (const e of ir.edges) {
    const si = stationOfNode.get(e.from), ti = stationOfNode.get(e.to);
    if (si === undefined || ti === undefined) { sideEdges.push(e); continue; }
    if (ti < si) { feedbackEdges.push(e); continue; }
    if (ti === si) { intraEdges.push(e); continue; }
    if (ti > si + 1) { skipForwardEdges.push(e); continue; }
    if (!adjGroups.has(si)) adjGroups.set(si, []);
    adjGroups.get(si).push(e);
  }

  const outEdges = [], busBars = [];

  // 相邻站母线走廊：考虑 tensor 右侧外轮廓伸出 12px
  const effRight = (n) => n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0);

  for (const [si, group] of [...adjGroups.entries()].sort((a, b) => a[0] - b[0])) {
    const A = stations[si], B = stations[si + 1];
    const leftBase = Math.max(...A.nodes.map((n) => effRight(nodePos.get(n.id))));
    const rightBase = Math.min(...B.nodes.map((n) => nodePos.get(n.id).x));
    let busX = Math.round(leftBase + (rightBase - leftBase) * 0.38);
    for (const z of outContainers) {
      if (Math.abs(busX - z.x) < 24) busX = z.x - 24;
      else if (Math.abs(busX - (z.x + z.w)) < 24) busX = z.x + z.w + 24;
    }
    // 母线必须落在两站之间的走廊内：窄走廊（compact）下容器避让不得把母线推回源/目标身体
    const corridorLo = leftBase + 6, corridorHi = Math.max(leftBase + 6, rightBase - 6);
    busX = Math.round(Math.min(Math.max(busX, corridorLo), corridorHi));

    const srcs = [...new Set(group.map((e) => e.from))];
    const dsts = [...new Set(group.map((e) => e.to))];

    if (srcs.length === 1 && dsts.length === 1) {
      const e = group[0];
      const s = nodePos.get(e.from), t = nodePos.get(e.to);
      const sy = Math.round(s.y + s.h / 2);
      const startPt = portRight(s, sy);
      const endPt = portLeft(t, startPt[1]);
      const sy2 = endPt[1];
      const points = Math.abs(startPt[1] - sy2) <= 2
        ? [startPt, [endPt[0], startPt[1]]]
        : [startPt, [busX, startPt[1]], [busX, endPt[1]], endPt];
      outEdges.push({ ...e, points: orthoSnap(points, 2), labelBox: null });
    } else if (srcs.length === 1) {
      // 扇出分配母线
      const s0 = nodePos.get(group[0].from);
      const startPt = portRight(s0, Math.round(s0.y + s0.h / 2));
      const sy = startPt[1];
      const ends = group.map((e) => portLeft(nodePos.get(e.to), sy));
      const tyList = ends.map((p) => p[1]);
      const minY = Math.min(sy, ...tyList), maxY = Math.max(sy, ...tyList);
      busBars.push({ points: [startPt, [busX, sy]], kind: "feed" });
      busBars.push({ points: [[busX, minY], [busX, maxY]], kind: "bus" });
      group.forEach((e, gi) => {
        const ty = ends[gi][1];
        outEdges.push({ ...e, points: [[busX, ty], ends[gi]], fromBus: true, labelBox: null });
      });
    } else if (dsts.length === 1) {
      // 多源汇流母线
      const tNode = nodePos.get(group[0].to);
      const startProbe = [tNode.x, Math.round(tNode.y + tNode.h / 2)];
      const endMain = portLeft(tNode, startProbe[1]);
      const ty = endMain[1];
      const endsY = group.map((e) => portRight(nodePos.get(e.from), ty)[1]);
      const minY = Math.min(ty, ...endsY), maxY = Math.max(ty, ...endsY);
      busBars.push({ points: [[busX, minY], [busX, maxY]], kind: "bus" });
      group.forEach((e) => {
        const s = nodePos.get(e.from);
        const p0 = portRight(s, ty);
        outEdges.push({ ...e, points: [p0, [busX, p0[1]]], isBranch: true, labelBox: null });
      });
      const mainE = group.find((e) => e.label) || group[0];
      outEdges.push({
        id: `trunk_${mainE.to}_${si}`, from: group[0].from, to: mainE.to,
        label: mainE.label || "", style: mainE.style || "main", isTrunk: true, trunkFor: mainE.id,
        points: [[busX, ty], endMain], labelBox: null,
      });
    } else {
      group.forEach((e, idx) => {
        const s = nodePos.get(e.from), t = nodePos.get(e.to);
        const p0 = portRight(s, s.y + s.h / 2), p3 = portLeft(t, t.y + t.h / 2);
        const laneX = Math.round(leftBase + 22 + ((idx + 0.5) / Math.max(1, group.length)) * (rightBase - leftBase - 44));
        outEdges.push({ ...e, points: orthoSnap([p0, [laneX, p0[1]], [laneX, p3[1]], p3], 2), labelBox: null });
      });
    }
  }

  // 相邻站无显式边：仅在 allowAutoEdges 时补中轴直连（paper 默认关闭，忠于作者声明）
  if (ir.allowAutoEdges !== false) {
    for (let si = 0; si < stations.length - 1; si += 1) {
      if (adjGroups.has(si)) continue;
      const A = stations[si], B = stations[si + 1];
      const pickC = (st) => st.nodes.reduce((best, n) => Math.abs(nodePos.get(n.id).y + n.h / 2 - spineY) < Math.abs(nodePos.get(best.id).y + nodePos.get(best.id).h / 2 - spineY) ? n : best, st.nodes[0]);
      const aN = nodePos.get(pickC(A).id), bN = nodePos.get(pickC(B).id);
      outEdges.push({
        id: `spine_auto_${si}`, from: aN.id, to: bN.id, label: "", style: "main", isAutoTrunk: true,
        points: [portRight(aN, aN.y + aN.h / 2), portLeft(bN, aN.y + aN.h / 2)], labelBox: null,
      });
    }
  }

  // 向前跳跃（残差 skip 等）：上方水平旁路车道（laneY 从 laneBaseY 起递增 40px）
  skipForwardEdges.forEach((e, k) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const laneY = laneBaseY + k * LANE_STEP;
    const p0 = portTop(s, s.x + s.w / 2), p3 = portTop(t, t.x + t.w / 2);
    // 从顶面垂直向上到旁路车道，再水平，再垂直到目标顶面
    outEdges.push({
      ...e, points: orthoSnap([p0, [p0[0], laneY], [p3[0], laneY], p3], 2), labelBox: null, _laneY: laneY,
    });
  });

  // 通用正交候选路径集生成（供 pickCleanPath 硬筛）：覆盖 L/Z、上下左右端口与外侧通道
  const genCandidates = (s, t) => {
    const scx = Math.round(s.x + s.w / 2), tcx = Math.round(t.x + t.w / 2);
    const scy = Math.round(s.y + s.h / 2), tcy = Math.round(t.y + t.h / 2);
    const sR = s.kind === "tensor" ? s.x + s.w + TENSOR_DEPTH.dx : s.x + s.w;
    const tR = t.kind === "tensor" ? t.x + t.w + TENSOR_DEPTH.dx : t.x + t.w;
    const cands = [];
    // 1) 优先纯水平或纯垂直直连
    cands.push(orthoSnap([[sR, scy], [t.x, scy]], 2));
    cands.push(orthoSnap([[s.x, scy], [tR, scy]], 2));
    cands.push(orthoSnap([[scx, s.y], [scx, t.y + t.h]], 2));
    cands.push(orthoSnap([[scx, s.y + s.h], [scx, t.y]], 2));
    // 2) 面向目标侧端口 Z/L 形
    const rOut = portRight(s, scy), lOut = portLeft(s, scy), pR = portRight(t, tcy), pL = portLeft(t, tcy);
    const topS = portTop(s, scx), botS = portBottom(s, scx), topT = portTop(t, tcx), botT = portBottom(t, tcx);
    for (const [a, b] of [[rOut, pL], [lOut, pR]]) {
      const mx = Math.round((a[0] + b[0]) / 2);
      cands.push(orthoSnap([a, [mx, a[1]], [mx, b[1]], b], 2));
      cands.push(orthoSnap([a, b], 2));
    }
    // 3) 顶/底端口 L 形（侧挂在下方进目标底边等）
    const midYT = Math.round((botS[1] + topT[1]) / 2), midYB = Math.round((topS[1] + botT[1]) / 2);
    for (const [a, b, midY] of [[botS, botT, midYT], [topS, topT, midYB], [botS, topT, midYT], [topS, botT, midYB]]) {
      cands.push(orthoSnap([a, [a[0], midY], [b[0], midY], b], 2));
      cands.push(orthoSnap([a, b], 2));
    }
    // 4) 外侧垂直通道 L/Z（绕开目标左右其它成员）
    for (const chX of [Math.max(sR, tR) + 44, Math.min(s.x, t.x) - 44]) {
      cands.push(orthoSnap([[sR, scy], [chX, scy], [chX, tcy], [tR, tcy]], 2));
      cands.push(orthoSnap([[s.x, scy], [chX, scy], [chX, tcy], [t.x, tcy]], 2));
    }
    // 5) 外侧水平通道 L 形（下方绕入底边/侧边防重叠）
    for (const off of [40, 76, 116]) {
      const lowY = Math.max(s.y + s.h, t.y + t.h) + off;
      const upY = Math.min(s.y, t.y) - off;
      const leftChX = Math.min(s.x, t.x) - 36;
      cands.push(orthoSnap([[scx, s.y + s.h], [scx, lowY], [tcx, lowY], [tcx, t.y + t.h]], 2));
      cands.push(orthoSnap([[scx, s.y + s.h], [scx, lowY], [leftChX, lowY], [leftChX, tcy], [t.x, tcy]], 2));
      cands.push(orthoSnap([[scx, s.y], [scx, upY], [tcx, upY], [tcx, t.y]], 2));
    }
    return cands;
  };

  // 安全布线包装：优先沿用原有候选走线，但仅当其通过严格 pathIsClean 检验时采用；若原有候选脏（穿身/叠线），自动切换 A* 避障寻路
  const verifiedPick = (s, t, cands) => {
    const p0 = pickCleanPath(cands, outNodes, s.id, t.id, outEdges, busBars);
    if (p0 && pathIsClean(p0, outNodes, s.id, t.id, outEdges, busBars)) return p0;
    return routeOrthoAStar(s, t, outNodes, outEdges) || p0;
  };

  // 侧挂边优先（短直连，主链语义最直观），随后反馈与内部边依次避让已放线段
  sideEdges.forEach((e) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const points = verifiedPick(s, t, genCandidates(s, t));
    outEdges.push({ ...e, points, labelBox: null });
  });

  // 向后反馈（回传/迭代/梯度）：优先下方水平反馈车道候选 + 避障候选
  const maxMainBottom = Math.max(...outNodes.map((n) => n.y + n.h), ...outContainers.map((c) => c.y + c.h));
  feedbackEdges.forEach((e, k) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const p0 = portBottom(s, s.x + s.w / 2), p3 = portBottom(t, t.x + t.w / 2);
    const laneCands = [];
    for (const baseOff of [84 + k * LANE_STEP, 108 + k * LANE_STEP, 140 + k * LANE_STEP]) {
      const laneY = maxMainBottom + baseOff;
      laneCands.push(orthoSnap([p0, [p0[0], laneY], [p3[0], laneY], p3], 2));
    }
    const points = verifiedPick(s, t, [...laneCands, ...genCandidates(s, t)]);
    const laneIdx = laneCands.findIndex((c) => c === points);
    outEdges.push({ ...e, points, labelBox: null, _laneY: laneIdx >= 0 ? points[1][1] : null });
  });

  // 同站内部边
  intraEdges.forEach((e) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const points = verifiedPick(s, t, genCandidates(s, t));
    outEdges.push({ ...e, points, labelBox: null });
  });

  // 标签统一放置：先写精确富文本宽度 _labelW 与偏好提示位 labelBox，再交 placeLabelsForEdges 做 H1–H5 硬约束核验与全局排序
  for (const e of outEdges) {
    if (e.isBranch) { e.label = ""; e.labelBox = null; continue; }
    if (!e.label) { e.labelBox = null; continue; }
    const w = richWidth(e.label, 14) + 20, h = 26;
    e._labelW = richWidth(e.label, 14);
    if (e._laneY != null) {
      const xs = e.points.map((p) => p[0]);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      e.labelBox = { x: Math.round((minX + maxX) / 2 - w / 2), y: e._laneY - 32, w, h };
    } else if (e.isTrunk) {
      const p0 = e.points[0], p1 = e.points[e.points.length - 1];
      e.labelBox = { x: Math.round((p0[0] + p1[0]) / 2 - w / 2), y: Math.min(p0[1], p1[1]) - 32, w, h };
    }
  }
  const effNodes = outNodes.map((n) => n.kind === "tensor"
    ? { ...n, y: n.y - TENSOR_DEPTH.dy, h: n.h + TENSOR_DEPTH.dy + (n.stackLabel ? 14 : 0), w: n.w + TENSOR_DEPTH.dx }
    : { ...n, h: n.h + (n.stackLabel ? 14 : 0) });
  const labelEdges = outEdges.filter((e) => e.label && !e.isBranch);
  const placedMap = placePaperLabels(labelEdges, effNodes, outContainers, busBars);
  for (const e of outEdges) {
    e.labelBox = (e.label && !e.isBranch) ? (placedMap.get(e.id) || null) : null;
  }

  const metrics = computeMetrics(outNodes, outEdges.filter((e) => !e.isBranch), outContainers);
  const allRight = [
    ...outNodes.map((n) => n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0)),
    ...outContainers.map((c) => c.x + c.w),
    ...outEdges.flatMap((e) => e.points.map((p) => p[0])),
    ...outEdges.filter((e) => e.labelBox).map((e) => e.labelBox.x + e.labelBox.w),
  ];
  const allBottom = [
    ...outNodes.map((n) => n.y + n.h),
    ...outContainers.map((c) => c.y + c.h),
    ...outEdges.flatMap((e) => e.points.map((p) => p[1])),
    ...outEdges.filter((e) => e.labelBox).map((e) => e.labelBox.y + e.labelBox.h),
    ...outNodes.filter((n) => n.stackLabel).map((n) => n.y + n.h + 14),
  ];
  const width = Math.ceil((Math.max(...allRight) + 56) / 4) * 4;
  const height = Math.ceil((Math.max(...allBottom) + 56) / 4) * 4;

  return {
    kind: ir.kind, palette: ir.palette, style: ir.style,
    engine: "spine-bus-h",
    nodes: outNodes, containers: outContainers, edges: outEdges, busBars,
    spineMeta: { spineY, horizontal: true, stations: stations.filter((s) => !s.isSideCol).map((s) => s.key), maxDeviation: 0 },
    metrics, score: scoreMetrics(metrics),
    width, height,
  };
}
