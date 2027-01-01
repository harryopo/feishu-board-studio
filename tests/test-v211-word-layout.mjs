#!/usr/bin/env node
// test-v211-word-layout.mjs — v2.11.0 Word 版面规格、蛇形折行布局与正交 A* 寻路专项测试
import path from "node:path";
import { fileURLToPath } from "node:url";

import { VENUE_WIDTHS, critiquePaperLayout } from "../scripts/lib/paper-critic.mjs";
import { layoutIR } from "../scripts/layout-diagram.mjs";
import { exportTikZ } from "../scripts/export-tikz.mjs";
import { routeOrthoAStar } from "../scripts/lib/ortho-astar.mjs";
import { pathIsClean } from "../scripts/lib/paper-route-util.mjs";
import { normalizeIR } from "../scripts/lib/ir.mjs";

let passed = 0, failed = 0;
function assert(cond, msg) { if (!cond) throw new Error(String(msg)); }
async function t(name, fn) {
  try { const info = await fn(); passed += 1; console.log(`PASS ${name}${info ? " | " + info : ""}`); }
  catch (e) { failed += 1; console.error(`FAIL ${name} | ${e.stack || e.message}`); }
}

function rectsOverlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

const rasNodes = () => [
  { id: "dram", label: "DRAM 比特翻转", kind: "pill", glyph: "signal-wave", note: "物理位翻转脉冲" },
  { id: "ecc", label: "ECC SECDED", glyph: "matrix-heat", math: "d_{\\min} = 3" },
  { id: "edac", label: "EDAC 事件捕获", note: "内核 RAS 监控" },
  { id: "feat", label: "特征拼接", note: "CE, MCE" },
  { id: "score", label: "故障风险评分", note: "多特征综合评估", focus: true },
  { id: "off", label: "Page Offlining", glyph: "bar-compare", note: "CE 超阈值离线保护" },
  { id: "sigbus", label: "SIGBUS 隔离", note: "隔离用户坏页" },
  { id: "panic", label: "Kernel Panic", note: "致命异常转储 vmcore" },
];
const rasEdges = () => [
  { from: "dram", to: "ecc" }, { from: "ecc", to: "edac", label: "校验" },
  { from: "edac", to: "feat", label: "事件" }, { from: "feat", to: "score" },
  { from: "score", to: "off", label: "低危" }, { from: "score", to: "sigbus", label: "中危" },
  { from: "score", to: "panic", label: "高危", style: "aux" }, { from: "off", to: "ecc", label: "巡检反馈", style: "aux" },
];

await t("Word A4 版心预设：默认(14.64cm)、2.5cm边距(16cm)、窄边距(18.46cm) 三档宽度与别名正确", () => {
  assert(VENUE_WIDTHS["word-a4"] && VENUE_WIDTHS["word-a4"].textWidth === 415, "word-a4 宽度应为 415pt");
  assert(VENUE_WIDTHS["word-a4-25"] && VENUE_WIDTHS["word-a4-25"].textWidth === 454, "word-a4-25 宽度应为 454pt");
  assert(VENUE_WIDTHS["word-a4-narrow"] && VENUE_WIDTHS["word-a4-narrow"].textWidth === 523, "word-a4-narrow 宽度应为 523pt");
});

