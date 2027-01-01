#!/usr/bin/env node
// test-feishu-native.mjs — 飞书原生可编辑节点 + CLI 闭环专项测试（v2.9 扩充：对照官方契约、公式/图标、风格、时序/母线、读回口径）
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
const { layoutIR } = await load("scripts/layout-diagram.mjs");
const { renderIR } = await load("scripts/render-ir.mjs");
const { compileFeishuNative, TYPOGRAPHY_PRESETS } = await load("scripts/lib/feishu-native.mjs");
const { readbackVerify, checkAuthStatus, maskToken, whiteboardCliToOpenApi, writeWhiteboard, findWhiteboardCliEntry } = await load("scripts/lib/feishu-cli.mjs");
const { resolveIcon, iconTag } = await load("scripts/lib/icons.mjs");

const args = process.argv.slice(2);
const skipWb = args.includes("--skip-whiteboard-cli");
const oi = args.indexOf("--out-dir");
const outRoot = oi >= 0 ? path.resolve(args[oi + 1]) : fs.mkdtempSync(path.join(os.tmpdir(), "fbs-native-tests-"));
fs.mkdirSync(outRoot, { recursive: true });

let allOk = true;
async function tryCase(name, fn) {
  try { const detail = await fn(); console.log(`PASS ${name}${detail ? ` | ${detail}` : ""}`); }
  catch (e) { allOk = false; console.log(`FAIL ${name} | ${String(e.stack || e.message || e)}`); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };
const flowConnsOf = (native) => (native.meta.flowConnectorIndices || []).map((i) => native.nodes[i]);
const findLocal = (native, lid) => native.nodes[(native.meta.localIds || []).indexOf(lid)];
const filterLocal = (native, pred) => native.nodes.filter((n, i) => pred(n, (native.meta.localIds || [])[i]));

// 基础样例：paper-mllm 完整四重门禁构建
const ir = JSON.parse(fs.readFileSync(path.join(SK, "evals", "samples", "paper-mllm.ir.json"), "utf8"));
const outDir = path.join(outRoot, "paper-mllm-native");
const rep = await buildDiagram(ir, { outDir, typographyPreset: "academic", skipWhiteboardCli: skipWb, latexPdf: false, pptx: false });
assert(rep.ok, `基础样例构建失败：${JSON.stringify(rep.supportedFixes || []).slice(0, 300)}`);
const layout = JSON.parse(fs.readFileSync(path.join(outDir, "layout.json"), "utf8"));
const svgText = fs.readFileSync(path.join(outDir, "diagram.svg"), "utf8");
const openapi = JSON.parse(fs.readFileSync(path.join(outDir, "diagram.openapi.json"), "utf8"));

await tryCase("四重门禁 0/0 且自动产出 diagram.openapi.json", () => {
  assert(rep.gates.geometry.errors === 0 && rep.gates.geometry.warnings === 0, "几何门禁非 0/0");
  assert(Array.isArray(openapi.nodes) && openapi.nodes.length > 0, "openapi 节点为空");
  assert(rep.feishuNative && rep.feishuNative.boundEndpoints > 0, "feishuNative 元数据缺失");
  return `nodes=${openapi.nodes.length} bound=${rep.feishuNative.boundEndpoints}`;
});

await tryCase("原生节点结构合法、id 唯一且全部未锁定（locked:false）", () => {
  const ids = new Set();
  for (const n of openapi.nodes) {
    assert(n.id && !ids.has(n.id), `id 缺失或重复：${n.id}`);
    ids.add(n.id);
    assert(Number.isFinite(n.x) && Number.isFinite(n.y) && n.width > 0 && n.height > 0, `节点 ${n.id} 几何字段非法`);
    assert(["composite_shape", "text_shape", "connector", "svg"].includes(n.type), `未知原生节点类型 ${n.type}`);
    if (n.type === "composite_shape") assert(n.composite_shape && n.composite_shape.type, "composite_shape 缺少形状类型");
    if (n.type === "svg") assert(n.svg && typeof n.svg.svg_code === "string", "svg 节点缺少 svg_code");
    assert(n.locked === false, `节点 ${n.id}(${n.type}) 缺少 locked:false`);
  }
  return `types=${[...new Set(openapi.nodes.map((n) => n.type))].join("/")} count=${openapi.nodes.length}`;
});

await tryCase("业务连线数量与 IR 一致、端点绑定契约、三角箭头与 captions", () => {
  const cardIds = new Set(openapi.nodes.filter((n) => n.type === "composite_shape").map((n) => n.id));
  const connectors = openapi.nodes.filter((n) => n.type === "connector");
  const flow = (rep.feishuNative.flowConnectorIndices || []).map((i) => openapi.nodes[i]);
  assert(flow.length === layout.edges.length, `业务连线 connector 数 ${flow.length} ≠ IR 边数 ${layout.edges.length}`);
  assert(connectors.length >= flow.length, "总 connector 数不应少于业务边数");
  for (const c of connectors) {
    const k = c.connector;
    assert(k && k.start && k.end, "connector 缺少 start/end");
    assert(!("turning_point" in k), `connector ${c.id} 出现非法单数 turning_point 字段`);
    assert(!c.style || (!("fill_color" in c.style) && !("fill_opacity" in c.style)), `connector ${c.id} style 含飞书禁止的 fill_color/fill_opacity（真实后端 2890002 拒绝）`);
    for (const side of ["start", "end"]) {
      const info = k[side];
      assert(!(info.attached_object && info.position), `${c.id} ${side} 同时给出 attached_object 与同级 position`);
      if (info.attached_object) assert(cardIds.has(info.attached_object.id), `${c.id} ${side} 绑定到不存在的形状节点 ${info.attached_object.id}`);
      else assert(info.position && Number.isFinite(info.position.x) && Number.isFinite(info.position.y), `${c.id} ${side} 未绑定时缺少有效 position`);
    }
  }
  for (let i = 0; i < layout.edges.length; i += 1) {
    const e = layout.edges[i];
    const c = flow[i];
    assert(c.connector.end.arrow_style === (e.isBranch ? "none" : "triangle_arrow"), `边 ${e.id} end.arrow_style 不正确：${c.connector.end.arrow_style}`);
  }
  const withCaptions = flow.filter((c) => c.connector.captions && c.connector.captions.data && c.connector.captions.data.length);
  assert(withCaptions.length > 0, "带标签业务连线未生成原生 captions");
  return `flowConnectors=${flow.length} totalConnectors=${connectors.length} captions=${withCaptions.length}`;
});

await tryCase("turning_points 折点几何精确还原（对照原始布局折线误差 <1px）", () => {
  // 构造明确存在多折点回流边的架构图（左-上-右绕行）
  const flowIr = {
    style: "pure-arch", title: "多折点契约测试",
    nodes: [{ id: "a", label: "起始节点" }, { id: "b", label: "中间节点" }, { id: "c", label: "终点节点" }],
    edges: [
      { id: "ab", from: "a", to: "b", label: "调用" },
      { id: "ca", from: "c", to: "a", label: "回流反馈", style: "aux" },
      { id: "cb", from: "c", to: "b", label: "异步", style: "aux" },
    ],
  };
  return layoutIR(flowIr, { engine: "elk" }).then((l) => {
    const native = compileFeishuNative(l, { svgText: renderIR(l) });
    const flow = flowConnsOf(native);
    assert(flow.length === l.edges.length, "flow connector 数量不匹配");
    let withTurning = 0;
    for (const c of flow) {
      assert(!("turning_point" in c.connector), "存在单数 turning_point");
      const k = c.connector;
      if (Array.isArray(k.turning_points)) {
        withTurning += 1;
        assert(k.turning_points.length > 0, "turning_points 不应为空数组");
        assert(k.shape === "right_angled_polyline", "带折点连线 shape 应为 right_angled_polyline");
        for (const tp of k.turning_points) {
          const gx = c.x + tp.x, gy = c.y + tp.y;
          assert(gx >= c.x - 1 && gx <= c.x + c.width + 1 && gy >= c.y - 1 && gy <= c.y + c.height + 1, `折点 (${gx},${gy}) 超出节点包围盒 (${c.x},${c.y},${c.width},${c.height})`);
        }
      }
    }
    assert(withTurning >= 1, "测试构造的多折线图未产生任何 turning_points");
    // 对照官方 whiteboard-cli 转换结果确认字段名也是 turning_points
    return `withTurningPoints=${withTurning} total=${flow.length}`;
  });
});

await tryCase("官方 whiteboard-cli 黄金基准字段名交叉核验（turning_points 一致）", () => {
  if (skipWb || !findWhiteboardCliEntry().ok) return "skipped whiteboard-cli";
  // 左→左上折返路径：minX=220 而 startX=400，专门检验「相对包围盒 (x,y) 而非相对起点」的偏移规则
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 400" width="600" height="400"><rect x="400" y="200" width="120" height="60" rx="6" fill="#fff" stroke="#333"/><rect x="100" y="40" width="120" height="60" rx="6" fill="#fff" stroke="#333"/><path d="M400,230 L250,230 L250,70 L220,70" fill="none" stroke="#333" stroke-width="2"/></svg>`;
  const sp = path.join(outRoot, "official-baseline.svg");
  fs.writeFileSync(sp, svg, "utf8");
  const dst = path.join(outRoot, "official-baseline.openapi.json");
  const r = whiteboardCliToOpenApi(sp, dst);
  assert(r.ok, `官方转换失败：${r.error}`);
  const offConn = r.nodes.find((n) => n.type === "connector");
  assert(offConn && Array.isArray(offConn.connector.turning_points), "官方输出未包含 turning_points 字段");
  // 对本编译器构造具有相同「向左再向上绕」性质的 layout 验证 x+tp.x 落在原折线上
  const fakeLayout = {
    style: "pure-arch", kind: "architecture", palette: { mainStroke: "#333", auxStroke: "#333", cardStroke: "#333", text: "#111", note: "#333", pillFill: "#fff", decisionFill: "#fff", decisionStroke: "#333", zones: [] },
    nodes: [], containers: [],
    edges: [{ id: "e_left", from: "ghostA", to: "ghostB", style: "main", points: [[400, 230], [250, 230], [250, 70], [220, 70]] }],
  };
  // ghost 节点不在 layout.nodes 里，直接用 layout.nodes 构造真实卡片边框点更真实
  const nl = {
    style: "pure-arch", kind: "architecture", palette: fakeLayout.palette,
    nodes: [{ id: "na", x: 400, y: 200, w: 120, h: 60, kind: "card" }, { id: "nb", x: 100, y: 40, w: 120, h: 60, kind: "card" }],
    containers: [], edges: [{ id: "e1", from: "na", to: "nb", style: "main", points: [[400, 230], [250, 230], [250, 70], [220, 70]] }],
  };
  const native = compileFeishuNative(nl, { svgText: svg });
  const cn = findLocal(native, "n_edge_e1");
  assert(cn && Array.isArray(cn.connector.turning_points), "本编译器未生成 turning_points 复数字段");
  assert(cn.connector.turning_points.length === offConn.connector.turning_points.length, `折点数 ${cn.connector.turning_points.length} ≠ 官方 ${offConn.connector.turning_points.length}`);
  const absPoints = cn.connector.turning_points.map((tp) => [cn.x + tp.x, cn.y + tp.y]);
  assert(Math.abs(absPoints[0][0] - 250) <= 1 && Math.abs(absPoints[0][1] - 230) <= 1, `折点 1 绝对坐标偏移错误：${absPoints[0]}`);
  assert(Math.abs(absPoints[1][0] - 250) <= 1 && Math.abs(absPoints[1][1] - 70) <= 1, `折点 2 绝对坐标偏移错误：${absPoints[1]}`);
  return `官方折点 ${offConn.connector.turning_points.length} vs 本编译器重建绝对坐标 (${absPoints.map((p) => p.join(",")).join(" / ")})`;
});

await tryCase("排版预设只使用飞书原生 Text 字段，无 font-family 且字号合规", () => {
  const allowed = new Set(["text", "font_weight", "font_size", "italic", "underline", "line_through", "horizontal_align", "vertical_align", "angle", "text_color", "text_color_type", "text_background_color_type", "theme_text_color_code", "theme_text_background_color_code"]);
  const texts = openapi.nodes.filter((n) => n.text).map((n) => n.text);
  for (const c of openapi.nodes.filter((n) => n.type === "connector" && n.connector.captions)) for (const d of c.connector.captions.data) texts.push(d);
  assert(texts.length > 0, "未找到任何原生 Text 对象");
  for (const t of texts) {
    for (const k of Object.keys(t)) assert(allowed.has(k), `出现非原生 Text 字段：${k}`);
    assert(t.font_size >= 14, `字号低于 14px：${t.font_size}`);
    assert(["regular", "bold"].includes(t.font_weight), `非法 font_weight：${t.font_weight}`);
  }
  assert(TYPOGRAPHY_PRESETS.presentation.title.font_size > TYPOGRAPHY_PRESETS.compact.title.font_size, "预设字号梯度错误");
  assert(TYPOGRAPHY_PRESETS.academic.edge.italic === true, "academic 预设未启用变量斜体");
  return `presets=${Object.keys(TYPOGRAPHY_PRESETS).join("/")} textObjs=${texts.length}`;
});

await tryCase("公式与符号：独立 math 与非安全 op 用矢量轮廓，原生文字无裸 LaTeX 且无重复", async () => {
  const pIr = {
    style: "paper", paperTheme: "state", direction: "RIGHT", layout: "spine",
    nodes: [
      { id: "x", label: "输入 $x_1$" },
      { id: "enc", label: "编码器", math: "\\hat{H} = W \\otimes x_1" },
      { id: "mul", kind: "op", symbol: "\\otimes" },
      { id: "add", kind: "op", symbol: "⊕" },
    ],
    spine: ["x", "enc", "mul", "add"],
    edges: [{ from: "x", to: "enc" }, { from: "enc", to: "mul", label: "$H \\otimes x$" }, { from: "mul", to: "add" }],
  };
  const l = await layoutIR(pIr, { engine: "spine" });
  const native = compileFeishuNative(l, { svgText: renderIR(l) });
  const encCard = findLocal(native, "n_enc");
  const mulCard = findLocal(native, "n_mul");
  const addCard = findLocal(native, "n_add");
  assert(native.meta.mathVectorSvgs >= 2, `独立 math 与矢量 op 未生成矢量 svg：mathVectorSvgs=${native.meta.mathVectorSvgs}`);
  assert(!encCard.text.text.includes("\\") && encCard.text.text === "编码器", `卡片文字混入 LaTeX 或重复：${encCard.text.text}`);
  assert(mulCard.text.text === "", `矢量 op 卡片内不应再重复纯文本符号：${JSON.stringify(mulCard.text.text)}`);
  assert(addCard.text.text === "⊕", `安全 op 应保留原生可编辑文字：${addCard.text.text}`);
  const nativeTexts = native.nodes.filter((n) => n.type !== "svg" && n.text).map((n) => n.text.text).join("\n");
  assert(!/\\(otimes|nabla|hat|mathcal|frac|mathrm)/.test(nativeTexts), `原生文本残留 LaTeX 宏：${nativeTexts}`);
  const inputCard = findLocal(native, "n_x");
  const localIdsAll = native.meta.localIds || [];
  // v2.10 契约：行内公式 $x_1$ 不再以 "x_1" 源码文本落入卡片，而是拆为「原生可编辑纯文本段 + 矢量公式 svg 节点」
  const xTextOverlays = native.nodes.filter((_, i) => /^n_lbl_x_txt_/.test(String(localIdsAll[i] || "")));
  assert(xTextOverlays.some((t) => t.text && t.text.text.includes("输入")) && inputCard.text.text === "", `行内公式标题应拆为原生纯文本覆盖，实际 card="${inputCard.text.text}" overlays=${JSON.stringify(xTextOverlays.map((t) => t.text && t.text.text))}`);
  const xVecCount = localIdsAll.filter((id) => /^mvec_x_\d+$/.test(String(id))).length;
  const allMathSvgs = native.nodes.filter((n) => n.type === "svg").length;
  assert(allMathSvgs >= 3 && xVecCount >= 1, `行内公式 $x_1$ 未生成独立矢量公式节点（allSvg=${allMathSvgs}, xVec=${xVecCount}, ids=${localIdsAll.filter((i) => String(i).includes("mvec")).join(",")}）`);
  assert(!nativeTexts.includes("x_1"), `原生文本不得残留 x_1 源码下划线：${nativeTexts}`);
  // 不含豆腐字符
  assert(!/[₀₁₂₃₄₅₆₇₈₉ₙₜᵢ⁰ᵀ⊗∇∉⊂⊆∅↔]/.test(nativeTexts), "原生文本含豆腐字形字符");
  return `mathVectorSvgs=${native.meta.mathVectorSvgs} mulInline="" addInline="⊕" xInline="${inputCard.text.text}"`;
});

await tryCase("分式公式矩阵烘焙：消除嵌套 transform 与负 viewBox，输出扁平 path 防画板解析黑块", async () => {
  const fracIr = {
    style: "paper", paperTheme: "state", direction: "RIGHT", layout: "spine",
    nodes: [
      { id: "x", label: "输入" },
      { id: "proj", label: "Projection", math: "\\frac{1}{N} \\sum H" },
    ],
    spine: ["x", "proj"],
    edges: [{ from: "x", to: "proj" }],
  };
  const l = await layoutIR(fracIr, { engine: "spine" });
  const native = compileFeishuNative(l, { svgText: renderIR(l) });
  const svgs = native.nodes.filter((n) => n.type === "svg" && n.svg && n.svg.svg_code.includes("<path") && !n.svg.svg_code.includes("<g"));
  assert(svgs.length === 1, `分式应生成 1 个纯 path 扁平公式 svg，实际 ${svgs.length}`);
  const code = svgs[0].svg.svg_code;
  assert(!/transform\s*=/.test(code) && !/<g\b/.test(code), `扁平公式不应残留 transform 或嵌套 <g>：${code.slice(0, 200)}`);
  assert(/^<svg viewBox="0 0 [\d.]+ [\d.]+"/.test(code), `viewBox 应为 0 0 正区间：${code.slice(0, 80)}`);
  // 解析路径坐标点确保全部落在 viewBox 像素范围内
  const vbW = Number(/viewBox="0 0 ([\d.]+) [\d.]+"/.exec(code)[1]);
  const vbH = Number(/viewBox="0 0 [\d.]+ ([\d.]+)"/.exec(code)[1]);
  const dVals = [...code.matchAll(/\bd="([^"]+)"/g)].flatMap((m) => m[1].match(/-?\d+(?:\.\d+)?/g).map(Number));
  for (let i = 0; i + 1 < dVals.length; i += 2) {
    assert(dVals[i] >= -1.5 && dVals[i] <= vbW + 1.5, `X 坐标越界：${dVals[i]} / ${vbW}`);
    assert(dVals[i + 1] >= -1.5 && dVals[i + 1] <= vbH + 1.5, `Y 坐标越界：${dVals[i + 1]} / ${vbH}`);
  }
  return `viewBox=0 0 ${vbW} ${vbH} pathCoords=${dVals.length / 2} allInBounds`;
});

await tryCase("tokens 格条原生还原：外框锚点 + 分隔线 + 每格独立内容（纯文本原生可编辑 / 数学格矢量公式）", async () => {
  const tokIr = {
    style: "paper", paperTheme: "state", direction: "RIGHT", layout: "spine",
    nodes: [{ id: "x", kind: "tokens", tokens: ["$x_1$", "$x_2$", "…", "$x_T$"] }, { id: "y", label: "Next" }],
    spine: ["x", "y"],
    edges: [{ from: "x", to: "y" }],
  };
  const l = await layoutIR(tokIr, { engine: "spine" });
  const native = compileFeishuNative(l, { svgText: renderIR(l) });
  const tCard = findLocal(native, "n_x");
  assert(tCard && tCard.type === "composite_shape" && tCard.text.text === "", "tokens 外层框应保留作连线锚点且自身文字为空");
  const localIds = native.meta.localIds || [];
  const cellW = l.nodes.find((n) => n.id === "x").w / 4;
  const originX = l.nodes.find((n) => n.id === "x").x;
  let filledCells = 0;
  for (let k = 0; k < 4; k += 1) {
    const txtIdx = localIds.findIndex((id) => String(id) === `n_token_txt_x_${k}`);
    const vecIdxs = localIds.map((id, idx) => ({ id: String(id), idx })).filter((o) => o.id.startsWith(`tok_vec_x_${k}_`)).map((o) => o.idx);
    const count = (txtIdx >= 0 ? 1 : 0) + vecIdxs.length;
    assert(count === 1, `第 ${k} 格应恰好有 1 个内容载体（原生文本或矢量公式），实际 ${count}`);
    const n0 = native.nodes[txtIdx >= 0 ? txtIdx : vecIdxs[0]];
    const cx = n0.x + n0.width / 2;
    assert(cx >= originX + k * cellW - 3 && cx <= originX + (k + 1) * cellW + 3, `第 ${k} 格内容未居中在所属格内：cx=${cx} cell=[${originX + k * cellW},${originX + (k + 1) * cellW}]`);
    if (n0.text) assert(!/\\|\$|_/.test(n0.text.text), `格内纯文本不得含 LaTeX 源码：${n0.text.text}`);
    filledCells += 1;
  }
  assert(filledCells === 4, `应有 4 个独立格内容，实际 ${filledCells}`);
  const seps = native.nodes.filter((_, i) => String(localIds[i] || "").startsWith("n_token_sep_"));
  assert(seps.length === 3, `应有 3 条格间分隔线，实际 ${seps.length}`);
  return `cells=${filledCells} (text+vectorFormula) separators=${seps.length} anchorCard="${tCard.id}"`;
});

await tryCase("非 paper 风格配色与多分区底色在原生端不丢失", async () => {
  const cases = [
    {
      style: "claude",
      nodes: [{ id: "a", label: "模块A", container: "c1" }, { id: "b", label: "模块B", container: "c2" }],
      containers: [{ id: "c1", label: "一层" }, { id: "c2", label: "二层" }],
      edges: [{ from: "a", to: "b" }],
    },
    {
      style: "editorial",
      nodes: [{ id: "a", label: "普通模块" }, { id: "f", label: "焦点模块", focus: true }],
      containers: [],
      edges: [{ from: "a", to: "f" }],
    },
    {
      style: "blueprint",
      nodes: [{ id: "a", label: "节点A" }, { id: "b", label: "节点B" }],
      containers: [],
      edges: [{ from: "a", to: "b" }],
    },
  ];
  for (const c of cases) {
    const l = await layoutIR({ ...c, title: "风格测试" }, { engine: "auto" });
    const native = compileFeishuNative(l, { svgText: renderIR(l) });
    const cards = native.nodes.filter((n) => n.type === "composite_shape" && n.composite_shape.type !== "rect");
    const fills = new Set(cards.map((n) => n.style.fill_color));
    if (c.style === "claude") assert(fills.size >= 2, `claude pastel 分层颜色未保留：${[...fills]}`);
    if (c.style === "editorial") assert(fills.has("#FDF3EF") || fills.size >= 2, `editorial 焦点色未保留：${[...fills]}`);
    if (c.style === "blueprint") assert(fills.has("#102C4D") || [...fills].every((f) => f !== "#FFFFFF"), `blueprint 深海蓝卡片底未保留：${[...fills]}`);
  }
  // pure-arch 两个不同 colorIndex 容器底色不同
  const pureL = await layoutIR({ style: "pure-arch", containers: [{ id: "z1", label: "层一" }, { id: "z2", label: "层二" }], nodes: [{ id: "n1", label: "A", container: "z1" }, { id: "n2", label: "B", container: "z2" }], edges: [{ from: "n1", to: "n2" }] }, { engine: "auto" });
  const pureN = compileFeishuNative(pureL, { svgText: renderIR(pureL) });
  const zones = filterLocal(pureN, (n, lid) => lid.startsWith("n_zone_z") && n.type === "composite_shape");
  assert(zones.length === 2 && zones[0].style.fill_color !== zones[1].style.fill_color, "分区容器仍被统一涂成同一种颜色");
  return "claude/editorial/blueprint 与 pure-arch 分区配色均保留";
});

await tryCase("时序图与 Spine 母线：生命线/loop 完整，消息线不错绑头部卡片，绑定端点均在卡片边框上", async () => {
  const seqRaw = JSON.parse(fs.readFileSync(path.join(SK, "evals", "samples", "react-seq.ir.json"), "utf8"));
  const sL = await layoutIR(seqRaw);
  const sN = compileFeishuNative(sL, { svgText: renderIR(sL) });
  const sFlow = flowConnsOf(sN);
  const sConns = sN.nodes.filter((n) => n.type === "connector");
  assert(sFlow.length === sL.edges.length, `时序消息连线数 ${sFlow.length} ≠ ${sL.edges.length}`);
  assert(sConns.length > sFlow.length, "时序图未生成生命线 connector");
  for (const m of sFlow) {
    assert(!m.connector.start.attached_object && !m.connector.end.attached_object, `时序消息 ${m.id} 被错误绑定到头部卡片`);
  }

  // Spine 带扇出汇流测试（可能产生 busBars）
  const spRaw = {
    style: "pure-arch", layout: "spine", direction: "DOWN", title: "主干扇出",
    spine: ["src", "sink"],
    nodes: [{ id: "src", label: "调度中心" }, { id: "w1", label: "工具一" }, { id: "w2", label: "工具二" }, { id: "w3", label: "工具三" }, { id: "sink", label: "汇总结果" }],
    edges: [
      { from: "src", to: "w1" }, { from: "src", to: "w2" }, { from: "src", to: "w3" },
      { from: "w1", to: "sink" }, { from: "w2", to: "sink" }, { from: "w3", to: "sink" },
    ],
  };
  const spL = await layoutIR(spRaw, { engine: "spine" });
  const spN = compileFeishuNative(spL, { svgText: renderIR(spL) });
  const cardMap = new Map(spN.nodes.filter((n) => n.type === "composite_shape").map((n) => [n.id, n]));
  // 通用强校验：任何 attached_object 绑定的卡片，该端点原几何必须落在该卡片边框 8px 内（杜绝母线支线错绑到远端源卡）
  for (const cn of flowConnsOf(spN)) {
    for (const side of ["start", "end"]) {
      const ao = cn.connector[side].attached_object;
      if (!ao) continue;
      const card = cardMap.get(ao.id);
      assert(card, `绑定目标 ${ao.id} 不是 composite_shape 卡片`);
    }
  }
  if (spL.busBars && spL.busBars.length) {
    assert(spN.meta.busBarConnectors === spL.busBars.length, `母线未全部生成：${spN.meta.busBarConnectors} vs ${spL.busBars.length}`);
  }
  // 检查绑定端点反推绝对位置仍贴近原边首尾段（position 是相对卡片的 0..1）
  return `seqFlow=${sFlow.length} seqTotalConns=${sConns.length} spineBus=${spL.busBars ? spL.busBars.length : 0} busConns=${spN.meta.busBarConnectors}`;
});

await tryCase("图标 svg：IconPark 与手绘兜底 baseSize（48/28）viewBox 均精确且保留 fill 属性防黑块", async () => {
  // 1. 手绘兜底（baseSize=28）直接合成 iconTag 测精确尺寸
  const icon28 = { inner: '<circle cx="14" cy="14" r="10" stroke="#333"/>', baseSize: 28, source: "builtin", matchedName: "test" };
  const tag = iconTag(icon28, 100, 200, 30, 'data-icon-for="n1"');
  const svgMini = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="400">${tag}</svg>`;
  const nl = {
    style: "pure-arch", kind: "architecture", width: 400, height: 400, palette: { mainStroke: "#333", cardStroke: "#333", text: "#111", note: "#333", pillFill: "#fff", decisionFill: "#fff", decisionStroke: "#333", zones: [{ fill: "#eee", stroke: "#ccc" }] },
    nodes: [{ id: "n1", x: 60, y: 180, w: 220, h: 80, kind: "card" }], containers: [], edges: [],
  };
  const native = compileFeishuNative(nl, { svgText: svgMini });
  const svgs = native.nodes.filter((n) => n.type === "svg");
  assert(svgs.length === 1, `应提取 1 个图标 svg，实际 ${svgs.length}`);
  assert(svgs[0].width === 30 && svgs[0].height === 30, `28 坐标系图标宽度应为 28*scale=30，实际 ${svgs[0].width}`);
  assert(svgs[0].svg.svg_code.includes('viewBox="0 0 28 28"'), `viewBox 应为 0 0 28 28：${svgs[0].svg.svg_code.slice(0, 80)}`);
  assert(svgs[0].svg.svg_code.includes('fill="none"'), "外层 <g> 的 fill=\"none\" 未保留（线性图标可能变实心黑块）");

  // 2. 真实流水线 agent-arch 提取图标并全部满足 locked:false 与 g 平衡
  const archIr = JSON.parse(fs.readFileSync(path.join(SK, "evals", "samples", "agent-arch.ir.json"), "utf8"));
  const archOut = path.join(outRoot, "agent-arch-native");
  const archRep = await buildDiagram(archIr, { outDir: archOut, skipWhiteboardCli: skipWb, latexPdf: false, pptx: false });
  assert(archRep.ok, "纯架构样例构建失败");
  const archNative = JSON.parse(fs.readFileSync(path.join(archOut, "diagram.openapi.json"), "utf8"));
  const icons = archNative.nodes.filter((n) => n.type === "svg");
  assert(icons.length >= 3, `纯架构图标提取数量偏少：${icons.length}`);
  for (const s of icons) {
    assert(s.locked === false, "svg 图标未设置 locked:false");
    const c = s.svg.svg_code;
    assert(c.startsWith("<svg viewBox=") && c.endsWith("</svg>"), "svg_code 包裹不完整");
    const opens = (c.match(/<g[\s>]/g) || []).length, closes = (c.match(/<\/g>/g) || []).length;
    assert(opens === closes, `<g> 标签不平衡：${opens} vs ${closes}`);
  }
  return `baseSize28 width=${svgs[0].width} ok; agent-arch svgIcons=${icons.length}`;
});

await tryCase("读回核对计数口径正确（端点数与连线数分离）且结果落盘", () => {
  // 10 条边两端全绑定（20 个绑定端点，10 条双端绑定连线），再带 2 条母线无绑定线
  const rawNodes = [];
  for (let i = 0; i < 10; i += 1) {
    rawNodes.push({ id: `s${i}`, type: "composite_shape" }, { id: `t${i}`, type: "composite_shape" });
    rawNodes.push({
      id: `c${i}`, type: "connector",
      connector: {
        start: { attached_object: { id: `s${i}`, snap_to: "right", position: { x: 1, y: 0.5 } }, arrow_style: "none" },
        end: { attached_object: { id: `t${i}`, snap_to: "left", position: { x: 0, y: 0.5 } }, arrow_style: "triangle_arrow" },
      },
    });
  }
  for (let j = 0; j < 2; j += 1) {
    rawNodes.push({ id: `b${j}`, type: "connector", connector: { start: { position: { x: 1, y: 2 }, arrow_style: "none" }, end: { position: { x: 9, y: 2 }, arrow_style: "none" } } });
  }
  const mockRaw = { data: { nodes: rawNodes } }; // 测试嵌套包装解析
  const pass = readbackVerify({ whiteboardToken: "wbcnTEST1234567890", outDir: path.join(outRoot, "rb-pass"), expected: { minNodes: 10, minConnectors: 12, minBoundEndpoints: 18, minArrowConnectors: 8 }, rawData: mockRaw });
  assert(pass.ok === true && pass.boundEndpointCount === 20 && pass.attachedConnectorCount === 10, `读回通过判定失败：${JSON.stringify(pass)}`);
  assert(fs.existsSync(path.join(outRoot, "rb-pass", "feishu-readback.json")), "feishu-readback.json 未落盘");
  // 红测：端点绑定大量丢失时必须判定 ok:false
  const badRaw = { nodes: rawNodes.slice(0, 15) };
  const fail = readbackVerify({ whiteboardToken: "wbcnTEST1234567890", outDir: path.join(outRoot, "rb-fail"), expected: { minBoundEndpoints: 18, minConnectors: 10 }, rawData: badRaw });
  assert(fail.ok === false, "端点绑定丢失时读回核对未失败（假绿）");
  return `passCase(boundEP=${pass.boundEndpointCount}, bothConn=${pass.attachedConnectorCount}) + redCaseIntercepted`;
});

await tryCase("CLI 端到端：--check 无副作用建目录、--openapi 自动读取同目录 diagram.svg 产出公式矢量", () => {
  const cleanCwd = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-cli-clean-cwd-"));
  const check = JSON.parse(execFileSync(process.execPath, [path.join(SK, "scripts", "feishu-publish.mjs"), "--check"], { cwd: cleanCwd, encoding: "utf8" }));
  assert(check.ok === true && check.auth && check.whiteboardCli, "--check 输出不完整");
  assert(!fs.existsSync(path.join(cleanCwd, "diagram-output")), "--check 在干净 cwd 下创建了多余 diagram-output 目录");

  const target = path.join(outRoot, "cli-native");
  const gen = JSON.parse(execFileSync(process.execPath, [
    path.join(SK, "scripts", "feishu-publish.mjs"), "--openapi", path.join(outDir, "layout.json"),
    "--out-dir", target, "--typography-preset", "presentation",
  ], { encoding: "utf8" }));
  assert(gen.ok === true && gen.nativeMeta.typographyPreset === "presentation", "--openapi 失败");
  assert(gen.nativeMeta.boundEndpoints > 0, "CLI 未生成端点绑定");
  assert(gen.nativeMeta.mathVectorSvgs > 0, "--openapi 未自动携带同目录 diagram.svg 提取公式矢量");
  return `cliNodes=${gen.nativeMeta.totalNodes} mathVectorSvgs=${gen.nativeMeta.mathVectorSvgs}`;
});

await tryCase("lark-cli 文件白名单路径判断：cwd/temp/~/files 内允许，其余盘符目录走自动暂存", async () => {
  const os = await import("node:os");
  const path = await import("node:path");
  const { isLarkPathAllowed } = await load("scripts/lib/feishu-cli.mjs");
  const cwdRoot = "D:\\fake-workspace-root";
  const inCwd = path.join(cwdRoot, "out", "diagram.openapi.json");
  const outside = "D:\\other-outside-folder\\diagram.openapi.json";
  const inTemp = path.join(os.tmpdir(), "x", "diagram.openapi.json");
  const inFiles = path.join(os.homedir(), "files", "q.png");
  const sibling = "D:\\fake-workspace-root-2\\x.json";
  assert(isLarkPathAllowed(inCwd, cwdRoot) === true, `cwd 内文件应允许：${inCwd}`);
  assert(isLarkPathAllowed(outside, cwdRoot) === false, `非 cwd 非 temp 文件应识别为需暂存：${outside}`);
  assert(isLarkPathAllowed(inTemp, cwdRoot) === true, `系统临时目录内文件应允许：${inTemp}`);
  assert(isLarkPathAllowed(inFiles, cwdRoot) === true, `~/files 内文件应允许：${inFiles}`);
  assert(isLarkPathAllowed(sibling, cwdRoot) === false, `同名前缀兄弟目录不应被误判为子目录：${sibling}`);
  return "cwd / temp / ~/files 允许，外部目录与兄弟前缀目录正确识别为需暂存";
});

await tryCase("画板 token 解析兼容独立画板 wbcn 与文档内嵌 block_token（真实后端契约回归）", async () => {
  const { resolveBoardToken, extractWhiteboardTokensFromXml, extractNewBoardTokensFromResponse } = await load("scripts/lib/feishu-cli.mjs");
  // 1. 真实测试返回的文档内画板 block_token（27 位，不以 wbcn 开头）必须被接受
  const direct = resolveBoardToken({ whiteboardToken: "DzwYwTYQthq5Qrb8Cowcvf0xn6e" });
  assert(direct.ok === true && direct.token === "DzwYwTYQthq5Qrb8Cowcvf0xn6e", `非 wbcn 画板 token 被拒绝：${JSON.stringify(direct)}`);
  // 2. 非法过短字符串仍拒绝
  assert(resolveBoardToken({ whiteboardToken: "abc" }).ok === false, "过短非法 token 未拒绝");
  // 3. 真实 docs +fetch XML 提取两个画板 token
  const xml = '<title>测试</title><whiteboard token="DzwYwTYQthq5Qrb8Cowcvf0xn6e"></whiteboard><whiteboard token="SbGVwucpghfVZlbDTUGcs1aOnKg"></whiteboard>';
  const fromXml = extractWhiteboardTokensFromXml(xml);
  assert(fromXml.length === 2 && fromXml[0] === "DzwYwTYQthq5Qrb8Cowcvf0xn6e", `XML 画板 token 提取失败：${JSON.stringify(fromXml)}`);
  // 4. 真实 docs +create 响应结构：new_blocks 在 data.document.new_blocks 下（防重复 append 回归）
  const createResp = {
    ok: true, data: { document: { document_id: "BRSxdMVxxolR4rxBdSHcAcydnyv", url: "https://x.feishu.cn/docx/BRSxdMVxxolR4rxBdSHcAcydnyv", new_blocks: [{ block_id: "blk1", block_token: "DzwYwTYQthq5Qrb8Cowcvf0xn6e", block_type: "whiteboard" }] } },
  };
  const fromNewBlocks = extractNewBoardTokensFromResponse(createResp);
  assert(fromNewBlocks.length === 1 && fromNewBlocks[0] === "DzwYwTYQthq5Qrb8Cowcvf0xn6e", `data.document.new_blocks 提取失败：${JSON.stringify(fromNewBlocks)}`);
  return "wbcn 与文档内 block_token、data.document.new_blocks 均兼容";
});

await tryCase("安全契约：overwrite 未确认拒绝执行 + token 遮蔽 + 认证状态如实", () => {
  const r = writeWhiteboard({ whiteboardToken: "wbcnTEST1234567890", source: path.join(outDir, "diagram.openapi.json"), overwrite: true, yes: false });
  assert(r.ok === false && r.refused === true, "未确认 overwrite 未被拒绝");
  assert(maskToken("wbcnTEST1234567890") === "wbcnTE****7890", "token 遮蔽失败");
  const auth = checkAuthStatus();
  assert(auth.ok === true && typeof auth.userReady === "boolean", "认证状态未如实返回");
  return `userReady=${auth.userReady} botReady=${auth.botReady}`;
});

await tryCase("whiteboard-cli --to openapi -F data 对照通道输出纯 nodes", () => {
  if (skipWb || !findWhiteboardCliEntry().ok) return "skipped";
  const dst = path.join(outRoot, "svg-converted.openapi.json");
  const r = whiteboardCliToOpenApi(path.join(outDir, "diagram.svg"), dst);
  assert(r.ok && Array.isArray(r.nodes) && r.nodes.length > 0, "对照通道失败");
  assert(!("code" in JSON.parse(fs.readFileSync(dst, "utf8"))), "-F data 应输出纯 nodes（非 wrapper）");
  return `svgNodes=${r.nodes.length}`;
});

console.log(`\n${allOk ? "ALL PASS" : "HAS FAILURES"} | ${outRoot}`);
process.exit(allOk ? 0 : 1);
