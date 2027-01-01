// tests/test-v215-feishu-lanes-h.mjs — WP-D：lanes-h 横向等大框飞书 openapi 输出完整性专项
// 覆盖：卡片内嵌标题 / 独立小注 / badge 角标（14px 右对齐 noteColor）/ 容器框与标题 /
// 8 条业务边 connector（captions、箭头、折点几何、端点绑定）/ 母线 connector（无箭头）/
// 图例与主标题 / 数学公式矢量零源码泄漏 / 蛇形命名字面量不误杀 / meta 统计口径。
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skUrl = (rel) => new URL(rel, `file:///${path.resolve(__dirname, "..").replace(/\\/g, "/")}/`).href;

const { layoutIR } = await import(skUrl("scripts/layout-diagram.mjs"));
const { renderIR } = await import(skUrl("scripts/render-ir.mjs"));
const { compileFeishuNative } = await import(skUrl("scripts/lib/feishu-native.mjs"));

let passed = 0;
const ok = (name, detail) => { passed += 1; console.log(`PASS ${name}${detail ? ` | ${detail}` : ""}`); };

const RAS_IR = () => ({
  style: "paper", paperTheme: "midnight-copper", venue: "word-a4", layout: "lanes-h", direction: "RIGHT",
  title: "Linux RAS 容错与纠错闭环架构", spine: ["c1", "c2", "c3"],
  containers: [
    { id: "c1", label: "1 监测与纠错", colorIndex: 0 },
    { id: "c2", label: "2 汇聚与研判", colorIndex: 1 },
    { id: "c3", label: "3 分级处置", colorIndex: 2 },
  ],
  nodes: [
    { id: "ecc", label: "ECC SECDED", math: "d_{\\min} = 3", container: "c1" },
    { id: "edac", label: "EDAC 事件捕获", note: "内核 RAS 监控", container: "c1" },
    { id: "dram", label: "DRAM 比特翻转", kind: "pill", note: "物理位翻转脉冲", container: "c1" },
    { id: "feat", label: "特征拼接", note: "CE, MCE", container: "c2" },
    { id: "score", label: "故障风险评分", note: "多特征综合评估", focus: true, container: "c2" },
    { id: "off", label: "Page Offlining", note: "CE 超阈值离线保护", container: "c3", badge: "低危" },
    { id: "sigbus", label: "SIGBUS 隔离", note: "隔离用户坏页", container: "c3", badge: "中危" },
    { id: "panic", label: "Kernel Panic", note: "致命异常转储 vmcore", container: "c3", badge: "高危" },
  ],
  edges: [
    { from: "dram", to: "ecc" },
    { from: "ecc", to: "edac", label: "校验" },
    { from: "edac", to: "feat", label: "事件" },
    { from: "feat", to: "score" },
    { from: "score", to: "off" },
    { from: "score", to: "sigbus" },
    { from: "score", to: "panic", style: "aux" },
    { from: "off", to: "ecc", label: "巡检反馈", style: "aux" },
  ],
});

const lay = await layoutIR(RAS_IR(), { engine: "lanes-h" });
const native = compileFeishuNative(lay, { svgText: renderIR(lay) });
const nodes = native.nodes;
const localIds = native.meta.localIds;
const byLocal = (lid) => nodes[localIds.indexOf(lid)];
const byIdx = (i) => nodes[i];
const pred = (fn) => nodes.map((n, i) => ({ n, lid: String(localIds[i] || "") })).filter((o) => fn(o.n, o.lid));

// 卡片形状 id 集合（排除容器框与图例色块），用于绑定目标合法性校验
const cardComposites = pred((n, lid) => n.type === "composite_shape" && !/^(n_zone_|n_legend_sw_)/.test(lid));
const cardIdSet = new Set(cardComposites.map((o) => o.n.id));

