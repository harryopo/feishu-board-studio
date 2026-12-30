#!/usr/bin/env node
// layout-diagram.mjs — IR → 坐标布局（ELK 寻优 / TALA / 时序确定性）
// 用法：node layout-diagram.mjs input.ir.json [--engine auto|elk|tala] [--out layout.json] [--no-search]
import fs from "node:fs";
import path from "node:path";
import { normalizeIR } from "./lib/ir.mjs";
import { layoutWithElk } from "./lib/layout-elk.mjs";
import { layoutWithTala, findD2Bin } from "./lib/layout-tala.mjs";
import { layoutSequence } from "./lib/layout-sequence.mjs";
import { layoutSpine } from "./lib/layout-spine.mjs";
import { layoutUNet } from "./lib/layout-paper-u.mjs";
import { layoutDualColumn } from "./lib/layout-paper-seq2seq.mjs";
import { layoutContrast } from "./lib/layout-paper-contrast.mjs";
import { layoutPaperGrid } from "./lib/layout-paper-grid.mjs";
import { richWidth } from "./lib/math-tex.mjs";
import { TENSOR_DEPTH } from "./lib/styles/specs.mjs";
import { computeMetrics, scoreMetrics } from "./lib/score-layout.mjs";
import { snap4 } from "./lib/geometry.mjs";
import { refineEdgeEndpoints } from "./lib/port-fix.mjs";
import { placeLabelsForEdges } from "./lib/label-place.mjs";

