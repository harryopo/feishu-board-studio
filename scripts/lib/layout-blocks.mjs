// layout-blocks.mjs — 版式范式：嵌套区块自动布局（bipanel 左右对比 / teaser 横版阶段管线 / stacked 纵向信息图）
// 支持 containers[].parent / children / dir(row|stack) / width / height / pad / gap / header /
// fill / stroke / dashed / number / aside / radius；节点显式 width/height 或按内容预算。
// 设计目标：把参考图的「嵌套分组 + 非对称双栏 / 横版分阶段 / 纵向编号叠层」变成可复用的版式引擎，
// 而不是只会 TALA 均匀网格（颜色风格之外真正的版式差异）。
import { estWidth } from "./geometry.mjs";
import { chooseDirectOrtho } from "./direct-ortho-router.mjs";

const isPill = (n) => n.kind === "start" || n.kind === "end" || n.kind === "pill";

function buildTree(ir) {
  const cById = new Map(ir.containers.map((c) => [c.id, c]));
  const nById = new Map(ir.nodes.map((n) => [n.id, n]));
  const childContainers = new Map();
  const childNodes = new Map();
  for (const c of ir.containers) {
    if (c.parent && cById.has(c.parent)) {
      if (!childContainers.has(c.parent)) childContainers.set(c.parent, []);
      childContainers.get(c.parent).push(c);
    }
  }
  for (const n of ir.nodes) {
    if (n.container && cById.has(n.container)) {
      if (!childNodes.has(n.container)) childNodes.set(n.container, []);
      childNodes.get(n.container).push(n);
    }
  }
  const itemsOf = (c) => {
    if (Array.isArray(c.children) && c.children.length) {
      return c.children.map((id) => {
        if (cById.has(id)) return { type: "c", obj: cById.get(id) };
        if (nById.has(id)) return { type: "n", obj: nById.get(id) };
        return null;
      }).filter(Boolean);
    }
    return [
      ...(childContainers.get(c.id) || []).map((x) => ({ type: "c", obj: x })),
      ...(childNodes.get(c.id) || []).map((x) => ({ type: "n", obj: x })),
    ];
  };
  const roots = ir.containers.filter((c) => !c.parent || !cById.has(c.parent));
  return { cById, nById, itemsOf, roots };
}

function containerStyleDefaults(c, depth) {
  const isTop = depth === 0;
  return {
    pad: c.pad != null ? c.pad : (isTop ? 26 : 22),
    gap: c.gap != null ? c.gap : 20,
    header: c.header != null ? c.header : (c.label || c.aside ? 44 : 14),
    dirDefault: null,
  };
}

function measureContainer(c, ctx, depth) {
  const st = containerStyleDefaults(c, depth);
  const items = ctx.itemsOf(c);
  const dir = c.dir || "stack";
  let maxW = 0, sumH = 0, sumW = 0, maxH = 0;
  const measured = [];
  for (const it of items) {
    let w, h;
    if (it.type === "c") {
      const m = measureContainer(it.obj, ctx, depth + 1);
      w = m.w; h = m.h;
    } else {
      w = it.obj.w; h = it.obj.h;
    }
    measured.push({ it, w, h });
    maxW = Math.max(maxW, w); sumH += h; sumW += w; maxH = Math.max(maxH, h);
  }
  const gap = st.gap;
  const contentW = dir === "row" ? (sumW + gap * Math.max(0, items.length - 1)) : maxW;
  const contentH = dir === "row" ? maxH : (sumH + gap * Math.max(0, items.length - 1));
  const titleText = `${c.number ? c.number + " " : ""}${c.label || ""}`.trim();
  const titleW = titleText ? (estWidth(titleText, 15) + (c.number ? 8 : 30) + 24) : 0;
  const asideW = c.aside ? (estWidth(String(c.aside), 14) + 34) : 0;
  const headerNeed = c.header != null ? c.header : (c.label || c.aside ? 54 : 14);
  const naturalW = Math.max(180, contentW + 2 * st.pad, titleW + asideW + (c.number || c.label ? 12 : 0));
  const naturalH = headerNeed + contentH + st.pad;
  const w = Math.max(naturalW, c.width != null ? c.width : 0);
  const h = Math.max(naturalH, c.height != null ? c.height : 0);
  return { w, h, measured, dir, st, header: headerNeed };
}

