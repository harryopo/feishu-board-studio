// layout-elk.mjs — ELK 正交分层布局后端（多候选自动寻优 + 容器局部坐标解算 + 菱形斜边贴合）
import { createRequire } from "node:module";
import { orthoSnap } from "./geometry.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { placeLabelsForEdges } from "./label-place.mjs";

const require = createRequire(import.meta.url);
const ELK = require("elkjs");



async function runElkOnce(ir, opts) {
  const elk = new ELK();
  const childrenByParent = new Map();
  for (const c of ir.containers) childrenByParent.set(c.id, []);
  childrenByParent.set("root", []);
  for (const n of ir.nodes) {
    const p = n.container || "root";
    if (!childrenByParent.has(p)) childrenByParent.set(p, []);
    childrenByParent.get(p).push(n);
  }

  const containerIdxOf = new Map(ir.containers.map((c, i) => [c.id, i]));
  const elkNodeOpts = () => ({});
  const containerLayout = {};
  for (const c of ir.containers) {
    containerLayout[c.id] = {
      id: c.id,
      layoutOptions: {
        "elk.padding": "[top=60,left=32,bottom=32,right=32]",
        // INCLUDE_CHILDREN 下跨容器/子图层间间距需在各层子图显式声明，否则回退 ELK 默认 20px 导致末端直段 <20px
        "elk.layered.spacing.nodeNodeBetweenLayers": String(opts.gapLayer),
        "elk.spacing.nodeNodeBetweenLayers": String(opts.gapLayer),
        "elk.layered.spacing.edgeNodeBetweenLayers": "28",
        "elk.spacing.edgeNode": "28",
        "elk.spacing.edgeEdge": "16",
      },
      children: (childrenByParent.get(c.id) || []).map((n) => ({ id: n.id, width: n.w, height: n.h, ...elkNodeOpts(n) })),
    };
  }
  const rootKids = [
    ...ir.containers.map((c) => containerLayout[c.id]),
    ...(childrenByParent.get("root") || []).map((n) => ({ id: n.id, width: n.w, height: n.h, ...elkNodeOpts(n) })),
  ];

  const labelW = (t) => Math.ceil(Array.from(t).reduce((s, ch) => s + (/[\u2E80-\u9FFF]/.test(ch) ? 14 : 9), 0)) + 12;
  const elkEdges = ir.edges.map((e) => ({
    id: e.id,
    sources: [e.from],
    targets: [e.to],
    // 让 ELK 优先保持主干 main/link 流方向，反馈/辅助 aux 边低优先级（减少回环反馈把下游拉成上游的乱序）
    layoutOptions: e.style === "aux"
      ? { "elk.layered.priority.direction": "1", "elk.layered.priority.straightness": "1" }
      : { "elk.layered.priority.direction": "50", "elk.layered.priority.straightness": "10" },
    ...(e.label ? { labels: [{ text: e.label, width: labelW(e.label), height: 22 }] } : {}),
  }));

  const graph = {
    id: "root",
    layoutOptions: {
      "elk.algorithm": "layered",
      "elk.direction": opts.direction,
      "elk.edgeRouting": "ORTHOGONAL",
      "elk.hierarchyHandling": "INCLUDE_CHILDREN",
      "elk.layered.nodePlacement.strategy": opts.nodePlacement,
      "elk.layered.cycleBreaking.strategy": opts.cycleBreaking,
      "elk.layered.crossingMinimization.strategy": "LAYER_SWEEP",
      "elk.layered.spacing.nodeNodeBetweenLayers": String(opts.gapLayer),
      "elk.spacing.nodeNode": String(opts.gapNode),
      "elk.spacing.edgeNode": "28",
      "elk.spacing.edgeEdge": "16",
      "elk.spacing.edgeLabel": "12",
      "elk.layered.spacing.edgeNodeBetweenLayers": "28",
      "elk.spacing.componentComponent": "48",
      "elk.separateConnectedComponents": "false",
    },
    children: rootKids,
    edges: elkEdges,
  };

  const res = await elk.layout(graph);

  const abs = new Map();
  const size = new Map();
  const walk = (n, ax, ay) => {
    const X = (n.x || 0) + ax, Y = (n.y || 0) + ay;
    abs.set(n.id, { x: X, y: Y });
    size.set(n.id, { w: n.width, h: n.height });
    for (const c of (n.children || [])) walk(c, X, Y);
  };
  walk(res, 0, 0);

  // 收集全树所有层级 edges（ELK INCLUDE_CHILDREN 一般放 root，稳妥全收并去重）
  const edgeItems = new Map();
  const collectEdges = (n) => {
    for (const e of (n.edges || [])) if (!edgeItems.has(e.id)) edgeItems.set(e.id, e);
    for (const c of (n.children || [])) collectEdges(c);
  };
  collectEdges(res);

  const outNodes = ir.nodes.map((n) => {
    const p = abs.get(n.id);
    return { ...n, x: Math.round(p.x), y: Math.round(p.y), w: n.w, h: n.h };
  });
  const outContainers = ir.containers.map((c) => {
    const p = abs.get(c.id);
    const s = size.get(c.id);
    const z = { ...c, x: Math.round(p.x), y: Math.round(p.y), w: Math.round(s.w), h: Math.round(s.h) };
    return z;
  });

  const laidMap = new Map(outNodes.map((n) => [n.id, n]));
  const rawEdges = [];
  for (const e of ir.edges) {
    const ee = edgeItems.get(e.id);
    if (!ee || !ee.sections || !ee.sections.length) continue;
    const contId = ee.container || "root";
    const off = abs.get(contId) || { x: 0, y: 0 };
    let pts = [];
    for (const sec of ee.sections) {
      const sp = [sec.startPoint.x + off.x, sec.startPoint.y + off.y];
      const bps = (sec.bendPoints || []).map((b) => [b.x + off.x, b.y + off.y]);
      const ep = [sec.endPoint.x + off.x, sec.endPoint.y + off.y];
      if (!pts.length) pts.push(sp);
      pts.push(...bps, ep);
    }
    // 多 section 去连接重
    pts = orthoSnap(pts);
    const sN = laidMap.get(e.from), tN = laidMap.get(e.to);
    pts = orthoSnap(pts, 2);
    const lb = ee.labels && ee.labels.length ? ee.labels[0] : null;
    rawEdges.push({
      ...e,
      points: pts,
      labelBox: lb ? { x: lb.x + off.x, y: lb.y + off.y, w: lb.width, h: lb.height } : null,
    });
  }

  const labelMap = placeLabelsForEdges(rawEdges, outNodes, outContainers);
  const outEdges = rawEdges.map((e) => ({ ...e, labelBox: e.label ? labelMap.get(e.id) : null }));

  const metrics = computeMetrics(outNodes, outEdges, outContainers);
  const score = scoreMetrics(metrics);
  return { nodes: outNodes, containers: outContainers, edges: outEdges, metrics, score, meta: opts };
}

