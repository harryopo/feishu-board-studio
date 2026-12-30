// layout-paper-seq2seq.mjs — 双柱编码-解码布局（Transformer Encoder-Decoder / 双塔对比学习 / 双流网络 / 教师-学生双塔）
// 语料来源：FigGenie model-architectures.md（transformer：encoder column + decoder column side by side with K, V arrows
// for cross-attention；anatomy bottom-up 23%）与 mirrored-pair / dual-encoder 模板
// 几何契约：
//  1. columns.left / columns.right 按数据流阅读顺序书写：flow="up"（默认，自下而上堆叠）时数组第 0 个放最下；
//     flow="down"（自上而下）时数组第 0 个放最上。两列行中心对齐共享 rowY 栅格
//  2. 同列相邻数据流边：纯垂直直线（0 弯折）；同列跨层残差：走该列外侧垂直绕行道（左柱走左外、右柱走右外，左右对称）
//  3. 跨柱 K/V 或映射箭头：对同一源节点的扇出采用平面无交叉车道分配（按目标 y 升序配递减 laneX、出口端口 y 递增），
//     所有 IR 边 1:1 绘制不合并、不虚构（Faithfulness）
import { orthoSnap } from "./geometry.mjs";
import { TENSOR_DEPTH } from "./styles/specs.mjs";
import { portLeft, portRight, portBottom } from "./layout-spine-h.mjs";
// 注：仅用到左/右/底三个方向端口（同列顶入用 (cx, t.y) 精确端口）
import { placePaperLabels, finalizePaperLayout, hintAboveSegment, pickCleanPath } from "./paper-route-util.mjs";
import { richWidth } from "./math-tex.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function layoutDualColumn(ir) {
  const byId = new Map(ir.nodes.map((n) => [n.id, n]));
  let leftIds = [], rightIds = [];
  if (ir.columns && (ir.columns.left.length || ir.columns.right.length)) {
    leftIds = ir.columns.left.filter((id) => byId.has(id));
    rightIds = ir.columns.right.filter((id) => byId.has(id));
  } else if (ir.containers.length >= 2) {
    leftIds = ir.nodes.filter((n) => n.container === ir.containers[0].id).map((n) => n.id);
    rightIds = ir.nodes.filter((n) => n.container === ir.containers[1].id).map((n) => n.id);
  } else {
    const half = Math.ceil(ir.nodes.length / 2);
    leftIds = ir.nodes.slice(0, half).map((n) => n.id);
    rightIds = ir.nodes.slice(half).map((n) => n.id);
  }
  const used = new Set();
  leftIds = leftIds.filter((id) => { if (used.has(id)) return false; used.add(id); return true; });
  rightIds = rightIds.filter((id) => { if (used.has(id)) return false; used.add(id); return true; });
  for (const n of ir.nodes) {
    if (used.has(n.id)) continue;
    // 剩余节点：按 container 归属或边方向归入一列
    if (n.container && ir.containers[0] && n.container === ir.containers[0].id) leftIds.push(n.id);
    else if (n.container && ir.containers[1] && n.container === ir.containers[1].id) rightIds.push(n.id);
    else {
      const toLeft = ir.edges.some((e) => (e.from === n.id && leftIds.includes(e.to)) || (e.to === n.id && leftIds.includes(e.from)));
      if (toLeft) leftIds.push(n.id); else rightIds.push(n.id);
    }
    used.add(n.id);
  }

  const flow = ir.flow || "up"; // up：数组首元素在最底（自下而上数据流）；down：首元素在最顶
  const colRows = (ids) => (flow === "up" ? [...ids].reverse() : [...ids]); // 转为从上到下的屏幕顺序 id 列表

  const leftTopDown = colRows(leftIds);
  const rightTopDown = colRows(rightIds);
  const rowCount = Math.max(leftTopDown.length, rightTopDown.length, 1);

  const rowPitch = Math.max(92, Math.max(...ir.nodes.map((n) => n.h)) + Math.max(44, Math.round((ir.gapLayer || 76) * 0.82)));
  const rowCY = Array.from({ length: rowCount }, (_, r) => Math.round(180 + r * rowPitch));

  const leftW = Math.max(120, ...leftIds.map((id) => byId.get(id).w));
  const rightW = Math.max(120, ...rightIds.map((id) => byId.get(id).w));

  // 统计最大跨柱同源扇出数以决定中央走廊宽度（容纳平面扇出垂直车道束）
  const tmpLPos = new Map(), tmpRPos = new Map();
  leftTopDown.forEach((id, r) => tmpLPos.set(id, rowCY[r]));
  rightTopDown.forEach((id, r) => tmpRPos.set(id, rowCY[r]));
  const fanFromLeft = new Map();
  for (const e of ir.edges) {
    if (tmpLPos.has(e.from) && tmpRPos.has(e.to)) {
      fanFromLeft.set(e.from, (fanFromLeft.get(e.from) || 0) + 1);
    }
  }
  const maxFan = Math.max(1, ...fanFromLeft.values());
  const titleBoxW = (c) => {
    if (!c || (!c.label && !c.tag)) return 0;
    const t = String(c.tag ? c.tag + " " + c.label : c.label || "");
    return richWidth(t, 15, true) + 16;
  };
  const cwLeft = Math.max(leftW + 68, 2 * titleBoxW(ir.containers[0]) + 56);
  const cwRight = Math.max(rightW + 68, 2 * titleBoxW(ir.containers[1]) + 56);
  const colGapX = Math.max(250, maxFan * 34 + 110, Math.round((ir.gapLayer || 76) * 3), cwLeft / 2 + cwRight / 2 + 100 - leftW / 2 - rightW / 2);
  const leftCenterX = 100 + leftW / 2 + (cwLeft - leftW) / 2;
  const rightCenterX = leftCenterX + leftW / 2 + colGapX + rightW / 2;

  const outNodes = [], pos = new Map();
  leftTopDown.forEach((id, r) => {
    const n = byId.get(id);
    const laid = { ...n, x: Math.round(leftCenterX - n.w / 2), y: Math.round(rowCY[r] - n.h / 2) };
    outNodes.push(laid); pos.set(id, laid);
  });
  rightTopDown.forEach((id, r) => {
    const n = byId.get(id);
    const laid = { ...n, x: Math.round(rightCenterX - n.w / 2), y: Math.round(rowCY[r] - n.h / 2) };
    outNodes.push(laid); pos.set(id, laid);
  });

  // 容器：按用户声明包裹其成员
  const outContainers = [];
  for (const c of ir.containers) {
    const kids = outNodes.filter((n) => n.container === c.id);
    if (!kids.length) continue;
    const minX = Math.min(...kids.map((n) => n.x)), maxX = Math.max(...kids.map((n) => n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0)));
    const minY = Math.min(...kids.map((n) => n.y)), maxY = Math.max(...kids.map((n) => n.y + n.h));
    const rawTitle = String(c.tag ? c.tag + " " + c.label : c.label || "");
    const titleW = (rawTitle ? richWidth(rawTitle, 15, true) + 16 : 0);
    const cw = Math.max(maxX - minX + 68, 2 * titleW + 56);
    const cxBox = (minX + maxX) / 2;
    outContainers.push({ ...c, x: Math.round(cxBox - cw / 2), y: minY - 52, w: Math.round(cw), h: Math.round(maxY - minY + 52 + 34) });
  }

  // 无容器时的列标题（支持 uLabels / colLabels 或首容器默认名）
  const freeTexts = [];
  const labels = ir.uLabels || [];
  const hasLeftCont = outContainers.some((c) => leftIds.some((id) => byId.get(id).container === c.id));
  const hasRightCont = outContainers.some((c) => rightIds.some((id) => byId.get(id).container === c.id));
  if (!hasLeftCont && leftIds.length) {
    const topY = Math.min(...leftIds.map((id) => pos.get(id).y));
    freeTexts.push({ text: labels[0] || ir.containers[0]?.label || "Encoder", x: Math.round(leftCenterX), y: topY - 24, size: 16, bold: true, color: "#334155", align: "center" });
  }
  if (!hasRightCont && rightIds.length) {
    const topY = Math.min(...rightIds.map((id) => pos.get(id).y));
    freeTexts.push({ text: labels[1] || ir.containers[1]?.label || "Decoder", x: Math.round(rightCenterX), y: topY - 24, size: 16, bold: true, color: "#334155", align: "center" });
  }

  const isLeftNode = (id) => tmpLPos.has(id);
  const corridorL = Math.max(...leftIds.map((id) => pos.get(id).x + pos.get(id).w + (pos.get(id).kind === "tensor" ? 12 : 0))) + 20;
  const corridorR = Math.min(...rightIds.map((id) => pos.get(id).x)) - 20;

  // 预分配左→右跨柱边的车道：按源节点分组，为每个源分一个独立的水平子带（子带内用平面扇出规则，跨组互不共享车道）
  const crossLR = ir.edges.filter((e) => isLeftNode(e.from) && !isLeftNode(e.to));
  const crossRL = ir.edges.filter((e) => !isLeftNode(e.from) && isLeftNode(e.to));
  const crossOther = ir.edges.filter((e) => !crossLR.includes(e) && !crossRL.includes(e) && !(isLeftNode(e.from) === isLeftNode(e.to)));

  // 跨柱（左→右）按源分组：同源 ≥2 条边用垂直分配母线扇出（保留原边 id 与箭头支线），单条边走廊直连
  const srcGroups = new Map();
  for (const e of crossLR) {
    if (!srcGroups.has(e.from)) srcGroups.set(e.from, []);
    srcGroups.get(e.from).push(e);
  }
  const fanGroups = [...srcGroups.entries()].filter(([, g]) => g.length >= 2);
  const busBars = [], busXBySrc = new Map(), branchYByEdge = new Map();
  const leftBoxRight = outContainers[0] ? outContainers[0].x + outContainers[0].w : (corridorL - 20);
  const rightBoxLeft = outContainers[1] ? outContainers[1].x : (corridorR + 20);
  fanGroups.forEach(([srcId, group], gi) => {
    const corrL = leftBoxRight + 24, corrR = rightBoxLeft - 24;
    const span = Math.max(0, corrR - corrL - gi * 40);
    const busX = Math.round(corrL + Math.min(span, Math.max(0, Math.round(span * 0.45))));
    const minTargetLeft = Math.min(...group.map((e) => pos.get(e.to).x));
    const busXFinal = Math.min(busX, minTargetLeft - 32);
    busXBySrc.set(srcId, busXFinal);
    // 各目标支线 y：优先目标垂直中心；若同组两个目标指向同一节点或距离过近，保证间距 ≥32px
    const sorted = [...group].sort((a, b) => (pos.get(a.to).y + pos.get(a.to).h / 2) - (pos.get(b.to).y + pos.get(b.to).h / 2));
    const usedY = [];
    for (const e of sorted) {
      const t = pos.get(e.to);
      let ty = Math.round(t.y + t.h / 2);
      while (usedY.some((y) => Math.abs(y - ty) < 32) && ty < t.y + t.h - 14) ty += 32;
      usedY.push(ty);
      branchYByEdge.set(e.id, ty);
    }
    const groupYs = sorted.map((e) => branchYByEdge.get(e.id));
    const minY = Math.min(...groupYs), maxY = Math.max(...groupYs);
    busBars.push({ points: [[busXFinal, minY], [busXFinal, maxY]], kind: "bus" });
  });

  const outEdges = [];

  for (const e of ir.edges) {
    const s = pos.get(e.from), t = pos.get(e.to);
    if (!s || !t) continue;
    const sL = isLeftNode(e.from), tL = isLeftNode(e.to);
    let points = null;

    const effR = (n) => n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0);
    const outerL = (n) => {
      let x = n.x;
      for (const z of outContainers) if (n.x >= z.x - 1 && n.x + n.w <= z.x + z.w + 1) x = Math.min(x, z.x);
      return x - 28;
    };
    const outerR = (n) => {
      let x = effR(n);
      for (const z of outContainers) if (n.x >= z.x - 1 && n.x + n.w <= z.x + z.w + 1) x = Math.max(x, z.x + z.w);
      return x + 28;
    };
    if (sL && tL) {
      const scx = Math.round(s.x + s.w / 2), tcx = Math.round(t.x + t.w / 2);
      const verticalCand = (t.y + t.h <= s.y + 1) ? orthoSnap([[scx, s.y], [tcx, t.y + t.h]], 2) : (s.y >= t.y + t.h - 1 ? orthoSnap([[scx, s.y + s.h], [tcx, t.y]], 2) : null);
      const cands = [];
      if (verticalCand) cands.push(verticalCand);
      const lx0 = Math.min(outerL(s), outerL(t));
      for (const [so, to] of [[0, 0], [-11, 11], [11, -11], [-11, -11], [11, 11], [0, -13], [0, 13]]) {
        for (let k = 0; k < 5; k += 1) {
          const laneX = Math.round(lx0 - k * 32);
          const p0 = portLeft(s, s.y + s.h / 2 + so), p3 = portLeft(t, t.y + t.h / 2 + to);
          cands.push(orthoSnap([p0, [laneX, p0[1]], [laneX, p3[1]], p3], 2));
        }
      }
      points = pickCleanPath(cands, outNodes, e.from, e.to, outEdges, busBars);
    } else if (!sL && !tL) {
      const scx = Math.round(s.x + s.w / 2), tcx = Math.round(t.x + t.w / 2);
      const verticalCand = (t.y + t.h <= s.y + 1) ? orthoSnap([[scx, s.y], [tcx, t.y + t.h]], 2) : (s.y >= t.y + t.h - 1 ? orthoSnap([[scx, s.y + s.h], [tcx, t.y]], 2) : null);
      const cands = [];
      if (verticalCand) cands.push(verticalCand);
      const rx0 = Math.max(outerR(s), outerR(t));
      for (const [so, to] of [[0, 0], [-11, 11], [11, -11], [-11, -11], [11, 11], [0, -13], [0, 13]]) {
        for (let k = 0; k < 5; k += 1) {
          const laneX = Math.round(rx0 + k * 32);
          const p0 = portRight(s, s.y + s.h / 2 + so), p3 = portRight(t, t.y + t.h / 2 + to);
          cands.push(orthoSnap([p0, [laneX, p0[1]], [laneX, p3[1]], p3], 2));
        }
      }
      points = pickCleanPath(cands, outNodes, e.from, e.to, outEdges, busBars);
    } else if (sL && !tL) {
      if (branchYByEdge.has(e.id)) {
        // 母线扇出支线：从垂直母线水平带箭头进入目标左缘（保留原 e.id 与 label）
        const busX = busXBySrc.get(e.from);
        const ty = branchYByEdge.get(e.id);
        outEdges.push({ ...e, points: [[busX, ty], [t.x, ty]], fromBus: true, labelBox: null });
        continue;
      } else {
        // 单路跨柱直连（同水平或 1 弯/3 弯正交）
        const sRight = s.kind === "tensor" ? s.x + s.w + TENSOR_DEPTH.dx : s.x + s.w;
        const p0 = [sRight, Math.round(s.y + s.h / 2)];
        const p3 = portLeft(t, p0[1]);
        if (Math.abs(p3[1] - p0[1]) <= 2) points = [p0, [p3[0], p0[1]]];
        else {
          const laneX = Math.round((p0[0] + t.x) / 2);
          points = orthoSnap([p0, [laneX, p0[1]], [laneX, t.y + t.h / 2], portLeft(t, t.y + t.h / 2)], 2);
        }
      }
    } else {
      // 右→左反向跨柱：走底部统一反馈通道（避免与中央 K/V 走廊交叉）
      const maxBot = Math.max(...outNodes.map((n) => n.y + n.h), ...outContainers.map((c) => c.y + c.h));
      const laneY = Math.round(maxBot + 80 + (crossRL.indexOf(e)) * 40);
      const p0 = portBottom(s, s.x + s.w / 2), p3 = portBottom(t, t.x + t.w / 2);
      points = orthoSnap([p0, [p0[0], laneY], [p3[0], laneY], p3], 2);
    }
    outEdges.push({ ...e, points, labelBox: e.label ? hintAboveSegment(points, richWidth(e.label, 14)) : null });
  }
  void crossOther;

  // 母线馈线（源右缘 → 对应母线 x，无箭头公共母线）须避开所有节点与非本组支线（若源 y 不在垂直母线跨度内，画 L 形馈线沿母线外侧进入）
  for (const [srcId, busX] of busXBySrc.entries()) {
    const s = pos.get(srcId);
    const groupEdges = outEdges.filter((e) => e.from === srcId && e.fromBus);
    if (!groupEdges.length) continue;
    const ys = groupEdges.map((e) => e.points[0][1]);
    const minY = Math.min(...ys), maxY = Math.max(...ys);
    const targetFeedY = Math.round(clamp(s.y + s.h / 2, minY, maxY));
    const sRight = s.kind === "tensor" ? s.x + s.w + TENSOR_DEPTH.dx : s.x + s.w;
    // 若源不在母线竖段覆盖的 y 范围内，用折线馈线：先垂直走到母线覆盖高度再水平接入母线，保证母线顶点连通且不斜穿支线
    if (Math.abs(targetFeedY - (s.y + s.h / 2)) <= 2) {
      busBars.push({ points: [[sRight, targetFeedY], [busX, targetFeedY]], kind: "feed" });
    } else {
      const sy = Math.round(s.y + s.h / 2);
      const feedMidX = Math.round((sRight + busX) / 2);
      busBars.push({ points: [[sRight, sy], [feedMidX, sy], [feedMidX, targetFeedY], [busX, targetFeedY]], kind: "feed" });
    }
  }
  placePaperLabels(outEdges, outNodes, outContainers, busBars);
  return finalizePaperLayout(ir, { engine: "seq2seq-cols", nodes: outNodes, containers: outContainers, edges: outEdges, busBars, freeTexts });
}