export function layoutBlocks(ir, mode) {
  const ctx = { mode, ...buildTree(ir) };
  const nodePos = new Map();
  const placedContainers = [];
  const measuredCache = new Map();

  const placeContainer = (c, x, y, w, h, depth) => {
    const st = containerStyleDefaults(c, depth);
    const items = ctx.itemsOf(c);
    const dir = c.dir || "stack";
    const header = c.header != null ? c.header : (c.label || c.aside ? 54 : 14);
    placedContainers.push({
      ...c, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h),
      depth, _dir: dir, badge: false,
    });
    const innerX = x + st.pad, innerY = y + header, innerW = w - 2 * st.pad, innerH = h - header - st.pad;
    const items2 = items.map((it) => {
      if (it.type === "c") {
        const m = measureContainer(it.obj, ctx, depth + 1);
        return { ...it, w: m.w, h: m.h };
      }
      return { ...it, w: it.obj.w, h: it.obj.h };
    });
    if (!items2.length) return;
    if (dir === "row") {
      const gap = st.gap;
      const totalW = items2.reduce((s, a) => s + a.w, 0) + gap * (items2.length - 1);
      const topAlign = depth === 0 && (mode === "teaser" || mode === "bipanel");
      const maxH = Math.max(...items2.map((a) => a.h));
      let cursor = innerX + Math.max(0, Math.round((innerW - totalW) / 2));
      if (depth === 0) cursor = x; // 顶层根容器从 x 起始，画布稍后统一平移
      for (const it of items2) {
        const iy = topAlign ? y : innerY + Math.round((innerH - it.h) / 2);
        if (it.type === "c") {
          placeContainer(it.obj, cursor, iy, it.w, it.h, depth + 1);
        } else {
          const n = it.obj;
          nodePos.set(n.id, { x: Math.round(cursor), y: Math.round(iy), w: it.w, h: it.h });
        }
        cursor += it.w + gap;
      }
    } else {
      const gap = st.gap;
      const stretch = c.stretch !== false;
      const heights = items2.map((it) => it.h);
      const totalH = heights.reduce((s, a) => s + a, 0) + gap * (items2.length - 1);
      let cursor = innerY;
      for (const it of items2) {
        const cw = stretch ? innerW : it.w;
        const cx = innerX + Math.round((innerW - cw) / 2);
        if (it.type === "c") {
          placeContainer(it.obj, cx, cursor, cw, it.h, depth + 1);
        } else {
          const n = it.obj;
          nodePos.set(n.id, { x: Math.round(cx), y: Math.round(cursor), w: Math.round(cw), h: it.h });
        }
        cursor += it.h + gap;
      }
      void totalH;
    }
  };

  // 顶层：按模式排根容器
  const measuredRoots = ctx.roots.map((c) => ({ c, m: measureContainer(c, ctx, 0) }));
  if (mode === "stacked") {
    const gap = 26;
    const maxW = Math.max(...measuredRoots.map((r) => r.m.w));
    let y = 0;
    for (const r of measuredRoots) {
      const w = Math.max(maxW, r.c.width || 0);
      placeContainer(r.c, 0, y, w, r.m.h, 0);
      y += r.m.h + gap;
    }
  } else {
    const gap = mode === "bipanel" ? 32 : 30;
    const totalW = measuredRoots.reduce((s, r) => s + r.m.w, 0) + gap * (measuredRoots.length - 1);
    const maxH = Math.max(...measuredRoots.map((r) => r.m.h));
    // 若显式给了总宽（ir.canvasWidth），把多余宽度按权重分给根容器（左右对比双栏常用）
    const extra = ir.canvasWidth && ir.canvasWidth > totalW ? ir.canvasWidth - totalW : 0;
    const weights = measuredRoots.map((r) => (r.c.weight != null ? Number(r.c.weight) : 1));
    const wsum = weights.reduce((s, a) => s + a, 0) || 1;
    let x = 0;
    for (let i = 0; i < measuredRoots.length; i += 1) {
      const r = measuredRoots[i];
      const w = r.m.w + Math.round(extra * (weights[i] / wsum));
      const h = mode === "bipanel" ? maxH : (r.c.height || r.m.h);
      placeContainer(r.c, x, 0, w, Math.max(h, r.m.h), 0);
      x += w + gap;
    }
    void totalW; void maxH;
  }

  // 输出节点：保留 IR 顺序
  const layoutNodes = ir.nodes.map((n) => {
    const p = nodePos.get(n.id);
    if (!p) throw new Error(`layoutBlocks: 节点 ${n.id} 未归属任何容器`);
    return { ...n, x: p.x, y: p.y, w: p.w, h: p.h };
  });
  const nodeById = new Map(layoutNodes.map((n) => [n.id, n]));

  // 边路由：优先同轴直线，其次正交避障（复用 direct-ortho-router）
  const edges = [];
  const existing = [];
  const segHitsOther = (x1, y1, x2, y2, aId, bId) => {
    const rx0 = Math.min(x1, x2), rx1 = Math.max(x1, x2), ry0 = Math.min(y1, y2), ry1 = Math.max(y1, y2);
    return layoutNodes.some((n) => n.id !== aId && n.id !== bId && rx0 < n.x + n.w && rx1 > n.x && ry0 < n.y + n.h && ry1 > n.y);
  };
  for (const e of ir.edges) {
    const s = nodeById.get(e.from), t = nodeById.get(e.to);
    if (!s || !t) continue;
    const labelW = e.label ? estWidth(e.label, 14) + 16 : 0;
    const scx = Math.round(s.x + s.w / 2), tcx = Math.round(t.x + t.w / 2);
    const scy = Math.round(s.y + s.h / 2), tcy = Math.round(t.y + t.h / 2);
    let pts = null;
    if (Math.abs(scx - tcx) <= 2) {
      const down = t.y >= s.y + s.h;
      if (down && !segHitsOther(scx, s.y + s.h, tcx, t.y, s.id, t.id)) pts = [[scx, s.y + s.h], [tcx, t.y]];
      else if (!down && t.y + t.h <= s.y && !segHitsOther(scx, s.y, tcx, t.y + t.h, s.id, t.id)) pts = [[scx, s.y], [tcx, t.y + t.h]];
    } else if (Math.abs(scy - tcy) <= 2) {
      const rightward = t.x >= s.x + s.w;
      if (rightward && !segHitsOther(s.x + s.w, scy, t.x, tcy, s.id, t.id)) pts = [[s.x + s.w, scy], [t.x, tcy]];
      else if (!rightward && t.x + t.w <= s.x && !segHitsOther(s.x, scy, t.x + t.w, tcy, s.id, t.id)) pts = [[s.x, scy], [t.x + t.w, tcy]];
    }
    if (!pts) {
      pts = chooseDirectOrtho(s, t, layoutNodes, existing, [], {
        label: e.label || "", labelWidth: labelW, zones: placedContainers,
      });
    }
    if (!pts) {
      const sx = s.x + s.w / 2, sy = s.y + s.h;
      const tx = t.x + t.w / 2, ty = t.y;
      const midY = Math.round((sy + ty) / 2);
      pts = [[Math.round(sx), Math.round(sy)], [Math.round(sx), midY], [Math.round(tx), midY], [Math.round(tx), Math.round(ty)]];
    }
    const edge = { id: e.id, from: e.from, to: e.to, label: e.label || "", style: e.style || "main", points: pts, labelBox: null };
    edges.push(edge);
    existing.push(edge);
  }

  return {
    engine: `blocks-${mode}`,
    nodes: layoutNodes,
    containers: placedContainers,
    edges,
    busBars: [],
    freeTexts: [],
  };
}
