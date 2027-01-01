// tests/test-v214-feishu-badge.mjs — v2.14 飞书原生角标（badge / verdict / state）专项测试
// 覆盖：badge 原生 text_shape 口径（14px / bold / 右对齐 / noteColor / 右留 12px）、
// verdict/state 原生 svg 节点、角标优先级、蛇形命名 caption 不误触零源码门禁、lanes-h/spine 绑定与折点回归。
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skUrl = (rel) => new URL(rel, `file:///${path.resolve(__dirname, "..").replace(/\\/g, "/")}/`).href;

const { layoutIR } = await import(skUrl("scripts/layout-diagram.mjs"));
const { renderIR } = await import(skUrl("scripts/render-ir.mjs"));
const { compileFeishuNative } = await import(skUrl("scripts/lib/feishu-native.mjs"));
const { getPaperCardStyle } = await import(skUrl("scripts/lib/styles/render-paper.mjs"));

let passed = 0;
const ok = (name, detail) => { passed += 1; console.log(`PASS ${name}${detail ? ` | ${detail}` : ""}`); };

const badgeIR = () => ({
  style: "paper", paperTheme: "midnight-copper", venue: "word-a4", layout: "lanes-h", direction: "RIGHT",
  title: "v2.14 badge 专项", spine: ["c1", "c2"],
  containers: [
    { id: "c1", label: "1 监测", colorIndex: 0 },
    { id: "c2", label: "2 处置", colorIndex: 2 },
  ],
  nodes: [
    { id: "ecc", label: "ECC SECDED", container: "c1" },
    { id: "off", label: "Page Offlining", note: "CE 超阈值离线保护", container: "c2", badge: "低危" },
    { id: "sigbus", label: "SIGBUS Isolation", note: "隔离用户坏页", container: "c2", badge: "中危" },
    { id: "panic", label: "Kernel Panic", note: "致命异常转储 vmcore", container: "c2", badge: "高危" },
  ],
  edges: [
    { from: "ecc", to: "off", label: "离线" },
    { from: "ecc", to: "sigbus", label: "隔离" },
    { from: "ecc", to: "panic", style: "aux" },
  ],
});

// 1. badge 原生 text_shape：文本、字号/字重/对齐/颜色/右留 12px 全部对齐 paper 渲染口径
const lay = await layoutIR(badgeIR(), { engine: "lanes-h" });
const native = compileFeishuNative(lay, { svgText: renderIR(lay) });
const byId = new Map(lay.nodes.map((n) => [n.id, n]));
const badgeExpect = [
  { id: "off", text: "低危" },
  { id: "sigbus", text: "中危" },
  { id: "panic", text: "高危" },
];
for (const want of badgeExpect) {
  const lid = `n_badge_${want.id}`;
  const idx = native.meta.localIds.indexOf(lid);
  assert(idx >= 0, `badge 节点 ${lid} 未生成`);
  const node = native.nodes[idx];
  const card = byId.get(want.id);
  const cs = getPaperCardStyle(card, lay);
  assert.equal(node.type, "text_shape", `${lid} 应为 text_shape`);
  assert.equal(node.text.text, want.text, `${lid} 文本应为 ${want.text}，实际 ${node.text.text}`);
  assert.equal(node.text.font_size, 14, `${lid} 字号应为 14`);
  assert.equal(node.text.font_weight, "bold", `${lid} 字重应为 bold(700)`);
  assert.equal(node.text.horizontal_align, "right", `${lid} 应右对齐`);
  assert.equal(node.text.text_color, cs.noteColor, `${lid} 颜色应为 cs.noteColor ${cs.noteColor}`);
  // 右侧留 12px：文本框右边沿落在卡片右边沿 -12（容差 1px），不越出卡片
  const right = node.x + node.width;
  assert.ok(right <= card.x + card.w - 12 + 1, `${lid} 右边沿 ${right} 越出右留 12px 口径（卡片右沿 ${card.x + card.w}）`);
  assert.ok(node.x >= card.x + 10 - 1, `${lid} 左边沿 ${node.x} 小于卡片内缩 10px`);
  assert.ok(node.y >= card.y - 1 && node.y + node.height <= card.y + card.h + 1, `${lid} 纵向越出卡片`);
  // badge 文本不得重复落入卡片 composite_shape 内嵌文字（仅 badge 节点自身携带该文本）
  const duplicate = native.nodes.find((n) => n.type === "composite_shape" && n.text && n.text.text === want.text);
  assert.equal(duplicate, undefined, `${want.text} 不应重复出现在卡片内嵌文字`);
}
assert.equal(native.meta.badgeNodes, 3, `badgeNodes 元计数应为 3，实际 ${native.meta.badgeNodes}`);
assert.equal(native.meta.verdictSvgs, 0, "本图不应有 verdict svg");
assert.equal(native.meta.stateSvgs, 0, "本图不应有 state svg");
ok("badge 原生 text_shape：3 个角标文本/14px/bold/右对齐/noteColor/右留 12px 全部合规", `badgeNodes=${native.meta.badgeNodes}`);

