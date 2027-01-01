// tests/test-v215-nature-preset.mjs — v2.15 Nature 风科研示意图预设专项测试（schematic-figure 路线）
// 覆盖：mm 版心换算（89/183/136mm -> pt，±1pt）、主题名注册与别名解析（未知名不静默回退成错误值）、
// Critic 7pt 达标线、既有 venue 键不回归、真跑构建（xelatex 编译）门禁 0/0 且 PDF 宽在容差内、word-a4 不受影响。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const load = (rel) => import(pathToFileURL(path.join(SK, rel)).href);

const { VENUE_WIDTHS, NATURE_VENUE_MM, mmToPt, minLabelPtForVenue } = await load("scripts/lib/paper-critic.mjs");
const { resolvePaperTheme, PAPER_THEME_NAMES } = await load("scripts/lib/styles/render-paper.mjs");
const { normalizeIR } = await load("scripts/lib/ir.mjs");
const { buildDiagram } = await load("scripts/build-diagram.mjs");
const { exportTikZ } = await load("scripts/export-tikz.mjs");

let passed = 0;
const ok = (name, detail) => { passed += 1; console.log(`PASS ${name}${detail ? ` | ${detail}` : ""}`); };

// 1. mm -> pt 换算：Nature 单栏 89 / 双栏 183 / 常用 136mm
const EXPECTED_PT = { "nature-single": 252.3, "nature-double": 518.7, "nature-136": 385.5 };
for (const [venue, mm] of Object.entries(NATURE_VENUE_MM)) {
  const got = VENUE_WIDTHS[venue].textWidth;
  const want = EXPECTED_PT[venue];
  assert.ok(Math.abs(got - want) <= 1, `${venue} 版心宽应 ≈${want}pt，实际 ${got}pt（${mm}mm）`);
  assert.equal(mmToPt(mm), want, `${venue} mmToPt(${mm}) 应=${want}`);
}
ok("Nature mm 版心换算正确（89/183/136mm -> 252.3/518.7/385.5pt，±1pt）");

// 2. 主题注册：nature-schematic 可解析；未知名返回 null（不静默回退成错误值）
const pal = resolvePaperTheme("nature-schematic");
assert.ok(pal, "nature-schematic 主题应已注册");
assert.equal(pal.thinStroke, 0.9, "schematic 主题细描边 0.9pt 等效");
assert.equal(pal.zoneStrokeWidth, 0.9, "schematic 分区带细描边 0.9pt");
assert.ok(PAPER_THEME_NAMES.includes("nature-schematic"), "注册表应含 nature-schematic");
assert.equal(resolvePaperTheme("__no-such-theme__"), null, "未知主题名应解析为 null");
ok("主题注册表：nature-schematic 可解析，未知名返回 null");

// 3. IR 规范化：canonical 名与中文别名均保留；未知主题既有回退行为不变
const irCanonical = normalizeIR({ style: "paper", paperTheme: "nature-schematic", nodes: [{ id: "a", label: "X" }], edges: [], containers: [] });
assert.equal(irCanonical.paperTheme, "nature-schematic");
const irAlias = normalizeIR({ style: "paper", paperTheme: "自然示意风", nodes: [{ id: "a", label: "X" }], edges: [], containers: [] });
assert.equal(irAlias.paperTheme, "nature-schematic", "中文别名「自然示意风」应映射到 nature-schematic");
const irUnknown = normalizeIR({ style: "paper", paperTheme: "__nope__", nodes: [{ id: "a", label: "X" }], edges: [], containers: [] });
assert.equal(irUnknown.paperTheme, "neurips", "未知主题既有回退 neurips 行为不变");
ok("IR 规范化：canonical + 别名保留，未知名回退行为不回归");

// 4. Critic 达标字号：Nature mm 版心 7.0pt，其余版心 8.2pt
assert.equal(minLabelPtForVenue("nature-single"), 7.0);
assert.equal(minLabelPtForVenue("nature-double"), 7.0);
assert.equal(minLabelPtForVenue("nature-136"), 7.0);
assert.equal(minLabelPtForVenue("word-a4"), 8.2);
assert.equal(minLabelPtForVenue("neurips"), 8.2);
ok("Critic 达标字号：Nature 版心 7.0pt，既有版心 8.2pt 不变");

// 5. 既有 venue 宽度键未回归
const EXISTING = {
  neurips: 396, iclr: 396, icml: 486, cvpr: 495, acl: 454, aaai: 504,
  "word-a4": 415, "word-a4-25": 454, "word-a4-narrow": 523,
};
for (const [venue, want] of Object.entries(EXISTING)) {
  assert.equal(VENUE_WIDTHS[venue].textWidth, want, `既有 venue ${venue} 宽度被改动：${VENUE_WIDTHS[venue].textWidth} != ${want}`);
}
ok("既有 venue 宽度键全部未变");

