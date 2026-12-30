// layout-paper-contrast.mjs — 镜像泳道对比布局（Baseline vs Ours / 消融对比 / 多方案同语法对比）
// 语料来源：FigGenie kinds.md `side-by-side-contrast`（主类型 22%、any 30%；paired-lanes 49%；镜像行同一视觉语法、
// (a)/(b) 面板字母标题、prior 在前 ours 在后占 76%、列对齐让差异一眼可见、行尾 verdict 标记）
// 几何契约：
//  1. 所有泳道共享完全一致的列 x 栅格与面板外框宽度（严格列对齐 + 镜像外框）
//  2. 泳道内相邻列边为纯水平直线（0 弯折）；跨列跳跃走泳道间水平通道；跨泳道边统一走右侧外走廊
import { orthoSnap } from "./geometry.mjs";
import { TENSOR_DEPTH } from "./styles/specs.mjs";
import { portRight, portLeft } from "./layout-spine-h.mjs";
import { placePaperLabels, finalizePaperLayout, hintAboveSegment } from "./paper-route-util.mjs";
import { richWidth } from "./math-tex.mjs";

export function layoutContrast(ir) {
  const byId = new Map(ir.nodes.map((n) => [n.id, n]));
  const lanes = []; // 每条为 [{ id, n, colIndex }]（允许某列缺省为 null）

  if (ir.lanes && ir.lanes.length) {
    for (const arr of ir.lanes) lanes.push(arr.map((id) => byId.get(id)).filter(Boolean));
  } else if (ir.containers.length) {
    for (const c of ir.containers) lanes.push(ir.nodes.filter((n) => n.container === c.id));
  }
  if (!lanes.length || lanes.every((l) => !l.length)) {
    lanes.length = 0;
    lanes.push([...ir.nodes]);
  }
  // 收集未入任何泳道的剩余节点：放到其 container 对应泳道末尾或最后一条泳道末尾（零丢节点）
  const seen = new Set(lanes.flat().map((n) => n.id));
  for (const n of ir.nodes) {
    if (seen.has(n.id)) continue;
    const li = ir.containers.findIndex((c) => c.id === n.container);
    if (li >= 0 && lanes[li]) lanes[li].push(n);
    else lanes[lanes.length - 1].push(n);
    seen.add(n.id);
  }

  const colCount = Math.max(1, ...lanes.map((l) => l.length));
  const colW = Array.from({ length: colCount }, (_, j) => {
    const ws = lanes.filter((l) => l[j]).map((l) => l[j].w + (l[j].kind === "tensor" ? TENSOR_DEPTH.dx : 0));
    return Math.max(0, ...ws);
  });
  const colGap = Math.max(88, Math.round((ir.gapLayer || 76) * 1.35)); // 列间走廊，容纳直连与标签
  const panelX = 64, innerPadX = 34;
  const colX = [];
  let cx = panelX + innerPadX;
  for (let j = 0; j < colCount; j += 1) {
    colX.push(Math.round(cx));
    cx += colW[j] + colGap;
  }
  const panelRight = Math.round(colX[colCount - 1] + colW[colCount - 1] + 34);
  const panelW = panelRight - panelX;

  const baseLaneGapY = Math.max(64, Math.round((ir.gapLayer || 76) * 0.9));
  // 预先统计每条泳道需要走下方通道的边数（跨列跳跃 + 向后回流），为每条线分配独立 y 通道，绝不重叠
  const gapLaneUse = new Map(); // laneIdx -> 本泳道下方通道边列表
  const colIdxOf = new Map();
  lanes.forEach((ln) => ln.forEach((n, j) => colIdxOf.set(n.id, j)));
  const laneIdxOfNode = new Map();
  lanes.forEach((ln, li) => ln.forEach((n) => laneIdxOfNode.set(n.id, li)));
  for (const e of ir.edges) {
    const ls = laneIdxOfNode.get(e.from), lt = laneIdxOfNode.get(e.to);
    if (ls === undefined || ls !== lt) continue;
    const cs = colIdxOf.get(e.from), ct = colIdxOf.get(e.to);
    if (!(ct === cs + 1)) {
      if (!gapLaneUse.has(ls)) gapLaneUse.set(ls, []);
      gapLaneUse.get(ls).push(e.id);
    }
  }
  const laneGapYFor = (li) => {
    const n = (gapLaneUse.get(li) || []).length;
    return n > 0 ? (28 + n * 28 + 16) : baseLaneGapY;
  };

  const outNodes = [], outContainers = [], pos = new Map(), laneInfo = [];
  let panelY = 120;
  lanes.forEach((ln, li) => {
    const rowH = Math.max(56, ...ln.map((n) => n.h));
    const centerY = Math.round(panelY + 52 + rowH / 2);
    const cont = ir.containers[li] || null;
    const laneContId = cont ? cont.id : `lane_${li + 1}`;
    ln.forEach((n, j) => {
      // 列内水平居中于该列槽位
      const x = Math.round(colX[j] + (colW[j] - n.w) / 2);
      const y = Math.round(centerY - n.h / 2);
      const laid = { ...n, x, y, container: n.container || laneContId };
      outNodes.push(laid); pos.set(n.id, laid);
    });
    const h = rowH + 52 + 38;
    outContainers.push({
      ...(cont || { label: `方案 ${li + 1}`, tag: "", colorIndex: li }),
      id: laneContId,
      label: cont ? cont.label : (ln.length ? `方案 ${li + 1}` : `泳道 ${li + 1}`),
      colorIndex: cont ? cont.colorIndex : li,
      x: panelX, y: panelY, w: panelW, h,
      panel: true, square: true, laneIndex: li,
    });
    laneInfo.push({ centerY, panelY, panelBottom: panelY + h, rowH, colMap: new Map(ln.map((n, j) => [n.id, j])), gapY: laneGapYFor(li) });
    panelY += h + laneGapYFor(li);
  });

  const colOfNode = new Map();
  laneInfo.forEach((li) => { for (const [id, cj] of li.colMap.entries()) colOfNode.set(id, cj); });
  const laneOfNode = new Map();
  lanes.forEach((ln, li) => ln.forEach((n) => laneOfNode.set(n.id, li)));

  const outEdges = [];
  let crossLaneIdx = 0;
  const laneChannelOrder = new Map(); // `${ls}:${edgeId}` -> 槽位序号
  for (const [li, arr] of gapLaneUse.entries()) arr.forEach((eid, k) => laneChannelOrder.set(`${li}:${eid}`, k));
  for (const e of ir.edges) {
    const s = pos.get(e.from), t = pos.get(e.to);
    if (!s || !t) continue;
    const ls = laneOfNode.get(e.from), lt = laneOfNode.get(e.to);
    const cs = colOfNode.get(e.from), ct = colOfNode.get(e.to);
    let points, hint = null;

    if (ls === lt && cs !== undefined && ct !== undefined && ct !== cs && !(ct === cs + 1)) {
      // 同泳道非相邻（跨列跳跃或右→左回流）：走该泳道下方独立水平通道槽位
      const k = laneChannelOrder.get(`${ls}:${e.id}`) || 0;
      const useY = Math.round(laneInfo[ls].panelBottom + 28 + k * 28);
      const p0 = [Math.round(s.x + s.w / 2), s.y + s.h], p3 = [Math.round(t.x + t.w / 2), t.y + t.h];
      points = orthoSnap([p0, [p0[0], useY], [p3[0], useY], p3], 2);
    } else if (ls === lt && ct === cs + 1) {
      const cy = laneInfo[ls].centerY;
      const p0 = portRight(s, cy), p3 = portLeft(t, p0[1]);
      points = [p0, [p3[0], p0[1]]];
    } else if (ls !== lt) {
      // 跨泳道映射：走右侧外走廊
      const maxRight = Math.max(panelRight, ...outNodes.map((n) => n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0)));
      const laneX = Math.round(maxRight + 48 + (crossLaneIdx++) * 32);
      const p0 = portRight(s, s.y + s.h / 2);
      const endY = Math.round(t.y + t.h / 2);
      const p3 = [t.x + t.w + (t.kind === "tensor" ? TENSOR_DEPTH.dx : 0), endY];
      points = orthoSnap([p0, [laneX, p0[1]], [laneX, p3[1]], p3], 2);
    } else {
      // 其余同泳道同列/自环兜底：走该泳道下方外侧安全折线
      const useY = Math.round(laneInfo[ls].panelBottom + 28);
      const p0 = [Math.round(s.x + s.w / 2), s.y + s.h], p3 = [Math.round(t.x + t.w / 2), t.y + t.h];
      points = orthoSnap([p0, [p0[0], useY], [p3[0] + 40, useY], [p3[0] + 40, p3[1]], p3], 2);
    }
    if (e.label) hint = hintAboveSegment(points, richWidth(e.label, 14));
    outEdges.push({ ...e, points, labelBox: hint });
  }

  placePaperLabels(outEdges, outNodes, outContainers, []);
  return finalizePaperLayout(ir, { engine: "contrast-lanes", nodes: outNodes, containers: outContainers, edges: outEdges, busBars: [], freeTexts: [] });
}
