// tests/test-v213-lanes-h.mjs — v2.13.0 横向等大分区布局（lanes-h）专项测试
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skUrl = (rel) => new URL(rel, `file:///${path.resolve(__dirname, "..").replace(/\\/g, "/")}/`).href;

const { layoutIR } = await import(skUrl("scripts/layout-diagram.mjs"));
const { exportTikZ } = await import(skUrl("scripts/export-tikz.mjs"));

let passed = 0;
function ok(name) { passed += 1; console.log("PASS " + name); }

const makeIR = () => ({
  style: "paper", paperTheme: "midnight-copper", venue: "word-a4", layout: "lanes-h", direction: "RIGHT",
  title: "Linux RAS 容错与纠错闭环架构", spine: ["c1", "c2", "c3"],
  containers: [
    { id: "c1", label: "1 监测与纠错", colorIndex: 0 },
    { id: "c2", label: "2 汇聚与研判", colorIndex: 1 },
    { id: "c3", label: "3 分级处置", colorIndex: 2 },
  ],
  nodes: [
    { id: "ecc", label: "ECC SECDED", math: "d_{\\min} = 3", container: "c1" }, // 故意乱序声明，验证站内保序
    { id: "edac", label: "EDAC 事件捕获", note: "内核 RAS 监控", container: "c1" },
    { id: "dram", label: "DRAM 比特翻转", note: "物理位翻转脉冲", container: "c1" },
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
    { from: "score", to: "panic", style: "aux" },
    { from: "off", to: "ecc", label: "巡检反馈", style: "aux" },
  ],
});

const lay = await layoutIR(makeIR(), { engine: "lanes-h" });

// 1. 三个容器框严格等大、顶对齐、间距相等、从左到右排列
assert.equal(lay.engine, "lanes-h");
assert.equal(lay.containers.length, 3);
const [c1, c2, c3] = lay.containers;
assert.equal(c1.w, c2.w); assert.equal(c2.w, c3.w);
assert.equal(c1.h, c2.h); assert.equal(c2.h, c3.h);
assert.equal(c1.y, c2.y); assert.equal(c2.y, c3.y);
assert.ok(c1.x < c2.x && c2.x < c3.x, "容器必须严格从左到右排列");
const gap1 = c2.x - (c1.x + c1.w), gap2 = c3.x - (c2.x + c2.w);
assert.equal(gap1, gap2, "相邻容器框间距必须相等");
ok("1/2/3 三个容器框严格等宽等高、顶对齐、左→右排列且间距相等");

// 2. 卡片统一宽高，站内按拓扑保序 dram 在上、ecc 在中、edac 在下
const byId = new Map(lay.nodes.map((n) => [n.id, n]));
for (const id of ["dram", "ecc", "edac", "feat", "score"]) {
  assert.equal(byId.get(id).w, byId.get("dram").w, "卡片必须统一宽度");
  assert.equal(byId.get(id).h, byId.get("dram").h, "卡片必须统一高度");
}
assert.ok(byId.get("dram").y < byId.get("ecc").y && byId.get("ecc").y < byId.get("edac").y, "站内应按 dram→ecc→edac 从上到下保序");
ok("卡片统一宽高且站内按有向边拓扑保序（声明乱序也自动纠正）");

// 3. 站内链垂直 0 弯直连，连线 0 交叉、最大弯折 <=3、标签零丢失
for (const [f, t] of [["dram", "ecc"], ["ecc", "edac"], ["feat", "score"]]) {
  const e = lay.edges.find((x) => x.from === f && x.to === t);
  assert.ok(e, `缺少原边 ${f}->${t}`);
  assert.equal(e.points.length, 2, `${f}->${t} 应为 0 弯直连`);
  assert.equal(e.points[0][0], e.points[1][0], `${f}->${t} 应为竖直直连`);
}
assert.equal(lay.metrics.crossings, 0, "连线交叉必须为 0");
assert.ok(lay.metrics.maxBends <= 3, `单线最大弯折必须 <=3，实际 ${lay.metrics.maxBends}`);
const unplaced = lay.edges.filter((e) => e.label && !e.isBranch && !e.labelBox);
assert.equal(unplaced.length, 0, "所有非分支边标签必须落位: " + unplaced.map((e) => e.label).join(","));
ok("站内链 0 弯竖直直连、0 交叉、最大弯折 <=3、标签零丢失");

// 4. 忠实性：原 8 条边逐对存在，不增不删
const pairKey = (e) => `${e.from}->${e.to}`;
const wantPairs = makeIR().edges.map(pairKey).sort();
const gotPairs = lay.edges.filter((e) => !e.isTrunk && !e.isAutoTrunk).map(pairKey).sort();
assert.deepEqual(gotPairs, wantPairs, "lanes-h 必须忠实保留全部原边且不自动加边");
ok("8 条原边忠实保留（0 自动补边、0 删边）");

// 5. Word A4 版心导出：宽度锁定 415pt，主标物理字号 >=8.5pt
const tk = exportTikZ(lay, { venue: "word-a4", fontFamily: { latin: "Lexend", cjk: "Microsoft YaHei" } });
assert.equal(tk.widthPt, 415, `Word A4 版心宽必须为 415pt，实际 ${tk.widthPt}`);
assert.ok(tk.labelPt >= 8.5, `印刷主标字号必须 >=8.5pt，实际 ${tk.labelPt}`);
ok(`Word A4 物理尺寸合格：widthPt=${tk.widthPt} (14.64cm)，labelPt=${tk.labelPt}pt`);

// 6. cleanTextCards:false 透传：保留 glyph 与显式 IconPark icon（v2.15.2 修复 normalizeIR 丢字段）
const visIR = makeIR();
visIR.cleanTextCards = false;
visIR.nodes = visIR.nodes.map((n, i) => (i === 0 ? { ...n, glyph: "network-attn" } : i === 1 ? { ...n, icon: "cycle" } : n));
const layVis = await layoutIR(visIR, { engine: "lanes-h" });
const visById = new Map(layVis.nodes.map((n) => [n.id, n]));
assert.equal(visById.get("ecc").glyph, "network-attn", "cleanTextCards:false 必须保留 glyph");
assert.equal(visById.get("edac").icon, "cycle", "cleanTextCards:false 必须保留显式 icon");
assert.equal(visById.get("edac").hasExplicitIcon, true, "显式图标需标记 hasExplicitIcon 供渲染器绘制");
ok("cleanTextCards:false 透传：lanes-h 保留 glyph 与显式 IconPark 图标");

console.log(`\n======== v2.13 横向等大框专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