// 2. verdict / state 以原生 svg 节点输出，不污染可编辑文本集合
const markIR = () => ({
  style: "paper", paperTheme: "state", layout: "spine", direction: "RIGHT",
  spine: ["g", "b", "s", "f", "t"],
  nodes: [
    { id: "g", label: "通过", verdict: "good" },
    { id: "b", label: "淘汰", verdict: "bad" },
    { id: "s", label: "最优", verdict: "star" },
    { id: "f", label: "冻结", state: "frozen" },
    { id: "t", label: "可训", state: "trainable" },
  ],
  edges: [{ from: "g", to: "b" }, { from: "b", to: "s" }, { from: "s", to: "f" }, { from: "f", to: "t" }],
});
const lay2 = await layoutIR(markIR(), { engine: "spine" });
const native2 = compileFeishuNative(lay2, { svgText: renderIR(lay2) });
assert.equal(native2.meta.verdictSvgs, 3, `verdictSvgs 应为 3，实际 ${native2.meta.verdictSvgs}`);
assert.equal(native2.meta.stateSvgs, 2, `stateSvgs 应为 2，实际 ${native2.meta.stateSvgs}`);
const markSvgs = native2.nodes.filter((n) => n.type === "svg");
assert.equal(markSvgs.length, native2.meta.verdictSvgs + native2.meta.stateSvgs, "角标 svg 数与元计数一致");
for (const s of markSvgs) {
  assert.ok(/^<svg viewBox=/.test(s.svg.svg_code) && s.svg.svg_code.endsWith("</svg>"), "svg_code 包裹完整");
  assert.ok(s.svg.svg_code.includes("xmlns="), "svg_code 带 xmlns");
  assert.equal(s.locked, false, "角标 svg 必须 locked:false");
}
// 可编辑文本里不得出现勾/叉/星/雪花/火焰符号
const editableTexts = native2.nodes.filter((n) => n.text && n.text.text).map((n) => n.text.text).join("\n");
assert(!/[✓✗★❄🔥❄️]/.test(editableTexts), "verdict/state 符号不应落入可编辑文本");
ok("verdict(good/bad/star) + state(frozen/trainable) 输出原生 svg 节点，文本集合零污染", `verdict=${native2.meta.verdictSvgs} state=${native2.meta.stateSvgs}`);

// 3. 角标优先级：verdict 优先于 badge，一张卡只出一种角标
const preLay = await layoutIR({
  style: "paper", paperTheme: "state", layout: "spine", direction: "RIGHT",
  spine: ["a", "b"],
  nodes: [
    { id: "a", label: "裁决卡", verdict: "good", badge: "低危" },
    { id: "b", label: "普通卡", badge: "中危" },
  ],
  edges: [{ from: "a", to: "b" }],
}, { engine: "spine" });
const preNative = compileFeishuNative(preLay, { svgText: renderIR(preLay) });
const aBadgeIdx = preNative.meta.localIds.indexOf("n_badge_a");
assert.equal(aBadgeIdx, -1, "同时带 verdict 与 badge 时不应再出 badge 文本");
const aVerdictIdx = preNative.meta.localIds.indexOf("n_verdict_a");
assert.ok(aVerdictIdx >= 0, "应输出 verdict svg");
const bBadgeIdx = preNative.meta.localIds.indexOf("n_badge_b");
assert.ok(bBadgeIdx >= 0, "普通 badge 卡仍应出 badge 文本");
ok("角标优先级 verdict > badge：同卡不重复出角标");

// 4. 蛇形命名 caption（mc_event）属于普通标识符，不误触零源码门禁，仍原生可编辑输出
const snakeLay = await layoutIR({
  style: "paper", paperTheme: "midnight-copper", layout: "spine", direction: "RIGHT",
  spine: ["x", "y"],
  nodes: [{ id: "x", label: "源节点" }, { id: "y", label: "目标节点" }],
  edges: [{ from: "x", to: "y", label: "mc_event" }],
}, { engine: "spine" });
const snakeNative = compileFeishuNative(snakeLay, { svgText: renderIR(snakeLay) });
const snakeConn = snakeNative.nodes.find((n) => n.type === "connector" && n.connector.captions && n.connector.captions.data[0]);
assert.ok(snakeConn, "mc_event caption 连线未生成");
assert.equal(snakeConn.connector.captions.data[0].text, "mc_event", "mc_event 文本应保留为原生可编辑 caption");
ok("蛇形命名 caption 过门禁不误报，mc_event 原生保留");

// 5. lanes-h / spine-bus-h 接线回归：母线 connector、业务边数、caption、折点、端点绑定齐全
const hNative = native; // 用第 1 例 lanes-h 产物
const hFlow = hNative.meta.flowConnectorIndices.map((i) => hNative.nodes[i]);
assert.equal(hFlow.length, lay.edges.length, `业务连线数 ${hFlow.length} ≠ IR 边数 ${lay.edges.length}`);
assert.equal(hNative.meta.busBarConnectors, (lay.busBars || []).length, "母线应全部生成 connector");
const cardIdSet = new Set(hNative.nodes.filter((n) => n.type === "composite_shape").map((n) => n.id));
for (const c of hNative.nodes.filter((n) => n.type === "connector")) {
  for (const side of ["start", "end"]) {
    const ao = c.connector[side].attached_object;
    if (ao) assert.ok(cardIdSet.has(ao.id), `连线 ${c.id} ${side} 绑定到不存在的形状 ${ao.id}`);
    else assert.ok(c.connector[side].position && Number.isFinite(c.connector[side].position.x), "未绑定时必须有绝对 position");
  }
}
const hCaptions = hFlow.filter((c) => c.connector.captions && c.connector.captions.data.length).map((c) => c.connector.captions.data[0].text);
assert.ok(hCaptions.length >= 1, "lanes-h 带标签 caption 应有原生输出");
ok("lanes-h 接线回归：母线 connector、端点绑定、caption 齐全", `flow=${hFlow.length} bus=${hNative.meta.busBarConnectors} captions=${hCaptions.join("/")}`);

console.log(`\n======== v2.14 飞书角标专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
process.exit(0);
