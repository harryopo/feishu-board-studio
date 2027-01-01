#!/usr/bin/env node
// recommend-layout.mjs — 按内容结构 + 目标版心在候选布局间实测择优（纯 JS，不起 xelatex / 不联网）
// 候选：spine(RIGHT, compact) / lanes-h / spine(DOWN) / serpentine(wrapCols=3)
// 每个候选：layoutIR 布局 → exportTikZ 取 labelPt 与 metrics → 按字号/交叉/弯折/重叠 + 拥挤度打分排名。
// 既可作为 CLI 使用，也可 import 纯函数 recommendLayout(ir, opts)。
//
// v2.15 新增「拥挤度 / 呼吸感」维度（WP-A）：
//  - 阅读舒适硬约束：labelPt < 8.2pt（与 paper-critic 舒适阈值一致）或走廊余量接近 0 的候选标 crowded: true，
//    不得被推为 recommended；仅当全部候选都拥挤时才在其中择优，并在 reason 中明确建议换更宽版心。
//  - 拥挤度指标定义（可解释代理量，export-tikz 内部 fGapBudget/fGapDesiredMin 未导出，故不直接复用）：
//      corridorSlack : 把布局按版心宽度等比缩放后，全部节点横向走廊（节点之间的自由间隙）的总物理 pt 余量；
//      minGapPx/minGapPt : 相邻节点框之间最小横向间隙（原生 px / 缩放后 pt）；
//      density : 节点总面积 / 画布面积（与 paper-critic fillRatio 同口径）。
//    判拥挤：labelPt < COMFORT_MIN_PT，或 minGapPt < MIN_CORRIDOR_PT，或 corridorSlack/版心宽 < SLACK_RATIO_MIN。
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { layoutIR } from "./layout-diagram.mjs";
import { exportTikZ } from "./export-tikz.mjs";
import { VENUE_WIDTHS, visualBounds } from "./lib/paper-critic.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

// 舒适阈值：与 paper-critic.mjs 中 estLabelPt < 8.2 的印刷可读判据保持一致
const COMFORT_MIN_PT = 8.2;
// 最小单条走廊物理 pt 余量（≈2.1mm），低于此值视为卡片/连线贴边
const MIN_CORRIDOR_PT = 6;
// 走廊总余量占版心宽的下限（4%），低于此值视为横向余量接近 0
const SLACK_RATIO_MIN = 0.04;
// 拥挤候选在评分表中的硬惩罚（仅影响排名展示；硬过滤在推荐选择阶段执行）
const CROWD_SCORE_PENALTY = 60;

// 候选布局定义。engine 对应 layoutIR 的分发键；layout/direction 写入 IR 副本。
const CANDIDATES = [
  { id: "spine-row", engine: "spine", layout: "spine", direction: "RIGHT", compact: true,
    label: "横向主干总线（一条横排，紧凑）" },
  { id: "lanes-h", engine: "lanes-h", layout: "lanes-h", direction: "RIGHT",
    label: "横向等大分区（容器作站）" },
  { id: "spine-down", engine: "spine", layout: "spine", direction: "DOWN",
    label: "纵向主干（容器作站）" },
  { id: "serpentine", engine: "serpentine", layout: "serpentine", wrapCols: 3,
    label: "蛇形多列（wrapCols=3）" },
];

const VENUE_BY_WIDTH = [
  { name: "word-a4", width: VENUE_WIDTHS["word-a4"].textWidth },
  { name: "word-a4-25", width: VENUE_WIDTHS["word-a4-25"].textWidth },
  { name: "word-a4-narrow", width: VENUE_WIDTHS["word-a4-narrow"].textWidth },
];

function cloneIR(raw) {
  return JSON.parse(JSON.stringify(raw));
}

