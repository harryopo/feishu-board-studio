// tests/test-v214-spine-compact.mjs — v2.14 紧凑一条横排（spine-bus-h compact）专项测试
// 纯 layoutIR + exportTikZ，不跑 xelatex，秒级完成。
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skUrl = (rel) => new URL(rel, `file:///${path.resolve(__dirname, "..").replace(/\\/g, "/")}/`).href;
const { layoutIR } = await import(skUrl("scripts/layout-diagram.mjs"));
const { exportTikZ } = await import(skUrl("scripts/export-tikz.mjs"));
const { normalizeIR } = await import(skUrl("scripts/lib/ir.mjs"));

let passed = 0;
function ok(name) { passed += 1; console.log("PASS " + name); }

// 与 theme-wine 原型一致的 8 边 RAS 闭环图
function makeIR(compact) {
  return {
    style: "paper", layout: "spine", direction: "RIGHT", venue: "word-a4", column: "double",
    title: "Linux RAS 容错与纠错闭环架构", compact,
    containers: [{ id: "s_rec", label: "Recovery Actions" }],
    nodes: [
      { id: "dram", kind: "start", label: "DRAM Bit Flip" },
      { id: "ecc", label: "ECC SECDED", math: "d_{\\min} = 3" },
      { id: "edac", label: "EDAC / MCE", note: "内核 RAS 捕获" },
      { id: "judge", label: "Fault Classifier", math: "\\lambda_{\\mathrm{CE}} > \\theta", focus: true },
      { id: "offl", label: "Page Offlining", note: "CE 超阈页离线", container: "s_rec" },
      { id: "sigb", label: "SIGBUS Isolation", note: "UE 隔离用户坏页", container: "s_rec" },
      { id: "kd", label: "kdump / Panic", note: "致命错误转储 vmcore", container: "s_rec" },
      { id: "rasd", label: "rasdaemon Scrub", note: "遥测统计与主动巡检" },
    ],
    spine: ["dram", "ecc", "edac", "judge", "s_rec"],
    edges: [
      { from: "dram", to: "ecc" },
      { from: "ecc", to: "edac", label: "CE/UE" },
      { from: "edac", to: "judge", label: "mc_event" },
      { from: "judge", to: "offl" },
      { from: "judge", to: "sigb" },
      { from: "judge", to: "kd" },
      { from: "edac", to: "rasd", style: "aux", label: "trace" },
      { from: "rasd", to: "ecc", style: "grad", label: "巡检反馈" },
    ],
    themeColor: "#9F1239", fontFamily: "sans",
  };
}

// 1. compact 布局：8 边忠实、0 交叉、标签零丢失、容器包 3 卡、rasd 在主线下方
const lay = await layoutIR(makeIR(true), { engine: "spine" });
assert.equal(lay.engine, "spine-bus-h");
const pairKey = (e) => `${e.from}->${e.to}`;
const wantPairs = makeIR(true).edges.map(pairKey).sort();
const gotPairs = lay.edges.filter((e) => !e.isTrunk && !e.isAutoTrunk).map(pairKey).sort();
assert.deepEqual(gotPairs, wantPairs, "compact 必须忠实保留全部 8 条原边且不自动加边");
ok("8 条原边逐条保留（0 自动补边、0 删边、0 传递约简）");

assert.equal(lay.metrics.crossings, 0, "compact 横向主干必须 0 交叉");
const unplaced = lay.edges.filter((e) => e.label && !e.isBranch && !e.labelBox);
assert.equal(unplaced.length, 0, "带标签走廊标签必须落位: " + unplaced.map((e) => e.label).join(","));
ok("0 交叉、0 标签丢失（含 CE/UE、mc_event、trace、巡检反馈）");

const byId = new Map(lay.nodes.map((n) => [n.id, n]));
const rec = lay.containers.find((c) => c.id === "s_rec");
assert.ok(rec, "Recovery Actions 容器必须存在");
for (const id of ["offl", "sigb", "kd"]) {
  const n = byId.get(id);
  assert.ok(n.x >= rec.x - 1 && n.x + n.w <= rec.x + rec.w + 1, `${id} 必须落在容器左右边界内`);
  assert.ok(n.y >= rec.y - 1 && n.y + n.h <= rec.y + rec.h + 1, `${id} 必须落在容器上下边界内`);
}
ok("s_rec 容器仍包裹 offl/sigb/kd 三张处置卡");

const mainY = Math.max(byId.get("dram").y, byId.get("judge").y);
const rasd = byId.get("rasd");
assert.ok(rasd.y > mainY, "rasdaemon Scrub 必须位于主链下方");
ok("rasdaemon Scrub 挂在主链下方回流");

// 2. 物理字号：compact 在 word-a4 下须严格大于默认非 compact。
//    物理预算：本图 5 站 + 两条带标签走廊在 415pt 版心下，卡片按导出器同口径 reqW_ref 等比例
//    批算后实测 labelPt=7.0pt（415pt 物理上限，再高需删内容标签）；更宽版心：word-a4-25=454pt → 7.75pt，
//    word-a4-narrow=523pt → 9.0pt。断言下限取 6.75pt（0.25pt 档位向下取整）。
const tkCompact = exportTikZ(lay, { venue: "word-a4", fontFamily: "sans" });
const layPlain = await layoutIR(makeIR(false), { engine: "spine" });
const tkPlain = exportTikZ(layPlain, { venue: "word-a4", fontFamily: "sans" });
assert.ok(tkCompact.labelPt >= 6.75, `compact word-a4 labelPt 实测下限 6.75pt，实际 ${tkCompact.labelPt}`);
assert.ok(tkCompact.labelPt > tkPlain.labelPt, `compact labelPt(${tkCompact.labelPt}) 必须严格大于非 compact(${tkPlain.labelPt})`);
ok(`word-a4 物理字号：compact=${tkCompact.labelPt}pt > 非 compact=${tkPlain.labelPt}pt`);

// 3. T1 根因：normalizeIR 保留显式 width/height（4 倍数 snap，向后兼容）
const norm = normalizeIR({ nodes: [{ id: "a", label: "显式尺寸卡", width: 183, height: 67 }], edges: [] });
assert.equal(norm.nodes[0].width, 184, "显式 width 必须按 4 倍数 snap 保留");
assert.equal(norm.nodes[0].height, 68, "显式 height 必须按 4 倍数 snap 保留");
assert.equal(norm.nodes[0].w, 184);
assert.equal(norm.nodes[0].h, 68);
ok("normalizeIR 显式 width/height 生效并回填 w/h");

console.log(`\n======== v2.14 紧凑一条横排专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
