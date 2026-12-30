// grid-plan.mjs — 层带理想网格规划（只算坐标供 TALA 锁定；不做走线，走线全交 TALA）
// 容器内边距实测：TALA 固定 padding = 60px（顶/底/左/右），故单行高 88 时容器高恒为 88+120 = 208。
const PAD = 60;
const NODE_H_DEFAULT = 88;
const ROW_GAP = 64;     // 容器内多行时的行间距（TALA 会自动用正交线连同行/邻行）
const CONT_GAP = 96;    // 层带容器之间的走廊高度（52~64px 足够正交走线与标签）
const COL_GAP = 48;     // 同层节点水平间距
const MAX_PER_ROW = 5;  // 单层一行最多 5 个节点，超出自动分行防超宽

export function computeGridPositions(ir) {
  const nodeMap = new Map(ir.nodes.map((n) => [n.id, n]));
  const bandIndexOf = new Map();
  const bands = ir.containers.map((c, bi) => {
    const ns = ir.nodes.filter((n) => n.container === c.id);
    ns.forEach((n) => bandIndexOf.set(n.id, bi));
    return { c, nodes: [...ns] };
  });
  const freeNodes = ir.nodes.filter((n) => !n.container);
  if (freeNodes.length) {
    // 无归属容器节点并入与其连线最多的层带
    for (const n of freeNodes) {
      const cnt = new Map();
      for (const e of ir.edges) {
        const oid = e.from === n.id ? e.to : e.to === n.id ? e.from : null;
        if (!oid) continue;
        const bi = bandIndexOf.get(oid);
        if (bi != null) cnt.set(bi, (cnt.get(bi) || 0) + 1);
      }
      let best = 0, bc = -1;
      for (const [bi, v] of cnt) if (v > bc) { bc = v; best = bi; }
      if (bands[best]) { bands[best].nodes.push(n); n.container = bands[best].c.id; }
    }
  }

  // 同层内按跨层连线重心排序，减少连线交叉（只排序不改变层归属）
  for (let pass = 0; pass < 3; pass += 1) {
    for (const b of bands) {
      const score = new Map();
      b.nodes.forEach((n, idx) => {
        const vals = [];
        for (const e of ir.edges) {
          const oid = e.from === n.id ? e.to : e.to === n.id ? e.from : null;
          if (!oid || e.style === "aux") continue;
          const bi = bandIndexOf.get(oid);
          if (bi == null || bi === bandIndexOf.get(n.id)) continue;
          const oPos = bands[bi].nodes.findIndex((x) => x.id === oid);
          if (oPos >= 0) vals.push(oPos);
        }
        score.set(n.id, vals.length ? vals.reduce((s, x) => s + x, 0) / vals.length : idx);
      });
      b.nodes.sort((a, b2) => (score.get(a.id) - score.get(b2.id)) || (ir.nodes.indexOf(a) - ir.nodes.indexOf(b2)));
    }
  }

  // 分行：每行最多 MAX_PER_ROW 个节点；每行宽度按节点实际宽度累加
  const bandPlans = bands.map((b) => {
    const rows = [];
    for (let i = 0; i < b.nodes.length; i += MAX_PER_ROW) rows.push(b.nodes.slice(i, i + MAX_PER_ROW));
    const rowWidths = rows.map((r) => r.reduce((s, n) => s + n.w, 0) + Math.max(0, r.length - 1) * COL_GAP);
    const maxRowW = Math.max(1, ...rowWidths);
    const contW = maxRowW + PAD * 2;
    // 节点相对容器的 left/top（TALA 里 left 相对容器内容起点 = 容器 pos + 60）
    const positions = new Map();
    rows.forEach((r, ri) => {
      const rw = rowWidths[ri];
      const rowLeftOffset = Math.round((maxRowW - rw) / 2); // 每行内部水平居中
      let x = rowLeftOffset;
      const rowTop = ri * (Math.max(...r.map((n) => n.h)) + ROW_GAP);
      for (const n of r) {
        positions.set(n.id, { left: x, top: rowTop });
        x += n.w + COL_GAP;
      }
    });
    const lastRowBottom = rows.length ? (rows.length - 1) * (Math.max(...rows[rows.length - 1].map((n) => n.h)) + ROW_GAP) + Math.max(...rows[rows.length - 1].map((n) => n.h)) : NODE_H_DEFAULT;
    const contH = lastRowBottom + PAD * 2;
    return { c: b.c, nodes: b.nodes, positions, contW: Math.ceil(contW / 4) * 4, contH: Math.ceil(contH / 4) * 4 };
  });

  // 容器在 root 画布的 top/left（水平居中对齐 maxBandW 中轴）
  const maxBandW = Math.max(1, ...bandPlans.map((p) => p.contW));
  let cursorY = 0;
  const contPlans = bandPlans.map((p) => {
    const left = Math.round((maxBandW - p.contW) / 2);
    const top = cursorY;
    cursorY += p.contH + CONT_GAP;
    return { c: p.c, top, left, w: p.contW, h: p.contH, positions: p.positions };
  });

  return { contPlans, maxBandW };
}