// 提取内容结构特征（选型规则的依据）
function analyzeFeatures(ir) {
  const nodes = Array.isArray(ir.nodes) ? ir.nodes : [];
  const containers = Array.isArray(ir.containers) ? ir.containers : [];
  const members = new Map(containers.map((c) => [c.id, []]));
  for (const n of nodes) {
    if (n.container && members.has(n.container)) members.get(n.container).push(n.id);
  }
  const memberCounts = [...members.values()].map((m) => m.length);
  const maxMember = memberCounts.length ? Math.max(...memberCounts) : 0;
  const minMember = memberCounts.length ? Math.min(...memberCounts) : 0;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  // 主链站点顺序优先取 spine 声明，否则按节点声明顺序
  const stationOrder = Array.isArray(ir.spine) && ir.spine.length ? ir.spine : nodes.map((n) => n.id);
  const stationOf = new Map(stationOrder.map((id, i) => [id, i]));
  let feedback = 0, skip = 0, labeled = 0, badge = 0;
  for (const e of (ir.edges || [])) {
    if (e.label) labeled += 1;
    if (e.badge || byId.get(e.to)?.badge || byId.get(e.from)?.badge) badge += 1;
    const si = stationOf.get(e.from), ti = stationOf.get(e.to);
    if (si === undefined || ti === undefined) continue;
    if (ti < si) feedback += 1;
    else if (ti > si + 1) skip += 1;
  }
  const balanced = containers.length >= 2 && (maxMember - minMember) <= 2;
  const linear = feedback <= 1 && skip <= 1;
  return {
    nodeCount: nodes.length,
    containerCount: containers.length,
    memberCounts,
    balanced,
    linear,
    feedback,
    skip,
    labeled,
    badge,
  };
}

// 节点区间合并 → 节点总长 / 间隙总和 / 最小间隙（原生 px），口径与 export-tikz computeGapStats 一致
// axis="x" 按左右区间合并，axis="y" 按上下区间合并
function gapStats(nodes, axis) {
  const span = (n) => (axis === "x" ? [n.x, n.x + n.w] : [n.y, n.y + n.h]);
  const ints = nodes.map(span).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const [s, e] of ints) {
    if (!merged.length || s > merged[merged.length - 1][1] + 0.5) merged.push([s, e]);
    else merged[merged.length - 1][1] = Math.max(merged[merged.length - 1][1], e);
  }
  const minV = ints.length ? ints[0][0] : 0;
  const maxV = ints.length ? ints[ints.length - 1][1] : 1;
  let minRun = maxV - minV, cursor = minV;
  for (const [s, e] of merged) {
    if (s - cursor > 0.5) minRun = Math.min(minRun, s - cursor);
    cursor = Math.max(cursor, e);
  }
  if (maxV - cursor > 0.5) minRun = Math.min(minRun, maxV - cursor);
  const nodePxSum = merged.reduce((s, [a, c]) => s + (c - a), 0);
  return { nodePxSum, gapPxSum: Math.max(0, (maxV - minV) - nodePxSum), minRun: Math.max(1, minRun) };
}

// 拥挤度 / 呼吸感实测（代理量定义见文件头注释）
function measureCrowding(layout, tk, targetW) {
  const nodes = layout.nodes || [];
  const b = visualBounds(layout);
  // 纵向主干（spine-down）沿 Y 轴排布，走廊余量看垂直间隙；其余候选沿 X 轴看横向间隙
  const axis = layout.direction === "DOWN" ? "y" : "x";
  const g = gapStats(nodes, axis);
  const scalePt = targetW / Math.max(1, b.w);
  const corridorSlack = Math.round(g.gapPxSum * scalePt * 100) / 100;
  const minGapPx = Math.round(g.minRun * 100) / 100;
  const minGapPt = Math.round(g.minRun * scalePt * 100) / 100;
  const nodeArea = nodes.reduce((s, n) => s + n.w * n.h, 0);
  const density = Math.round((nodeArea / Math.max(1, b.w * b.h)) * 1000) / 1000;
  const crowdReasons = [];
  if (Number(tk.labelPt) < COMFORT_MIN_PT) {
    crowdReasons.push(`labelPt=${tk.labelPt}pt < ${COMFORT_MIN_PT}pt 舒适阈值`);
  }
  if (minGapPt < MIN_CORRIDOR_PT) {
    crowdReasons.push(`最小走廊 ${minGapPt}pt < ${MIN_CORRIDOR_PT}pt`);
  }
  const slackRatio = targetW > 0 ? corridorSlack / targetW : 0;
  if (slackRatio < SLACK_RATIO_MIN) {
    crowdReasons.push(`走廊余量占版心 ${(slackRatio * 100).toFixed(1)}% < ${(SLACK_RATIO_MIN * 100).toFixed(0)}%`);
  }
  return {
    corridorSlack,
    minGapPx,
    minGapPt,
    density,
    crowded: crowdReasons.length > 0,
    crowdReasons,
  };
}

