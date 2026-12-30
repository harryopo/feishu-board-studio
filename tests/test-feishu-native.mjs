#!/usr/bin/env node
// test-feishu-native.mjs — v2.8 飞书原生可编辑节点 + CLI 闭环专项测试
// 运行：node tests/test-feishu-native.mjs [--skip-whiteboard-cli] [--out-dir <dir>]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const load = (rel) => import(pathToFileURL(path.join(SK, rel)).href);

const { buildDiagram } = await load("scripts/build-diagram.mjs");
const { compileFeishuNative, TYPOGRAPHY_PRESETS } = await load("scripts/lib/feishu-native.mjs");
const { checkAuthStatus, maskToken, whiteboardCliToOpenApi, writeWhiteboard, findWhiteboardCliEntry } = await load("scripts/lib/feishu-cli.mjs");

const args = process.argv.slice(2);
const skipWb = args.includes("--skip-whiteboard-cli");
const oi = args.indexOf("--out-dir");
const outRoot = oi >= 0 ? path.resolve(args[oi + 1]) : fs.mkdtempSync(path.join(os.tmpdir(), "fbs-native-tests-"));
fs.mkdirSync(outRoot, { recursive: true });

let allOk = true;
async function tryCase(name, fn) {
  try { const detail = await fn(); allOk = true && allOk; console.log(`PASS ${name}${detail ? ` | ${detail}` : ""}`); }
  catch (e) { allOk = false; console.log(`FAIL ${name} | ${String(e.message || e)}`); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

const ir = JSON.parse(fs.readFileSync(path.join(SK, "evals", "samples", "paper-mllm.ir.json"), "utf8"));
const outDir = path.join(outRoot, "paper-mllm-native");
const rep = await buildDiagram(ir, { outDir, typographyPreset: "academic", skipWhiteboardCli: skipWb, latexPdf: false, pptx: false });
assert(rep.ok, `构建失败：${JSON.stringify(rep.supportedFixes || []).slice(0, 300)}`);
const layout = JSON.parse(fs.readFileSync(path.join(outDir, "layout.json"), "utf8"));
const svgText = fs.readFileSync(path.join(outDir, "diagram.svg"), "utf8");
const openapi = JSON.parse(fs.readFileSync(path.join(outDir, "diagram.openapi.json"), "utf8"));

await tryCase("四重门禁 0/0 且自动产出 diagram.openapi.json", () => {
  assert(rep.gates.geometry.errors === 0 && rep.gates.geometry.warnings === 0, "几何门禁非 0/0");
  assert(Array.isArray(openapi.nodes) && openapi.nodes.length > 0, "openapi 节点为空");
  assert(rep.feishuNative && rep.feishuNative.boundEndpoints > 0, "feishuNative 元数据缺失");
  return `nodes=${openapi.nodes.length} bound=${rep.feishuNative.boundEndpoints}`;
});

await tryCase("原生节点结构合法且 id 唯一（board/v1 契约）", () => {
  const ids = new Set();
  for (const n of openapi.nodes) {
    assert(n.id && !ids.has(n.id), `id 缺失或重复：${n.id}`);
    ids.add(n.id);
    assert(Number.isFinite(n.x) && Number.isFinite(n.y) && n.width > 0 && n.height > 0, `节点 ${n.id} 几何字段非法`);
    assert(["composite_shape", "text_shape", "connector", "svg"].includes(n.type), `未知原生节点类型 ${n.type}`);
    if (n.type === "composite_shape") assert(n.composite_shape && n.composite_shape.type, "composite_shape 缺少形状类型");
    if (n.type === "svg") assert(n.svg && typeof n.svg.svg_code === "string", "svg 节点缺少 svg_code");
    assert(n.locked === false, "节点被锁定，不可编辑");
  }
  return `types=${[...new Set(openapi.nodes.map((n) => n.type))].join("/")}`;
});

await tryCase("connector 端点附着卡片 + 原生三角箭头 + 原生可编辑 captions", () => {
  const cardIds = new Set(openapi.nodes.filter((n) => n.type === "composite_shape").map((n) => n.id));
  const connectors = openapi.nodes.filter((n) => n.type === "connector");
  assert(connectors.length === layout.edges.length, `connector 数 ${connectors.length} ≠ IR 边数 ${layout.edges.length}`);
  for (const c of connectors) {
    const k = c.connector;
    assert(k && k.start && k.end, "connector 缺少 start/end");
    for (const side of ["start", "end"]) {
      const info = k[side];
      assert(!(info.attached_object && info.position), `${side} 同时给出 attached_object 与 position（官方二选一）`);
    }
    assert(k.end.arrow_style === "triangle_arrow", `end.arrow_style 不是 triangle_arrow：${k.end.arrow_style}`);
    assert(k.start.arrow_style === "none", "start.arrow_style 应为 none");
    if (k.start.attached_object) assert(cardIds.has(k.start.attached_object.id), "start 绑定到不存在卡片");
    if (k.end.attached_object) assert(cardIds.has(k.end.attached_object.id), "end 绑定到不存在卡片");
    assert(typeof k.shape === "string", "connector.shape 缺失");
  }
  const withCaptions = connectors.filter((c) => c.connector.captions && c.connector.captions.data && c.connector.captions.data.length);
  assert(withCaptions.length > 0, "带标签连线未生成原生 captions");
  return `connectors=${connectors.length} captions=${withCaptions.length}`;
});

await tryCase("排版预设只使用飞书原生 Text 字段，无 font-family", () => {
  const allowed = new Set(["text", "font_weight", "font_size", "italic", "underline", "line_through", "horizontal_align", "vertical_align", "angle", "text_color", "text_color_type", "text_background_color_type", "theme_text_color_code", "theme_text_background_color_code"]);
  const texts = openapi.nodes.filter((n) => n.text).map((n) => n.text);
  for (const c of openapi.nodes.filter((n) => n.type === "connector" && n.connector.captions)) for (const d of c.connector.captions.data) texts.push(d);
  for (const t of texts) {
    for (const k of Object.keys(t)) assert(allowed.has(k), `出现非原生 Text 字段：${k}`);
    assert(t.font_size >= 14, `字号低于 14px：${t.font_size}`);
    assert(["regular", "bold"].includes(t.font_weight), `非法 font_weight：${t.font_weight}`);
  }
  assert(TYPOGRAPHY_PRESETS.presentation.title.font_size > TYPOGRAPHY_PRESETS.compact.title.font_size, "预设字号梯度错误");
  assert(TYPOGRAPHY_PRESETS.academic.edge.italic === true, "academic 预设未启用变量斜体");
  return `presets=${Object.keys(TYPOGRAPHY_PRESETS).join("/")}`;
});

await tryCase("数学公式转飞书安全纯文本，无豆腐字形", () => {
  const blob = JSON.stringify(openapi);
  assert(!/[₀₁₂₃₄₅₆₇₈₉ₙₜᵢ⁰ᵀ⊗∇∉⊂⊆∅↔]/.test(blob.replace(/svg_code":"[^"]*"/g, "")), "原生文本中含飞书豆腐字字形");
  assert(!blob.includes("\\hat{H}"), "未把 LaTeX 源码转为纯文本");
  return "math -> plain text safe";
});

await tryCase("图标作为独立可选中 svg 节点（平衡 <g> 提取）", async () => {
  const archIr = JSON.parse(fs.readFileSync(path.join(SK, "evals", "samples", "agent-arch.ir.json"), "utf8"));
  const archOut = path.join(outRoot, "agent-arch-native");
  const archRep = await buildDiagram(archIr, { outDir: archOut, skipWhiteboardCli: skipWb, latexPdf: false, pptx: false });
  assert(archRep.ok, "纯架构样例构建失败");
  const archNative = JSON.parse(fs.readFileSync(path.join(archOut, "diagram.openapi.json"), "utf8"));
  const icons = archNative.nodes.filter((n) => n.type === "svg");
  assert(icons.length > 0, "未提取任何图标 svg 节点");
  for (const s of icons) {
    const c = s.svg.svg_code;
    assert(c.startsWith("<svg viewBox=") && c.endsWith("</svg>"), "svg_code 包裹不完整");
    const opens = (c.match(/<g[\s>]/g) || []).length, closes = (c.match(/<\/g>/g) || []).length;
    assert(opens === closes, `<g> 标签不平衡：${opens} vs ${closes}`);
  }
  return `svgIcons=${icons.length}`;
});

await tryCase("whiteboard-cli --to openapi -F data 对照通道输出纯 nodes", () => {
  const cli = findWhiteboardCliEntry();
  assert(cli.ok, "未找到 whiteboard-cli");
  const dst = path.join(outRoot, "svg-converted.openapi.json");
  const r = whiteboardCliToOpenApi(path.join(outDir, "diagram.svg"), dst);
  assert(r.ok && Array.isArray(r.nodes) && r.nodes.length > 0, "对照通道失败");
  assert(!("code" in JSON.parse(fs.readFileSync(dst, "utf8"))), "-F data 应输出纯 nodes（非 wrapper）");
  return `svgNodes=${r.nodes.length}`;
});

await tryCase("安全契约：overwrite 未确认拒绝执行 + token 遮蔽 + 认证状态如实", () => {
  const r = writeWhiteboard({ whiteboardToken: "wbcnTEST1234567890", source: path.join(outDir, "diagram.openapi.json"), overwrite: true, yes: false });
  assert(r.ok === false && r.refused === true, "未确认 overwrite 未被拒绝");
  assert(maskToken("wbcnTEST1234567890") === "wbcnTE****7890", "token 遮蔽失败");
  const auth = checkAuthStatus();
  assert(auth.ok === true && typeof auth.userReady === "boolean", "认证状态未如实返回");
  return `userReady=${auth.userReady} botReady=${auth.botReady}`;
});

await tryCase("CLI 端到端：--check 与 --openapi", () => {
  const check = JSON.parse(execFileSync(process.execPath, [path.join(SK, "scripts", "feishu-publish.mjs"), "--check"], { encoding: "utf8" }));
  assert(check.ok === true && check.auth && check.whiteboardCli, "--check 输出不完整");
  const target = path.join(outRoot, "cli-native");
  const gen = JSON.parse(execFileSync(process.execPath, [
    path.join(SK, "scripts", "feishu-publish.mjs"), "--openapi", path.join(outDir, "layout.json"),
    "--out-dir", target, "--typography-preset", "presentation",
  ], { encoding: "utf8" }));
  assert(gen.ok === true && gen.nativeMeta.typographyPreset === "presentation", "--openapi 失败");
  assert(gen.nativeMeta.boundEndpoints > 0, "CLI 未生成端点绑定");
  return `cliNodes=${gen.nativeMeta.totalNodes}`;
});

console.log(`\n${allOk ? "ALL PASS" : "HAS FAILURES"} | ${outRoot}`);
process.exit(allOk ? 0 : 1);
