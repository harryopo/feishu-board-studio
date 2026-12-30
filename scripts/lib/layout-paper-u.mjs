// layout-paper-u.mjs — U 型编码器-解码器布局（U-Net / 分割 / 扩散去噪骨干 / 自编码器对称漏斗）
// 语料来源：FigGenie model-architectures.md（diffusion U-Net / detection-seg encoder-decoder mirror-symmetric）与 U-Net 惯例
// 几何契约：
//  1. uLeft 从上到下排列左臂；uRight 从上到下与左臂同层水平镜像对齐（uRight[0] 对应最上层 uLeft[0]）
//  2. 同层跳跃连接 e_i → d_i 走纯水平直线（0 弯折、零交叉）；跨层跳跃走中央走廊独立垂直车道
//  3. 主链在左右臂列内纯垂直直连；底部瓶颈居中于两臂下方，左下 L 形汇入、右下 L 形引出（对称各 1 弯，竖段互不相交）
//  4. 未列入臂/瓶颈但与 uLeft[0] 相连的输入节点放左臂顶左侧；与 uRight[0] 相连的输出节点放右臂顶右侧（同高水平进出）
import { orthoSnap } from "./geometry.mjs";
import { portLeft, portRight, portBottom } from "./layout-spine-h.mjs";
import { TENSOR_DEPTH } from "./styles/specs.mjs";
import { placePaperLabels, finalizePaperLayout, hintAboveSegment } from "./paper-route-util.mjs";
import { richWidth } from "./math-tex.mjs";