async function evaluateCandidate(raw, cand, opts, features) {
  const clone = cloneIR(raw);
  clone.layout = cand.layout;
  if (cand.direction) clone.direction = cand.direction;
  if (cand.compact !== undefined) clone.compact = cand.compact;
  if (cand.wrapCols) clone.wrapCols = cand.wrapCols;
  const layout = await layoutIR(clone, { engine: cand.engine });
  const tk = exportTikZ(layout, { venue: opts.venue, column: opts.column, fontFamily: opts.fontFamily, widthPt: opts.widthPt });
  const m = layout.metrics || {};
  const targetW = Number(opts.widthPt) || VENUE_WIDTHS[opts.venue]?.textWidth || VENUE_WIDTHS["word-a4"].textWidth;
  const crowd = measureCrowding(layout, tk, targetW);
  // 结构适配分：多容器等大框优先 lanes-h；短线性链优先一条横排；结构匹配是硬约束，字号/布线作微调
  let structural = 0;
  if (cand.id === "lanes-h" && features.balanced) structural += 40;
  if (cand.id === "spine-row" && features.linear) structural += 20;
  if (cand.id === "spine-down" && features.containerCount >= 1) structural += 5;
  if (cand.id === "serpentine" && features.nodeCount > 9) structural += 10;
  // 打分：物理字号为主，交叉/弯折/重叠按 score-layout 同口径惩罚，再加结构适配分与拥挤惩罚
  const rawScore = Number(tk.labelPt) * 10 + structural
    - Number(m.crossings || 0) * 120
    - Number(m.totalBends || 0) * 8
    - Number(m.maxBends || 0) * 10
    - Number(m.nodeOverlaps || 0) * 10000
    - (crowd.crowded ? CROWD_SCORE_PENALTY : 0);
  return {
    candidate: cand.id,
    engine: layout.engine,
    label: cand.label,
    layout: cand.layout,
    direction: cand.direction || null,
    compact: Boolean(cand.compact),
    wrapCols: cand.wrapCols || null,
    labelPt: Number(tk.labelPt),
    minFontPt: Number(tk.minFontPt),
    widthPt: Number(tk.widthPt),
    heightPt: Number(tk.heightPt),
    corridorSlack: crowd.corridorSlack,
    minGapPx: crowd.minGapPx,
    minGapPt: crowd.minGapPt,
    density: crowd.density,
    crowded: crowd.crowded,
    crowdReasons: crowd.crowdReasons,
    crossings: Number(m.crossings || 0),
    bends: Number(m.totalBends || 0),
    maxBends: Number(m.maxBends || 0),
    totalLength: Number(m.totalLength || 0),
    nodeOverlaps: Number(m.nodeOverlaps || 0),
    warnings: tk.warnings || [],
    score: Math.round(rawScore * 100) / 100,
  };
}

// 求保持一条横排达到目标字号所需的最小版心宽度（pt）：对 spine-row 候选做宽度二分
async function minRowWidth(raw, opts, targetPt) {
  const cand = CANDIDATES.find((c) => c.id === "spine-row");
  const clone = cloneIR(raw);
  clone.layout = cand.layout;
  clone.direction = cand.direction;
  clone.compact = cand.compact;
  const layout = await layoutIR(clone, { engine: cand.engine });
  const fits = (w) => exportTikZ(layout, { venue: opts.venue, column: opts.column, fontFamily: opts.fontFamily, widthPt: w }).labelPt >= targetPt;
  if (fits(200)) return 200;
  if (!fits(620)) return null;
  let lo = 200, hi = 620;
  while (hi - lo > 4) {
    const mid = Math.round((lo + hi) / 2);
    if (fits(mid)) hi = mid; else lo = mid;
  }
  return hi;
}

