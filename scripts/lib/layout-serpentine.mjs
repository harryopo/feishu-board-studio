// layout-serpentine.mjs — 蛇形折行主干布局（Serpentine / S-shaped Pipeline Wrapping）
// 面向 Word 页内插图、报告单栏等「既不能太宽扁、也不能太窄高」的受限版心场景：
//  1. 主链按 cols 列自动折成多行：第 0 行左->右、第 1 行右->左、第 2 行左->右……（S 形阅读流）
//  2. 折返的两个相邻主链站严格处于同一列（同 x 中心），行间折返边为纯垂直短线；奇数尾行靠右对齐，保证左/右折返走廊笔直
//  3. 非主干侧挂节点（分支处置、异常出口等）放在所属行下方的行间隙专属区，自动避开该行唯一的蛇形折返垂直走廊
//  4. 长距离回流/反馈边走画布外侧大回环通道（左/右外缘 + 底部水平车道），不穿越内部行间隙，零穿框零交叉
//  5. 连线正交避障复用 pickCleanPath 硬筛，标签复用 placePaperLabels（与 spine-bus 同源门禁契约）
import { orthoSnap } from "./geometry.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { richWidth } from "./math-tex.mjs";
import { placePaperLabels, pathIsClean, cleanRoute } from "./paper-route-util.mjs";
import { chooseDirectOrtho } from "./direct-ortho-router.mjs";
import { TENSOR_DEPTH } from "./styles/specs.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const snap4 = (v) => Math.round(v / 4) * 4;

function portLeft(n, fromY) {
  return [n.x, Math.round(clamp(fromY, n.y + 12, n.y + n.h - 12))];
}
function portRight(n, fromY) {
  const right = n.kind === "tensor" ? n.x + n.w + TENSOR_DEPTH.dx : n.x + n.w;
  return [right, Math.round(clamp(fromY, n.y + 12, n.y + n.h - 12))];
}
function portTop(n, fromX) {
  const y = n.kind === "tensor" ? n.y - TENSOR_DEPTH.dy : n.y;
  const lo = (n.kind === "tensor" ? n.x + TENSOR_DEPTH.dx : n.x) + 12;
  const hi = (n.kind === "tensor" ? n.x + n.w + TENSOR_DEPTH.dx : n.x + n.w) - 12;
  return [Math.round(clamp(fromX, lo, hi)), y];
}
function portBottom(n, fromX) {
  return [Math.round(clamp(fromX, n.x + 12, n.x + n.w - 12)), n.y + n.h];
}

