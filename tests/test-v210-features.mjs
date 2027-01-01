#!/usr/bin/env node
// test-v210-features.mjs — v2.10.0 新特性专项测试
// 覆盖：去 AI 味语义配色与色板、公式源码泄漏拦截与零源码转换、glyph 三端绘制、公式动词展开拓扑、生图顾问、自带字体资源
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { texToPlain, hasLatexSourceLeak } from "../scripts/lib/math-tex.mjs";
import { latexToUnicodeMath, latexToPptxMathRuns } from "../scripts/export-pptx.mjs";
import { resolveSemanticRole, DUOTONE_PALETTES, buildSemanticLegendItems } from "../scripts/lib/semantic-color.mjs";
import { renderGlyphSvg, renderGlyphTikz, GLYPH_KINDS } from "../scripts/lib/glyphs.mjs";
import { expandFormulaVerbsInIR } from "../scripts/lib/formula-expand.mjs";
import { generateIllustrationSuggestions, formatIllustrationSuggestionsMarkdown } from "../scripts/lib/illustration-advisor.mjs";
import { compileFeishuNative } from "../scripts/lib/feishu-native.mjs";
import { layoutIR } from "../scripts/layout-diagram.mjs";
import { renderIR } from "../scripts/render-ir.mjs";
import { normalizeIR } from "../scripts/lib/ir.mjs";
import { getPaperPalette } from "../scripts/lib/styles/render-paper.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
let passed = 0, failed = 0;
function assert(cond, msg) { if (!cond) throw new Error(String(msg)); }
async function t(name, fn) {
  try { const info = await fn(); passed += 1; console.log(`PASS ${name}${info ? " | " + info : ""}`); }
  catch (e) { failed += 1; console.error(`FAIL ${name} | ${e.stack || e.message}`); }
}

function reachableFrom(edges, startId, targetId) {
  const seen = new Set([startId]);
  const q = [startId];
  while (q.length) {
    const cur = q.shift();
    if (cur === targetId) return true;
    for (const e of edges) {
      if (e.from === cur && !seen.has(e.to)) { seen.add(e.to); q.push(e.to); }
    }
  }
  return false;
}

await t("零源码铁律：嵌套分式/根号/帽子上划线的纯文本兜底与泄漏检测不含宏名或下划线源码", () => {
  const samples = [
    "\\frac{QK^T}{\\sqrt{d_k}}",
    "\\frac{1}{\\sqrt{2\\pi}}e^{-\\frac{x^2}{2}}",
    "d_{\\min} = \\sqrt{d_k}",
    "\\tilde{x} \\leftarrow \\overline{h} + \\hat{W}",
  ];
  for (const s of samples) {
    const plain = texToPlain(s);
    assert(!/[\\{}]/.test(plain) && !/\b(frac|sqrt|tilde|hat|mathrm|text|operatorname)\b/.test(plain), `texToPlain 残留源码：${s} -> ${plain}`);
    assert(!hasLatexSourceLeak(plain), `texToPlain 结果被零源码门禁误判：${plain}`);
    const uni = latexToUnicodeMath(s);
    assert(!/[\\{}]/.test(uni) && !/\b(frac|sqrt|tilde|hat)\b/.test(uni) && !hasLatexSourceLeak(uni), `latexToUnicodeMath 残留源码：${s} -> ${uni}`);
    const runs = latexToPptxMathRuns(s);
    const txt = runs.map((r) => r.text || "").join("");
    assert(!/[\\{}]/.test(txt) && !/\b(frac|sqrt|tilde|hat)\b/.test(txt) && !hasLatexSourceLeak(txt), `PPT math runs 残留宏名：${s} -> ${txt}`);
  }
  for (const dirty of ["fracQK^T", "sqrt(d_k)", "tilde{x}", "hat{W}", "d_min = 3"]) {
    assert(hasLatexSourceLeak(dirty) === true, `零源码门禁漏检脏源码：${dirty}`);
  }
  assert(hasLatexSourceLeak("Page Offlining") === false, "正常英文短语不应误判为源码");
});