export async function layoutIR(rawIR, { engine = "auto", search = true } = {}) {
  const ir = normalizeIR(rawIR);
  const candidates = [];
  const errors = [];

  if (ir.layoutMode === "unet" || engine === "unet") {
    candidates.push(layoutUNet(ir));
  } else if (ir.layoutMode === "dual-column" || ir.layoutMode === "seq2seq" || engine === "dual-column") {
    candidates.push(layoutDualColumn(ir));
  } else if (ir.layoutMode === "contrast" || ir.layoutMode === "lanes" || engine === "contrast") {
    candidates.push(layoutContrast(ir));
  } else if (ir.layoutMode === "grid" || engine === "grid") {
    candidates.push(layoutPaperGrid(ir));
  } else if (ir.layoutMode === "spine" || engine === "spine") {
    const sp = layoutSpine(ir);
    sp._skipEdgeCheck = true;
    candidates.push(sp);
  } else if (ir.kind === "sequence") {
    candidates.push(layoutSequence(ir));
  } else if ((ir.kind === "architecture" && ir.containers.length >= 1 && engine === "auto") || engine === "tala-grid") {
    // 层带架构：网格锁定 TALA 优先（保证自上而下分层、同层水平展开），ELK 寻优作备选/无 D2 回退
    if (findD2Bin()) {
      try {
        const gt = layoutWithTala(ir, { pinGrid: true });
        if (gt.metrics.crossNodeHits === 0 && gt.metrics.nodeOverlaps === 0) gt._preferred = true;
        candidates.push(gt);
      } catch (e) { errors.push({ engine: "tala-grid", error: String(e.message || e) }); }
    }
    try { candidates.push(await layoutWithElk(ir, { search })); } catch (e) { errors.push({ engine: "elk", error: String(e.message || e) }); }
  } else {
    if (engine === "auto" || engine === "elk") {
      try { candidates.push(await layoutWithElk(ir, { search })); }
      catch (e) { errors.push({ engine: "elk", error: String(e.message || e) }); }
    }
    if (engine === "auto" || engine === "tala") {
      if (findD2Bin()) {
        try { candidates.push(layoutWithTala(ir)); }
        catch (e) { errors.push({ engine: "tala", error: String(e.message || e) }); }
      } else if (engine === "tala") {
        errors.push({ engine: "tala", error: "未安装 d2 可执行文件" });
      }
    }
  }
  // 硬完整性过滤：漏边（或节点缺失）的候选直接淘汰，杜绝“少画线骗高分”
  const complete = [];
  for (const c of candidates) {
    const edgeIds = new Set(c.edges.map((e) => e.id));
    const missing = ir.edges.filter((e) => !edgeIds.has(e.id)).map((e) => `${e.id}(${e.from}->${e.to})`);
    const nodeIds = new Set(c.nodes.map((n) => n.id));
    const missingNodes = ir.nodes.filter((n) => !nodeIds.has(n.id)).map((n) => n.id);
    if ((!c._skipEdgeCheck && missing.length) || missingNodes.length) {
      errors.push({ engine: c.engine, error: `布局结果不完整：漏边 ${missing.join(",")} 漏节点 ${missingNodes.join(",")}` });
    } else complete.push(c);
  }
  candidates.length = 0;
  candidates.push(...complete);
  if (!candidates.length) {
    throw new Error(`所有布局引擎失败：${JSON.stringify(errors)}`);
  }
  // 统一在评分前先做各自内部的平移不影响相对几何，此处先重算 metrics 再挑分低者
  for (const c of candidates) {
    c.metrics = computeMetrics(c.nodes, c.edges, c.containers);
    c.score = scoreMetrics(c.metrics);
  }
  candidates.sort((a, b) => ((b._preferred ? 1 : 0) - (a._preferred ? 1 : 0)) || (a.score - b.score));
  const best = candidates[0];
  const summary = candidates.map((c) => ({ engine: c.engine, score: Math.round(c.score), ...c.metrics }));

  // 归一平移：保证画布四边 ≥56px 且顶部标题区充足
  const hasTitle = Boolean(ir.title);
  const targetTop = (ir.legend && ir.legend.length) ? (hasTitle ? 204 : 180) : (ir.kind === "sequence" ? (hasTitle ? 148 : 64) : (hasTitle ? 152 : 56));
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const allXMin = (v) => { if (v < minX) minX = v; };
  const allYMin = (v) => { if (v < minY) minY = v; };
  const allXMax = (v) => { if (v > maxX) maxX = v; };
  const allYMax = (v) => { if (v > maxY) maxY = v; };

  for (const n of best.nodes) {
    allXMin(n.x);
    allYMin(n.kind === "tensor" ? n.y - TENSOR_DEPTH.dy : n.y);
    allXMax(n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0));
    allYMax(n.y + n.h + (n.stackLabel ? 14 : 0));
  }
  for (const ft of (best.freeTexts || [])) {
    const w = richWidth(ft.text || "", ft.size || 16, ft.bold !== false);
    const left = ft.align === "center" ? ft.x - w / 2 : (ft.align === "right" ? ft.x - w : ft.x);
    allXMin(left - 4); allXMax(left + w + 4);
    allYMin(ft.y - (ft.size || 16) - 4); allYMax(ft.y + 6);
  }
  for (const c of best.containers) { allXMin(c.x); allYMin(c.y); allXMax(c.x + c.w); allYMax(c.y + c.h); }
  for (const e of best.edges) {
    for (const [x, y] of e.points) { allXMin(x); allYMin(y); allXMax(x); allYMax(y); }
    if (e.labelBox) { allXMin(e.labelBox.x); allYMin(e.labelBox.y); allXMax(e.labelBox.x + e.labelBox.w); allYMax(e.labelBox.y + e.labelBox.h); }
  }
  if (best.sequence) {
    for (const l of best.sequence.loops) { allXMin(l.x1); allYMin(l.y1); allXMax(l.x2); allYMax(l.y2); }
  }
  const targetLeft = ir.kind === "sequence" ? 120 : 56;
  // paper 带图例：按原始 minAllY（节点/容器/线点/标签最小 y）精确计算位移，使渲染后的图例基线精确落在 76px（有标题 96px），
  // 不触发 render-paper 的 ly=max(68,...) 下界漂移，同时把图例右端宽度计入画布宽度防裁切
  let dx = Math.round(targetLeft - minX), dy = Math.round(targetTop - minY);
  if (ir.legend && ir.legend.length && ir.style === "paper") {
    const ys = [
      ...best.nodes.map((n) => n.y),
      ...best.containers.map((c) => c.y),
      ...best.edges.flatMap((e) => (e.points || []).map((p) => p[1])),
      ...(best.busBars || []).flatMap((b) => b.points.map((p) => p[1])),
      ...best.edges.filter((e) => e.labelBox).map((e) => e.labelBox.y),
    ];
    const rawMinAllY = ys.length ? Math.min(...ys) : 120;
    const targetLy = hasTitle ? 96 : 76; // 均大于 clamp 下界（68 / 88），因此位移后 ly 精确等于 targetLy
    dy = Math.round((targetLy + 44) - rawMinAllY);
    if (hasTitle) dy = Math.round((targetLy + 44) - rawMinAllY);
  }

  const shiftNodes = best.nodes.map((n) => ({ ...n, x: Math.round(n.x + dx), y: Math.round(n.y + dy) }));
  const shiftConts = best.containers.map((c) => ({ ...c, x: Math.round(c.x + dx), y: Math.round(c.y + dy) }));
  const shiftBusBars = (best.busBars || []).map((b) => ({ ...b, points: b.points.map(([x, y]) => [Math.round(x + dx), Math.round(y + dy)]) }));
  const shiftEdges = best.edges.map((e) => ({
    ...e,
    points: e.points.map(([x, y]) => [Math.round(x + dx), Math.round(y + dy)]),
    labelBox: e.labelBox ? { ...e.labelBox, x: Math.round(e.labelBox.x + dx), y: Math.round(e.labelBox.y + dy) } : null,
  }));

  const out = {
    style: ir.style,
    paperTheme: ir.paperTheme,
    legend: ir.legend,
    kind: ir.kind,
    title: ir.title,
    subtitle: ir.subtitle,
    paletteName: ir.paletteName,
    palette: ir.palette,
    direction: ir.direction,
    engine: best.engine,
    engineCandidates: summary,
    errors,
    nodes: shiftNodes,
    containers: shiftConts,
    edges: shiftEdges,
  };
  if (best.busBars) out.busBars = shiftBusBars;
  if (best.freeTexts) out.freeTexts = best.freeTexts.map((ft) => ({ ...ft, x: Math.round(ft.x + dx), y: Math.round(ft.y + dy) }));
  if (best.spineMeta) out.spineMeta = { ...best.spineMeta, ...(best.spineMeta.spineX != null ? { spineX: best.spineMeta.spineX + dx } : {}), ...(best.spineMeta.spineY != null ? { spineY: best.spineMeta.spineY + dy } : {}) };
  const skipPortRefine = new Set(["spine-bus", "spine-bus-h", "unet-sym", "seq2seq-cols", "contrast-lanes", "paper-grid"]);
  if (ir.kind !== "sequence" && !skipPortRefine.has(best.engine)) {
    // 端口正交修正 + 最终折线上重放标签（保证标签永远对应最终线）
    refineEdgeEndpoints(out.edges, out.nodes);
    const finalLabels = placeLabelsForEdges(out.edges, out.nodes, out.containers);
    for (const e of out.edges) e.labelBox = e.label ? finalLabels.get(e.id) : null;
  }

  if (best.sequence) {
    out.sequence = {
      lifeBottom: Math.round(best.sequence.lifeBottom + dy),
      lifelines: best.sequence.lifelines.map((l) => ({ ...l, x: Math.round(l.x + dx) })),
      activations: best.sequence.activations.map((a) => ({ ...a, y1: Math.round(a.y1 + dy), y2: Math.round(a.y2 + dy), cx: Math.round(a.cx + dx) })),
      loops: best.sequence.loops.map((l) => ({ ...l, x1: Math.round(l.x1 + dx), x2: Math.round(l.x2 + dx), y1: Math.round(l.y1 + dy), y2: Math.round(l.y2 + dy) })),
    };
  }

  // 重算最终边界的画布宽高（无预留死高度，底边留白 56px）
  let maxRight = 0, maxBottom = 0;
  for (const n of out.nodes) {
    maxRight = Math.max(maxRight, n.x + n.w + (n.kind === "tensor" ? TENSOR_DEPTH.dx : 0));
    maxBottom = Math.max(maxBottom, n.y + n.h + (n.stackLabel ? 14 : 0));
  }
  for (const ft of (out.freeTexts || [])) {
    const w = richWidth(ft.text || "", ft.size || 16, ft.bold !== false);
    maxRight = Math.max(maxRight, ft.x + w / 2 + 8);
    maxBottom = Math.max(maxBottom, ft.y + 8);
  }
  for (const c of out.containers) { maxRight = Math.max(maxRight, c.x + c.w); maxBottom = Math.max(maxBottom, c.y + c.h); }
  for (const e of out.edges) {
    for (const [x, y] of e.points) { maxRight = Math.max(maxRight, x); maxBottom = Math.max(maxBottom, y); }
    if (e.labelBox) { maxRight = Math.max(maxRight, e.labelBox.x + e.labelBox.w); maxBottom = Math.max(maxBottom, e.labelBox.y + e.labelBox.h); }
  }
  if (out.sequence) {
    maxBottom = Math.max(maxBottom, out.sequence.lifeBottom);
    for (const l of out.sequence.loops) { maxRight = Math.max(maxRight, l.x2); maxBottom = Math.max(maxBottom, l.y2); }
  }
  if (out.legend && out.legend.length && out.style === "paper") {
    // 估算图例末端 x（与 paperLegendGeom 的 lx 步进公式一致：role/icon 决定 swatch 宽与间距）
    let lEnd = 56;
    for (const item of out.legend) {
      const tw = richWidth(String(item.label || ""), 14);
      lEnd += Math.round((item.icon ? 24 : 32) + tw + 30);
    }
    maxRight = Math.max(maxRight, lEnd);
  }
  out.width = Math.ceil((maxRight + 56) / 4) * 4;
  out.height = Math.ceil((maxBottom + 56) / 4) * 4;
  out.metrics = computeMetrics(out.nodes, out.edges, out.containers);
  return out;
}