export function layoutUNet(ir) {
  const byId = new Map(ir.nodes.map((n) => [n.id, n]));
  const used = new Set();
  let leftIds = (ir.uLeft || []).filter((id) => byId.has(id));
  let rightIds = (ir.uRight || []).filter((id) => byId.has(id));

  if (!leftIds.length && !rightIds.length) {
    if (ir.containers.length >= 2) {
      leftIds = ir.nodes.filter((n) => n.container === ir.containers[0].id).map((n) => n.id);
      rightIds = ir.nodes.filter((n) => n.container === ir.containers[1].id).map((n) => n.id);
    } else if (ir.spine && ir.spine.length >= 2) {
      const half = Math.ceil(ir.spine.length / 2);
      leftIds = ir.spine.slice(0, half).filter((id) => byId.has(id));
      rightIds = ir.spine.slice(half).reverse().filter((id) => byId.has(id));
      if (ir.spine.length % 2 === 1) {
        const mid = ir.spine[(ir.spine.length - 1) / 2];
        leftIds = leftIds.filter((x) => x !== mid);
        rightIds = rightIds.filter((x) => x !== mid);
      }
    }
  }
  leftIds = leftIds.filter((id) => { if (used.has(id)) return false; used.add(id); return true; });
  let bnId = ir.uBottleneck && byId.has(ir.uBottleneck) && !used.has(ir.uBottleneck) ? ir.uBottleneck : null;
  if (bnId) used.add(bnId);
  rightIds = rightIds.filter((id) => { if (used.has(id)) return false; used.add(id); return true; });

  // 未分配剩余节点分流：与左臂顶相连的输入类 → 左上方外挂列；与右臂顶相连的输出类 → 右上方外挂列；其余补入臂尾
  const leftInExtra = [], rightOutExtra = [];
  for (const n of ir.nodes) {
    if (used.has(n.id)) continue;
    const fromRightTop = rightIds.length && ir.edges.some((e) => e.from === rightIds[0] && e.to === n.id);
    const toLeftTop = leftIds.length && ir.edges.some((e) => e.from === n.id && e.to === leftIds[0]);
    if (fromRightTop && !toLeftTop) rightOutExtra.push(n.id);
    else if (toLeftTop && !fromRightTop) leftInExtra.push(n.id);
    else {
      const toL = ir.edges.some((e) => e.from === n.id && leftIds.includes(e.to)) || ir.edges.some((e) => e.to === n.id && leftIds.includes(e.from));
      if (toL && leftIds.length) leftIds.push(n.id); else if (rightIds.length) rightIds.push(n.id); else leftIds.push(n.id);
    }
    used.add(n.id);
  }
  // 若未显式指定瓶颈，但左臂最后一个节点有明显汇聚边（多入少出）不猜；保持由边驱动 L 形直连（见下）

  const rowCount = Math.max(leftIds.length, rightIds.length, 1);
  const gapY = Math.max(56, ir.gapLayer || 76);
  const rowCY = [];
  let cyCursor = 180;
  for (let r = 0; r < rowCount; r += 1) {
    const ln = leftIds[r] ? byId.get(leftIds[r]) : null;
    const rn = rightIds[r] ? byId.get(rightIds[r]) : null;
    const maxHRow = Math.max(ln ? ln.h : 0, rn ? rn.h : 0, 56);
    rowCY.push(Math.round(cyCursor + maxHRow / 2));
    cyCursor += maxHRow + gapY + 36;
  }

  const leftW = Math.max(120, ...leftIds.map((id) => byId.get(id).w));
  const rightW = Math.max(120, ...rightIds.map((id) => byId.get(id).w));
  const bnW = bnId ? byId.get(bnId).w : 0;
  const uGap = Math.max(340, bnW + 96, Math.round((ir.gapLayer || 76) * 4.4));
  const leftCenterX = 260 + leftW / 2; // 左侧预留外挂输入空间
  const rightCenterX = leftCenterX + leftW / 2 + uGap + rightW / 2;

  const outNodes = [], pos = new Map();
  leftIds.forEach((id, r) => {
    const n = byId.get(id);
    const laid = { ...n, x: Math.round(leftCenterX - n.w / 2), y: Math.round(rowCY[r] - n.h / 2) };
    outNodes.push(laid); pos.set(id, laid);
  });
  rightIds.forEach((id, r) => {
    const n = byId.get(id);
    const laid = { ...n, x: Math.round(rightCenterX - n.w / 2), y: Math.round(rowCY[r] - n.h / 2) };
    outNodes.push(laid); pos.set(id, laid);
  });
  // 左侧外挂输入（与 uLeft[0] 同水平线）
  leftInExtra.forEach((id, k) => {
    const n = byId.get(id);
    const x = Math.round(Math.min(...outNodes.filter((m) => leftIds.includes(m.id)).map((m) => m.x)) - 128 - n.w - k * (n.w + 56));
    const laid = { ...n, x, y: Math.round(rowCY[0] - n.h / 2) };
    outNodes.push(laid); pos.set(id, laid);
  });
  // 右侧外挂输出（与 uRight[0] 同水平线）
  rightOutExtra.forEach((id, k) => {
    const n = byId.get(id);
    const x = Math.round(Math.max(...outNodes.filter((m) => rightIds.includes(m.id)).map((m) => m.x + m.w)) + 128 + k * (n.w + 56));
    const laid = { ...n, x, y: Math.round(rowCY[0] - n.h / 2) };
    outNodes.push(laid); pos.set(id, laid);
  });

  // 底部瓶颈：若用户给了 uBottleneck 且未放置则放两臂下方中央；若未给 uBottleneck 不强行造节点
  if (bnId && !pos.has(bnId)) {
    const n = byId.get(bnId);
    const maxBottomArm = Math.max(...outNodes.filter((m) => leftIds.includes(m.id) || rightIds.includes(m.id)).map((m) => m.y + m.h));
    const laid = { ...n, x: Math.round((leftCenterX + rightCenterX) / 2 - n.w / 2), y: Math.round(maxBottomArm + 84) };
    outNodes.push(laid); pos.set(bnId, laid);
  }

  const outContainers = [];
  for (const c of ir.containers) {
    const kids = outNodes.filter((n) => n.container === c.id);
    if (!kids.length) continue;
    const minX = Math.min(...kids.map((n) => n.x)), maxX = Math.max(...kids.map((n) => n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0)));
    const minY = Math.min(...kids.map((n) => n.y)), maxY = Math.max(...kids.map((n) => n.y + n.h));
    outContainers.push({ ...c, x: minX - 34, y: minY - 52, w: maxX - minX + 68, h: maxY - minY + 52 + 34 });
  }

  const freeTexts = [];
  const labels = ir.uLabels || [];
  const leftHasCont = outContainers.some((c) => leftIds.some((id) => byId.get(id).container === c.id));
  const rightHasCont = outContainers.some((c) => rightIds.some((id) => byId.get(id).container === c.id));
  if (!leftHasCont && leftIds.length) {
    const topL = Math.min(...leftIds.map((id) => pos.get(id).y));
    freeTexts.push({ text: labels[0] || "Encoder", x: Math.round(leftCenterX), y: Math.round(topL - 24), size: 16, bold: true, color: "#334155", align: "center" });
  }
  if (!rightHasCont && rightIds.length) {
    const topR = Math.min(...rightIds.map((id) => pos.get(id).y));
    freeTexts.push({ text: labels[1] || "Decoder", x: Math.round(rightCenterX), y: Math.round(topR - 24), size: 16, bold: true, color: "#334155", align: "center" });
  }

  const leftIndex = new Map(leftIds.map((id, i) => [id, i]));
  const rightIndex = new Map(rightIds.map((id, i) => [id, i]));
  const corridorLeft = leftIds.length ? Math.max(...leftIds.map((id) => pos.get(id).x + pos.get(id).w + (pos.get(id).kind === "tensor" ? TENSOR_DEPTH.dx : 0))) : 0;
  const corridorRight = rightIds.length ? Math.min(...rightIds.map((id) => pos.get(id).x)) : corridorLeft + 400;

  // 跨层 skip 的走廊车道预分配（同层 skip 不占地）
  const crossLayerEdges = ir.edges.filter((e) => {
    const li = leftIndex.get(e.from), ri = rightIndex.get(e.to);
    const rj = leftIndex.get(e.to), lj = rightIndex.get(e.from);
    return (li !== undefined && ri !== undefined && li !== ri) || (rj !== undefined && lj !== undefined && rj !== lj);
  });
  const crossLaneX = new Map();
  crossLayerEdges.forEach((e, k) => {
    crossLaneX.set(e.id, Math.round(corridorLeft + 40 + ((k + 1) * (corridorRight - corridorLeft - 80)) / Math.max(1, crossLayerEdges.length + 1)));
  });

  const outEdges = [];
  const leftFallbackK = { k: 0 }, rightFallbackK = { k: 0 };
  for (const e of ir.edges) {
    const s = pos.get(e.from), t = pos.get(e.to);
    if (!s || !t) continue;
    let points = null;

    if (leftIndex.has(e.from) && rightIndex.has(e.to)) {
      const li = leftIndex.get(e.from), ri = rightIndex.get(e.to);
      if (li === ri) {
        points = [portRight(s, rowCY[li]), portLeft(t, rowCY[li])]; // 同层 skip 纯水平
      } else {
        const laneX = crossLaneX.get(e.id) || Math.round((corridorLeft + corridorRight) / 2);
        const p0 = portRight(s, s.y + s.h / 2), p3 = portLeft(t, t.y + t.h / 2);
        points = orthoSnap([p0, [laneX, p0[1]], [laneX, p3[1]], p3], 2);
      }
    } else if (rightIndex.has(e.from) && leftIndex.has(e.to)) {
      // 反向跨臂（解码回连编码，罕见）：走最下方通道
      const laneY = Math.round(Math.max(...outNodes.map((n) => n.y + n.h)) + 80 + crossLayerEdges.length * 0);
      const p0 = portBottom(s, s.x + s.w / 2), p3 = portBottom(t, t.x + t.w / 2);
      points = orthoSnap([p0, [p0[0], laneY], [p3[0], laneY], p3], 2);
    } else if (leftIndex.has(e.from) && leftIndex.has(e.to)) {
      // 左臂内部（主链自上而下：底出顶入；向上回流走左外侧）
      if (t.y >= s.y + s.h - 1) {
        points = orthoSnap([[Math.round(s.x + s.w / 2), s.y + s.h], [Math.round(t.x + t.w / 2), t.y]], 2);
      } else {
        const laneX = Math.round(Math.min(s.x, t.x) - 40 - (leftFallbackK.k++) * 28);
        const p0 = portLeft(s, s.y + s.h / 2), p3 = portLeft(t, t.y + t.h / 2);
        points = orthoSnap([p0, [laneX, p0[1]], [laneX, p3[1]], p3], 2);
      }
    } else if (rightIndex.has(e.from) && rightIndex.has(e.to)) {
      // 右臂内部（数据向上流：源在下目标在上 → 顶出底入；若用户箭头向下也支持顶出/底入自适应）
      if (t.y + t.h <= s.y + 1) {
        points = orthoSnap([[Math.round(s.x + s.w / 2), s.y], [Math.round(t.x + t.w / 2), t.y + t.h]], 2);
      } else if (t.y >= s.y + s.h - 1) {
        points = orthoSnap([[Math.round(s.x + s.w / 2), s.y + s.h], [Math.round(t.x + t.w / 2), t.y]], 2);
      } else {
        const laneX = Math.round(Math.max(s.x + s.w, t.x + t.w) + 40 + (rightFallbackK.k++) * 28);
        const p0 = portRight(s, s.y + s.h / 2), p3 = portRight(t, t.y + t.h / 2);
        points = orthoSnap([p0, [laneX, p0[1]], [laneX, p3[1]], p3], 2);
      }
      // 若跨层垂直连线穿过中间臂节点，改走外侧
      if (points.length === 2 && outNodes.some((n) => n.id !== e.from && n.id !== e.to && points[0][0] > n.x && points[0][0] < n.x + n.w &&
        Math.min(points[0][1], points[1][1]) < n.y + n.h - 4 && Math.max(points[0][1], points[1][1]) > n.y + 4)) {
        const laneX = Math.round(s.x + s.w + 40 + (rightFallbackK.k++) * 28);
        const p0 = portRight(s, s.y + s.h / 2), p3 = portRight(t, t.y + t.h / 2);
        points = orthoSnap([p0, [laneX, p0[1]], [laneX, p3[1]], p3], 2);
      }
    } else if (bnId && leftIds.length && e.from === leftIds[leftIds.length - 1] && e.to === bnId) {
      // 左臂末层 → 瓶颈：底中垂直到瓶颈中心高度再水平进瓶颈左缘（对称 L 形）
      const p0 = [Math.round(s.x + s.w / 2), s.y + s.h];
      const endY = Math.round(t.y + t.h / 2);
      points = orthoSnap([p0, [p0[0], endY], portLeft(t, endY)], 2);
    } else if (bnId && rightIds.length && e.from === bnId && e.to === rightIds[rightIds.length - 1]) {
      // 瓶颈 → 右臂末层：瓶颈右缘水平到右臂中心 x，再垂直向上进底边（对称 L 形）
      const endY = Math.round(s.y + s.h / 2);
      const p0 = portRight(s, endY);
      const targetX = Math.round(t.x + t.w / 2);
      points = orthoSnap([p0, [targetX, endY], [targetX, t.y + t.h]], 2);
    } else {
      // 通用（外挂输入/输出等）：面向目标的一侧出、另一侧入，同高纯水平直连
      const sCx = s.x + s.w / 2, tCx = t.x + t.w / 2;
      if (tCx >= sCx) {
        const p0 = portRight(s, s.y + s.h / 2), p3 = portLeft(t, t.y + t.h / 2);
        if (Math.abs(p0[1] - p3[1]) <= 4) points = [p0, [p3[0], p0[1]]];
        else { const mx = Math.round((p0[0] + p3[0]) / 2); points = orthoSnap([p0, [mx, p0[1]], [mx, p3[1]], p3], 2); }
      } else {
        const p0 = portLeft(s, s.y + s.h / 2), p3 = portRight(t, t.y + t.h / 2);
        if (Math.abs(p0[1] - p3[1]) <= 4) points = [p0, [p3[0], p0[1]]];
        else { const mx = Math.round((p0[0] + p3[0]) / 2); points = orthoSnap([p0, [mx, p0[1]], [mx, p3[1]], p3], 2); }
      }
    }
    outEdges.push({ ...e, points, labelBox: e.label ? hintAboveSegment(points, richWidth(e.label, 14)) : null });
  }

  placePaperLabels(outEdges, outNodes, outContainers, []);
  return finalizePaperLayout(ir, { engine: "unet-sym", nodes: outNodes, containers: outContainers, edges: outEdges, busBars: [], freeTexts, spineMeta: { symmetric: true, maxDeviation: 0 } });
}