await t("去 AI 味语义色板：6 套双色色板无 multiHue 彩虹轮换，语义角色判定准确且图例自解释", () => {
  const keys = ["ink-carmine", "midnight-copper", "forest-ochre", "slate-ultramarine", "earth-wine", "charcoal-vermilion"];
  for (const k of keys) {
    const p = getPaperPalette(k);
    assert(p && p.semantics && p.semantics.focus && p.semantics.recovery && p.semantics.fault, `${k} 色板缺少语义色槽`);
    assert(!p.multiHue, `${k} 不应开启 multiHue 彩虹轮换`);
    const leg = buildSemanticLegendItems([
      { label: "Score", focus: true }, { label: "Kernel Panic" }, { label: "Page Offlining" },
    ], [{ from: "a", to: "b", style: "aux" }], true);
    assert(leg.some((x) => /故障|异常/.test(x.label)) && leg.some((x) => /恢复|保护/.test(x.label)), `${k} 语义图例未解释故障/恢复含义`);
  }
  // 中文别名映射在 normalizeIR 层生效
  const norm = normalizeIR({ style: "paper", paperTheme: "墨黑胭脂", nodes: [{ id: "a", label: "A" }], edges: [] });
  assert(norm.paperTheme === "ink-carmine", `中文别名未映射：${norm.paperTheme}`);
  // 角色判定：动作优先于故障名词、分类器不被名字里的 Fault 误判
  assert(resolveSemanticRole({ label: "Page Offlining" }) === "recovery", "Page Offlining 应为 recovery");
  assert(resolveSemanticRole({ label: "SIGBUS 隔离" }) === "recovery", "SIGBUS 隔离应为 recovery（动作优先）");
  assert(resolveSemanticRole({ label: "Kernel Panic" }) === "fault", "Kernel Panic 应为 fault");
  assert(resolveSemanticRole({ label: "Fault Classifier" }) !== "fault", "Fault Classifier 不应误判为故障结果");
  assert(DUOTONE_PALETTES["midnight-copper"].semanticRoles === true, "midnight-copper 应开启语义角色色");
});

await t("glyph 矢量语义词元：10 种小图 SVG/TikZ 均可输出且不产生额外 rect 填色", () => {
  assert(GLYPH_KINDS.length >= 10, "glyph 种类少于 10");
  for (const kind of GLYPH_KINDS) {
    const svg = renderGlyphSvg(kind, 10, 20, 44, 44, "#28435E", { nodeId: `test_${kind}` });
    assert(svg.includes(`data-icon-for="test_${kind}"`) && svg.length > 80, `${kind} SVG 输出异常`);
    assert(!/<rect\b/.test(svg), `${kind} 内部仍含 <rect>（应全部转 polygon 不占 color-roles 额度）`);
    const colMap = new Map();
    const colNameFn = (hex) => { if (!colMap.has(hex)) colMap.set(hex, `c${colMap.size}`); return colMap.get(hex); };
    const tk = renderGlyphTikz(kind, 10, 20, 30, 30, colNameFn, "#28435E", "#EDF1F5");
    assert(typeof tk === "string" && (tk.includes("\\fill") || tk.includes("\\draw")), `${kind} TikZ 输出异常：${tk.slice(0, 80)}`);
  }
});

await t("公式动词画出来：Norm(Concat(CE, MCE)) 两个动词都画成节点且 CE/MCE 不拆散、结果卡全链路连通", () => {
  const ir = {
    style: "paper", direction: "RIGHT",
    nodes: [
      { id: "in", label: "Feature" },
      { id: "out", label: "故障风险评分", formula: "Score = Norm(Concat(CE, MCE))" },
      { id: "act", label: "Page Offlining" },
    ],
    edges: [{ from: "in", to: "out" }, { from: "out", to: "act" }],
  };
  const res = expandFormulaVerbsInIR(ir);
  const ids = res.nodes.map((n) => n.id);
  assert(new Set(ids).size === ids.length, "展开后出现重复节点 id");
  const labels = res.nodes.map((n) => String(n.label));
  assert(labels.includes("Concat") && labels.includes("Norm"), `两个动词 Concat/Norm 未全部画成节点：${labels.join(",")}`);
  assert(!labels.includes("C") && !labels.includes("E"), "专业缩写 CE 被错误拆成单字母");
  const concatNode = res.nodes.find((n) => n.label === "Concat");
  assert(String(concatNode.note || "").includes("CE") && String(concatNode.note || "").includes("MCE"), `Concat 参数未保留在小注：${concatNode.note}`);
  assert(reachableFrom(res.edges, "in", "out"), "外部入边重定向后从 in 无法到达原结果卡 out");
  assert(reachableFrom(res.edges, "out", "act"), "原结果卡到下游 act 连线丢失");
  for (const e of res.edges) assert(e.from !== e.to, `产生自环边 ${e.from}`);
});

await t("公式动词画出来：label 与根动词同名时不重复建框，Add(Linear(Out), Residual) 入口在最上游 Linear", () => {
  const ir1 = {
    style: "paper",
    nodes: [{ id: "s", label: "Softmax", formula: "Softmax(x)" }],
    edges: [],
  };
  const r1 = expandFormulaVerbsInIR(ir1);
  assert(r1.nodes.filter((n) => String(n.label).includes("Softmax")).length === 1, "同名节点未复用，产生了重复的 Softmax 框");

  const ir = {
    style: "paper", direction: "RIGHT",
    nodes: [
      { id: "src", label: "Attention" },
      { id: "out", label: "融合输出", formula: "Y = Add(Linear(Out), Residual)" },
    ],
    edges: [{ from: "src", to: "out" }],
  };
  const res = expandFormulaVerbsInIR(ir);
  const linearNode = res.nodes.find((n) => n.label === "Linear");
  const addNode = res.nodes.find((n) => n.kind === "op" && n.symbol === "+");
  assert(linearNode && addNode, `Linear 或 (+) 算子未生成：${res.nodes.map((n) => n.label).join(",")}`);
  const srcTargets = res.edges.filter((e) => e.from === "src").map((e) => e.to);
  assert(srcTargets.includes(linearNode.id) && !srcTargets.includes(addNode.id), `外部输入未进入最上游 Linear：src -> ${srcTargets.join(",")}`);
  assert(reachableFrom(res.edges, "src", "out"), "从 src 到融合输出节点拓扑不连通");
  assert(res.edges.some((e) => e.from === addNode.id && e.to === "out"), "末端 (+) 算子未连向原结果节点 out");
});