// CLI
if (process.argv[1] && (import.meta.url === `file://${process.argv[1].replace(/\\/g, "/")}` || process.argv[1].endsWith("layout-diagram.mjs"))) {
  const args = process.argv.slice(2);
  const get = (flag, def) => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : def; };
  const input = args.find((a) => !a.startsWith("--") && a.endsWith(".json"));
  if (!input || args.includes("--help")) {
    console.log("Usage: node layout-diagram.mjs <ir.json> [--engine auto|elk|tala] [--out layout.json] [--no-search]");
    process.exit(input ? 0 : 2);
  }
  const raw = JSON.parse(fs.readFileSync(path.resolve(input), "utf8"));
  const engine = get("--engine", "auto");
  const outPath = get("--out", path.join(path.dirname(path.resolve(input)), "layout.json"));
  layoutIR(raw, { engine, search: !args.includes("--no-search") }).then((res) => {
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, JSON.stringify(res, null, 2));
    console.log(JSON.stringify({ out: outPath, engine: res.engine, width: res.width, height: res.height, metrics: res.metrics, candidates: res.engineCandidates.map((c) => ({ engine: c.engine, score: c.score, crossings: c.crossings, bends: c.totalBends })) }, null, 2));
  }).catch((e) => { console.error(e.message || e); process.exit(1); });
}
