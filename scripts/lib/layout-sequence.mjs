// layout-sequence.mjs — 时序图确定性布局器（不依赖图布局引擎，坐标严格符合 UML 时序与飞书画板已验证坑规）
import { estWidth, snap4 } from "./geometry.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";

export function layoutSequence(ir) {
  const parts = ir.nodes.map((n, i) => ({ ...n, kind: "card", pIndex: i }));
  const count = parts.length;
  if (!count) throw new Error("时序图至少需要 1 个参与者节点");

  // 计算最大消息标签宽度，确定统一生命线间距 D（保证跨生命线时中间总有可容纳标签的空白段）
  let maxLabelW = 120;
  for (const e of ir.edges) {
    if (e.from === e.to) continue;
    maxLabelW = Math.max(maxLabelW, estWidth(e.label || "", 14));
  }
  const D = snap4(Math.max(280, maxLabelW + 140));
  const firstCx = 240;
  const cx = parts.map((_, i) => firstCx + i * D);

  const headerTop = 148, headerH = 68, headerBottom = headerTop + headerH;
  parts.forEach((p, i) => {
    p.cx = cx[i];
    p.x = cx[i] - Math.round(p.w / 2);
    p.y = headerTop;
    p.h = headerH;
  });

  const msgIndex = (ref) => {
    if (typeof ref === "number") return Math.max(0, Math.min(ir.edges.length - 1, ref));
    const idx = ir.edges.findIndex((e) => e.id === ref);
    return idx >= 0 ? idx : 0;
  };

  // 初始化消息基础 y
  const M = ir.edges.length;
  const ys = new Array(M).fill(0).map((_, i) => headerBottom + 92 + i * 88);
  const loopList = ir.loops.map((l) => ({ ...l, s: msgIndex(l.from), e: msgIndex(l.to) }));

  // 约束松弛求解（自消息步长、loop 首尾留白、loop 标签块与首条消息标签错开 ≥20px）
  const msgStepAfter = (i) => {
    const e = ir.edges[i];
    return e && e.from === e.to ? 120 : 88;
  };
  for (let iter = 0; iter < 40; iter += 1) {
    let changed = false;
    for (let i = 0; i < M - 1; i += 1) {
      const minNext = ys[i] + msgStepAfter(i);
      if (ys[i + 1] < minNext) { ys[i + 1] = minNext; changed = true; }
    }
    for (const l of loopList) {
      // loop 内部消息之间仍保持 ≥80px 间距；loop 顶框 = y[s] - 86 → 标签块底 y[s]-54，文字顶 y[s]-26（差 28px）
      let minStart = headerBottom + 140;
      if (l.s > 0) {
        const prev = ir.edges[l.s - 1];
        const prevBottom = ys[l.s - 1] + (prev && prev.from === prev.to ? 34 : 0);
        // 上一消息线底 + 标签空隙，loop 顶框（y-86）至少距上一条消息线 ≥36px → y >= prevBottom + 36 + 86
        minStart = Math.max(minStart, prevBottom + 36 + 86);
      }
      if (ys[l.s] < minStart) { ys[l.s] = minStart; changed = true; }
      // loop 底框 = msgEndY + 48（自消息底在 y+34），loop 外下一条消息离底框 ≥52px
      const eMsg = ir.edges[l.e];
      const endBaseY = ys[l.e] + (eMsg && eMsg.from === eMsg.to ? 34 : 0) + 48;
      if (l.e + 1 < M) {
        // 若 l.e+1 同时是另一 loop 起点，其标签块顶（nextY - 86）需 ≥ endBaseY + 20
        const nextIsLoopStart = loopList.some((o) => o.s === l.e + 1);
        const need = endBaseY + (nextIsLoopStart ? 20 + 86 : 52);
        if (ys[l.e + 1] < need) { ys[l.e + 1] = need; changed = true; }
      }
      // 嵌套 loop 外框也要包住内层 loop 的 frameTop：外 loop 的 frameTop = y[s]-86，内层 loop 的 frameTop = y[inner.s]-86，外 loop 标签块在下？
      // 为避免嵌套标签块叠字，约定嵌套 loop 内层 frameTop 比外层晚 ≥44px
      for (const inner of loopList) {
        if (inner === l) continue;
        if (inner.s >= l.s && inner.e <= l.e) {
          const innerTop = ys[inner.s] - 86;
          const outerBottomTab = ys[l.s] - 86 + 32;
          if (inner !== l && inner.s === l.s && innerTop < outerBottomTab + 24) {
            ys[inner.s] = outerBottomTab + 24 + 86; changed = true;
          }
        }
      }
    }
    if (!changed) break;
  }

  // 组装激活条区间（先给消息求 y 后再生成区间并合并）
  // 计算激活区间：默认对每条非自消息给接收方一段激活（长消息用 explicit activations 覆盖）
  const rawIntervals = parts.map(() => []);
  ir.edges.forEach((e, i) => {
    if (e.from === e.to) return;
    const ti = parts.findIndex((p) => p.id === e.to);
    if (ti < 0) return;
    let endY = ys[i] + 28;
    // 若接收方随后发出调用，延伸激活到发出点（窗口 ≤ 260px）
    for (let j = i + 1; j < Math.min(M, i + 4); j += 1) {
      if (ir.edges[j].from === e.to) {
        if (ys[j] - ys[i] <= 260) endY = ys[j];
        break;
      }
    }
    rawIntervals[ti].push([ys[i], endY]);
  });

  const activations = [];
  parts.forEach((p, i) => {
    const list = rawIntervals[i].sort((a, b) => a[0] - b[0]);
    const merged = [];
    for (const [s, e] of list) {
      if (!merged.length || s > merged[merged.length - 1][1] + 2) merged.push([s, e]);
      else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
    }
    for (const [s, e] of merged) activations.push({ participant: p.id, cx: cx[i], y1: s, y2: e });
  });

  const hasAct = (pid, y) => activations.some((a) => a.participant === pid && y >= a.y1 - 2 && y <= a.y2 + 2);

  // 组装消息几何
  const outEdges = [];
  ir.edges.forEach((e, i) => {
    const fi = parts.findIndex((p) => p.id === e.from);
    const ti = parts.findIndex((p) => p.id === e.to);
    const x1 = cx[fi], x2 = cx[ti], y = ys[i];
    let points, labelBox, selfLoop = false;
    if (fi === ti) {
      selfLoop = true;
      const sx = x1 + (hasAct(parts[fi].id, y) ? 4 : 0);
      points = [[sx, y], [sx + 48, y], [sx + 48, y + 34], [sx + 4, y + 34]];
      const w = estWidth(e.label || "", 14) + 12;
      labelBox = e.label ? { x: sx + 60, y: y - 6, w, h: 20 } : null;
    } else {
      const dir = x2 > x1 ? 1 : -1;
      const sx = x1 + (hasAct(parts[fi].id, y) ? dir * 4 : 0);
      const tipX = x2 - (hasAct(parts[ti].id, y) ? dir * 4 : 0);
      points = [[sx, y], [tipX, y]];
      if (e.label) {
        const w = estWidth(e.label, 14) + 12, h = 20;
        const lo = Math.min(sx, tipX) + 6, hi = Math.max(sx, tipX) - 6;
        // 可用区间：扣掉中间非本消息两端的生命线位置
        const innerLifelines = cx.filter((lx, k) => k !== fi && k !== ti && lx > Math.min(sx, tipX) && lx < Math.max(sx, tipX));
        // 在 [lo, hi] 中寻找不压生命线的最长空白段，选离理想中心最近者
        const blocks = [lo - 1, ...innerLifelines.flatMap((lx) => [lx - 5, lx + 5]), hi + 1].sort((a, b) => a - b);
        const segs = [];
        for (let k = 0; k < blocks.length - 1; k += 2) segs.push([blocks[k] + 2, blocks[k + 1] - 2]);
        const ideal = (sx + tipX) / 2;
        let best = null, bestDist = Infinity;
        for (const [a, b] of segs) {
          if (b - a < w * 0.9) continue;
          const c = (a + b) / 2;
          const d = Math.abs(c - ideal);
          if (d < bestDist) { bestDist = d; best = [a, b]; }
        }
        const tx = best ? (Math.max(best[0], Math.min(best[1] - w, (best[0] + best[1] - w) / 2))) : (ideal - w / 2);
        labelBox = { x: Math.round(tx), y: y - 34, w: Math.round(w), h: 20 };
      }
    }
    outEdges.push({ ...e, points, labelBox, selfLoop });
  });

  // loop 帧
  const loopsOut = loopList.map((l, idx) => {
    const yTop = ys[l.s] - 86;
    const eMsg = ir.edges[l.e];
    const lastBase = ys[l.e] + (eMsg && eMsg.from === eMsg.to ? 34 : 0);
    const yBot = lastBase + 48;
    const xs = [];
    // 收集与 loop 范围消息相关的参与者生命线，让帧完整包住这些消息
    for (let i = l.s; i <= l.e; i += 1) {
      const e = ir.edges[i];
      const fi = parts.findIndex((p) => p.id === e.from), ti = parts.findIndex((p) => p.id === e.to);
      xs.push(cx[fi], cx[ti]);
    }
    const minX = Math.min(...xs), maxX = Math.max(...xs);
    let fx1 = minX - 76, fx2 = maxX + 76;
    if (fx2 - fx1 < 260) { const mid = (fx1 + fx2) / 2; fx1 = mid - 130; fx2 = mid + 130; }
    fx1 = Math.max(48, fx1);
    const label = l.label || `loop ${idx + 1}`;
    const tabW = Math.min(380, Math.ceil(estWidth(label, 14)) + 32);
    return { label, x1: Math.round(fx1), y1: Math.round(yTop), x2: Math.round(fx2), y2: Math.round(yBot), tabW };
  });

  let lifeBottom = ys.length ? ys[ys.length - 1] + 80 : headerBottom + 120;
  for (const l of loopsOut) lifeBottom = Math.max(lifeBottom, l.y2 + 40);
  const rightLife = cx[cx.length - 1] || firstCx;
  const maxFrameX = loopsOut.length ? Math.max(...loopsOut.map((l) => l.x2)) : 0;
  const width = Math.ceil((Math.max(rightLife + 140, maxFrameX + 60)) / 4) * 4;
  const height = Math.ceil((lifeBottom + 48) / 4) * 4;

  // 时序图的 nodes 输出供渲染器画头部卡；生命线/激活条/loop 由专用字段给出
  const nodes = parts.map(({ cx: _cx, ...p }) => p);
  const metrics = computeMetrics(nodes, [], []);
  return {
    engine: "sequence-deterministic",
    nodes,
    containers: [],
    edges: outEdges,
    sequence: {
      lifeBottom: Math.round(lifeBottom),
      lifelines: cx.map((x, i) => ({ participant: parts[i].id, x: Math.round(x) })),
      activations,
      loops: loopsOut,
    },
    metrics,
    score: scoreMetrics(metrics),
    meta: { spacing: D },
    width,
    height,
  };
}
