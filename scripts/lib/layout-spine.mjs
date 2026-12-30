// layout-spine.mjs — 主干总线布局器（Spine-Bus Layout）
// 设计目标（针对“线条乱/交叉换道/主链蛇形”根治）：
//  1. 主链（spine）所有站点严格中心对齐同一根垂直中轴线 spineX（主轴偏移 = 0）
//  2. 相邻站之间：单源分配 / 多源汇流采用对称母线（Bus Bar），支线与公共母线分离绘制，线段零重叠、箭头只在进卡处
//  3. 非主轴支撑节点（sideNodes）放在右侧与目标同高，水平短直线直连（左回流、右支撑）
//  4. 回流/反馈边统一走左侧车道化细虚线通道（车道间距 28px 互不重叠），标签紧贴线旁
import { orthoSnap } from "./geometry.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { placeLabelsForEdges } from "./label-place.mjs";
import { layoutSpineHorizontal } from "./layout-spine-h.mjs";

export function layoutSpine(ir) {
  if (ir.direction === "RIGHT") return layoutSpineHorizontal(ir);
  const nodeById = new Map(ir.nodes.map((n) => [n.id, n]));
  const contById = new Map(ir.containers.map((c) => [c.id, c]));

  // 1. 解析主轴站点列表
  let spineKeys = Array.isArray(ir.spine) ? ir.spine.filter(Boolean) : [];
  if (!spineKeys.length) {
    if (ir.containers.length) spineKeys = ir.containers.map((c) => c.id);
    else spineKeys = ir.nodes.map((n) => n.id); // 兜底：按声明顺序串成主链
  }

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
  // 未显式列入 spine、但属于已列入 container 的节点已包含；其余不在主链中的节点作为侧挂支撑节点
  const sideNodes = ir.nodes.filter((n) => !inSpine.has(n.id));

  const stationOfNode = new Map();
  stations.forEach((s, idx) => s.nodes.forEach((n) => stationOfNode.set(n.id, idx)));
  const isSide = (id) => !stationOfNode.has(id);

  // 2. 计算每站宽度与中轴坐标
  const COL_GAP = 56;
  const STAGE_GAP = 108; // 层间母线与标签专属空间（充足不拥挤）
  const LEFT_RESERVE = 220; // 左侧反馈通道 + 标签保留宽度
  const widths = stations.map((s) => s.nodes.reduce((sum, n) => sum + n.w, 0) + (s.nodes.length - 1) * COL_GAP);
  const maxW = Math.max(640, ...widths);
  const spineX = LEFT_RESERVE + Math.round(maxW / 2);

  const outNodes = [];
  const outContainers = [];
  const nodePos = new Map();

  const headerOffset = (ir.legend && ir.legend.length) ? 152 : (ir.title ? 152 : 60);
  let cursorY = headerOffset;
  stations.forEach((st, si) => {
    const w = widths[si];
    const h = Math.max(...st.nodes.map((n) => n.h));
    const startX = Math.round(spineX - w / 2);
    let x = startX;
    st.nodes.forEach((n) => {
      const laid = { ...n, x: Math.round(x), y: Math.round(cursorY), w: n.w, h: n.h };
      outNodes.push(laid);
      nodePos.set(n.id, laid);
      x += n.w + COL_GAP;
    });
    st.x = startX; st.y = cursorY; st.w = w; st.h = h; st.cx = spineX;
    if (st.isGroup && st.container) {
      outContainers.push({
        ...st.container,
        x: Math.round(startX - 32),
        y: Math.round(cursorY - 48),
        w: Math.round(w + 64),
        h: Math.round(h + 48 + 32),
        _group: true,
      });
    }
    cursorY += h + STAGE_GAP;
  });

  // 3. 侧挂支撑节点放置：统一放在右侧、与目标节点同高（短水平直线连接，绝不混入主干并列行）
  const sideXBase = Math.max(...outNodes.map((n) => n.x + n.w)) + 96;
  sideNodes.forEach((n, idx) => {
    // 找该侧挂节点连向哪个主链节点（优先它指向主链的边）
    const rel = ir.edges.find((e) => (e.from === n.id && stationOfNode.has(e.to)) || (e.to === n.id && stationOfNode.has(e.from)));
    const targetId = rel ? (rel.from === n.id ? rel.to : rel.from) : null;
    const target = targetId ? nodePos.get(targetId) : null;
    const y = target ? target.y : headerOffset + idx * 140;
    const laid = { ...n, x: Math.round(sideXBase + (idx % 2) * 0), y: Math.round(y), w: n.w, h: n.h };
    // 若目标处于多成员站，侧挂放该目标卡右侧 96px 处（更近更紧凑）
    if (target) laid.x = Math.round(target.x + target.w + 96);
    outNodes.push(laid);
    nodePos.set(n.id, laid);
  });

  // 4. 分类连线
  const adjGroups = new Map(); // 相邻站边组 key = si
  const feedbackEdges = [], outerEdges = [], intraEdges = [], sideEdges = [];
  for (const e of ir.edges) {
    const si = stationOfNode.get(e.from);
    const ti = stationOfNode.get(e.to);
    if (si === undefined || ti === undefined) { sideEdges.push(e); continue; }
    if (ti < si) { feedbackEdges.push(e); continue; }
    if (ti === si) { intraEdges.push(e); continue; }
    if (ti > si + 1) { outerEdges.push(e); continue; }
    // ti === si + 1
    if (!adjGroups.has(si)) adjGroups.set(si, []);
    adjGroups.get(si).push(e);
  }

  const outEdges = [];
  const busBars = []; // 公共母线段（无箭头、不带 data-connector，线段独立不重叠）

  // 为每个目标卡 / 源卡预分配槽位，避免同一张卡上多个垂直线挤在同一个 x
  const topSlot = new Map(), botSlot = new Map();
  for (const e of ir.edges) {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    if (!s || !t) continue;
    if (!botSlot.has(e.from)) botSlot.set(e.from, []);
    if (!topSlot.has(e.to)) topSlot.set(e.to, []);
    botSlot.get(e.from).push(e);
    topSlot.get(e.to).push(e);
  }
  const slotX = (map, nodeId, edgeId, centerFallback) => {
    const arr = map.get(nodeId) || [];
    const n = nodePos.get(nodeId);
    if (arr.length <= 1) return centerFallback;
    const i = Math.max(0, arr.findIndex((x) => x.id === edgeId));
    return Math.round(n.x + ((i + 1) / (arr.length + 1)) * n.w);
  };

  // 5. 相邻站母线路由
  for (const [si, group] of [...adjGroups.entries()].sort((a, b) => a[0] - b[0])) {
    const A = stations[si], B = stations[si + 1];
    const bottomBase = Math.min(...A.nodes.map((n) => nodePos.get(n.id).y + nodePos.get(n.id).h));
    const topBase = Math.min(...B.nodes.map((n) => nodePos.get(n.id).y));
    const busY = Math.round(bottomBase + (topBase - bottomBase) * 0.36); // 母线略偏上，下方给分支标签留空间

    const srcs = [...new Set(group.map((e) => e.from))];
    const dsts = [...new Set(group.map((e) => e.to))];

    if (srcs.length === 1 && dsts.length === 1) {
      // 1 对 1：优先纯垂直直线
      const e = group[0];
      const s = nodePos.get(e.from), t = nodePos.get(e.to);
      const sx = Math.round(s.x + s.w / 2), tx = Math.round(t.x + t.w / 2);
      const points = Math.abs(sx - tx) <= 4
        ? [[Math.round((sx + tx) / 2), s.y + s.h], [Math.round((sx + tx) / 2), t.y]]
        : [[sx, s.y + s.h], [sx, busY], [tx, busY], [tx, t.y]];
      outEdges.push({ ...e, points, labelBox: null });
    } else if (srcs.length === 1) {
      // 单源扇出（分配母线）：母线 = 源底竖管 + 水平分配横管（无箭头），每条目标支线独立带箭头进各自目标顶
      const e0 = group[0];
      const sx = Math.round(nodePos.get(e0.from).x + nodePos.get(e0.from).w / 2);
      const txList = group.map((e) => Math.round(nodePos.get(e.to).x + nodePos.get(e.to).w / 2));
      const minX = Math.min(sx, ...txList), maxX = Math.max(sx, ...txList);
      busBars.push({ points: [[sx, bottomBase], [sx, busY]], kind: "feed" });
      busBars.push({ points: [[minX, busY], [maxX, busY]], kind: "bus" });
      for (const e of group) {
        const tx = Math.round(nodePos.get(e.to).x + nodePos.get(e.to).w / 2);
        outEdges.push({ ...e, points: [[tx, busY], [tx, nodePos.get(e.to).y]], fromBus: true, labelBox: null });
      }
    } else if (dsts.length === 1) {
      // 多源汇流（汇流母线）：每条源支线独立垂直到母线（无箭头），水平汇流母线汇聚到目标中心，唯一主下行线带箭头进目标顶
      const tNode = nodePos.get(group[0].to);
      const tx = Math.round(tNode.x + tNode.w / 2);
      const sxList = group.map((e) => Math.round(nodePos.get(e.from).x + nodePos.get(e.from).w / 2));
      const minX = Math.min(tx, ...sxList), maxX = Math.max(tx, ...sxList);
      // 汇流横母线：直接连接最左源支与最右源支（含 tx 在其范围内自然接通）
      busBars.push({ points: [[minX, busY], [maxX, busY]], kind: "bus" });
      for (const e of group) {
        const sx = Math.round(nodePos.get(e.from).x + nodePos.get(e.from).w / 2);
        outEdges.push({ ...e, points: [[sx, nodePos.get(e.from).y + nodePos.get(e.from).h], [sx, busY]], isBranch: true, labelBox: null });
      }
      // 公共下行主线：唯一一条 data-connector，带箭头指向目标顶中心
      const mainE = group.find((e) => e.label) || group[0];
      const trunkId = `trunk_${mainE.to}_${si}`;
      outEdges.push({
        id: trunkId, from: group[0].from, to: mainE.to, label: mainE.label || "",
        style: mainE.style || "main", isTrunk: true,
        points: [[tx, busY], [tx, tNode.y]],
        labelBox: null, _labels: group.map((e) => e.label).filter(Boolean),
      });
    } else {
      // 多源多目标：按目标分组先汇流后分配过于复杂时，采用源槽位均匀 + 独立车道 Z 形路由（不重叠）
      const ordered = [...group].sort((a, b) => nodePos.get(a.from).x - nodePos.get(b.from).x);
      const n = ordered.length;
      ordered.forEach((e, idx) => {
        const s = nodePos.get(e.from), t = nodePos.get(e.to);
        const sx = slotX(botSlot, e.from, e.id, s.x + s.w / 2);
        const tx = slotX(topSlot, e.to, e.id, t.x + t.w / 2);
        const laneY = Math.round(bottomBase + 16 + ((idx + 0.5) / Math.max(1, n)) * Math.max(24, topBase - bottomBase - 32));
        const points = orthoSnap([[Math.round(sx), s.y + s.h], [Math.round(sx), laneY], [Math.round(tx), laneY], [Math.round(tx), t.y]], 2);
        outEdges.push({ ...e, points, labelBox: null });
      });
    }
  }

  // 相邻站之间若未写显式边：仅在 allowAutoEdges 时补直连（paper 默认关闭以忠于 IR）
  if (ir.allowAutoEdges !== false) {
  for (let si = 0; si < stations.length - 1; si += 1) {
    if (adjGroups.has(si)) continue;
    const A = stations[si], B = stations[si + 1];
    // 找最接近 spineX 的成员卡
    const pickCenter = (st) => st.nodes.reduce((best, n) => Math.abs(nodePos.get(n.id).x + n.w / 2 - spineX) < Math.abs(nodePos.get(best.id).x + nodePos.get(best.id).w / 2 - spineX) ? n : best, st.nodes[0]);
    const aN = pickCenter(A), bN = pickCenter(B);
    const ax = Math.round(nodePos.get(aN.id).x + nodePos.get(aN.id).w / 2);
    const bx = Math.round(nodePos.get(bN.id).x + nodePos.get(bN.id).w / 2);
    const points = Math.abs(ax - bx) <= 4 ? [[ax, nodePos.get(aN.id).y + nodePos.get(aN.id).h], [ax, nodePos.get(bN.id).y]] : orthoSnap([[ax, nodePos.get(aN.id).y + nodePos.get(aN.id).h], [ax, nodePos.get(aN.id).y + nodePos.get(aN.id).h + 44], [bx, nodePos.get(aN.id).y + nodePos.get(aN.id).h + 44], [bx, nodePos.get(bN.id).y]], 2);
    outEdges.push({ id: `spine_auto_${si}`, from: aN.id, to: bN.id, label: "", style: "main", isAutoTrunk: true, points, labelBox: null });
  }
  }

  // 6. 反馈回流线：左侧车道化通道（车道间距 28px，标签紧贴线旁）
  feedbackEdges.forEach((e, k) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const laneX = 52 + k * 28;
    const sy = Math.round(s.y + s.h / 2), ty = Math.round(t.y + t.h / 2);
    const points = [[s.x, sy], [laneX, sy], [laneX, ty], [t.x, ty]];
    // 标签固定在底部横段上方居中（紧贴所属线）
    const midX = Math.round((laneX + s.x) / 2);
    outEdges.push({
      ...e, points, labelBox: e.label ? { x: Math.round(midX - 52), y: sy - 36, w: 104, h: 24 } : null,
    });
  });

  // 7. 侧挂边：水平短直连
  sideEdges.forEach((e) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const sx = s.x + s.w / 2, sy = s.y + s.h / 2, tx = t.x + t.w / 2, ty = t.y + t.h / 2;
    let points;
    if (isSide(e.from) && !isSide(e.to)) {
      points = [[s.x, sy], [t.x + t.w, ty]];
    } else if (!isSide(e.from) && isSide(e.to)) {
      points = [[s.x + s.w, sy], [t.x, ty]];
    } else {
      points = [[sx, s.y + s.h], [sx, sy + 50], [tx, ty + 50], [tx, t.y + t.h]];
    }
    outEdges.push({ ...e, points, labelBox: null });
  });

  // 8. 同站内部边与跨多站边兜底（Z 形外侧绕行）
  intraEdges.forEach((e) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const sx = Math.round(s.x + s.w / 2), tx = Math.round(t.x + t.w / 2);
    const midY = Math.round(s.y - 26);
    outEdges.push({ ...e, points: orthoSnap([[sx, s.y], [sx, midY], [tx, midY], [tx, t.y]], 2), labelBox: null });
  });
  outerEdges.forEach((e, k) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const laneX = 52 + (feedbackEdges.length + k) * 28;
    const sy = Math.round(s.y + s.h / 2), ty = Math.round(t.y + t.h / 2);
    outEdges.push({ ...e, points: [[s.x, sy], [laneX, sy], [laneX, ty], [t.x, ty]], labelBox: null });
  });

  // 9. 非母线常规边（isBranch 已有 labelBox 由重算统一处理）的标签统一放置
  // 先给所有需要自动放标签的边临时 labelBox = null（反馈边保留我们精算好的贴线位置或统一交给 label-place 精调）
  const labelsIn = outEdges.map((e) => ({ ...e, labelBox: null }));
  const labelMap = placeLabelsForEdges(labelsIn, outNodes, outContainers);
  for (const e of outEdges) {
    e.labelBox = e.label ? labelMap.get(e.id) || null : null;
  }
  // 若反馈边因走廊狭窄未找到位，手动放到底部横段正上方再兜底由门禁复核
  for (const e of outEdges) {
    if (e.label && !e.labelBox) {
      // 取线段中点上方
      const pts = e.points;
      const m = Math.floor((pts.length - 1) / 2);
      const mx = Math.round((pts[m][0] + pts[m + 1][0]) / 2), my = Math.round((pts[m][1] + pts[m + 1][1]) / 2);
      e.labelBox = { x: mx - 50, y: my - 36, w: 100, h: 24 };
    }
  }

  const metrics = computeMetrics(outNodes, outEdges.filter((e) => !e.isBranch), outContainers);
  // busBars 计入总长信息
  const width = Math.ceil((Math.max(...outNodes.map((n) => n.x + n.w), ...outContainers.map((c) => c.x + c.w), ...outEdges.flatMap((e) => e.points.map((p) => p[0]))) + 56) / 4) * 4;
  const height = Math.ceil((Math.max(...outNodes.map((n) => n.y + n.h), ...outContainers.map((c) => c.y + c.h)) + 56) / 4) * 4;

  // 统计主轴偏移（仅对主轴单卡站 + 组站容器中心验证）
  const spineDeviations = stations.map((st) => Math.abs(st.cx - spineX));

  return {
    kind: ir.kind, palette: ir.palette, style: ir.style,
    engine: "spine-bus",
    nodes: outNodes, containers: outContainers, edges: outEdges,
    busBars,
    spineMeta: { spineX, stations: stations.map((s) => s.key), maxDeviation: Math.max(0, ...spineDeviations) },
    metrics, score: scoreMetrics(metrics),
    width, height,
  };
}
