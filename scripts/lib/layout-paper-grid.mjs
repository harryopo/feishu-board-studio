// layout-paper-grid.mjs — 等宽卡片网格布局（scope-overview 分类总览 / contribution-mosaic 贡献马赛克 / matrix 变体矩阵 / replicated-grid）
// 语料来源：FigGenie ai-layouts.md（scope/mosaic 网格为主：cards-grid 中位 465×284、panels-grid 482×219；每格同一语法、等大卡片）
// 规则：同一网格内所有节点卡片放大对齐到统一槽位宽高（equal-size cards），按分组容器逐行排布，相邻边直连。
import { orthoSnap, snap4 } from "./geometry.mjs";
import { portRight, portLeft, portTop, portBottom } from "./layout-spine-h.mjs";
import { placePaperLabels, finalizePaperLayout, hintAboveSegment } from "./paper-route-util.mjs";
import { richWidth } from "./math-tex.mjs";

export function layoutPaperGrid(ir) {
  const groups = [];
  if (ir.containers.length) {
    const assigned = new Set();
    for (const c of ir.containers) {
      const kids = ir.nodes.filter((n) => n.container === c.id);
      kids.forEach((k) => assigned.add(k.id));
      if (kids.length) groups.push({ cont: c, nodes: kids });
    }
    const rest = ir.nodes.filter((n) => !assigned.has(n.id));
    if (rest.length) groups.push({ cont: null, nodes: rest });
  } else {
    groups.push({ cont: null, nodes: [...ir.nodes] });
  }

  const gridCols = ir.gridCols || Math.min(3, Math.max(1, Math.ceil(Math.sqrt(ir.nodes.length)) + 1));
  const cellW = snap4(Math.max(140, ...ir.nodes.map((n) => n.w)));
  const cellH = snap4(Math.max(56, ...ir.nodes.map((n) => n.h)));
  const colGap = Math.max(64, Math.round((ir.gapLayer || 76) * 0.95));
  const rowGap = Math.max(56, Math.round((ir.gapLayer || 76) * 0.85));
  const groupGap = 72;

  const outNodes = [], outContainers = [], gridPos = new Map();
  let cursorY = 120;

  groups.forEach((g) => {
    const rows = Math.ceil(g.nodes.length / gridCols);
    const blockW = gridCols * cellW + (gridCols - 1) * colGap;
    const startX = 64 + (g.cont ? 0 : 0);
    g.nodes.forEach((n, idx) => {
      const r = Math.floor(idx / gridCols), c = idx % gridCols;
      const slotX = startX + c * (cellW + colGap);
      const slotY = cursorY + (g.cont ? 52 : 16) + r * (cellH + rowGap);
      // 卡片统一等大居中于槽位（equal-size cards）
      const laid = { ...n, w: cellW, h: cellH, x: Math.round(slotX), y: Math.round(slotY), rowInGroup: r, colInGroup: c };
      outNodes.push(laid);
      gridPos.set(n.id, laid);
    });
    const blockH = rows * cellH + (rows - 1) * rowGap;
    if (g.cont) {
      outContainers.push({
        ...g.cont,
        x: startX - 32,
        y: cursorY,
        w: blockW + 64,
        h: 52 + blockH + 32,
        panel: true,
        square: true,
      });
    }
    cursorY += (g.cont ? 52 : 16) + blockH + 32 + groupGap;
  });

  const outEdges = [];
  for (const e of ir.edges) {
    const s = gridPos.get(e.from), t = gridPos.get(e.to);
    if (!s || !t) continue;
    let points = null;
    const sameRow = s.y === t.y && t.x >= s.x + s.w - 2;
    const sameCol = Math.abs(s.x - t.x) <= 2 && t.y >= s.y + s.h - 2;
    if (sameRow) points = [portRight(s, s.y + s.h / 2), portLeft(t, s.y + s.h / 2)];
    else if (sameCol) points = [portBottom(s, s.x + s.w / 2), portTop(t, s.x + s.w / 2)];
    else {
      const p0 = portRight(s, s.y + s.h / 2), p3 = portLeft(t, t.y + t.h / 2);
      const mx = Math.round((p0[0] + p3[0]) / 2);
      points = orthoSnap([p0, [mx, p0[1]], [mx, p3[1]], p3], 2);
    }
    outEdges.push({ ...e, points, labelBox: e.label ? hintAboveSegment(points, richWidth(e.label, 14)) : null });
  }

  placePaperLabels(outEdges, outNodes, outContainers, []);
  return finalizePaperLayout(ir, { engine: "paper-grid", nodes: outNodes, containers: outContainers, edges: outEdges, busBars: [], freeTexts: [] });
}