await t("蛇形折行 serpentine：自动多行折返、同列垂直折返、节点零重叠、边连通与标签放置", async () => {
  const raw = {
    style: "paper", paperTheme: "midnight-copper", venue: "word-a4", layout: "serpentine", direction: "RIGHT",
    title: "Linux RAS 容错与纠错闭环架构", spine: ["dram", "ecc", "edac", "feat", "score", "off"],
    nodes: rasNodes(), edges: rasEdges(),
  };
  const l = await layoutIR({ ...raw, wrapCols: 3 }, { engine: "serpentine" });
  assert(l.engine === "serpentine-wrap", `布局引擎应为 serpentine-wrap，实际 ${l.engine}`);
  assert(l.spineMeta && l.spineMeta.rows >= 2, `应折成至少 2 行，实际 rows=${l.spineMeta && l.spineMeta.rows}`);
  // 所有节点两两矩形不相交（防止装箱 NaN 静默失效复发）
  for (let i = 0; i < l.nodes.length; i += 1) {
    for (let j = i + 1; j < l.nodes.length; j += 1) {
      assert(!rectsOverlap(l.nodes[i], l.nodes[j]), `节点重叠：${l.nodes[i].id} 与 ${l.nodes[j].id}`);
    }
  }
  const byId = new Map(l.nodes.map((n) => [n.id, n]));
  const crossEdge = l.edges.find((e) => e.from === "edac" && e.to === "feat"); // si=2 -> si=3 跨行折返边
  assert(crossEdge, "缺少跨行折返主链边 edac->feat");
  // 第 0 行末站 edac 与第 1 行首站 feat 应处于同一列（中心 x 对齐），其折返边含竖直段
  const ecx = byId.get("edac").x + byId.get("edac").w / 2, fcx = byId.get("feat").x + byId.get("feat").w / 2;
  assert(Math.abs(ecx - fcx) <= 6, `蛇形折返站应同列对齐：edac.cx=${ecx}, feat.cx=${fcx}`);
  // 连线完整性：所有非空路径且无不穿节点问题（由 critic tier1 与交叉检查）
  for (const e of l.edges) assert(e.points && e.points.length >= 2, `边 ${e.id} 路径为空`);
  const unplaced = l.edges.filter((e) => e.label && !e.isBranch && !e.labelBox);
  assert(unplaced.length === 0, `存在未放置边标签：${unplaced.map((e) => e.label).join(",")}`);
});

await t("Word 版心 TikZ 导出：默认字号目标 9.5pt 且版心宽锁定 415pt，3 列蛇形实际物理字号 >= 9pt", async () => {
  const raw = {
    style: "paper", paperTheme: "midnight-copper", venue: "word-a4", layout: "serpentine", direction: "RIGHT",
    title: "Linux RAS 容错与纠错闭环架构", spine: ["dram", "ecc", "edac", "feat", "score", "off"],
    nodes: rasNodes(), edges: rasEdges(),
  };
  const l = await layoutIR({ ...raw, wrapCols: 3 }, { engine: "serpentine" });
  const tk = exportTikZ(l, { venue: "word-a4", fontFamily: { latin: "Lexend", cjk: "Microsoft YaHei" } });
  assert(tk.widthPt === 415, `Word 默认版心输出宽度应为 415pt，实际 ${tk.widthPt}`);
  assert(tk.labelPt >= 9, `3 列蛇形在 Word 版心下标注字号应 >=9pt，实际 ${tk.labelPt}pt`);
});

await t("Critic 实测印刷字号择优：传入 estimatedLabelPt < 8 时扣分并给出减少单列卡片数建议", () => {
  const layout = { engine: "serpentine-wrap", direction: "RIGHT", title: "T", paperTheme: "neurips", nodes: [{ id: "a", label: "A", x: 60, y: 160, w: 120, h: 56 }], containers: [], edges: [], legend: [{ label: "x", role: "main" }] };
  const cGood = critiquePaperLayout(layout, { venue: "word-a4", estimatedLabelPt: 9.5 });
  const cBad = critiquePaperLayout(layout, { venue: "word-a4", estimatedLabelPt: 6.5 });
  assert(cGood.tier2.total > cBad.tier2.total, `大字候选分(${cGood.tier2.total})应高于小字候选(${cBad.tier2.total})`);
  assert(cBad.suggestions.some((s) => s.includes("serpentine") || s.includes("字号")), "小字候选应给出增大字号/蛇形折行建议");
});

await t("正交 A* 寻路：穿越障碍走廊的路径非空且通过官方 pathIsClean 硬规则终检", () => {
  const allNodes = [
    { id: "s", label: "S", x: 40, y: 160, w: 80, h: 48 },
    { id: "t", label: "T", x: 300, y: 160, w: 80, h: 48 },
    { id: "mid", label: "障碍块", x: 150, y: 120, w: 110, h: 128 }, // 正中间挡路的障碍
  ];
  const pts = routeOrthoAStar(allNodes[0], allNodes[1], allNodes, []);
  assert(pts && pts.length >= 2, "A* 未能找到绕开正中间障碍的路径");
  assert(pathIsClean(pts, allNodes, "s", "t", []), `A* 路径未通过 pathIsClean：${JSON.stringify(pts)}`);
});

void path.dirname; void fileURLToPath; void normalizeIR;

console.log(`\n======== v2.11 Word 版面专项测试汇总：${failed === 0 ? "ALL PASS" : "HAS FAILURES"} (${passed}/${passed + failed}) ========`);
process.exit(failed === 0 ? 0 : 1);