export function layoutSpineSerpentine(ir, { wrapCols = null } = {}) {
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
      if (inSpine.has(key)) continue;
      inSpine.add(key);
      const n = nodeById.get(key);
      stations.push({ key, isGroup: false, container: null, nodes: [n] });
    }
  }
  const sideNodes = ir.nodes.filter((n) => !inSpine.has(n.id));
  const stationOfNode = new Map();
  stations.forEach((s, idx) => s.nodes.forEach((n) => stationOfNode.set(n.id, idx)));

  const N = stations.length;
  if (!N) {
    return { kind: ir.kind, palette: ir.palette, style: ir.style, engine: "serpentine-wrap", nodes: [], containers: [], edges: [], busBars: [], freeTexts: [], metrics: computeMetrics([], [], []), score: 0, width: 400, height: 300 };
  }

  const defaultCols = clamp(Math.round(Math.sqrt(N * 1.9)), 2, Math.min(6, N));
  const cols = clamp(Math.round(Number(wrapCols || ir.wrapCols || defaultCols)), 1, Math.min(8, N));
  const numRows = Math.ceil(N / cols);

  // 站几何尺寸：站内成员横向并列（避免单站竖向叠罗汉拉高行高）
  const IN_ST_GAP = 28;
  const stWList = stations.map((st) => st.nodes.reduce((s, n) => s + n.w, 0) + (st.nodes.length - 1) * IN_ST_GAP);
  const stHList = stations.map((st) => Math.max(...st.nodes.map((n) => n.h)));

  const rowOfSi = (si) => Math.floor(si / cols);
  const colOfSi = (si) => {
    const r = rowOfSi(si), k = si - r * cols;
    return r % 2 === 0 ? k : (cols - 1 - k);
  };

  // 列宽 = 落在该列的所有站的最大宽度；相邻列走廊宽度考虑跨列边标签
  const colW = Array.from({ length: cols }, (_, c) => {
    let w = 120;
    for (let si = 0; si < N; si += 1) if (colOfSi(si) === c) w = Math.max(w, stWList[si]);
    return snap4(w);
  });
  const baseColGap = Math.round(clamp((ir.gapLayer || 76) * 1.15, 76, 124));
  const colGapAfter = Array.from({ length: Math.max(0, cols - 1) }, (_, c) => {
    let g = baseColGap;
    for (const e of ir.edges) {
      if (!e.label) continue;
      const si = stationOfNode.get(e.from), ti = stationOfNode.get(e.to);
      if (si === undefined || ti === undefined) continue;
      if (Math.abs(rowOfSi(si) - rowOfSi(ti)) !== 0) continue;
      const c1 = colOfSi(si), c2 = colOfSi(ti);
      if (Math.abs(c1 - c2) === 1 && Math.min(c1, c2) === c) {
        g = Math.max(g, richWidth(e.label, 14) + 68);
      }
    }
    return snap4(g);
  });

  const colX = [72];
  for (let c = 1; c < cols; c += 1) colX[c] = colX[c - 1] + colW[c - 1] + colGapAfter[c - 1];
  const colCenter = colX.map((x, c) => x + Math.round(colW[c] / 2));
  const rowRight = colX[cols - 1] + colW[cols - 1];
  const leftOuterX = 26, rightOuterX = rowRight + 40;

  // 侧挂节点按关联主链站分到对应行的下方行间隙，并避开该行唯一的蛇形折返垂直走廊
  const sideByRow = Array.from({ length: numRows }, () => []);
  for (const sn of sideNodes) {
    const rel = ir.edges.find((e) => (e.from === sn.id && stationOfNode.has(e.to)) || (e.to === sn.id && stationOfNode.has(e.from)));
    const targetNode = rel ? nodeById.get(rel.from === sn.id ? rel.to : rel.from) : null;
    const siRel = targetNode ? stationOfNode.get(targetNode.id) : (N - 1);
    const r = clamp(rowOfSi(siRel === undefined ? N - 1 : siRel), 0, numRows - 1);
    sideByRow[r].push({ node: sn, desiredCx: 0, siRel: siRel === undefined ? 0 : siRel });
  }

  // 预先分配每个侧挂节点的期望中心 x（优先靠近其关联主链站）
  for (let r = 0; r < numRows; r += 1) {
    const list = sideByRow[r];
    const centerRange = [];
    for (let si = 0; si < N; si += 1) if (rowOfSi(si) === r) centerRange.push(colCenter[colOfSi(si)]);
    for (const item of list) {
      // 优先找直接相连的关联站 x，而不是粗略取均值
      const rel = ir.edges.find((e) => (e.from === item.node.id && stationOfNode.has(e.to)) || (e.to === item.node.id && stationOfNode.has(e.from)));
      const tId = rel ? (rel.from === item.node.id ? rel.to : rel.from) : null;
      const tSi = tId != null ? stationOfNode.get(tId) : undefined;
      item.desiredCx = tSi !== undefined ? colCenter[colOfSi(tSi)] : Math.round(centerRange.length ? centerRange[Math.floor(centerRange.length / 2)] : rowRight / 2);
    }
  }

  // 计算每行下方的行间隙高度（含侧挂排高度，并预留上下通道净空）
  const rowMaxH = Array.from({ length: numRows }, (_, r) => {
    let h = 56;
    for (let si = 0; si < N; si += 1) if (rowOfSi(si) === r) h = Math.max(h, stHList[si]);
    return snap4(h);
  });
  const overflowSide = []; // 行间隙实在放不下的侧挂节点，统一放进画布底部专属分支带（不与任何折返线交叉）
  const sideRowLayout = Array.from({ length: numRows }, () => []); // 存已排好的侧挂像素位置

  for (let r = 0; r < numRows; r += 1) {
    const list = sideByRow[r];
    if (!list.length) { continue; }
    // 该行下方（仅当不是最后一行时）存在一条蛇形折返垂直主链走廊：偶数行折返在右列 cols-1，奇数行折返在左列 0
    const turnCol = r % 2 === 0 ? (cols - 1) : 0;
    const turnX = (r === numRows - 1) ? null : colCenter[turnCol];
    const forbiddenHalfW = 112;

    const placedRows = [];
    let curRow = [];
    const findSlotX = (itemsInRow, item) => {
      const sn = item.node;
      const cands = [];
      for (let x = 72; x <= rowRight - sn.w - 72; x += 8) cands.push(x);
      cands.sort((a, b) => Math.abs(a + sn.w / 2 - item.desiredCx) - Math.abs(b + sn.w / 2 - item.desiredCx));
      for (const x of cands) {
        if (turnX !== null && x < turnX + forbiddenHalfW && x + sn.w > turnX - forbiddenHalfW) continue;
        let ok = true;
        for (const other of itemsInRow) {
          const ow = other.node.w;
          if (x < other.x + ow + 32 && x + sn.w + 32 > other.x) { ok = false; break; }
        }
        if (ok) return x;
      }
      return null;
    };
    for (const item of list) {
      const fx = findSlotX(curRow, item);
      if (fx !== null) { curRow.push({ ...item, x: fx }); continue; }
      if (curRow.length) { placedRows.push(curRow); curRow = []; }
      // 新排再试一次；仍放不下（单行横向太窄）则进底部专属带，绝不硬塞重叠
      const fx2 = placedRows.length < 2 ? findSlotX(curRow, item) : null;
      if (fx2 !== null) curRow.push({ ...item, x: fx2 });
      else overflowSide.push(item);
    }
    if (curRow.length) placedRows.push(curRow);
    sideRowLayout[r] = placedRows;
  }

  // 生成主链节点精确坐标（顶部预留图例与顶部外环回路走线净空）
  const outNodes = [], outContainers = [], nodePos = new Map();
  const hasLegend = Array.isArray(ir.legend) && ir.legend.length > 0;
  let cursorY = hasLegend ? 236 : (ir.title ? 196 : 108);
  const firstRowTop = cursorY;
  for (let r = 0; r < numRows; r += 1) {
    const hRow = rowMaxH[r];
    const rowCY = Math.round(cursorY + hRow / 2);
    let rowBottom = cursorY + hRow;
    for (let si = 0; si < N; si += 1) {
      if (rowOfSi(si) !== r) continue;
      const st = stations[si], stW = stWList[si], stH = stHList[si];
      const c = colOfSi(si);
      const startX = Math.round(colX[c] + (colW[c] - stW) / 2);
      const startY = Math.round(rowCY - stH / 2);
      let x = startX;
      st.nodes.forEach((n) => {
        const laid = { ...n, x: Math.round(x), y: Math.round(startY + (stH - n.h) / 2), w: n.w, h: n.h };
        outNodes.push(laid);
        nodePos.set(n.id, laid);
        x += n.w + IN_ST_GAP;
      });
      st._laidX = startX; st._laidY = startY; st._laidW = stW; st._laidH = stH;
      if (st.isGroup && st.container) {
        outContainers.push({
          ...st.container,
          x: Math.round(startX - 32), y: Math.round(startY - 44),
          w: Math.round(stW + 64), h: Math.round(stH + 76),
          _group: true,
        });
        rowBottom = Math.max(rowBottom, startY + stH + 32);
      }
    }

    // 放置该行下方的侧挂节点
    const sideMaxH = Math.max(56, ...sideByRow[r].map((it) => it.node.h));
    const rowsPlaced = sideRowLayout[r];
    rowsPlaced.forEach((rowItems, rIdx) => {
      for (const item of rowItems) {
        const sn = item.node;
        const laid = { ...sn, x: snap4(item.x), y: snap4(rowBottom + 40 + rIdx * (sideMaxH + 22) + (sideMaxH - sn.h) / 2), w: sn.w, h: sn.h };
        outNodes.push(laid);
        nodePos.set(sn.id, laid);
      }
    });

    cursorY = (rowBottom + 40) + (rowsPlaced.length ? rowsPlaced.length * (sideMaxH + 22) : 0) + (rowsPlaced.length ? 36 : 56);
  }

  // 溢出的侧挂节点统一排布在最末行下方的「分支输出带」横向均布（左右留足外侧走廊通道）
  if (overflowSide.length) {
    let ox = Math.max(72, Math.round(colX[1] !== undefined ? colX[1] - 20 : 72));
    const oy = snap4(cursorY + 28);
    for (const item of overflowSide) {
      const sn = item.node;
      const laid = { ...sn, x: snap4(ox), y: oy, w: sn.w, h: sn.h };
      outNodes.push(laid);
      nodePos.set(sn.id, laid);
      ox += sn.w + 48;
    }
  }

  const effRight = (n) => n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0);

  // 分类边
  const mainAdjacent = [], sideEdges = [], feedbackEdges = [], crossJumpEdges = [];
  for (const e of ir.edges) {
    const si = stationOfNode.get(e.from), ti = stationOfNode.get(e.to);
    if (si === undefined || ti === undefined) { sideEdges.push(e); continue; }
    if (ti === si + 1) mainAdjacent.push(e);
    else if (ti <= si) feedbackEdges.push(e);
    else crossJumpEdges.push(e);
  }

  const outEdges = [];
  // pathIsClean 仅查共线重叠/贴线，此处补充严格正交线段相交检测，杜绝十字交叉漏检
  const crossesExisting = (pts) => {
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      for (const e of outEdges) {
        const q = e.points || [];
        for (let j = 0; j < q.length - 1; j += 1) {
          const [cx, cy] = q[j], [dx, dy] = q[j + 1];
          // 仅检测一横一竖的严格内部交叉（共端点或共线已由 pathIsClean 处理）
          const aHoriz = Math.abs(ay - by) < 1, cHoriz = Math.abs(cy - dy) < 1;
          if (aHoriz === cHoriz) continue;
          const hY = aHoriz ? ay : cy, hX0 = aHoriz ? Math.min(ax, bx) : Math.min(cx, dx), hX1 = aHoriz ? Math.max(ax, bx) : Math.max(cx, dx);
          const vX = aHoriz ? cx : ax, vY0 = aHoriz ? Math.min(cy, dy) : Math.min(ay, by), vY1 = aHoriz ? Math.max(cy, dy) : Math.max(ay, by);
          if (vX > hX0 + 1 && vX < hX1 - 1 && hY > vY0 + 1 && hY < vY1 - 1) return true;
        }
      }
    }
    return false;
  };
  // 统一定向寻路：1) 显式直连/外环候选过 pathIsClean 且无交叉即用；2) A* 网格避障寻路（不交叉不穿框）；3) 精细网格二次 A*
  const routeSafe = (e, preferredCands = []) => {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const pts = chooseDirectOrtho(s, t, outNodes, outEdges, [], {
      preferred: preferredCands,
      label: Boolean(e.label),
      labelWidth: e.label ? richWidth(e.label, 14) : 0,
      allowMerge: false,
    });
    if (pts) return pts;
    // 极端兜底：画布最外侧不碰节点外框通道，交由四重门禁最终把关（不谎报已通过）
    const minNX = Math.min(...outNodes.map((n) => n.x)) - 72, maxNX = Math.max(...outNodes.map((n) => n.x + n.w)) + 72;
    const minNY = Math.min(...outNodes.map((n) => n.y)) - 72, maxNY = Math.max(...outNodes.map((n) => n.y + n.h)) + 72;
    const pB = portBottom(s, s.x + s.w / 2), tT = portTop(t, t.x + t.w / 2);
    return cleanRoute([pB, [pB[0], maxNY], [minNX, maxNY], [minNX, minNY], [tT[0], minNY], tT]);
  };

  // 1) 主链相邻边：优先同行水平直连 / 同列垂直直连，确保蛇形流笔直顺滑
  for (const e of mainAdjacent) {
    const s = nodePos.get(e.from), t = nodePos.get(e.to);
    const scx = Math.round(s.x + s.w / 2), tcx = Math.round(t.x + t.w / 2);
    const scy = Math.round(s.y + s.h / 2), tcy = Math.round(t.y + t.h / 2);
    const directCands = [];
    if (Math.abs(scy - tcy) <= 4) {
      if (t.x > s.x + s.w) directCands.push(orthoSnap([[effRight(s), scy], [t.x, scy]], 2));
      else if (s.x > t.x + t.w) directCands.push(orthoSnap([[s.x, scy], [effRight(t), scy]], 2));
    }
    if (Math.abs(scx - tcx) <= 4) {
      if (t.y >= s.y + s.h) directCands.push(orthoSnap([[scx, s.y + s.h], [tcx, t.y]], 2));
      else directCands.push(orthoSnap([[scx, s.y], [tcx, t.y + t.h]], 2));
    }
    outEdges.push({ ...e, points: routeSafe(e, directCands), labelBox: null });
  }

  // 2) 侧挂边与兄弟扇出边：统一由 chooseDirectOrtho 生成完整 L/Z/C 模板并按最少弯择优
  for (const e of sideEdges) {
    outEdges.push({ ...e, points: routeSafe(e), labelBox: null });
  }

  // 3) 跨站跳跃（向前跨行）与向后回流：优先走外侧大回环候选，否则 A* 找无交叉干净路径
  const maxAllBottom = Math.max(...outNodes.map((n) => n.y + n.h));
  const outerCands = (s, t, k, isFeedback) => {
    const cands = [];
    const pBotS = portBottom(s, s.x + s.w / 2), pTopS = portTop(s, s.x + s.w / 2);
    const pTopT = portTop(t, t.x + t.w / 2), pBotT = portBottom(t, t.x + t.w / 2);
    const baseLane = maxAllBottom + 64 + k * 36;
    const topLoopY = Math.max((hasLegend ? 132 : (ir.title ? 112 : 56)), firstRowTop - 60) - k * 10;
    for (const ox of [leftOuterX - k * 10, rightOuterX + k * 10]) {
      cands.push(orthoSnap([pBotS, [pBotS[0], baseLane], [ox, baseLane], [ox, topLoopY], [pTopT[0], topLoopY], pTopT], 2));
      // 左外环配左端口，右外环配右端口（严格同侧配对，绝不横穿自身）
      const isLeft = ox < s.x;
      const a = isLeft ? portLeft(s, s.y + s.h / 2) : portRight(s, s.y + s.h / 2);
      const b = isLeft ? portLeft(t, t.y + t.h / 2) : portRight(t, t.y + t.h / 2);
      cands.push(orthoSnap([a, [ox, a[1]], [ox, b[1]], b], 2));
    }
    cands.push(orthoSnap([pBotS, [pBotS[0], baseLane], [pBotT[0], baseLane], pBotT], 2));
    if (!isFeedback) cands.push(orthoSnap([pTopS, [pTopS[0], topLoopY], [pTopT[0], topLoopY], pTopT], 2));
    return cands;
  };

  crossJumpEdges.forEach((e, k) => {
    outEdges.push({ ...e, points: routeSafe(e, outerCands(nodePos.get(e.from), nodePos.get(e.to), k, false)), labelBox: null });
  });
  feedbackEdges.forEach((e, k) => {
    outEdges.push({ ...e, points: routeSafe(e, outerCands(nodePos.get(e.from), nodePos.get(e.to), k, true)), labelBox: null });
  });

  // 标签统一放置（与 layout-spine-h 相同的 placePaperLabels 管线）
  const effNodes = outNodes.map((n) => n.kind === "tensor"
    ? { ...n, y: n.y - TENSOR_DEPTH.dy, h: n.h + TENSOR_DEPTH.dy + (n.stackLabel ? 14 : 0), w: n.w + TENSOR_DEPTH.dx }
    : { ...n, h: n.h + (n.stackLabel ? 14 : 0) });
  const labelEdges = outEdges.filter((e) => e.label && !e.isBranch);
  for (const e of labelEdges) e._labelW = richWidth(e.label, 14);
  const placedMap = placePaperLabels(labelEdges, effNodes, outContainers, []);

  for (const e of outEdges) {
    e.labelBox = (e.label && !e.isBranch) ? (placedMap.get(e.id) || null) : null;
  }

  const metrics = computeMetrics(outNodes, outEdges.filter((e) => !e.isBranch), outContainers);
  const allRight = [
    ...outNodes.map((n) => effRight(n)),
    ...outContainers.map((c) => c.x + c.w),
    ...outEdges.flatMap((e) => e.points.map((p) => p[0])),
    ...outEdges.filter((e) => e.labelBox).map((e) => e.labelBox.x + e.labelBox.w),
  ];
  const allBottom = [
    ...outNodes.map((n) => n.y + n.h + (n.stackLabel ? 14 : 0)),
    ...outContainers.map((c) => c.y + c.h),
    ...outEdges.flatMap((e) => e.points.map((p) => p[1])),
    ...outEdges.filter((e) => e.labelBox).map((e) => e.labelBox.y + e.labelBox.h),
  ];
  const width = Math.ceil((Math.max(...allRight) + 56) / 4) * 4;
  const height = Math.ceil((Math.max(...allBottom) + 56) / 4) * 4;

  return {
    kind: ir.kind, palette: ir.palette, style: ir.style,
    engine: "serpentine-wrap",
    nodes: outNodes, containers: outContainers, edges: outEdges, busBars: [], freeTexts: [],
    spineMeta: { serpentine: true, horizontal: true, wrapCols: cols, rows: numRows, stations: stations.map((s) => s.key) },
    metrics, score: scoreMetrics(metrics),
    width, height,
  };
}