function nearestVenue(widthPt) {
  if (widthPt == null) return null;
  let best = VENUE_BY_WIDTH[0], bestD = Infinity;
  for (const v of VENUE_BY_WIDTH) {
    const d = Math.abs(v.width - widthPt);
    if (d < bestD) { best = v; bestD = d; }
  }
  return best.name;
}

// 结构硬匹配：等大多容器 → lanes-h；短线性链 → 一条横排；节点多 → 蛇形；匹配不到再交实测排名
function structuralPick(f) {
  if (f.balanced) return "lanes-h";
  if (f.linear && f.nodeCount <= 8) return "spine-row";
  if (f.nodeCount > 9) return "serpentine";
  return null;
}

function ruleAdvice(features, ranking, winner, allCrowded, suggestedVenue) {
  const reasons = [];
  if (features.balanced) {
    reasons.push(`含 ${features.containerCount} 个等大容器、成员数 ${features.memberCounts.join("/")}，按容器作站成框（lanes-h）最整齐`);
  } else if (features.containerCount >= 1) {
    reasons.push(`含 ${features.containerCount} 个容器、成员数 ${features.memberCounts.join("/")}`);
  }
  if (features.linear) {
    reasons.push(`仅 ${features.nodeCount} 站、反馈/跨站边少，线性链可走一条横排`);
  } else if (features.nodeCount > 9) {
    reasons.push(`节点较多（${features.nodeCount}），单排/单列易超版心，倾向多列蛇形`);
  }
  if (features.labeled > 0) reasons.push(`有 ${features.labeled} 条带标签走廊，需保留足够横向净距`);
  if (features.badge > 0) reasons.push("含角标（badge）卡片，需预留右侧角标空间");

  // 推荐候选的舒适度实测结论
  if (winner && !winner.crowded) {
    reasons.push(`推荐候选实测 labelPt=${winner.labelPt}pt（≥${COMFORT_MIN_PT}pt 舒适阈值）、走廊余量 ${winner.corridorSlack}pt，印刷不挤`);
  } else if (winner && winner.crowded) {
    reasons.push(`推荐候选仍偏拥挤：${winner.crowdReasons.join("；")}`);
  }

  // 明确点出一条横排被否的量化原因（若存在）
  const row = ranking.find((r) => r.candidate === "spine-row");
  if (row && row.crowded) {
    reasons.push(`一条横排 spine-row 被否：${row.crowdReasons.join("；")}，判定拥挤，不作为推荐`);
  } else if (row && row.labelPt < COMFORT_MIN_PT) {
    reasons.push(`一条横排在目标版心下 labelPt=${row.labelPt}pt < ${COMFORT_MIN_PT}pt，需更宽版心或改用多列/纵向方案`);
  }

  if (allCrowded) {
    reasons.push(`所有候选都低于 ${COMFORT_MIN_PT}pt 舒适阈值，建议换更宽版心（一条横排达标建议版心：${suggestedVenue || "更宽"}）`);
  }
  return reasons.join("；") || "结构均衡，按实测字号与布线简洁度择优";
}

function irPatchFor(cand) {
  const patch = { layout: cand.layout };
  if (cand.direction) patch.direction = cand.direction;
  if (cand.compact !== undefined) patch.compact = cand.compact;
  if (cand.wrapCols) patch.wrapCols = cand.wrapCols;
  return patch;
}