// 1. 节点/容器/连线/母线/小注/角标/公式计数与 layout 一一对应
assert.equal(cardComposites.length, lay.nodes.length, `卡片 composite_shape 数 ${cardComposites.length} ≠ 节点数 ${lay.nodes.length}`);
const zoneBoxes = pred((n, lid) => lid.startsWith("n_zone_") && n.type === "composite_shape");
assert.equal(zoneBoxes.length, lay.containers.length, `容器框数 ${zoneBoxes.length} ≠ 容器数 ${lay.containers.length}`);
const zoneTitles = pred((n, lid) => lid.startsWith("n_zone_title_"));
assert.equal(zoneTitles.length, lay.containers.length, "容器标题文本数与容器数不一致");
const noteTexts = pred((n, lid) => lid.startsWith("n_note_"));
const expectNotes = lay.nodes.filter((n) => n.note && !n.math).length;
assert.equal(noteTexts.length, expectNotes, `小注 text_shape ${noteTexts.length} ≠ 预期 ${expectNotes}`);
const badgeTexts = pred((n, lid) => lid.startsWith("n_badge_"));
assert.equal(badgeTexts.length, lay.nodes.filter((n) => n.badge).length, "badge 角标数与 layout 不一致");
const edgeConns = pred((n, lid) => lid.startsWith("n_edge_"));
assert.equal(edgeConns.length, lay.edges.length, `业务边 connector ${edgeConns.length} ≠ IR 边数 ${lay.edges.length}`);
const busConns = pred((n, lid) => lid.startsWith("n_bus_"));
assert.equal(busConns.length, lay.busBars.length, `母线 connector ${busConns.length} ≠ layout 母线数 ${lay.busBars.length}`);
ok("计数对齐 layout：卡片/容器框/容器标题/小注/badge/业务边/母线", `cards=${cardComposites.length} zones=${zoneBoxes.length} notes=${noteTexts.length} badges=${badgeTexts.length} edges=${edgeConns.length} bus=${busConns.length}`);

// 2. 卡片内嵌标题：8 张卡 composite_shape 携带各自 IR 标签，不丢字、不混叠
const irLabelByNode = new Map(lay.nodes.map((n) => [n.id, n.label]));
for (const o of cardComposites) {
  const rawId = o.lid.replace(/^n_/, "");
  const want = irLabelByNode.get(rawId);
  assert.ok(want, `卡片 ${o.lid} 在 layout.nodes 中找不到对应节点`);
  assert.equal(o.n.text.text, want, `卡片 ${o.lid} 内嵌标题应为 "${want}"，实际 "${o.n.text.text}"`);
}
ok("8 张卡片内嵌标题与 IR 标签逐字一致", cardComposites.map((o) => o.n.text.text).join(" / "));

// 3. 容器框等大（几何来自 layout-lanes-h）且容器标题文本存在
const zoneLayout = new Map(lay.containers.map((c) => [c.id, c]));
for (const o of zoneBoxes) {
  const cid = o.lid.replace(/^n_zone_/, "");
  const c = zoneLayout.get(cid);
  assert.ok(c, `容器 ${cid} 不在 layout.containers`);
  assert.equal(o.n.width, c.w, `容器框 ${cid} 宽度与 layout 不一致`);
  assert.equal(o.n.height, c.h, `容器框 ${cid} 高度与 layout 不一致`);
}
const zoneTitleLayout = lay.containers.map((c) => c.label);
for (const t of zoneTitles.map((o) => o.n.text.text)) {
  assert.ok(zoneTitleLayout.includes(t), `容器标题 "${t}" 不在 layout 容器标签中`);
}
ok("三容器框几何与 layout 对齐，标题文本齐全", zoneTitles.map((o) => o.n.text.text).join(" / "));

