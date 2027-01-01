#!/usr/bin/env node
// test-paper.mjs — 学术论文范式（paper）v2.6 专项测试：6 大骨架绿测 + 门禁/Critic/导出红绿契约
// 运行：node tests/test-paper.mjs [--skip-whiteboard-cli] [--out-dir <dir>]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const load = (rel) => import(pathToFileURL(path.join(SK, rel)).href);

const { buildDiagram } = await load("scripts/build-diagram.mjs");
const { verifySvg } = await load("scripts/verify-geometry.mjs");
const { critiquePaperLayout } = await load("scripts/lib/paper-critic.mjs");
const { computeMetrics } = await load("scripts/lib/score-layout.mjs");
const { findLatexTools, parseLatexCompileLog, parseOverfullLog, buildLatexFontLines } = await load("scripts/export-tikz.mjs");
const pptxMod = await load("scripts/export-pptx.mjs");
const { sanitizeTexInput, measureMath, hasMathJax } = await load("scripts/lib/math-tex.mjs");

const args = process.argv.slice(2);
const skipWb = args.includes("--skip-whiteboard-cli");
const oi = args.indexOf("--out-dir");
const outRoot = oi >= 0 ? path.resolve(args[oi + 1]) : fs.mkdtempSync(path.join(os.tmpdir(), "fbs-paper-tests-"));
fs.mkdirSync(outRoot, { recursive: true });

let allOk = true;
const results = [];
function record(name, ok, detail = "") {
  results.push({ name, ok, detail });
  if (!ok) allOk = false;
  console.log(`${ok ? "PASS" : "FAIL"} ${name}${detail ? ` | ${detail}` : ""}`);
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

// 极简 ZIP 读取器（校验 PPTX 是合法 OpenXML zip 且含原生形状与文字）
function readZipEntry(buf, wanted) {
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65558); i -= 1) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("非法 ZIP：未找到 EOCD");
  const count = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < count; n += 1) {
    if (buf.readUInt32LE(off) !== 0x02014b50) throw new Error("ZIP 中央目录损坏");
    const method = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28), extraLen = buf.readUInt16LE(off + 30), commentLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const name = buf.toString("utf8", off + 46, off + 46 + nameLen);
    if (name === wanted) {
      const lNameLen = buf.readUInt16LE(localOff + 26), lExtraLen = buf.readUInt16LE(localOff + 28);
      const dataStart = localOff + 30 + lNameLen + lExtraLen;
      const data = buf.subarray(dataStart, dataStart + compSize);
      return method === 8 ? zlib.inflateRawSync(data) : Buffer.from(data);
    }
    off += 46 + nameLen + extraLen + commentLen;
  }
  throw new Error(`ZIP 中未找到 ${wanted}`);
}

const GREEN_NAMES = [
  "paper-mllm", "paper-unet", "paper-transformer", "paper-contrast", "paper-resnet", "paper-mosaic",
];
const built = new Map();
const tools = findLatexTools();
const hasTeX = Boolean(tools.pdflatex || tools.xelatex);
console.log(`环境：MathJax=${hasMathJax()} LaTeX=${hasTeX ? (tools.pdflatex || tools.xelatex) : "未检测到（跳过真实编译断言）"} whiteboard-cli=${skipWb ? "skipped" : "enabled"}`);

