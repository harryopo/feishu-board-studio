// tests/test-v214-layout-advice.mjs — v2.14 按内容灵活选型（recommend-layout）专项测试
// v2.15 起叠加「拥挤度/呼吸感」硬约束：labelPt < 8.2pt 或走廊余量接近 0 的候选标 crowded 且不得推荐。
// 纯 JS：layoutIR + exportTikZ，不起 xelatex / 不联网，秒级完成。
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skUrl = (rel) => new URL(rel, `file:///${path.resolve(__dirname, "..").replace(/\\/g, "/")}/`).href;
const { recommendLayout } = await import(skUrl("scripts/recommend-layout.mjs"));

let passed = 0;
function ok(name) { passed += 1; console.log("PASS " + name); }

// 3 容器等大框（成员 3/2/3，含 badge）→ 应推荐 lanes-h，且不得被拥挤的一条横排顶替
function balancedIR() {
  return {
    style: "paper", venue: "word-a4", layout: "lanes-h", direction: "RIGHT",
 containers: [
      { id: "c1", label: "1 监测与纠错" },
      { id: "c2", label: "2 汇聚与研判" },
      { id: "c3", label: "3 分级处置" },
    ],
    nodes: [
      { id: "ecc", label: "ECC SECDED", math: "d_{\\min} = 3", container: "c1" },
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
  };
}

// 短线性链（无容器、4 站、0 反馈 0 跨站、短标签）→ 内容少，一条横排仍应可被推荐且不拥挤
function linearIR() {
  return {
    style: "paper", venue: "word-a4", layout: "spine", direction: "RIGHT",
    spine: ["a", "b", "c", "d"],
    nodes: [
      { id: "a", kind: "start", label: "输入采集" },
      { id: "b", label: "特征提取" },
      { id: "c", label: "规则研判", focus: true },
      { id: "d", kind: "end", label: "结果输出" },
    ],
    edges: [
      { from: "a", to: "b" }, { from: "b", to: "c", label: "命中" }, { from: "c", to: "d" },
    ],
  };
}

const resBal = await recommendLayout(balancedIR(), { venue: "word-a4" });
assert.equal(resBal.recommended.candidate, "lanes-h", `等大多容器应推荐 lanes-h，实际 ${resBal.recommended.candidate}`);
assert.equal(resBal.recommended.irPatch.layout, "lanes-h");
assert.equal(resBal.recommended.crowded, false, "lanes-h 候选不应被判拥挤");
assert.ok(resBal.recommended.labelPt >= 8.2, `推荐候选 labelPt 须 ≥8.2pt，实际 ${resBal.recommended.labelPt}`);
const lanesBal = resBal.ranking.find((r) => r.candidate === "lanes-h");
assert.ok(lanesBal.corridorSlack > 0, "lanes-h 走廊余量须为正数");
ok("3 容器等大框内容推荐 lanes-h（容器作站成框，非拥挤，labelPt≥8.2）");

const resLin = await recommendLayout(linearIR(), { venue: "word-a4" });
assert.equal(resLin.recommended.candidate, "spine-row", `短线性链应推荐 spine-row，实际 ${resLin.recommended.candidate}`);
assert.equal(resLin.recommended.irPatch.layout, "spine");
assert.equal(resLin.recommended.irPatch.direction, "RIGHT");
assert.equal(resLin.recommended.irPatch.compact, true);
assert.equal(resLin.recommended.crowded, false, "内容少的短链一条横排不应被判拥挤");
ok("短线性链推荐一条横排（spine RIGHT compact，非拥挤）");

// 选型排名表完整：四个候选都给出 labelPt / 拥挤度 / 走廊余量 / crossings / bends / 宽高
for (const res of [resBal, resLin]) {
  assert.equal(res.ranking.length, 4, "应覆盖 4 个候选布局");
  for (const r of res.ranking) {
    assert.ok(typeof r.labelPt === "number" && r.labelPt > 0, "labelPt 必须为正");
    assert.equal(typeof r.crowded, "boolean", "crowded 必须为布尔值");
    assert.ok(Array.isArray(r.crowdReasons), "crowdReasons 必须为数组");
    assert.ok(typeof r.corridorSlack === "number" && r.corridorSlack >= 0, "corridorSlack 必须为非负数");
    assert.ok(typeof r.minGapPx === "number" && r.minGapPx > 0, "minGapPx 必须为正数");
    assert.ok(typeof r.minGapPt === "number" && r.minGapPt > 0, "minGapPt 必须为正数");
    assert.ok(typeof r.density === "number" && r.density > 0, "density 必须为正数");
    assert.ok(Number.isInteger(r.crossings), "crossings 必须为整数");
    assert.ok(Number.isInteger(r.bends), "bends 必须为整数");
    assert.ok(r.widthPt > 0 && r.heightPt > 0, "宽高必须为正");
  }
}
ok("四个候选均实测输出 labelPt / crowded / corridorSlack / minGapPx / minGapPt / density / crossings / bends / 宽高排名表");

// 拥挤判定：balanced 用例中若 spine-row 被标拥挤，reason 必须写出阈值依据
const rowBal = resBal.ranking.find((r) => r.candidate === "spine-row");
if (rowBal.crowded) {
  assert.match(resBal.recommended.reason, /8\.2pt/, "reason 须含 8.2pt 舒适阈值依据");
  assert.ok(rowBal.crowdReasons.length > 0, "拥挤候选须给出拥挤原因");
}
ok("拥挤候选的 reason 含量化阈值依据（若 spine-row 落入拥挤区间）");

// 单行最小版心宽度建议：返回数值宽度与对应 venue（一条横排达到目标字号所需）
assert.ok(resLin.minRowWidthPt == null || resLin.minRowWidthPt > 0, "最小版心宽度须为正数或 null");
assert.ok(["word-a4", "word-a4-25", "word-a4-narrow"].includes(resLin.suggestedVenueForOneRow));
ok(`给出保持一条横排的最小版心宽度建议（${resLin.minRowWidthPt}pt → ${resLin.suggestedVenueForOneRow}）`);

console.log(`\n======== v2.14 布局选型专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