// 4. badge 角标：text_shape / 14px / bold / 右对齐 / noteColor / 右留 12px，且不重复进卡片内嵌文字
const expectBadges = lay.nodes.filter((n) => n.badge).map((n) => ({ id: n.id, text: n.badge }));
assert.equal(expectBadges.length, 3, "本图应有 低危/中危/高危 三个角标");
for (const want of expectBadges) {
  const lid = `n_badge_${want.id}`;
  const idx = localIds.indexOf(lid);
  assert.ok(idx >= 0, `badge 节点 ${lid} 未生成`);
  const node = byIdx(idx);
  const card = lay.nodes.find((n) => n.id === want.id);
  assert.equal(node.type, "text_shape", `${lid} 应为 text_shape`);
  assert.equal(node.text.text, want.text, `${lid} 文本应为 ${want.text}`);
  assert.equal(node.text.font_size, 14, `${lid} 字号应为 14`);
  assert.equal(node.text.font_weight, "bold", `${lid} 字重应为 bold`);
  assert.equal(node.text.horizontal_align, "right", `${lid} 应右对齐`);
  assert.ok(node.text.text_color, `${lid} 缺少 noteColor`);
  assert.ok(node.x + node.width <= card.x + card.w - 12 + 1, `${lid} 右边沿越出右留 12px 口径`);
  const dup = cardComposites.find((x) => x.n.text.text === want.text);
  assert.equal(dup, undefined, `${want.text} 不应重复落入卡片内嵌文字`);
}
ok("低危/中危/高危 badge：text_shape + 14px + bold + 右对齐 + noteColor", badgeTexts.map((o) => `${o.n.text.text}@${o.n.text.text_color}`).join(" / "));

// 5. 业务边：8 条全有 connector；captions 含 校验/事件/巡检反馈；非支线带三角箭头；折点几何与 layout 一致（1px 容差）
const captionTexts = [];
for (const o of edgeConns) {
  const eid = o.lid.replace(/^n_edge_/, "");
  const e = lay.edges.find((x) => x.id === eid);
  assert.ok(e, `连线 ${o.lid} 在 layout.edges 中找不到对应边`);
  const k = o.n.connector;
  assert.ok(k && k.start && k.end, `连线 ${o.lid} 缺少 start/end`);
  assert.ok(["straight", "right_angled_polyline"].includes(k.shape), `连线 ${o.lid} shape 非法：${k.shape}`);
  // 箭头：isBranch 支线无箭头，其余三角箭头（lanes-h fromBus 扇出支线与本地 SVG 口径一致保留箭头）
  const wantArrow = e.isBranch ? "none" : "triangle_arrow";
  assert.equal(k.end.arrow_style, wantArrow, `边 ${e.id} 箭头口径错误：${k.end.arrow_style} ≠ ${wantArrow}`);
  const cap = k.captions && k.captions.data && k.captions.data[0] ? k.captions.data[0].text : "";
  if (cap) captionTexts.push(cap);
  // 折点：编译器折点相对 connector 包围盒，还原绝对坐标后与 layout 折线内部点逐一比对
  const wantTurns = e.points.slice(1, -1).map((p) => [p[0], p[1]]);
  const absTurns = (k.turning_points || []).map((tp) => [o.n.x + tp.x, o.n.y + tp.y]);
  assert.equal(absTurns.length, wantTurns.length, `边 ${e.id} 折点数 ${absTurns.length} ≠ layout ${wantTurns.length}`);
  for (let i = 0; i < wantTurns.length; i += 1) {
    assert.ok(Math.abs(absTurns[i][0] - wantTurns[i][0]) <= 1.5, `边 ${e.id} 折点 x 越差：${absTurns[i]} vs ${wantTurns[i]}`);
    assert.ok(Math.abs(absTurns[i][1] - wantTurns[i][1]) <= 1.5, `边 ${e.id} 折点 y 越差：${absTurns[i]} vs ${wantTurns[i]}`);
  }
  // 端点绑定：绑定目标必须是真实卡片 composite；未绑定端点必须给绝对 position
  for (const side of ["start", "end"]) {
    const info = k[side];
    if (info.attached_object) {
      assert.ok(cardIdSet.has(info.attached_object.id), `连线 ${o.lid} ${side} 绑定到不存在的形状 ${info.attached_object.id}`);
    } else {
      assert.ok(info.position && Number.isFinite(info.position.x) && Number.isFinite(info.position.y), `连线 ${o.lid} ${side} 悬空端点缺少绝对 position`);
    }
  }
}
for (const want of ["校验", "事件", "巡检反馈"]) {
  assert.ok(captionTexts.includes(want), `缺少 caption "${want}"，实际 ${captionTexts.join("/")}`);
}
ok("8 条业务边 connector 齐全：箭头/折点/端点绑定合法，captions 校验·事件·巡检反馈在位", `captions=${captionTexts.join("/")}`);