export async function layoutWithElk(ir, { search = true } = {}) {
  const base = {
    direction: ir.direction,
    nodePlacement: "BRANDES_KOEPF",
    cycleBreaking: "GREEDY",
    gapLayer: ir.gapLayer,
    gapNode: ir.gapNode,
  };
  const candidates = [base];
  if (search) {
    candidates.push(
      { ...base, nodePlacement: "NETWORK_SIMPLEX" },
      { ...base, nodePlacement: "LINEAR_SEGMENTS" },
      { ...base, cycleBreaking: "MODEL_ORDER" },
      { ...base, cycleBreaking: "DFS" },
      { ...base, gapLayer: Math.round(ir.gapLayer * 1.25 / 4) * 4 },
      { ...base, gapNode: Math.round(ir.gapNode * 1.25 / 4) * 4 },
    );
  }
  let best = null;
  const tried = [];
  for (const c of candidates) {
    try {
      const r = await runElkOnce(ir, c);
      tried.push({ meta: c, score: Math.round(r.score), crossings: r.metrics.crossings, crossNodeHits: r.metrics.crossNodeHits });
      if (!best || r.score < best.score) best = r;
    } catch (err) {
      tried.push({ meta: c, error: String(err.message || err) });
    }
  }
  if (!best) throw new Error(`ELK 全部候选布局失败：${JSON.stringify(tried.slice(0, 2))}`);
  best.engine = "elk";
  best.searchTrace = tried;
  best.width = Math.max(...best.containers.map((c) => c.x + c.w), ...best.nodes.map((n) => n.x + n.w));
  best.height = Math.max(...best.containers.map((c) => c.y + c.h), ...best.nodes.map((n) => n.y + n.h));
  return best;
}