export async function recommendLayout(rawIR, opts = {}) {
  const venue = opts.venue || "word-a4";
  const column = opts.column || "double";
  const targetPt = Number(opts.targetPt || 7);
  const base = { venue, column, fontFamily: opts.fontFamily, widthPt: opts.widthPt };
  const features = analyzeFeatures(rawIR);
  const evaluated = [];
  for (const cand of CANDIDATES) {
    try {
      evaluated.push(await evaluateCandidate(rawIR, cand, base, features));
    } catch (e) {
      evaluated.push({ candidate: cand.id, engine: cand.engine, label: cand.label, error: String(e.message || e), score: -1e9, crowded: false, crowdReasons: [] });
    }
  }
  evaluated.sort((a, b) => b.score - a.score);

  // 舒适硬约束：拥挤候选不得入选；仅当全部拥挤时才在拥挤池中择优
  const nonCrowded = evaluated.filter((r) => !r.crowded);
  const pool = nonCrowded.length ? nonCrowded : evaluated;
  const allCrowded = nonCrowded.length === 0;

  const sp = structuralPick(features);
  let winner = null;
  if (sp) {
    const matched = pool.find((r) => r.candidate === sp && r.crossings === 0 && r.nodeOverlaps === 0);
    if (matched) winner = matched;
  }
  if (!winner) winner = pool.slice().sort((a, b) => b.score - a.score)[0];

  const minRowWidthPt = await minRowWidth(rawIR, base, targetPt);
  const suggestedVenueForOneRow = nearestVenue(minRowWidthPt);
  const advice = ruleAdvice(features, evaluated, winner, allCrowded, suggestedVenueForOneRow);
  return {
    venue,
    column,
    targetPt,
    comfortMinPt: COMFORT_MIN_PT,
    features,
    ranking: evaluated,
    recommended: {
      candidate: winner.candidate,
      engine: winner.engine,
      irPatch: irPatchFor(CANDIDATES.find((c) => c.id === winner.candidate)),
      reason: advice,
      crowded: Boolean(winner.crowded),
      crowdReasons: winner.crowdReasons || [],
      labelPt: winner.labelPt,
      corridorSlack: winner.corridorSlack,
    },
    allCrowded,
    minRowWidthPt,
    suggestedVenueForOneRow,
  };
}

// CLI
const invokedDirectly = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;
if (invokedDirectly) {
  const args = process.argv.slice(2);
  const input = args.find((a) => a.endsWith(".json"));
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  if (!input || args.includes("--help")) {
    console.log("Usage: node recommend-layout.mjs <ir.json> [--venue word-a4] [--column double] [--target-pt 7] [--json|--md]");
    process.exit(input ? 0 : 2);
  }
  const raw = JSON.parse(fs.readFileSync(path.resolve(input), "utf8"));
  const res = await recommendLayout(raw, {
    venue: opt("--venue", "word-a4"),
    column: opt("--column", "double"),
    targetPt: Number(opt("--target-pt", 7)),
  });
  if (args.includes("--json")) {
    console.log(JSON.stringify(res, null, 2));
  } else if (args.includes("--md")) {
    console.log(`# 布局选型建议（venue=${res.venue}, targetPt=${res.targetPt}pt, 舒适阈值=${res.comfortMinPt}pt）\n`);
    console.log(`特征：节点 ${res.features.nodeCount}，容器 ${res.features.containerCount}，成员 ${res.features.memberCounts.join("/") || "-"}，带标签边 ${res.features.labeled}，反馈边 ${res.features.feedback}，跨站边 ${res.features.skip}\n`);
    console.log("| 候选 | engine | labelPt | 拥挤 | 走廊余量pt | 最小走廊pt | crossings | bends | 宽×高(pt) | 评分 |");
    console.log("|---|---|---|---|---|---|---|---|---|---|");
    for (const r of res.ranking) {
      const crowd = r.crowded ? "是" : "否";
      console.log(`| ${r.label} | ${r.engine} | ${r.labelPt} | ${crowd} | ${r.corridorSlack} | ${r.minGapPt} | ${r.crossings} | ${r.bends} | ${r.widthPt}×${r.heightPt} | ${r.score} |`);
    }
    console.log(`\n**推荐**：${res.recommended.candidate} — ${res.recommended.reason}`);
    console.log(`\nIR patch：\`${JSON.stringify(res.recommended.irPatch)}\``);
    if (res.minRowWidthPt != null) console.log(`\n保持一条横排 ≥${res.targetPt}pt 所需最小版心宽：约 ${res.minRowWidthPt}pt（建议 ${res.suggestedVenueForOneRow}）`);
  } else {
    console.log(JSON.stringify({ recommended: res.recommended, allCrowded: res.allCrowded, minRowWidthPt: res.minRowWidthPt, suggestedVenueForOneRow: res.suggestedVenueForOneRow, ranking: res.ranking }, null, 2));
  }
}