// 6. 母线：2 条均为无箭头 connector，不绑定任何卡片端点，不带 caption
for (const o of busConns) {
  const k = o.n.connector;
  assert.equal(k.end.arrow_style, "none", `母线 ${o.lid} 不应有箭头`);
  assert.equal(k.start.attached_object, undefined, `母线 ${o.lid} 起始端不应绑定卡片`);
  assert.equal(k.end.attached_object, undefined, `母线 ${o.lid} 末端不应绑定卡片`);
  assert.ok(!(k.captions && k.captions.data && k.captions.data.length), `母线 ${o.lid} 不应带 caption`);
}
ok("母线 connector 无箭头 / 无端点绑定 / 无 caption", `bus=${busConns.length}`);

// 7. 图例文字与主标题在位
const legendTexts = pred((n, lid) => lid.startsWith("n_legend_txt_"));
assert.ok(legendTexts.length >= 3, `图例文字数偏少：${legendTexts.length}`);
const titleNode = byLocal("n_doc_title");
assert.ok(titleNode && titleNode.text.text === lay.title, "主标题文本缺失或不一致");
ok("图例与主标题在位", `legend=${legendTexts.length} title="${titleNode.text.text}"`);

// 8. 数学公式 d_min = 3 走矢量 svg，纯文本集合零 LaTeX 源码泄漏
assert.ok(native.meta.mathVectorSvgs >= 1, "ecc 的 d_min 公式未生成矢量 svg");
const allTexts = [];
for (const n of nodes) {
  if (n.text && n.text.text) allTexts.push(n.text.text);
  if (n.connector && n.connector.captions && Array.isArray(n.connector.captions.data)) {
    for (const d of n.connector.captions.data) allTexts.push(d.text || "");
  }
}
const leaked = allTexts.filter((t) => /\\[a-zA-Z]|\$|\{|}|frac|dfrac|sqrt|d_\{/.test(t));
assert.equal(leaked.length, 0, `原生文本残留 LaTeX 源码：${JSON.stringify(leaked.slice(0, 5))}`);
assert.ok(!allTexts.some((t) => /d_\{?\\?min/i.test(t)), "d_min 源码不应进入纯文本");
ok("公式 d_min=3 为矢量 svg，原生可编辑文本零源码泄漏", `mathVectorSvgs=${native.meta.mathVectorSvgs}`);

// 9. 蛇形命名字面量（mc_event）属于普通标识符，不误触零源码门禁，仍原生可编辑输出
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
ok("蛇形命名 mc_event 过门禁不误报并原生保留");

// 10. meta 统计口径齐全且与本图实际一致
const m = native.meta;
assert.equal(m.badgeNodes, 3, `badgeNodes 应为 3，实际 ${m.badgeNodes}`);
assert.equal(m.verdictSvgs, 0, "本图不应有 verdict svg");
assert.equal(m.stateSvgs, 0, "本图不应有 state svg");
assert.equal(m.skippedCornerMarks, 0, "不应有角标跳过");
assert.equal(m.busBarConnectors, lay.busBars.length, "母线统计不一致");
assert.equal(m.flowConnectors, lay.edges.length, "业务边统计不一致");
const actualConnectors = nodes.filter((n) => n.type === "connector").length;
assert.equal(m.connectors, actualConnectors, `connector 总数 ${m.connectors} ≠ 实际 ${actualConnectors}`);
assert.ok(Array.isArray(m.localIds) && m.localIds.length === m.totalNodes, "localIds 与 totalNodes 不一致");
ok("meta 统计字段齐全：localIds/badgeNodes/verdictSvgs/stateSvgs/skippedCornerMarks/connectors 口径一致",
  `total=${m.totalNodes} connectors=${m.connectors} flow=${m.flowConnectors} bus=${m.busBarConnectors} boundEP=${m.boundEndpoints} arrows=${m.arrowConnectors}`);

console.log(`\n======== v2.15 lanes-h 飞书 openapi 专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
process.exit(0);