// ========== 1. 六骨架绿样张端到端 ==========
for (const name of GREEN_NAMES) {
  const irPath = path.join(SK, "evals", "samples", `${name}.ir.json`);
  const ir = JSON.parse(fs.readFileSync(irPath, "utf8"));
  const outDir = path.join(outRoot, name);
  const t0 = Date.now();
  try {
    const rep = await buildDiagram(ir, { outDir, previewPng: true, skipWhiteboardCli: skipWb });
    assert(rep.ok === true, `buildDiagram 失败：${JSON.stringify(rep.supportedFixes || []).slice(0, 200)}`);
    assert(rep.gates.geometry.errors === 0 && rep.gates.geometry.warnings === 0, `geometry 门禁非 0/0：${JSON.stringify(rep.gates.geometry)}`);
    assert(rep.gates.legacy.ok !== false && (rep.gates.legacy.errors || 0) === 0 && (rep.gates.legacy.warnings || 0) === 0, "legacy 门禁非 0/0");
    if (!skipWb) assert(rep.gates.whiteboard.ok === true && rep.gates.whiteboard.errors === 0 && rep.gates.whiteboard.warnings === 0, "whiteboard-cli 非 0/0");
    assert(rep.paperCritic.score >= 85, `Critic 分数低于 85：${rep.paperCritic.score}`);
    assert(rep.fidelityLedger.autoEdgesAdded === 0 && rep.fidelityLedger.removedTransitiveEdges.length === 0, "忠实性台账出现自动补边或传递约简删边");

    // 出版导出文件
    for (const fn of ["figure.tex", "diagram.pptx", "paper-critique.json", "layout.json"]) {
      assert(fs.existsSync(path.join(outDir, fn)), `缺少产物 ${fn}`);
    }
    const texText = fs.readFileSync(path.join(outDir, "figure.tex"), "utf8");
    assert(texText.includes("\\begin{tikzpicture}") && texText.includes("\\end{tikzpicture}"), "figure.tex 缺少 tikzpicture 环境");
    assert(!texText.includes("undefined") && !texText.includes("NaN"), "figure.tex 含 undefined/NaN");

    // PPTX zip 完整性与原生形状检查
    const pptxBuf = fs.readFileSync(path.join(outDir, "diagram.pptx"));
    assert(pptxBuf[0] === 0x50 && pptxBuf[1] === 0x4b, "pptx 非 ZIP/PK 文件");
    const slideXml = readZipEntry(pptxBuf, "ppt/slides/slide1.xml").toString("utf8");
    assert(slideXml.includes("<p:sp") && slideXml.includes("<a:t>"), "slide1.xml 不含原生形状或文字");

    // LaTeX 编译质量（有 LaTeX 环境时强制验证）
    if (hasTeX) {
      const pdf = rep.publication && rep.publication.pdf;
      assert(pdf && pdf.ok === true, `figure.pdf 编译未成功：${JSON.stringify(pdf)}`);
      assert(pdf.pages === 1, `figure.pdf 页数应为 1，实际 ${pdf.pages}`);
      assert(pdf.overfullCount === 0, `figure.pdf 有 ${pdf.overfullCount} 个 Overfull hbox`);
      assert(Array.isArray(pdf.fitViolations) && pdf.fitViolations.length === 0, `TeX 实测文字超框：${JSON.stringify(pdf.fitViolations)}`);
      assert(rep.publication.tex.minFontPt >= 6, `导出最小字号 < 6pt：${rep.publication.tex.minFontPt}`);
      assert(fs.existsSync(path.join(outDir, "figure.pdf")), "磁盘缺少 figure.pdf");
    }
    const layout = JSON.parse(fs.readFileSync(path.join(outDir, "layout.json"), "utf8"));
    built.set(name, { ir, rep, outDir, layout });
    record(`绿样张 ${name}（四重门禁+Critic+出版导出）`, true, `score=${rep.paperCritic.score} engine=${rep.engine} pdf=${hasTeX ? `${rep.publication.pdf.widthPt}x${rep.publication.pdf.heightPt}pt` : "skip"} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  } catch (e) {
    record(`绿样张 ${name}`, false, String(e.message || e).slice(0, 400));
  }
}

// ========== 2. PPTX 手改保护契约 ==========
try {
  const base = built.get("paper-unet") || built.values().next().value;
  assert(base, "没有可用于 PPTX 保护测试的已构建样张");
  const pptxPath = path.join(base.outDir, "diagram.pptx");
  const sentinel = Buffer.from("USER_HAND_EDITED_PPTX_SENTINEL");
  fs.writeFileSync(pptxPath, sentinel);
  const hBefore = sha256(pptxPath);
  const script = path.join(SK, "scripts", "export-publication.mjs");
  const outNoPdf = execFileSync(process.execPath, [script, path.join(base.outDir, "layout.json"), "--out-dir", base.outDir, "--venue", "neurips", "--no-pdf"], { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
  const j = JSON.parse(outNoPdf.slice(outNoPdf.indexOf("{")));
  assert(j.pptx && j.pptx.protectedExisting === true, "重导出未保护已存在的 PPTX");
  assert(sha256(pptxPath) === hBefore, "已有 PPTX 被覆盖改写（SHA256 改变）");
  assert(fs.existsSync(path.join(base.outDir, "diagram.generated.pptx")), "未生成 diagram.generated.pptx");
  // --force-pptx 显式覆盖后应恢复合法 zip
  execFileSync(process.execPath, [script, path.join(base.outDir, "layout.json"), "--out-dir", base.outDir, "--venue", "neurips", "--no-pdf", "--force-pptx"], { encoding: "utf8" });
  const afterBuf = fs.readFileSync(pptxPath);
  assert(afterBuf[0] === 0x50 && afterBuf[1] === 0x4b, "--force-pptx 后未恢复有效 pptx");
  record("PPTX 手改保护（不覆盖旧文件 → 另存 .generated.pptx → --force 覆盖）", true);
} catch (e) {
  record("PPTX 手改保护", false, String(e.message || e).slice(0, 300));
}

// ========== 3. Paper Critic 评分单调性与 Tier 1 否决红测 ==========
try {
  const base = built.get("paper-contrast") || built.values().next().value;
  assert(base, "缺少 Critic 基线样张");
  const L0 = JSON.parse(JSON.stringify(base.layout));
  const c0 = critiquePaperLayout(L0, { ir: base.ir, venue: "cvpr" });
  assert(c0.tier1.passed === true && c0.tier2.total >= 85, `基准 Critic 未达标：${c0.tier2.total}`);

  // A. 无重叠的纵向拉伸（破坏宽高比与印刷高度）→ Tier 1 仍过，Tier 2 总分显著下降
  const Ls = JSON.parse(JSON.stringify(L0));
  const kY = 2.4;
  for (const n of Ls.nodes) { n.y = Math.round(n.y * kY); }
  for (const c of Ls.containers) { c.y = Math.round(c.y * kY); c.h = Math.round(c.h * kY); }
  for (const e of Ls.edges) {
    e.points = e.points.map(([x, y]) => [x, Math.round(y * kY)]);
    if (e.labelBox) e.labelBox = { ...e.labelBox, y: Math.round(e.labelBox.y * kY) };
  }
  Ls.metrics = computeMetrics(Ls.nodes, Ls.edges.filter((e) => !e.isBranch), Ls.containers);
  const cs = critiquePaperLayout(Ls, { ir: base.ir, venue: "cvpr" });
  assert(cs.tier2.total < c0.tier2.total - 4, `纵向拉伸后 Critic 分数未显著下降（${c0.tier2.total} → ${cs.tier2.total}）`);

  // B. 节点重叠 → Tier 1 硬否决（PaperBanana 可读性一票否决）
  const Lb = JSON.parse(JSON.stringify(L0));
  Lb.nodes[1].x = Lb.nodes[0].x + 12; Lb.nodes[1].y = Lb.nodes[0].y + 8;
  Lb.metrics = computeMetrics(Lb.nodes, Lb.edges.filter((e) => !e.isBranch), Lb.containers);
  const cb = critiquePaperLayout(Lb, { ir: base.ir, venue: "cvpr" });
  assert(cb.tier1.passed === false && cb.tier2.total === 0 && cb.tier1.vetoes.length > 0, "节点重叠未触发 Tier 1 否决");

  // C. 长句超载 → 简洁性红旗 + 简洁性分下降
  const Lw = JSON.parse(JSON.stringify(L0));
  const txtNode = Lw.nodes.find((n) => n.kind !== "tokens" && n.kind !== "op");
  txtNode.note = "This module performs a comprehensive transformation over all of the input representations using a complex nonlinear projection pipeline";
  const cw = critiquePaperLayout(Lw, { ir: base.ir, venue: "cvpr" });
  assert(cw.concisenessRedFlags.length >= 1 && cw.tier2.conciseness < c0.tier2.conciseness, "长句超载未触发简洁性红旗扣分");

  record("Critic 单调性与两级否决红测（拉伸扣分、重叠一票否决、长句红旗）", true, `good=${c0.tier2.total} stretched=${cs.tier2.total}`);
} catch (e) {
  record("Critic 单调性与两级否决红测", false, String(e.message || e).slice(0, 300));
}

// ========== 4. 豆腐字符硬门禁红测 + $...$ 正例渲染 ==========
try {
  const base = built.values().next().value;
  const svg = fs.readFileSync(base.rep.svgPath, "utf8");
  const badSvg = svg.replace("</svg>", `<text x="60" y="${base.layout.height - 60}" font-size="14" fill="#1E293B">x₁ ⊗ ∇</text>\n</svg>`);
  const badPath = path.join(outRoot, "red-tofu.svg");
  fs.writeFileSync(badPath, badSvg);
  const v = await verifySvg(badPath, { noDom: true, layout: base.layout });
  assert(v.errors.some((e) => e.check === "unsupported-glyph"), "未命中 unsupported-glyph 门禁");
  // 同一语义用 $...$ 写法应走 MathJax 矢量组而非豆腐字符文本
  const { renderPaperIR } = await load("scripts/lib/styles/render-paper.mjs");
  const miniLayout = {
    style: "paper", paperTheme: "neurips", width: 500, height: 300, nodes: [
      { id: "n1", label: "State $x_1$", math: "\\mathcal{L}", x: 60, y: 80, w: 180, h: 72, kind: "card", icon: "box", hasExplicitIcon: false },
      { id: "op1", kind: "op", symbol: "⊗", x: 320, y: 80, w: 52, h: 52 },
    ], containers: [], edges: [], freeTexts: [],
  };
  const goodSvg = renderPaperIR(miniLayout);
  assert(goodSvg.includes("data-math=") && !goodSvg.includes(">x₁<") && !goodSvg.includes("mathcal"), "数学符号未走矢量路径或泄漏了源码字符串");
  record("豆腐字形硬门禁红测（x₁/⊗ 拦截 + $...$/⊗ 矢量渲染正例）", true);
} catch (e) {
  record("豆腐字形门禁与公式矢量渲染测试", false, String(e.message || e).slice(0, 300));
}

// ========== 5. TeX 反斜杠容错修复单测 ==========
try {
  assert(sanitizeTexInput("\u0009heta") === "\\theta", "\\theta 被吞成 TAB 未恢复：" + JSON.stringify(sanitizeTexInput("\u0009heta")));
  assert(sanitizeTexInput("\u0009imes") === "\\times", "\\times 未恢复");
  assert(sanitizeTexInput("mathcal{L}") === "\\mathcal{L}", "漏反斜杠的 mathcal{ 未恢复");
  assert(sanitizeTexInput("frac{a}{b}") === "\\frac{a}{b}", "漏反斜杠的 frac{ 未恢复");
  if (hasMathJax()) {
    const m = measureMath("mathcal{L}_{\\mathrm{CE}}", 14);
    assert(!m.fallback, "修复后的公式仍走降级文本路径");
  }
  record("TeX 反斜杠丢失容错恢复测试", true);
} catch (e) {
  record("TeX 反斜杠容错测试", false, String(e.message || e).slice(0, 300));
}

// ========== 6. 跨会场与单栏重导出（无需重画白版） ==========
try {
  const base = built.get("paper-unet") || built.values().next().value;
  assert(base, "缺少 layout.json 样张");
  const script = path.join(SK, "scripts", "export-publication.mjs");
  const dA = path.join(outRoot, "reexport-neurips");
  const dB = path.join(outRoot, "reexport-cvpr-single");
  const argsCommon = [script, path.join(base.outDir, "layout.json"), "--no-pptx"];
  const run = (oArgs) => {
    const out = execFileSync(process.execPath, [...argsCommon, ...oArgs], { encoding: "utf8", maxBuffer: 10 * 1024 * 1024 });
    return JSON.parse(out.slice(out.indexOf("{")));
  };
  const rA = run(["--out-dir", dA, "--venue", "neurips", "--column", "double"]);
  const rB = run(["--out-dir", dB, "--venue", "cvpr", "--column", "single"]);
  assert(Math.abs(rA.tex.widthPt - 396) <= 3, `NeurIPS 全宽重导出宽度不是约 396pt：${rA.tex.widthPt}`);
  // CVPR 单栏 237pt：U-Net 横向含左臂/瓶颈/右臂/输出多列，在 6pt 硬下限处若最小本体宽超过 237pt，导出器必须诚实保框不缩字并输出更小尺寸+提示
  assert(rB.tex.minFontPt >= 6, "单栏重导出字号跌破 6pt 硬下限");
  assert(rB.tex.widthPt < rA.tex.widthPt - 40, `切到单栏后宽度未显著收窄：${rB.tex.widthPt} vs ${rA.tex.widthPt}`);
  assert(rB.tex.widthPt <= 237 * 1.2, `单栏宽度偏离目标过多且无收敛：${rB.tex.widthPt}`);
  if (hasTeX) {
    assert(rA.pdf && rA.pdf.ok && rA.pdf.fitViolations.length === 0, "NeurIPS 重导出 PDF 不合格");
    assert(rB.pdf && rB.pdf.ok && rB.pdf.fitViolations.length === 0, "CVPR 单栏重导出 PDF 不合格");
  }
  record("跨会场与单栏重导出（NeurIPS 396pt vs CVPR 单栏 237pt，字号 ≥6pt）", true, `A=${rA.tex.widthPt}pt B=${rB.tex.widthPt}pt`);
} catch (e) {
  record("跨会场与单栏重导出", false, String(e.message || e).slice(0, 300));
}

try {
  const { exportTikZ } = await import(pathToFileURL(path.join(SK, "scripts", "export-tikz.mjs")).href);
  const { layoutIR } = await import(pathToFileURL(path.join(SK, "scripts", "layout-diagram.mjs")).href);
  // 构造容器顶边上方合并长走廊的几何：上层节点底 y=80，容器顶 c.y=140，容器内首卡顶 y=192（[80,192] 为同一非节点 run）。
  // 旧逻辑仅按整个 run 保护 (P+14)，[140,192] 只分到约一半高度导致标题压进首卡；新逻辑按区间精确补足 header 带。
  const layout = await layoutIR({
    style: "paper", paperTheme: "neurips", layout: "spine", direction: "RIGHT",
    title: "Header guard",
    nodes: [
      { id: "u1", label: "Encoder" },
      { id: "u2", label: "Decoder" },
      { id: "offl", label: "Page Offlining", note: "CE 超阈页离线", container: "s_rec" },
      { id: "sigb", label: "SIGBUS Isolation", note: "UE 隔离用户坏页", container: "s_rec" },
    ],
    containers: [{ id: "s_rec", label: "Recovery Actions" }],
    spine: ["u1", "u2", "s_rec"],
    edges: [{ from: "u1", to: "u2" }, { from: "u2", to: "offl" }, { from: "u2", to: "sigb" }],
  }, { engine: "spine" });
  const details = [];
  for (const venue of ["neurips", "icml", "cvpr"]) {
    for (const fp of [7.5, 6.5, 6]) {
      const r = exportTikZ(layout, { venue, column: "double", fontSizePt: fp });
      for (const z of r.zoneHeaderClearances || []) {
        assert(z.minClearancePt >= 2, `${venue} fontPt=${fp} 容器 ${z.containerId} 标题净距不足（重叠风险）：minClearancePt=${z.minClearancePt}`);
      }
      details.push(`${venue}@${fp}:${(r.zoneHeaderClearances || [])[0]?.minClearancePt}pt`);
    }
  }
  record("容器标题专属带映射保护：长走廊合并下 PDF 标题不压首卡（9 组会场×字号净距全 ≥2pt）", true, details.slice(0, 3).join(", "));
} catch (e) {
  record("容器标题专属带映射保护", false, String(e.message || e).slice(0, 300));
}

try {
  const ac = buildLatexFontLines("academic", true);
  assert(ac.requiresXeTeX === true && ac.lines.some((l) => l.includes("XITSMath-Regular.otf")) && ac.lines.some((l) => l.includes("SimSun")) && !ac.lines.some((l) => l.includes("helvet")), "academic 预设应包含 XITS/XITSMath/SimSun 且不含 helvet");
  const ts = buildLatexFontLines("times", true);
  assert(ts.requiresXeTeX === true && ts.lines.some((l) => l.includes("Times New Roman")) && !ts.lines.some((l) => l.includes("unicode-math")), "times 预设应含 Times New Roman 且不加载 unicode-math");
  const sn = buildLatexFontLines("sans", true);
  assert(sn.requiresXeTeX === true && sn.lines.some((l) => l.includes("setsansfont")) && sn.lines.some((l) => l.includes("CJKsansfont")), "sans 预设在 XeTeX 下应使用 setsansfont 与 CJKsansfont 黑体");

  const log = "./main.tex:42: Undefined control sequence.\n<argument> \\badcmd\n\n./main.tex:58: Missing $ inserted.\nOverfull \\hbox (12.5pt) too wide in paragraph at lines 61--63\n";
  const ds = parseLatexCompileLog(log, Array.from({ length: 70 }, (_, i) => "row " + (i + 1)));
  assert(ds.length === 2 && ds[0].line === 42 && ds[0].message.includes("Undefined control sequence") && ds[0].hint.length > 5, "parseLatexCompileLog 解析失败：" + JSON.stringify(ds));
  const ov = parseOverfullLog(log);
  assert(ov.length === 1 && ov[0].widthPt === 12.5 && ov[0].startLine === 61 && ov[0].endLine === 63, "parseOverfullLog 解析失败：" + JSON.stringify(ov));

  const r1 = pptxMod.latexToPptxMathRuns("d_{\\min} = 3", { fontSize: 14 });
  assert(r1.some((r) => r.text === "min" && r.options.subscript === true && r.options.italic === false), "d_{\\min} 未生成 subscript 下标：" + JSON.stringify(r1));
  const r2 = pptxMod.latexToPptxMathRuns("\\lambda_{\\mathrm{CE}} > \\theta", { fontSize: 14 });
  const flat = r2.map((r) => r.text).join("");
  assert(!flat.includes("_") && !flat.includes("\\") && flat.includes("λ") && flat.includes("θ"), "希腊字母下标转义失败：" + flat);
  assert(r2.some((r) => r.text === "CE" && r.options.subscript === true), "CE 应为下标 run");
  const r3 = pptxMod.latexToPptxMathRuns("\\hat{H}", { fontSize: 14 });
  assert(r3.map((r) => r.text).join("").includes("̂"), "\\hat{H} 组合帽丢失");

  // 新配色体系：色板白名单与别名、纯黑白灰零彩色、单色明度梯度与自定义主色
  const { normalizeIR } = await load("scripts/lib/ir.mjs");
  const { generateMonochromePalette, getPaperCardStyle, getPaperPalette } = await load("scripts/lib/styles/render-paper.mjs");
  for (const [input, expect] of [["grayscale", "grayscale"], ["nature", "nature"], ["science", "science"], ["jama", "jama"], ["okabe-ito", "okabe-ito"], ["mono-blue", "mono-blue"], ["黑白灰", "grayscale"], ["npg", "nature"]]) {
    const ir = normalizeIR({ style: "paper", paperTheme: input, nodes: [{ id: "a", label: "A" }], edges: [] });
    assert(ir.paperTheme === expect, `paperTheme=${input} 应解析为 ${expect}，实际 ${ir.paperTheme}`);
  }
  const gPal = getPaperPalette("grayscale");
  const nearNeutral = (hex) => { const s = hex.replace("#", ""); const [r, g, b] = [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); return Math.max(r, g, b) - Math.min(r, g, b) <= 8; };
  assert(nearNeutral(gPal.focus.stroke) && nearNeutral(gPal.focus.fill) && Object.values(gPal.tints).every((t) => nearNeutral(t.fill) && nearNeutral(t.stroke)), "grayscale 色板不得含彩色焦点或偏色描边");

  const customIr = normalizeIR({ style: "paper", themeColor: "#9F1239", nodes: [{ id: "n1", label: "A" }, { id: "n2", label: "B" }], edges: [] });
  assert(customIr.paperTheme === "custom-mono" && customIr.customPalette && customIr.customPalette.monochrome === true, "自定义 themeColor 应生成 monochrome customPalette");
  const fillA = getPaperCardStyle({ ...customIr.nodes[0], x: 30, w: 120 }, { ...customIr, width: 600 }).fill;
  const fillB = getPaperCardStyle({ ...customIr.nodes[1], x: 460, w: 120 }, { ...customIr, width: 600 }).fill;
  assert(fillA !== fillB && generateMonochromePalette("not-a-color").sourceHex === "#2563EB", "单色梯度沿阅读方向由浅入深应有不同明度底色，非法 HEX 应回退 #2563EB");

  const cfLines = buildLatexFontLines({ latin: "Arial", cjk: "KaiTi" }, true);
  assert(cfLines.requiresXeTeX && cfLines.lines.some((l) => l.includes("Arial")) && cfLines.lines.some((l) => l.includes("KaiTi")), "自定义字体对象 {latin,cjk} 应生成对应 fontspec preamble");

  const cp = buildLatexFontLines("campus", true);
  assert(cp.requiresXeTeX && cp.lines.some((l) => l.includes("Times New Roman")) && cp.lines.some((l) => l.includes("Microsoft YaHei")), "campus 预设应为 Times New Roman + Microsoft YaHei");
  const { applyAcademicPreset, ACADEMIC_PRESETS } = await load("scripts/build-diagram.mjs");
  assert(Object.keys(ACADEMIC_PRESETS).length === 5 && ACADEMIC_PRESETS["nature-schematic"], "应有 5 套学术版式套餐（含 v2.15 nature-schematic）");
  const merged1 = applyAcademicPreset({ academicPreset: "campus-tnr-hei", style: "paper" }, {});
  assert(merged1.fontFamily === "campus" && merged1.paperTheme === "office", "academicPreset 未正确注入默认字体与色板");
  const merged2 = applyAcademicPreset({ academicPreset: "campus-tnr-hei", fontFamily: "sans" }, {});
  assert(merged2.fontFamily === "sans", "用户显式 fontFamily 应优先于套餐默认值");

  // 真实 xelatex 编译验证字体确实生效（防止 preamble 写对但 xeCJK/fontspec 静默回退）
  if (findLatexTools().xelatex) {
    const { compileTikzToPdf } = await load("scripts/export-tikz.mjs");
    const osMod = await import("node:os");
    const tmpPdf = path.join(osMod.tmpdir(), `fbs-font-verify-${Date.now()}.pdf`);
    const miniTex = "\\begin{tikzpicture}\\node at (0,0) {\\fontsize{12}{14}\\selectfont\\bfseries DRAM 测试};\\end{tikzpicture}";
    const cSans = compileTikzToPdf(miniTex, tmpPdf, { fontFamily: "sans" });
    const cCamp = compileTikzToPdf(miniTex, tmpPdf, { fontFamily: "campus" });
    assert(cSans.ok && cSans.resolvedMainFont && /Arial|Helvetica|TGYF|TeXGyreHeros/i.test(cSans.resolvedMainFont), "sans 实际生效西文字体应是无衬线 Arial/Helvetica，实测：" + JSON.stringify(cSans.resolvedMainFont));
    assert(cCamp.ok && cCamp.resolvedMainFont && /Times/i.test(cCamp.resolvedMainFont), "campus 实际生效西文字体应为 Times，实测：" + JSON.stringify(cCamp.resolvedMainFont));
    try { fs.unlinkSync(tmpPdf); } catch {}
  }
  record("学术字体预设 / 编译日志结构化诊断 / PPT 原生上下标 runs", true, "academic+times+sans, 2 diags + overfull, 3 math run cases");
} catch (e) {
  record("学术字体预设 / 编译诊断 / PPT 上下标", false, String(e.message || e).slice(0, 300));
}

console.log(`\n======== Paper 范式测试汇总：${allOk ? "ALL PASS" : "HAS FAILURES"} (${results.filter((r) => r.ok).length}/${results.length}) ========`);
if (!allOk) process.exit(1);
