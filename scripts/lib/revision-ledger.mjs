// revision-ledger.mjs — 多轮改图回归门禁与类型化编辑台账
// 吸收 PaperBanana-Interact（arXiv:2608.30241）发现的两类多轮失败：
//   - quality drift（质量逐轮下降）
//   - forgetting（已实现元素在后续轮次丢失）
// 以及 CRAFTER（arXiv:2605.30611）的「类型化编辑记录」思想：
//   把每轮需求固化为可验证的结构化断言，而不是把越来越长的自然语言堆进 prompt。
// 全部本地确定性检查，零外部 API；与原子发布配合实现「历史最优回退」。
import fs from "node:fs";
import path from "node:path";

function readJsonIfExists(p) {
  try { return JSON.parse(fs.readFileSync(p, "utf8")); } catch { return null; }
}

export function baselineFromDir(dir) {
  if (!dir) return null;
  const abs = path.resolve(dir);
  const layout = readJsonIfExists(path.join(abs, "layout.json"));
  const critique = readJsonIfExists(path.join(abs, "paper-critique.json"));
  const qaReport = readJsonIfExists(path.join(abs, "qa-report.json"));
  if (!layout && !critique && !qaReport) return null;
  const score = critique && critique.tier2 ? critique.tier2.total
    : (qaReport && qaReport.paperCritic ? qaReport.paperCritic.score : null);
  const nodeIds = new Set((layout?.nodes || []).map((n) => String(n.id)));
  const edgeIds = new Set((layout?.edges || []).filter((e) => !e.isBranch).map((e) => String(e.id)));
  const labels = [
    ...(layout?.nodes || []).map((n) => String(n.label || "")),
    ...(layout?.edges || []).filter((e) => !e.isBranch).map((e) => String(e.label || "")),
  ];
  return {
    dir: abs, layout, critique, qaReport,
    score: typeof score === "number" ? score : null,
    nodeIds, edgeIds, labels,
    metrics: critique?.metrics || qaReport?.layoutMetrics || null,
  };
}

export function loadRevisionSpec(input) {
  if (input == null) return null;
  let spec = input;
  if (typeof input === "string") {
    const abs = path.resolve(input);
    if (!fs.existsSync(abs)) throw new Error(`需求文件不存在: ${abs}`);
    spec = JSON.parse(fs.readFileSync(abs, "utf8"));
  }
  if (Array.isArray(spec)) spec = { requirements: spec };
  if (!spec || typeof spec !== "object") return null;
  return {
    requirements: Array.isArray(spec.requirements) ? spec.requirements : [],
    editLog: spec.editLog || null,
    preserveBaseline: Boolean(spec.preserveBaseline),
    driftThreshold: spec.driftThreshold != null ? Number(spec.driftThreshold) : 3,
    revisionLogPath: spec.revisionLogPath || null,
  };
}

function matchItem(item, ids, labels) {
  const hitIds = (item.nodeIds || []).concat(item.edgeIds || []).map(String);
  if (hitIds.length) return hitIds.filter((id) => ids.has(id));
  const needles = (Array.isArray(item.labelIncludes) ? item.labelIncludes : (item.labelIncludes ? [item.labelIncludes] : [])).map((s) => String(s).toLowerCase());
  if (needles.length) return needles.filter((needle) => labels.some((l) => l.toLowerCase().includes(needle)));
  return null;
}