await t("飞书原生编译：glyph 卡片文字精确排在右侧不压图、公式全为矢量节点、零源码硬门禁", async () => {
  const ir = normalizeIR({
    style: "paper", paperTheme: "midnight-copper", direction: "RIGHT", layout: "spine",
    nodes: [
      { id: "a", label: "DRAM 比特翻转", kind: "pill", glyph: "signal-wave", note: "物理位翻转脉冲" },
      { id: "b", label: "ECC SECDED", glyph: "matrix-heat", formula: "d_{\\min} = 3" },
    ],
    spine: ["a", "b"],
    edges: [{ from: "a", to: "b" }],
  });
  const l = await layoutIR(ir, { engine: "spine" });
  const svg = renderIR(l);
  assert(svg.includes('data-icon-for="b"'), "本地 SVG 未绘制 b 节点的 glyph");
  const native = compileFeishuNative(l, { svgText: svg });
  const allText = native.nodes.filter((n) => n.text && n.text.text).map((n) => n.text.text).join("\n");
  assert(!hasLatexSourceLeak(allText), `飞书原生文本含公式源码：${allText}`);
  const nb = l.nodes.find((n) => n.id === "b");
  const localIds = native.meta.localIds || [];
  const bTitleOverlay = native.nodes.filter((_, i) => String(localIds[i] || "").startsWith("n_lbl_b_txt_"));
  assert(bTitleOverlay.length >= 1, "带 glyph 卡片的标题未生成为顶层精确覆盖文本");
  assert(bTitleOverlay.every((t) => t.x >= nb.x + 58), `带 glyph 卡片标题左边缘未避让左侧小图：tx=${bTitleOverlay[0].x}, cardX=${nb.x}`);
  const glyphSvgIds = localIds.map((id) => String(id)).filter((id) => id.startsWith("svg_n_a") || id.startsWith("svg_n_b"));
  assert(glyphSvgIds.length >= 2, `飞书原生未生成 2 个 glyph 矢量节点（实际 ids=${glyphSvgIds.join(",")}）`);
  const svgCount = native.nodes.filter((n) => n.type === "svg").length;
  assert(svgCount >= 3, `不可展开的等式 formula="d_{min} = 3" 应自动转为卡片 math 矢量公式（svg 总数应 ≥3，实际 ${svgCount}）`);
});

await t("建议生图顾问：具体场景给出中英 Prompt 与无字白底约束，文案不承诺未实现功能", () => {
  const ir = {
    title: "测试系统",
    nodes: [
      { id: "cam", label: "传感器拍摄画面", note: "真实场景样本" },
      { id: "att", label: "Attention Score", note: "attention 权重分布" },
    ],
    edges: [{ from: "cam", to: "att" }],
  };
  const rep = generateIllustrationSuggestions(ir);
  const imgItem = rep.suggestions.find((s) => s.mode === "suggest-image-generation");
  assert(imgItem && /纯白背景/.test(imgItem.promptZh) && /不要出现任何文字/.test(imgItem.promptZh), "生图 Prompt 缺少白底或无字约束");
  const md = formatIllustrationSuggestionsMarkdown(rep);
  assert(md.includes("生图 Prompt") && !md.includes('"image"'), "顾问 Markdown 包含未实现的 image 字段承诺或缺少 Prompt");
});

await t("自带开源字体资源：Lexend 与 Roboto Serif 字体文件及 SIL OFL 1.1 许可齐全", () => {
  const fontDir = path.join(rootDir, "assets", "fonts", "paperdraw");
  const must = ["Lexend-Regular.ttf", "Lexend-SemiBold.ttf", "Lexend-Bold.ttf", "RobotoSerif-Regular.ttf", "RobotoSerif-Italic.ttf", "Lexend-OFL.txt", "RobotoSerif-OFL.txt"];
  for (const f of must) {
    const p = path.join(fontDir, f);
    assert(fs.existsSync(p) && fs.statSync(p).size > 200, `缺失字体或许可文件：${f}`);
  }
});

console.log(`\n======== v2.10 专项测试汇总：${failed === 0 ? "ALL PASS" : "HAS FAILURES"} (${passed}/${passed + failed}) ========`);
process.exit(failed === 0 ? 0 : 1);
