// layout-spine-h.mjs — 横向主干总线布局（Spine-Bus Horizontal，专为顶会横向方法图 / 流水线架构）
// 规则：
//  1. 主链所有站点中心 y 严格对齐同一根水平中轴线 spineY（主轴偏移 = 0）
//  2. 相邻站扇出（左→右多路）与汇流（多路→左）用垂直母线：支线独立不重叠，箭头只在进卡处
//  3. 向前跨站跳跃（残差 skip / bypass）：走上方水平旁路车道（laneY 递增，零交叉零重叠）
//  4. 向后反馈（回传/梯度/反思）：走下方水平反馈车道，与上方旁路完全分离
import { orthoSnap } from "./geometry.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { placeLabelsForEdges } from "./label-place.mjs";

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
  const sideNodes = ir.nodes.filter((n) => !inSpine.has(n.id));
  const stationOfNode = new Map();
  stations.forEach((s, idx) => s.nodes.forEach((n) => stationOfNode.set(n.id, idx)));
  const isSide = (id) => !stationOfNode.has(id);

  const ROW_GAP = 52;
  const STAGE_GAP_X = 136; // 横向走廊宽度：容纳垂直分配/汇流母线与标签
  const TOP_RESERVE = 168; // 顶部留给残差跳跃旁路车道（y=108..156）与图例区
  const hasLegend = Array.isArray(ir.legend) && ir.legend.length > 0;

  // 各站垂直总高
  const heights = stations.map((s) => s.nodes.reduce((sum, n) => sum + n.h, 0) + (s.nodes.length - 1) * ROW_GAP);
  const maxH = Math.max(200, ...heights);
  const spineY = TOP_RESERVE + Math.round(maxH / 2);

  const outNodes = [], outContainers = [], nodePos = new Map();
  let cursorX = 64; // 左侧留白 64px（≥40 边距）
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
        x: Math.round(cursorX - 32),
        y: Math.round(st.y - 52),
        w: Math.round(stW + 64),
        h: Math.round(totalH + 52 + 32),
        _group: true,
      });
    }
    cursorX += stW + STAGE_GAP_X;
  });

  // 侧挂节点：默认放到底部主站下方外侧或右侧留白，避开上方残差与下方反馈通道
  // 横向模式下侧挂支撑节点放到主链右侧终点之后（右→左或侧向直连）或对应目标下方
  sideNodes.forEach((n, idx) => {
    const rel = ir.edges.find((e) => (e.from === n.id && stationOfNode.has(e.to)) || (e.to === n.id && stationOfNode.has(e.from)));
    const targetId = rel ? (rel.from === n.id ? rel.to : rel.from) : null;
    const target = targetId ? nodePos.get(targetId) : null;
    // 放在目标下方（下方车道更往下，保持不重叠：先放在主站底与反馈通道之间若空间够，否则放最右侧）
    const maxBottom = Math.max(...outNodes.map((x) => x.y + x.h));
    const fyLaneMax = maxBottom + 60 + 28 * 3;
    if (target && fyLaneMax + n.h + 56 < maxBottom + 200) {
      // 若下方反馈线不多，放目标正下方偏侧（x 错开目标中轴）
      void target;
    }
    // 默认统一放右侧末端列（与最右主站相邻，在反馈/旁路之外），避免穿插
    const rightMaxX = Math.max(...outNodes.map((x) => x.x + x.w));
    const laid = { ...n, x: Math.round(rightMaxX + 110 + idx * (n.w + 40)), y: Math.round(spineY - n.h / 2), w: n.w, h: n.h };
    outNodes.push(laid);
    nodePos.set(n.id, laid);
  });

  // 分类边
  const adjGroups = new Map(), skipForwardEdges = [], feedbackEdges = [], intraEdges = [], sideEdges = [];
  for (const e of ir.edges) {
    const si = stationOfNode.get(e.from), ti = stationOfNode.get(e.to);
    if (si === undefined || ti === undefined) { sideEdges.push(e); continue; }
    if (ti < si) { feedbackEdges.push(e); continue; }
    if (ti === si) { intraEdges.push(e); continue; }
    if (ti > si + 1) { skipForwardEdges.push(e); continue; } // 向前跳跃（残差等）→ 上方旁路
    if (!adjGroups.has(si)) adjGroups.set(si, []);
    adjGroups.get(si).push(e);
  }

  const outEdges = [], busBars = [];

  // 相邻站水平母线路由
  for (const [si, group] of [...adjGroups.entries()].sort((a, b) => a[0] - b[0])) {
    const A = stations[si], B = stations[si + 1];
    const leftBase = Math.max(...A.nodes.map((n) => nodePos.get(n.id).x + nodePos.get(n.id).w));
    const rightBase = Math.min(...B.nodes.map((n) => nodePos.get(n.id).x));
    let busX = Math.round(leftBase + (rightBase - leftBase) * 0.34);
    // 容器边界净距：母线不贴容器虚线框平行滑动，自动移到框外 24px 留白走廊
    for (const z of outContainers) {
      if (Math.abs(busX - z.x) < 24) busX = z.x - 24;
      else if (Math.abs(busX - (z.x + z.w)) < 24) busX = z.x + z.w + 24;
    }
    busX = Math.round(busX);

    const srcs = [...new Set(group.map((e) => e.from))];
    const dsts = [...new Set(group.map((e) => e.to))];

    if (srcs.length === 1 && dsts.length === 1) {
      const e = group[0];
      const s = nodePos.get(e.from), t = nodePos.get(e.to);
      const sy = Math.round(s.y + s.h / 2), ty = Math.round(t.y + t.h / 2);
      const points = Math.abs(sy - ty) <= 4
        ? [[s.x + s.w, sy], [t.x, sy]]
        : [[s.x + s.w, sy], [busX, sy], [busX, ty], [t.x, ty]];
      outEdges.push({ ...e, points, labelBox: null });
    } else if (srcs.length === 1) {
      // 扇出分配母线（垂直母线）：源右缘水平馈线 + 垂直分配母线 + 各目标水平带箭头支线
      const s0 = nodePos.get(group[0].from);
      const sy = Math.round(s0.y + s0.h / 2);
      const tyList = group.map((e) => Math.round(nodePos.get(e.to).y + nodePos.get(e.to).h / 2));
      const minY = Math.min(sy, ...tyList), maxY = Math.max(sy, ...tyList);
      busBars.push({ points: [[s0.x + s0.w, sy], [busX, sy]], kind: "feed" });
      busBars.push({ points: [[busX, minY], [busX, maxY]], kind: "bus" });
      for (const e of group) {
        const ty = Math.round(nodePos.get(e.to).y + nodePos.get(e.to).h / 2);
        outEdges.push({ ...e, points: [[busX, ty], [nodePos.get(e.to).x, ty]], fromBus: true, labelBox: null });
      }
    } else if (dsts.length === 1) {
      // 多源汇流母线（垂直母线）：各源水平支线接母线（无箭头），公共垂直母线，唯一水平右行箭头主线进目标左缘
      const tNode = nodePos.get(group[0].to);
      const ty = Math.round(tNode.y + tNode.h / 2);
      const syList = group.map((e) => Math.round(nodePos.get(e.from).y + nodePos.get(e.from).h / 2));
      const minY = Math.min(ty, ...syList), maxY = Math.max(ty, ...syList);
      busBars.push({ points: [[busX, minY], [busX, maxY]], kind: "bus" });
      for (const e of group) {
        const s = nodePos.get(e.from);
        const sy = Math.round(s.y + s.h / 2);
        outEdges.push({ ...e, points: [[s.x + s.w, sy], [busX, sy]], isBranch: true, labelBox: null });
      }
      const mainE = group.find((e) => e.label) || group[0];
      outEdges.push({
        id: `trunk_${mainE.to}_${si}`, from: group[0].from, to: mainE.to,
        label: mainE.label || "", style: mainE.style || "main", isTrunk: true,
        points: [[busX, ty], [tNode.x, ty]], labelBox: null,
      });
    } else {
      // 多源多目标：独立车道 L 形路由（水平优先）
      group.forEach((e, idx) => {
        const s = nodePos.get(e.from), t = nodePos.get(e.to);
        const sy = Math.round(s.y + s.h / 2), ty = Math.round(t.y + t.h / 2);
        const laneX = Math.round(leftBase + 22 + ((idx + 0.5) / Math.max(1, group.length)) * (rightBase - leftBase - 44));
        outEdges.push({ ...e, points: orthoSnap([[s.x + s.w, sy], [laneX, sy], [laneX, ty], [t.x, ty]], 2), labelBox: null });
      });
    }
  }

  // 相邻站无显式边：自动补中轴水平直连
  for (let si = 0; si < stations.length - 1; si += 1) {
    if (adjGroups.has(si)) continue;
    const A = stations[si], B = stations[si + 1];
    const pickC = (st) => st.nodes.reduce((best, n) => Math.abs(nodePos.get(n.id).y + n.h / 2 - spineY) < Math.abs(nodePos.get(best.id).y + nodePos.get(best.id).h / 2 - spineY) ? n : best, st.nodes[0]);
    const aN = nodePos.get(pickC(A).id), bN = nodePos.get(pickC(B).id);
    outEdges.push({
      id: `spine_auto_${si}`, from: aN.id, to: bN.id, label: "", style: "main", isAutoTrunk: true,
      points: [[aN.x + aN.w, Math.round(aN.y + aN.h / 2)], [bN.x, Math.round(bN.y + bN.h / 2)]], labelBox: null,
    });
  }

  // 向前跳跃（残差 skip 等）：上方水平旁路车道（laneY 从 112 起递增 28px）
  skipForwardEdges.forEach((e, k) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const laneY = 112 + k * 28;
    const sx = Math.round(s.x + s.w / 2), tx = Math.round(t.x + t.w / 2);
    outEdges.push({
      ...e, points: orthoSnap([[sx, s.y], [sx, laneY], [tx, laneY], [tx, t.y]], 2), labelBox: null, _laneY: laneY,
    });
  });

  // 向后反馈（回传/迭代）：下方水平反馈车道
  const maxMainBottom = Math.max(...stations.map((s) => s.y + s.h));
  feedbackEdges.forEach((e, k) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const laneY = maxMainBottom + 64 + k * 28;
    const sx = Math.round(s.x + s.w / 2), tx = Math.round(t.x + t.w / 2);
    outEdges.push({
      ...e, points: orthoSnap([[sx, s.y + s.h], [sx, laneY], [tx, laneY], [tx, t.y + t.h]], 2), labelBox: null, _laneY: laneY,
    });
  });

  // 同站内部边：上方短弧正交绕行（避开站内其它卡：走该站上方 24px 内侧）
  intraEdges.forEach((e) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const laneY = Math.min(s.y, t.y) - 24;
    outEdges.push({ ...e, points: orthoSnap([[Math.round(s.x + s.w / 2), s.y], [Math.round(s.x + s.w / 2), laneY], [Math.round(t.x + t.w / 2), laneY], [Math.round(t.x + t.w / 2), t.y]], 2), labelBox: null });
  });

  // 侧挂边：水平/正交直连
  sideEdges.forEach((e) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const sy = Math.round(s.y + s.h / 2), ty = Math.round(t.y + t.h / 2);
    let points;
    if (isSide(e.from) && !isSide(e.to)) points = [[s.x, sy], [t.x + t.w, ty]];
    else if (!isSide(e.from) && isSide(e.to)) points = [[s.x + s.w, sy], [t.x, ty]];
    else points = orthoSnap([[s.x, sy], [Math.round((s.x + t.x) / 2), sy], [Math.round((s.x + t.x) / 2), ty], [t.x, ty]], 2);
    outEdges.push({ ...e, points, labelBox: null });
  });

  // 标签统一放置（母线支线不单独放 label，主下行线统一承载；跳跃/反馈边精确贴横段上方）
  const labelTargets = outEdges.filter((e) => e.label && !e.isBranch);
  for (const e of outEdges) {
    if (e.isBranch || e.isTrunk) e.labelBox = null; // 支线不放标签；汇流标签放主下行线（在下方统一重放）
  }
  // 跳跃/反馈边优先固定横段正上方（最贴线且永不孤儿）
  const fixedLabels = new Map();
  for (const e of outEdges) {
    if (!e.label || e.isBranch) continue;
    if (e._laneY != null) {
      const horiz = e.points.filter((p) => p[1] === e._laneY);
      void horiz;
      const xs = e.points.map((p) => p[0]);
      const minX = Math.min(...xs), maxX = Math.max(...xs);
      const w = Math.ceil(Array.from(e.label).reduce((s, ch) => s + (ch.charCodeAt(0) > 255 ? 14 : 8.5), 0)) + 16;
      fixedLabels.set(e.id, { x: Math.round((minX + maxX) / 2 - w / 2), y: e._laneY - 34, w, h: 26 });
    }
  }
  const restLabels = placeLabelsForEdges(outEdges.filter((e) => e.label && !e.isBranch && e._laneY == null), outNodes, outContainers);
  for (const e of outEdges) {
    if (!e.label) { e.labelBox = null; continue; }
    e.labelBox = fixedLabels.get(e.id) || restLabels.get(e.id) || null;
  }

  const cleanNodes = outNodes;
  const metrics = computeMetrics(cleanNodes, outEdges.filter((e) => !e.isBranch), outContainers);
  const width = Math.ceil((Math.max(...outNodes.map((n) => n.x + n.w), ...outContainers.map((c) => c.x + c.w), ...outEdges.flatMap((e) => e.points.map((p) => p[0]))) + 56) / 4) * 4;
  const bottomExtra = (feedbackEdges.length ? maxMainBottom + 64 + feedbackEdges.length * 28 : maxMainBottom);
  const height = Math.ceil((Math.max(...outNodes.map((n) => n.y + n.h), ...outContainers.map((c) => c.y + c.h), bottomExtra) + 56) / 4) * 4;

  return {
    kind: ir.kind, palette: ir.palette, style: ir.style,
    engine: "spine-bus-h",
    nodes: cleanNodes, containers: outContainers, edges: outEdges, busBars,
    spineMeta: { spineY, horizontal: true, stations: stations.map((s) => s.key), maxDeviation: 0 },
    metrics, score: scoreMetrics(metrics),
    width, height,
  };
}