export function checkRevision({ baseline, currentLayout, currentCritique, spec = null, options = {} }) {
  const requirements = spec?.requirements || (Array.isArray(options.requirements) ? options.requirements : []);
  const preserveBaseline = Boolean(spec?.preserveBaseline ?? options.preserveBaseline);
  const driftThreshold = Number(spec?.driftThreshold ?? options.driftThreshold ?? 3);
  const curNodes = currentLayout?.nodes || [];
  const curEdges = (currentLayout?.edges || []).filter((e) => !e.isBranch);
  const curIds = new Set([...curNodes.map((n) => String(n.id)), ...curEdges.map((e) => String(e.id))]);
  const curLabels = [...curNodes.map((n) => String(n.label || "")), ...curEdges.map((e) => String(e.label || ""))];
  const curScore = currentCritique?.tier2?.total ?? null;
  const baseScore = baseline?.score ?? null;

  const checks = [];
  const violations = [];

  // 1. 自动遗忘检测（基线节点/边集合）
  const lostNodeIds = baseline ? [...baseline.nodeIds].filter((id) => !curIds.has(id)) : [];
  const lostEdgeIds = baseline ? [...baseline.edgeIds].filter((id) => !curIds.has(id)) : [];
  if (preserveBaseline && (lostNodeIds.length || lostEdgeIds.length)) {
    const detail = `相对基线丢失 ${lostNodeIds.length} 个节点、${lostEdgeIds.length} 条连线（${[...lostNodeIds, ...lostEdgeIds].slice(0, 6).join(", ")}）`;
    checks.push({ id: "baseline-preserve", kind: "forgetting", status: "fail", detail });
    violations.push({ check: "baseline-preserve", detail });
  } else if (preserveBaseline && baseline) {
    checks.push({ id: "baseline-preserve", kind: "forgetting", status: "pass", detail: `基线 ${baseline.nodeIds.size} 节点 / ${baseline.edgeIds.size} 连线全部保留` });
  }

  // 2. 质量漂移检测
  const delta = (baseScore != null && curScore != null) ? Number((curScore - baseScore).toFixed(1)) : null;
  const driftFlagged = delta != null && delta < -Math.abs(driftThreshold);
  if (driftFlagged) {
    const detail = `Critic 分数由 ${baseScore} 降至 ${curScore}（Δ=${delta}，阈值 -${Math.abs(driftThreshold)}），触发质量漂移回退`;
    checks.push({ id: "quality-drift", kind: "drift", status: "fail", detail });
    violations.push({ check: "quality-drift", detail });
  } else if (delta != null) {
    checks.push({ id: "quality-drift", kind: "drift", status: "pass", detail: `Critic 分数 ${baseScore} → ${curScore}（Δ=${delta >= 0 ? "+" : ""}${delta}）` });
  }

  // 3. 结构化需求断言
  for (let i = 0; i < requirements.length; i += 1) {
    const r = requirements[i] || {};
    const id = String(r.id || `req-${i + 1}`);
    const kind = r.kind || "constraint";
    let status = "pass", detail = "";
    if (kind === "must-keep" || kind === "must-remove") {
      const hits = matchItem(r, curIds, curLabels);
      if (hits === null) {
        status = "fail";
        detail = `${kind} 需求缺少 nodeIds / edgeIds / labelIncludes 判定依据`;
      } else if (kind === "must-keep" && hits.length === 0) {
        status = "fail";
        detail = `必须保留的元素未出现：${(r.nodeIds || r.edgeIds || r.labelIncludes || []).join(", ")}`;
      } else if (kind === "must-remove" && hits.length > 0) {
        status = "fail";
        detail = `必须移除的元素仍存在：${hits.join(", ")}`;
      } else {
        detail = kind === "must-keep" ? `保留 ${hits.length} 项` : `已移除全部目标元素`;
      }
    } else if (kind === "constraint") {
      const m = currentCritique?.metrics || {};
      const fails = [];
      if (r.maxCrossings != null && (m.crossings ?? 0) > r.maxCrossings) fails.push(`交叉 ${m.crossings} > ${r.maxCrossings}`);
      if (r.maxNodes != null && curNodes.length > r.maxNodes) fails.push(`节点 ${curNodes.length} > ${r.maxNodes}`);
      if (r.minCriticScore != null && (curScore ?? -1) < r.minCriticScore) fails.push(`Critic ${curScore} < ${r.minCriticScore}`);
      if (r.maxPrintHeightPt != null && (m.printHeightPt ?? 0) > r.maxPrintHeightPt) fails.push(`印刷高度 ${m.printHeightPt}pt > ${r.maxPrintHeightPt}pt`);
      if (r.venue && currentCritique?.venue && String(r.venue).toLowerCase() !== String(currentCritique.venue).toLowerCase()) fails.push(`会场 ${currentCritique.venue} ≠ ${r.venue}`);
      if (r.column && currentCritique?.column && String(r.column) !== String(currentCritique.column)) fails.push(`栏宽 ${currentCritique.column} ≠ ${r.column}`);
      if (r.minEvidenceCoverage != null && (m.evidenceCoverage ?? 0) < r.minEvidenceCoverage) fails.push(`证据覆盖 ${m.evidenceCoverage} < ${r.minEvidenceCoverage}`);
      if (r.forbidEvidenceMissing && (m.evidenceMissing ?? 0) > 0) fails.push(`存在 ${m.evidenceMissing} 个未溯源元素`);
      if (Array.isArray(r.requireLabels)) for (const l of r.requireLabels) if (!curLabels.some((x) => x.includes(String(l)))) fails.push(`缺少标签 ${l}`);
      if (Array.isArray(r.forbidLabels)) for (const l of r.forbidLabels) if (curLabels.some((x) => x.includes(String(l)))) fails.push(`出现禁用标签 ${l}`);
      status = fails.length ? "fail" : "pass";
      detail = fails.length ? fails.join("; ") : "约束全部满足";
    } else {
      status = "fail";
      detail = `未知需求类型: ${kind}`;
    }
    checks.push({ id, kind, status, detail, ...(r.note ? { note: r.note } : {}) });
    if (status === "fail") violations.push({ check: id, kind, detail });
  }

  return {
    ok: violations.length === 0,
    checks,
    violations,
    forgetting: { lostNodeIds, lostEdgeIds, count: lostNodeIds.length + lostEdgeIds.length },
    drift: { baselineScore: baseScore, currentScore: curScore, delta, threshold: driftThreshold, flagged: driftFlagged },
    summary: {
      requirements: requirements.length,
      passed: checks.filter((c) => c.status === "pass").length,
      failed: checks.filter((c) => c.status === "fail").length,
      baselineProvided: Boolean(baseline),
    },
  };
}

export function appendEditLog(logPath, entry) {
  if (!logPath) return null;
  const abs = path.resolve(logPath);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  const doc = readJsonIfExists(abs) || { schemaVersion: 1, turns: [] };
  if (!Array.isArray(doc.turns)) doc.turns = [];
  doc.turns.push({ turn: doc.turns.length + 1, ts: new Date().toISOString(), ...entry });
  const tmp = `${abs}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(doc, null, 2), "utf8");
  fs.renameSync(tmp, abs);
  return { path: abs, turns: doc.turns.length };
}

export function writeRevisionReport(outDir, result) {
  const abs = path.join(outDir, "revision-regression.json");
  const tmp = `${abs}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(result, null, 2), "utf8");
  fs.renameSync(tmp, abs);
  return abs;
}
