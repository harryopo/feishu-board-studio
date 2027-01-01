// tests/test-v212-clear-routing.mjs — v2.12 最少弯直接正交布线、站内保序与简洁度择优专项测试
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skUrl = (rel) => new URL(rel, `file:///${path.resolve(__dirname, "..").replace(/\\/g, "/")}/`).href;

const { chooseDirectOrtho, hasBadIntersections } = await import(skUrl("scripts/lib/direct-ortho-router.mjs"));
const { pathIsClean } = await import(skUrl("scripts/lib/paper-route-util.mjs"));
const { layoutIR } = await import(skUrl("scripts/layout-diagram.mjs"));
const { lineCleanScore } = await import(skUrl("scripts/lib/score-layout.mjs"));

let passed = 0;
function ok(name) { passed += 1; console.log("PASS " + name); }

// 1. 正上方目标：0 弯纯垂直直连，不绕路
{
  const s = { id: "a", x: 100, y: 100, w: 120, h: 60 };
  const t = { id: "b", x: 104, y: 240, w: 120, h: 60 };
  const pts = chooseDirectOrtho(s, t, [s, t], [], []);
  assert.ok(pts && pts.length === 2, "正上方目标必须为 2 点直连，实际 " + JSON.stringify(pts));
  ok("正上方目标优先 0 弯垂直直连");
}

// 2. 错位目标：优先 1~2 弯 L/Z，不穿非端点卡、无交叉、严格过官方 pathIsClean
{
  const s = { id: "a", x: 100, y: 100, w: 120, h: 60 };
  const t = { id: "b", x: 420, y: 300, w: 140, h: 60 };
  const blocker = { id: "blk", x: 280, y: 90, w: 110, h: 80 }; // 位于 L 直线拐角候选附近作干扰
  const all = [s, t, blocker];
  const pts = chooseDirectOrtho(s, t, all, [], []);
  assert.ok(pts, "错位目标应找到干净路径");
  const bends = pts.length - 2;
  assert.ok(bends <= 2, "错位目标弯折应 <=2，实际 " + bends + " : " + JSON.stringify(pts));
  assert.ok(pathIsClean(pts, all, s.id, t.id, [], []), "路径必须通过 pathIsClean");
  ok("错位目标弯折 <=2 且通过 pathIsClean 不穿邻卡");
}

// 3. 被同行邻卡挡住左端口：反馈线自动选外侧干净回路且弯折 <=3（绝不 5~6 弯来回蛇皮）
{
  const s = { id: "off", x: 100, y: 520, w: 220, h: 72 };
  const t = { id: "ecc", x: 420, y: 180, w: 200, h: 72 };
  const leftBlocker = { id: "dram", x: 150, y: 180, w: 210, h: 64 }; // 挡住 ecc 左端口
  const all = [s, t, leftBlocker];
  const pts = chooseDirectOrtho(s, t, all, [], [], { label: true, labelWidth: 64 });
  assert.ok(pts, "外环反馈应有合法路径");
  assert.ok(pts.length - 2 <= 3, "反馈回路弯折应 <=3，实际 " + (pts.length - 2) + " : " + JSON.stringify(pts));
  assert.ok(pathIsClean(pts, all, s.id, t.id, [], []), "反馈路径必须通过 pathIsClean");
  assert.ok(!hasBadIntersections(pts, [], [], {}), "不与已有线产生交叉");
  ok("左端口被挡时反馈回路走干净外环且弯折 <=3");
}

// 4. lineCleanScore：5 弯直连版胜过 Critic 略高的 11 弯蛇皮版
{
  const snaky = { critic: { tier2: { total: 91.4 } }, layout: { metrics: { crossings: 0, maxBends: 6, totalBends: 11 } } };
  const clean = { critic: { tier2: { total: 89.5 } }, layout: { metrics: { crossings: 0, maxBends: 2, totalBends: 5 } } };
  assert.ok(lineCleanScore(clean) > lineCleanScore(snaky), `clean=${lineCleanScore(clean)} 应高于 snaky=${lineCleanScore(snaky)}`);
  ok("lineCleanScore 保证少弯直连候选优先于高 Critic 分蛇皮候选");
}

// 5. 容器站外竖内横 + 链式 RAS：自动站内拓扑保序、站内水平直连、扇出母线、标签全放置、0 交叉
{
  const ir = {
    style: "paper", paperKind: "stage-pipeline", venue: "word-a4", title: "Linux RAS 测试",
    layout: "spine", direction: "DOWN", spine: ["c1", "c2", "c3"],
    containers: [
      { id: "c1", label: "1 监测与纠错", colorIndex: 0 },
      { id: "c2", label: "2 汇聚与研判", colorIndex: 1 },
      { id: "c3", label: "3 分级处置", colorIndex: 2 },
    ],
    nodes: [
      { id: "ecc", label: "ECC SECDED", container: "c1" }, // 故意乱序声明，考验拓扑保序
      { id: "dram", label: "DRAM 比特翻转", container: "c1" },
      { id: "edac", label: "EDAC 事件捕获", container: "c1" },
      { id: "feat", label: "特征拼接", container: "c2" },
      { id: "score", label: "故障风险评分", container: "c2" },
      { id: "off", label: "Page Offlining", container: "c3", badge: "低危" },
      { id: "sigbus", label: "SIGBUS 隔离", container: "c3", badge: "中危" },
      { id: "panic", label: "Kernel Panic", container: "c3", badge: "高危" },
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
  };
  const lay = await layoutIR(ir, { engine: "spine" });
  const byId = new Map(lay.nodes.map((n) => [n.id, n]));
  assert.ok(byId.get("dram").x < byId.get("ecc").x && byId.get("ecc").x < byId.get("edac").x, "站内成员应按流向从左到右排成 dram<ecc<edac");
  for (const e of lay.edges) {
    const from = byId.get(e.from), to = byId.get(e.to);
    const sameRowInC1 = (e.from === "dram" && e.to === "ecc") || (e.from === "ecc" && e.to === "edac") || (e.from === "feat" && e.to === "score");
    if (sameRowInC1) {
      assert.equal(e.points.length, 2, `${e.from}->${e.to} 应为 0 弯水平直连`);
      assert.equal(e.points[0][1], e.points[1][1], "水平直连两端 y 必须一致");
    }
    assert.ok(from && to, "边端点卡片必须存在");
  }
  const unplaced = lay.edges.filter((e) => e.label && !e.isBranch && !e.labelBox);
  assert.equal(unplaced.length, 0, "所有非分支边标签必须成功落位: " + JSON.stringify(unplaced.map((e) => e.label)));
  assert.equal(lay.metrics.crossings, 0, "连线交叉数必须为 0");
  assert.ok(lay.metrics.maxBends <= 3, "单线最大弯折必须 <=3，实际 " + lay.metrics.maxBends);
  assert.ok((lay.busBars || []).length >= 2, "三路扇出应建立分配母线 busBars");
  ok("容器站自动保序 + 站内 0 弯直连 + 扇出母线 + 标签全放置 + 0 交叉 (maxBends=" + lay.metrics.maxBends + ")");
}

console.log(`\n======== v2.12 清晰布线专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
