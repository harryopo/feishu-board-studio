#!/usr/bin/env node
// test-v27.mjs — v2.7 证据溯源 + 多轮改图防漂移 + SciFig-Eval 感知审计专项测试
// 运行：node tests/test-v27.mjs [--skip-whiteboard-cli] [--out-dir <dir>]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const load = (rel) => import(pathToFileURL(path.join(SK, rel)).href);

const { buildDiagram } = await load("scripts/build-diagram.mjs");
const { normalizeIR } = await load("scripts/lib/ir.mjs");
const { evidenceAudit, perceptualAudit, critiquePaperLayout } = await load("scripts/lib/paper-critic.mjs");
const { checkRevision, appendEditLog, baselineFromDir } = await load("scripts/lib/revision-ledger.mjs");

const args = process.argv.slice(2);
const skipWb = args.includes("--skip-whiteboard-cli");
const oi = args.indexOf("--out-dir");
const outRoot = oi >= 0 ? path.resolve(args[oi + 1]) : fs.mkdtempSync(path.join(os.tmpdir(), "fbs-v27-tests-"));
fs.mkdirSync(outRoot, { recursive: true });

let allOk = true;
function record(name, ok, detail = "") {
  if (!ok) allOk = false;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` | ${detail}` : ""}`);
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");
async function tryCase(name, fn) {
  try { const detail = await fn(); record(name, true, detail || ""); }
  catch (e) { record(name, false, String(e.message || e)); }
}

const baseIR = JSON.parse(fs.readFileSync(path.join(SK, "evals", "samples", "paper-mllm.ir.json"), "utf8"));

// ========== 1. IR 证据字段规范化与非法值拦截 ==========
await tryCase("IR 接受 evidence/source/evidencePolicy 三档", () => {
  const ir = normalizeIR({
    ...baseIR,
    evidencePolicy: "strict",
    nodes: baseIR.nodes.map((n, i) => ({ ...n, evidence: i === 0 ? "derived" : "explicit", source: "§3.1" })),
    edges: baseIR.edges.map((e) => ({ ...e, evidence: "explicit", source: "Eq.(2)" })),
  });
  assert(ir.evidencePolicy === "strict", "evidencePolicy 未透传");
  assert(ir.nodes.every((n) => n.evidence && n.source), "节点证据字段丢失");
  assert(ir.edges.every((e) => e.evidence === "explicit" && e.source === "Eq.(2)"), "边证据字段丢失");
  return `nodes=${ir.nodes.length} edges=${ir.edges.length}`;
});
await tryCase("IR 拒绝非法 evidence 与 evidencePolicy", () => {
  let caught = 0;
  try { normalizeIR({ ...baseIR, nodes: [{ ...baseIR.nodes[0], evidence: "guessed" }] }); } catch (e) { caught += /未知 evidence/.test(String(e.message)) ? 1 : 0; }
  try { normalizeIR({ ...baseIR, evidencePolicy: "loose" }); } catch (e) { caught += /未知 evidencePolicy/.test(String(e.message)) ? 1 : 0; }
  assert(caught === 2, `应拦截 2 类非法值，实际 ${caught}`);
});

// ========== 2. evidenceAudit 统计与 strict 模式硬否决 ==========
// 先跑一个带完整证据的基线构建，供审计与回归测试复用
const groundedIR = {
  ...baseIR,
  evidencePolicy: "strict",
  nodes: baseIR.nodes.map((n) => ({ ...n, evidence: "explicit", source: "§3 Method" })),
  edges: baseIR.edges.map((e) => ({ ...e, evidence: "derived", source: "§3.1 Data flow" })),
};
const baseOut = path.join(outRoot, "grounded");
const baseRep = await buildDiagram(groundedIR, { outDir: baseOut, skipWhiteboardCli: skipWb, latexPdf: false, pptx: false });
const baseLayout = JSON.parse(fs.readFileSync(path.join(baseOut, "layout.json"), "utf8"));
const baseCritique = JSON.parse(fs.readFileSync(path.join(baseOut, "paper-critique.json"), "utf8"));

await tryCase("evidenceAudit 三档统计与 uniqueSources", () => {
  const a = evidenceAudit(baseLayout, groundedIR, { evidencePolicy: "strict" });
  assert(a.total === baseLayout.nodes.length + baseLayout.edges.filter((e) => !e.isBranch).length, `total 不一致: ${a.total}`);
  assert(a.explicit === baseLayout.nodes.length && a.derived === baseLayout.edges.filter((e) => !e.isBranch).length, "explicit/derived 分类错误");
  assert(a.coverage === 1 && a.strictViolations.length === 0, "全量溯源应 coverage=1 且 0 违规");
  assert(a.uniqueSources.includes("§3 Method") && a.uniqueSources.includes("§3.1 Data flow"), "来源未汇总");
  return `coverage=${a.coverage} sources=${a.uniqueSources.length}`;
});
await tryCase("evidencePolicy:strict 对未溯源元素 Tier1 硬否决（红测）", () => {
  const c = critiquePaperLayout(baseLayout, { ir: { ...groundedIR, evidencePolicy: "strict", nodes: groundedIR.nodes.slice(0, -1) }, evidencePolicy: "strict" });
  assert(c.tier1.passed === false, "缺源元素应被 strict 否决");
  assert(c.tier1.vetoes.some((v) => v.check === "evidence-missing"), "缺少 evidence-missing veto");
  assert(c.tier2.total === 0, "Tier1 未过总分应为 0");
  return `vetoes=${c.tier1.vetoes.map((v) => v.check).join(",")}`;
});
await tryCase("evidencePolicy:strict 全量溯源通过 Tier1（绿测）", () => {
  const c = critiquePaperLayout(baseLayout, { ir: groundedIR, evidencePolicy: "strict" });
  assert(c.tier1.passed === true, `全量溯源不应否决：${JSON.stringify(c.tier1.vetoes)}`);
  assert(c.metrics.evidenceCoverage === 1 && c.metrics.evidenceMissing === 0, "证据指标不正确");
  return `score=${c.tier2.total}`;
});

// ========== 3. SciFig-Eval 确定性感知审计 ==========
await tryCase("perceptualAudit 对齐/无重叠单调性", () => {
  const good = perceptualAudit(baseLayout);
  const messy = JSON.parse(JSON.stringify(baseLayout));
  messy.nodes.forEach((n, i) => { n.x += (i % 2 ? 17 : -13); n.y += (i % 3 ? 11 : -9); });
  if (messy.metrics) { messy.metrics.nodeOverlaps = 2; messy.metrics.crossNodeHits = 1; }
  const bad = perceptualAudit(messy);
  assert(good.scores.alignmentUniformity >= bad.scores.alignmentUniformity, "对齐单调性失败");
  assert(good.scores.overlapFree > bad.scores.overlapFree, "重叠单调性失败");
  assert(good.scores.wcagContrast === null && good.delegated.wcagContrast, "未实测对比度不得伪造数值");
  assert(good.overall > bad.overall, `整体感知分应更高：${good.overall} vs ${bad.overall}`);
  return `good=${good.overall} bad=${bad.overall}`;
});
await tryCase("perceptualAudit 接受实测字号数组", () => {
  const a = perceptualAudit(baseLayout, { fontSizes: [7.5, 7.5, 7.5, 7.5], colors: ["#3B7BE0", "#4FA572", "#C9953C"] });
  assert(a.scores.typographyConsistency === 10, `一致字号应得 10：${a.scores.typographyConsistency}`);
  assert(typeof a.scores.colorHarmony === "number", "色相和谐分缺失");
});

// ========== 4. 多轮改图回归门禁（防遗忘 / 防漂移 / 约束） ==========
const baseline = baselineFromDir(baseOut);
await tryCase("checkRevision 全绿：基线 + 需求满足 + 无漂移", () => {
  const r = checkRevision({
    baseline, currentLayout: baseLayout, currentCritique: baseCritique,
    spec: {
      preserveBaseline: true, driftThreshold: 3,
      requirements: [
        { id: "keep-core", kind: "must-keep", nodeIds: [baseLayout.nodes[0].id] },
        { id: "no-spaghetti", kind: "constraint", maxCrossings: 4, minCriticScore: 80 },
        { id: "traceable", kind: "constraint", minEvidenceCoverage: 1 },
      ],
    },
  });
  assert(r.ok === true, `应全绿：${JSON.stringify(r.violations)}`);
  assert(r.summary.passed === r.checks.length, "检查项未全通过");
  return `checks=${r.checks.length} score=${r.drift.currentScore}`;
});
await tryCase("checkRevision 抓遗忘（must-keep + preserveBaseline 红测）", () => {
  const curLayout = JSON.parse(JSON.stringify(baseLayout));
  const removed = curLayout.nodes.pop();
  const curCritique = JSON.parse(JSON.stringify(baseCritique));
  const r = checkRevision({
    baseline, currentLayout: curLayout, currentCritique: baseCritique,
    spec: { preserveBaseline: true, requirements: [{ id: "keep-core", kind: "must-keep", nodeIds: [removed.id] }] },
  });
  assert(r.ok === false, "丢失节点应判失败");
  assert(r.forgetting.lostNodeIds.includes(removed.id), "遗忘集合缺失");
  assert(r.violations.some((v) => v.check === "keep-core"), "must-keep 违规缺失");
  return `lost=${r.forgetting.lostNodeIds.join(",")}`;
});
await tryCase("checkRevision 抓质量漂移（红测）", () => {
  const degraded = JSON.parse(JSON.stringify(baseCritique));
  degraded.tier1.passed = false; degraded.tier2.total = 0;
  const r = checkRevision({ baseline, currentLayout: baseLayout, currentCritique: degraded, spec: { driftThreshold: 3 } });
  assert(r.ok === false && r.drift.flagged === true, "质量漂移未被拦截");
  assert(r.violations.some((v) => v.check === "quality-drift"), "缺少 quality-drift 违规");
  return `delta=${r.drift.delta}`;
});
await tryCase("checkRevision 抓约束违反（must-remove / maxNodes）", () => {
  const r = checkRevision({
    baseline, currentLayout: baseLayout, currentCritique: baseCritique,
    spec: { requirements: [
      { id: "ban", kind: "must-remove", labelIncludes: [baseLayout.nodes[0].label.slice(0, 4)] },
      { id: "budget", kind: "constraint", maxNodes: 1 },
    ] },
  });
  assert(r.ok === false && r.violations.length === 2, `应命中 2 条约束：${JSON.stringify(r.violations)}`);
});
await tryCase("appendEditLog 追加类型化编辑记录", () => {
  const log = path.join(outRoot, "edit-log.json");
  appendEditLog(log, { request: "keep core", scoreBefore: 92, scoreAfter: 93 });
  const doc = appendEditLog(log, { request: "tighten spacing", scoreBefore: 93, scoreAfter: 94 });
  assert(doc.turns === 2, `轮次应为 2：${doc.turns}`);
  const saved = JSON.parse(fs.readFileSync(log, "utf8"));
  assert(saved.turns[0].turn === 1 && saved.turns[1].turn === 2, "turn 编号错误");
});

// ========== 5. 端到端：证据 + 回归 + 编辑台账 ==========
const e2eOut = path.join(outRoot, "e2e-v27");
const e2eReqs = path.join(outRoot, "requirements.json");
const e2eLog = path.join(outRoot, "e2e-edit-log.json");
fs.writeFileSync(e2eReqs, JSON.stringify({
  preserveBaseline: false,
  driftThreshold: 3,
  requirements: [
    { id: "keep-input", kind: "must-keep", nodeIds: [baseLayout.nodes[0].id] },
    { id: "traceability", kind: "constraint", minEvidenceCoverage: 1, maxCrossings: 4 },
  ],
  revisionLogPath: e2eLog,
}, null, 2), "utf8");

let e2eRep = null;
await tryCase("端到端：strict 证据 + 回归需求构建成功且四重门禁 0/0", async () => {
  e2eRep = await buildDiagram(groundedIR, {
    outDir: e2eOut, requirements: e2eReqs, evidencePolicy: "strict", skipWhiteboardCli: skipWb,
  });
  assert(e2eRep.ok === true, `构建失败：${JSON.stringify(e2eRep.supportedFixes || e2eRep.revision)}`);
  assert(e2eRep.gates.geometry.errors === 0 && e2eRep.gates.geometry.warnings === 0, "几何门禁非 0/0");
  assert(e2eRep.revision && e2eRep.revision.ok === true, "回归门禁未通过");
  assert(e2eRep.editLog && e2eRep.editLog.turns === 1, "edit_log 未落盘");
  const crit = JSON.parse(fs.readFileSync(path.join(e2eOut, "paper-critique.json"), "utf8"));
  assert(crit.evidenceAudit && crit.evidenceAudit.coverage === 1, "evidenceAudit 未写入");
  assert(crit.perceptualAudit && crit.perceptualAudit.overall > 0, "perceptualAudit 未写入");
  assert(crit.revision && crit.revision.ok === true, "revision 未写入 paper-critique.json");
  return `score=${e2eRep.paperCritic.score} evidence=${crit.evidenceAudit.coverage} perceptual=${crit.perceptualAudit.overall}`;
});

await tryCase("端到端：遗忘节点触发历史最优回退，原产物 SHA256 不变", async () => {
  assert(e2eRep && e2eRep.ok, "前置端到端构建失败");
  const svgBefore = sha256(path.join(e2eOut, "diagram.svg"));
  const regBefore = JSON.parse(fs.readFileSync(path.join(e2eOut, "revision-regression.json"), "utf8"));
  assert(regBefore.ok === true, "前置回归报告应 ok");
  const shrunk = JSON.parse(JSON.stringify(groundedIR));
  const dropId = shrunk.nodes[shrunk.nodes.length - 1].id;
  shrunk.nodes = shrunk.nodes.filter((n) => n.id !== dropId);
  shrunk.edges = shrunk.edges.filter((e) => e.from !== dropId && e.to !== dropId);
  const rej = await buildDiagram(shrunk, {
    outDir: e2eOut, preserveBaseline: true, skipWhiteboardCli: skipWb, latexPdf: false, pptx: false,
  });
  assert(rej.ok === false, `应触发回归拒绝，实际 ok=${rej.ok}`);
  assert(rej.revision && rej.revision.rolledBackToHistoryBest === true, "未标记历史最优回退");
  assert(rej.revision.forgetting.lostNodeIds.includes(dropId), "未检出遗忘节点");
  assert(sha256(path.join(e2eOut, "diagram.svg")) === svgBefore, "原产物被覆盖，原子保护失效");
  assert(fs.existsSync(path.join(e2eOut, "revision-regression.json")), "回归报告未落盘");
  return `preserved=${dropId}`;
});

await tryCase("CLI：--evidence-policy strict + --requirements 端到端可用", () => {
  const cliOut = path.join(outRoot, "cli-v27");
  const out = execFileSync(process.execPath, [
    path.join(SK, "scripts", "build-diagram.mjs"),
    path.join(SK, "evals", "samples", "paper-mllm.ir.json"),
    "--out-dir", cliOut, "--evidence-policy", "report", "--no-latex-pdf", "--no-pptx",
    ...(skipWb ? ["--skip-whiteboard-cli"] : []),
  ], { encoding: "utf8" });
  const rep = JSON.parse(out);
  assert(rep.ok === true, "CLI 构建未成功");
  assert(rep.paperCritic && typeof rep.paperCritic.score === "number", "CLI 摘要缺少 paperCritic");
  const crit = JSON.parse(fs.readFileSync(path.join(cliOut, "paper-critique.json"), "utf8"));
  assert(crit.evidenceAudit && crit.perceptualAudit, "CLI 产物缺少 v2.7 审计字段");
  return `score=${rep.paperCritic.score}`;
});

console.log(`\n${allOk ? "ALL PASS" : "HAS FAILURES"} | ${outRoot}`);
process.exit(allOk ? 0 : 1);
