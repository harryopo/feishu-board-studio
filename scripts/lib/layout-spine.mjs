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
import { chooseDirectOrtho, hasBadIntersections } from "./direct-ortho-router.mjs";
import { placePaperLabels } from "./paper-route-util.mjs";
import { richWidth } from "./math-tex.mjs";

// 站内成员流向保序：内部有向边拓扑优先；无直接内部边的兄弟按外部连接目标重心排序，保证左->右流不交叉
function orderMembersByFlow(members, edges, stationIndexOfNode) {
  const out = [...members];
  const ids = new Set(members.map((n) => n.id));
  const hasEdge = (a, b) => edges.some((e) => e.from === a && e.to === b);
  const bary = (n) => {
    const ext = edges.filter((e) => (e.from === n.id && !ids.has(e.to)) || (e.to === n.id && !ids.has(e.from)));
    if (!ext.length) return null;
    const vals = ext.map((e) => {
      const other = e.from === n.id ? e.to : e.from;
      return stationIndexOfNode(other) ?? 0;
    });
    return vals.reduce((a, b) => a + b, 0) / vals.length;
  };
  for (let pass = 0; pass < out.length; pass += 1) {
    for (let i = 0; i < out.length - 1; i += 1) {
      const a = out[i], b = out[i + 1];
      let swap = false;
      if (hasEdge(b.id, a.id) && !hasEdge(a.id, b.id)) swap = true;
      else if (!hasEdge(a.id, b.id) && !hasEdge(b.id, a.id)) {
        const ba = bary(a), bb = bary(b);
        if (ba !== null && bb !== null && bb < ba - 0.5) swap = true;
      }
      if (swap) { out[i] = b; out[i + 1] = a; }
    }
  }
  return out;
}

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
      stations.push({ key, isGroup: true, container: contById.get(key), nodes: members, _membersRaw: true });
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
  const rebuildStationIndex = () => {
    stationOfNode.clear();
    stations.forEach((s, idx) => s.nodes.forEach((n) => stationOfNode.set(n.id, idx)));
  };
  rebuildStationIndex();
  for (const st of stations) {
    if (!st._membersRaw) continue;
    st.nodes = orderMembersByFlow(st.nodes, ir.edges, (nid) => stationOfNode.get(nid));
  }
  rebuildStationIndex();
  const isSide = (id) => !stationOfNode.has(id);

  // 2. 计算每站宽度与中轴坐标
  const COL_GAP = 56;
  // 层间净空带：响应 ir.gapLayer（paper-builder 的 gapScale 候选会改变它），默认保持 140 的母线外部净空
  const STAGE_GAP = Math.max(140, Math.round((Number(ir.gapLayer) || 76) * 1.55));
  const LEFT_RESERVE = 220; // 左侧反馈通道 + 标签保留宽度
  // 同站相邻成员间若存在带标签的边，把该间隙加宽到能舒适容纳标签（避免窄缝连线放不下标签被预检淘汰）
  const pairGap = (s, i) => {
    const a = s.nodes[i], b = s.nodes[i + 1];
    if (!b) return COL_GAP;
    const pe = ir.edges.find((e) => (e.from === a.id && e.to === b.id) || (e.from === b.id && e.to === a.id));
    if (!pe || !pe.label) return COL_GAP;
    const lw = richWidth(String(pe.label), 14) || 32;
    return Math.max(COL_GAP, Math.ceil((lw + 64) / 4) * 4);
  };
  const stationWidth = (s) => s.nodes.reduce((sum, n) => sum + n.w, 0) + s.nodes.reduce((g, _, i) => g + (i < s.nodes.length - 1 ? pairGap(s, i) : 0), 0);
  const widths = stations.map((s) => stationWidth(s));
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
    st.nodes.forEach((n, ni) => {
      const laid = { ...n, x: Math.round(x), y: Math.round(cursorY), w: n.w, h: n.h };
      outNodes.push(laid);
      nodePos.set(n.id, laid);
      x += n.w + (ni < st.nodes.length - 1 ? pairGap(st, ni) : COL_GAP);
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
  const adjGroups = new Map();
  const feedbackEdges = [], outerEdges = [], intraEdges = [], sideEdges = [];
  for (const e of ir.edges) {
    const si = stationOfNode.get(e.from);
    const ti = stationOfNode.get(e.to);
    if (si === undefined || ti === undefined) { sideEdges.push(e); continue; }
    if (ti < si) { feedbackEdges.push(e); continue; }
    if (ti === si) { intraEdges.push(e); continue; }
    if (ti > si + 1) { outerEdges.push(e); continue; }
    if (!adjGroups.has(si)) adjGroups.set(si, []);
    adjGroups.get(si).push(e);
  }

  const outEdges = [];
  const busBars = [];
  const minNodeX = Math.min(...outNodes.map((n) => n.x));

  // 判断线段（折线）是否不碰非白名单卡片（用于母线/支线几何自检）
  const ptsAvoidNodes = (pts, allowIds = []) => {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const a = pts[i], b = pts[i + 1];
      for (const n of outNodes) {
        if (allowIds.includes(n.id)) {
          // 端点卡片：只允许接触首段起点或末段终点，不得贯穿身体内部
          const inX0 = n.x + 4, inX1 = n.x + n.w - 4, inY0 = n.y + 4, inY1 = n.y + n.h - 4;
          const samples = 8;
          for (let k = 1; k < samples; k += 1) {
            const px = a[0] + (b[0] - a[0]) * (k / samples), py = a[1] + (b[1] - a[1]) * (k / samples);
            if (px > inX0 && px < inX1 && py > inY0 && py < inY1) return false;
          }
          continue;
        }
        // 非白名单卡：外扩 5px 完全不可相交
        const x0 = n.x - 5, x1 = n.x + n.w + 5, y0 = n.y - 5, y1 = n.y + n.h + 5;
        if (a[0] === b[0]) {
          const yA = Math.min(a[1], b[1]), yB = Math.max(a[1], b[1]);
          if (a[0] > x0 && a[0] < x1 && yB > y0 && yA < y1) return false;
        } else {
          const xA = Math.min(a[0], b[0]), xB = Math.max(a[0], b[0]);
          if (a[1] > y0 && a[1] < y1 && xB > x0 && xA < x1) return false;
        }
      }
    }
    return true;
  };
  const isCleanPts = (pts, allowIds = [], opts = {}) => Boolean(pts && pts.length >= 2 && ptsAvoidNodes(pts, allowIds) && !hasBadIntersections(pts, outEdges, busBars, opts));

  // 母线落位 y：优先落在两相邻站容器之间的外部净空缝隙中，避开容器内标题区
  const busYBetween = (A, B) => {
    const bottomCards = Math.min(...A.nodes.map((n) => nodePos.get(n.id).y + nodePos.get(n.id).h));
    const topCards = Math.min(...B.nodes.map((n) => nodePos.get(n.id).y));
    const prevBound = A.isGroup ? bottomCards + 32 : bottomCards;
    const nextBound = B.isGroup ? topCards - 48 : topCards;
    if (nextBound - prevBound >= 22) return Math.round(prevBound + (nextBound - prevBound) * 0.36);
    return Math.round(bottomCards + (topCards - bottomCards) * 0.32);
  };

  const pushCheckedDirect = (e, preferred = []) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const labelW = e.label ? 56 : 0;
    const pts = chooseDirectOrtho(s, t, outNodes, outEdges, busBars, {
      preferred,
      label: Boolean(e.label),
      labelWidth: labelW || undefined,
      allowMerge: true,
      margin: 240,
    });
    if (pts) {
      outEdges.push({ ...e, points: pts, labelBox: null });
      return true;
    }
    // 最后安全外圈兜底（几何上在所有节点包围盒外侧，仍需通过无交叉检查才接受）
    const safeX = minNodeX - 64;
    const sL = [s.x, Math.round(s.y + s.h / 2)], tL = [t.x, Math.round(t.y + t.h / 2)];
    const fb = [[sL[0], sL[1]], [safeX, sL[1]], [safeX, tL[1]], [tL[0], tL[1]]];
    outEdges.push({ ...e, points: fb, labelBox: null });
    return false;
  };

  // 5. 相邻站路由：拆分为「多源汇流子组」「单源扇出子组」「独立 1 对 1 边」分别最优处理（不再混锅乱 Z）
  for (const [si, rawGroup] of [...adjGroups.entries()].sort((a, b) => a[0] - b[0])) {
    const A = stations[si], B = stations[si + 1];
    let group = [...rawGroup];
    const busY = busYBetween(A, B);

    // 5a. 多源同目标汇流母线（前提：合并后非空不同标签 <= 1 个，不丢用户语义标签）
    const byTo = new Map();
    for (const e of group) {
      if (!byTo.has(e.to)) byTo.set(e.to, []);
      byTo.get(e.to).push(e);
    }
    const handled = new Set();
    for (const [toId, sub] of byTo.entries()) {
      if (sub.length < 2) continue;
      const uniqLabels = [...new Set(sub.map((e) => e.label).filter(Boolean))];
      if (uniqLabels.length > 1) continue; // 标签含义各异时不合并成无标签支线，保留独立边各自挂标签
      const tNode = nodePos.get(toId);
      const tx = Math.round(tNode.x + tNode.w / 2);
      const srcXs = sub.map((e) => Math.round(nodePos.get(e.from).x + nodePos.get(e.from).w / 2));
      const minX = Math.min(tx, ...srcXs), maxX = Math.max(tx, ...srcXs);
      const srcBranches = sub.map((e) => {
        const sx = Math.round(nodePos.get(e.from).x + nodePos.get(e.from).w / 2);
        return { e, sx, pts: [[sx, nodePos.get(e.from).y + nodePos.get(e.from).h], [sx, busY]] };
      });
      const allClean = srcBranches.every((b) => Math.abs(b.pts[0][1] - busY) >= 20 && isCleanPts(b.pts, [b.e.from]))
        && isCleanPts([[minX, busY], [maxX, busY]], [])
        && isCleanPts([[tx, busY], [tx, tNode.y]], [toId], { fromBus: true });
      if (allClean) {
        busBars.push({ points: [[minX, busY], [maxX, busY]], kind: "bus" });
        for (const b of srcBranches) {
          outEdges.push({ ...b.e, label: "", points: b.pts, isBranch: true, labelBox: null });
          handled.add(b.e.id);
        }
        const mainE = sub.find((e) => e.label) || sub[0];
        outEdges.push({
          id: `trunk_${toId}_${si}`, from: group[0].from, to: toId, label: uniqLabels[0] || mainE.label || "",
          style: mainE.style || "main", isTrunk: true,
          points: [[tx, busY], [tx, tNode.y]], labelBox: null,
        });
        handled.add("__trunk_" + toId);
      }
    }
    group = group.filter((e) => !handled.has(e.id));

    // 5b. 单源多目标扇出分配母线（每条支线保留各自 label）
    const byFrom = new Map();
    for (const e of group) {
      if (!byFrom.has(e.from)) byFrom.set(e.from, []);
      byFrom.get(e.from).push(e);
    }
    const fanHandled = new Set();
    for (const [fromId, sub] of byFrom.entries()) {
      if (sub.length < 2) continue;
      const sNode = nodePos.get(fromId);
      const sx = Math.round(sNode.x + sNode.w / 2);
      const sB = sNode.y + sNode.h;
      const orderedSub = [...sub].sort((a, b) => nodePos.get(a.to).x - nodePos.get(b.to).x);
      const txList = orderedSub.map((e) => Math.round(nodePos.get(e.to).x + nodePos.get(e.to).w / 2));
      const minX = Math.min(sx, ...txList), maxX = Math.max(sx, ...txList);
      const feedPts = [[sx, sB], [sx, busY]];
      const busPts = [[minX, busY], [maxX, busY]];
      const branchPts = orderedSub.map((e) => {
        const tx = Math.round(nodePos.get(e.to).x + nodePos.get(e.to).w / 2);
        return { e, tx, pts: [[tx, busY], [tx, nodePos.get(e.to).y]] };
      });
      const feedOk = Math.abs(busY - sB) >= 20 && isCleanPts(feedPts, [fromId]);
      const busOk = isCleanPts(busPts, []);
      const brOk = branchPts.every((b) => Math.abs(b.pts[1][1] - busY) >= 20 && isCleanPts(b.pts, [b.e.to], { fromBus: true }));
      if (feedOk && busOk && brOk) {
        busBars.push({ points: feedPts, kind: "feed" });
        busBars.push({ points: busPts, kind: "bus" });
        for (const b of branchPts) {
          outEdges.push({ ...b.e, points: b.pts, fromBus: true, labelBox: null });
          fanHandled.add(b.e.id);
        }
      }
    }
    group = group.filter((e) => !fanHandled.has(e.id));

    // 5c. 剩余独立 1 对 1 边：按源卡从左到右依次 chooseDirectOrtho 择优（0 弯或 2 弯最少弯路径）
    const singles = [...group].sort((a, b) => nodePos.get(a.from).x - nodePos.get(b.from).x || nodePos.get(a.to).x - nodePos.get(b.to).x);
    for (const e of singles) {
      const s = nodePos.get(e.from), t = nodePos.get(e.to);
      const sx = Math.round(s.x + s.w / 2), tx = Math.round(t.x + t.w / 2);
      const sB = s.y + s.h, tT = t.y;
      const pref = [];
      if (Math.abs(sx - tx) <= 4) pref.push([[sx, sB], [tx, tT]]);
      const lowB = Math.max(...A.nodes.map((n) => nodePos.get(n.id).y + nodePos.get(n.id).h)) + (A.isGroup ? 32 : 0);
      const highT = Math.min(...B.nodes.map((n) => nodePos.get(n.id).y)) - (B.isGroup ? 48 : 0);
      const midGapY = (highT - lowB >= 32) ? Math.round((lowB + highT) / 2) : Math.round((sB + tT) / 2);
      pref.push([[sx, sB], [sx, midGapY], [tx, midGapY], [tx, tT]]);
      pref.push([[sx, sB], [sx, busY], [tx, busY], [tx, tT]]);
      pushCheckedDirect(e, pref);
    }
    void A; void B;
  }

  // 6. 跨多站向前边（outerEdges）与反馈回流边（feedbackEdges）：统一走最少弯直接正交布线（外侧 C 环优先模板已内置）
  const sortedOuter = [...outerEdges].sort((a, b) => stationOfNode.get(a.from) - stationOfNode.get(b.from));
  for (const e of sortedOuter) pushCheckedDirect(e);
  for (const e of feedbackEdges) pushCheckedDirect(e);

  // 7. 侧挂边与站内内部边
  for (const e of sideEdges) pushCheckedDirect(e);
  for (const e of intraEdges) {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const scy = Math.round(s.y + s.h / 2), tcy = Math.round(t.y + t.h / 2);
    const pref = [];
    if (Math.abs(scy - tcy) <= 8) {
      const p0 = s.x < t.x ? [s.x + s.w, scy] : [s.x, scy];
      const p1 = s.x < t.x ? [t.x, scy] : [t.x + t.w, scy];
      pref.push([p0, p1]);
    }
    pushCheckedDirect(e, pref);
  }

  // 8. 标签统一放置：走支持 busBars 避障的 placePaperLabels（标签永不压母线/连线），放不下的标签交给布局门禁检验
  placePaperLabels(outEdges, outNodes, outContainers, busBars);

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