// 6. 真跑构建：nature-136 版心 + nature-schematic 主题，xelatex 编译 PDF，门禁 0/0
const makeIR = () => ({
  style: "paper", paperTheme: "nature-schematic", fontFamily: "sans",
  venue: "nature-136", paperKind: "stage-pipeline", layout: "lanes-h", direction: "RIGHT",
  title: "Linux RAS 容错与纠错闭环架构", spine: ["c1", "c2", "c3"],
  containers: [
    { id: "c1", label: "1 监测与纠错", colorIndex: 0 },
    { id: "c2", label: "2 汇聚与研判", colorIndex: 1 },
    { id: "c3", label: "3 分级处置", colorIndex: 2 },
  ],
  nodes: [
    { id: "ecc", label: "ECC SECDED", math: "d_{\\min} = 3", container: "c1" },
    { id: "dram", label: "DRAM 比特翻转", note: "物理位翻转脉冲", kind: "pill", container: "c1" },
    { id: "edac", label: "EDAC 事件捕获", note: "内核 RAS 监控", container: "c1" },
    { id: "feat", label: "特征拼接", note: "CE, MCE", container: "c2" },
    { id: "score", label: "故障风险评分", note: "多特征综合评估", focus: true, container: "c2" },
    { id: "off", label: "Page Offlining", note: "CE 超阈值离线保护", container: "c3", badge: "低危" },
    { id: "sigbus", label: "SIGBUS 隔离", note: "隔离用户坏页", container: "c3", badge: "中危" },
    { id: "panic", label: "Kernel Panic", note: "致命异常转储 vmcore", container: "c3", badge: "高危" },
  ],
  edges: [
    { from: "dram", to: "ecc" }, { from: "ecc", to: "edac", label: "校验" },
    { from: "edac", to: "feat", label: "事件" }, { from: "feat", to: "score" },
    { from: "score", to: "off" }, { from: "score", to: "sigbus" },
    { from: "score", to: "panic", style: "aux" }, { from: "off", to: "ecc", label: "巡检反馈", style: "aux" },
  ],
});

const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-nature-preset-"));
const rep = await buildDiagram(makeIR(), {
  outDir, skipWhiteboardCli: true, latexPdf: true, pptx: false, emitOpenApi: false,
  venue: "nature-136",
});
assert.equal(rep.ok, true, `构建未通过：${JSON.stringify(rep.supportedFixes || [])}`);
assert.equal(rep.gates.geometry.errors, 0, `geometry errors=${rep.gates.geometry.errors}`);
assert.equal(rep.gates.geometry.warnings, 0, `geometry warnings=${rep.gates.geometry.warnings}`);
assert.equal(rep.gates.legacy.errors, 0, `legacy errors=${rep.gates.legacy.errors}`);
assert.equal(rep.gates.legacy.warnings, 0, `legacy warnings=${rep.gates.legacy.warnings}`);
ok("真跑构建门禁 0 error / 0 warning（geometry + legacy；whiteboard 测试环境跳过）");

const tex = rep.publication && rep.publication.tex;
const pdf = rep.publication && rep.publication.pdf;
assert.ok(tex && tex.ok, "figure.tex 导出成功");
assert.ok(pdf && pdf.ok, "figure.pdf 编译成功");
assert.ok(Math.abs(tex.widthPt - 385.5) <= 1, `tex widthPt 应 ≈385.5，实际 ${tex.widthPt}`);
assert.ok(Math.abs(pdf.widthPt - 385.5) <= 1, `pdf widthPt 应 ≈385.5，实际 ${pdf.widthPt}`);
assert.ok(tex.labelPt >= 7.0, `印刷标注字号应 >=7.0pt，实际 ${tex.labelPt}pt`);
assert.ok(fs.existsSync(path.join(outDir, "figure.pdf")), "figure.pdf 应落盘");
assert.ok(fs.existsSync(path.join(outDir, "figure-300dpi.png")), "figure-300dpi.png 应落盘");
ok(`PDF 实测宽 ${pdf.widthPt}pt（136mm 版心 385.5pt），labelPt=${tex.labelPt}pt，min=${tex.minFontPt}pt`);

// Critic 报告口径：venue 识别为 nature-136，目标版心 385.5pt
const critique = JSON.parse(fs.readFileSync(path.join(outDir, "paper-critique.json"), "utf8"));
assert.equal(critique.venue, "nature-136");
assert.ok(Math.abs(critique.targetWidthPt - 385.5) <= 1, `Critic targetWidthPt 应 ≈385.5，实际 ${critique.targetWidthPt}`);
ok("Critic 报告 venue/targetWidthPt 与 nature-136 版心一致");

// 7. word-a4 既有导出口径不受影响：同一布局 Word A4 仍锁定 415pt
const layout = JSON.parse(fs.readFileSync(path.join(outDir, "layout.json"), "utf8"));
const tkWord = exportTikZ(layout, { venue: "word-a4", fontFamily: { latin: "Lexend", cjk: "Microsoft YaHei" } });
assert.equal(tkWord.widthPt, 415, `word-a4 导出宽度应仍为 415pt，实际 ${tkWord.widthPt}`);
ok("word-a4 既有导出口径不回归（415pt）");

console.log(`\n======== v2.15 Nature 示意图预设专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
process.exit(0);
