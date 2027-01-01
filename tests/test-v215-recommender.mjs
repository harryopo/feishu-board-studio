// tests/test-v215-recommender.mjs — v2.15 选型器「拥挤度/呼吸感」维度专项测试
// 覆盖：word-a4 / word-a4-25 / word-a4-narrow 三版心推荐结果；小内容用例仍能选 spine-row；
// 拥挤标记与 8.2pt 阈值边界；纯函数与 CLI 输出一致。
// 纯 JS：layoutIR + exportTikZ，不起 xelatex / 不联网，秒级完成。
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, "..");
const skUrl = (rel) => new URL(rel, `file:///${skillRoot.replace(/\\/g, "/")}/`).href;
const { recommendLayout } = await import(skUrl("scripts/recommend-layout.mjs"));

let passed = 0;
function ok(name) { passed += 1; console.log("PASS " + name); }

// RAS 闭环：3 容器等大框（成员 3/2/3，8 节点，8 边，含 badge 与反馈边）——终版 lanes-h 内容
function rasIR() {
  return {
    style: "paper", paperTheme: "midnight-copper", venue: "word-a4", layout: "lanes-h", direction: "RIGHT",
    title: "Linux RAS 容错与纠错闭环架构", paperKind: "stage-pipeline",
    spine: ["c1", "c2", "c3"],
    containers: [
      { id: "c1", label: "1 监测与纠错", colorIndex: 0 },
      { id: "c2", label: "2 汇聚与研判", colorIndex: 1 },
      { id: "c3", label: "3 分级处置", colorIndex: 2 },
    ],
    nodes: [
      { id: "ecc", label: "ECC SECDED", math: "d_{\\min} = 3", container: "c1" },
      { id: "dram", label: "DRAM 比特翻转", note: "物理位翻转脉冲", kind: "pill", container: "c1" },
      { id: "edac", label: "EDAC 事件捕获", note: "内核 RAS 监控", container: "c1" },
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

// v2.14 被否掉的 wine 原型：1 容器、8 节点紧凑横排（一条横排在窄版心下字号掉到 6.75/7.75pt）
function wineIR() {
  return {
    style: "paper", layout: "spine", direction: "RIGHT", venue: "word-a4", column: "double",
    title: "Linux RAS 容错与纠错闭环架构", compact: true,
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
      { from: "dram", to: "ecc" }, { from: "ecc", to: "edac", label: "CE/UE" },
      { from: "edac", to: "judge", label: "mc_event" }, { from: "judge", to: "offl" },
      { from: "judge", to: "sigb" }, { from: "judge", to: "kd" },
      { from: "edac", to: "rasd", style: "aux", label: "trace" },
      { from: "rasd", to: "ecc", style: "grad", label: "巡检反馈" },
    ],
    themeColor: "#9F1239", fontFamily: "sans",
  };
}

// 小内容用例：4 站短标签线性链，版心足够宽，一条横排应仍可被推荐
function smallIR() {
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

// 1. RAS 三版心：推荐 lanes-h，且 lanes-h 非拥挤、labelPt ≥ 8.2
for (const venue of ["word-a4", "word-a4-25", "word-a4-narrow"]) {
  const res = await recommendLayout(rasIR(), { venue });
  assert.equal(res.recommended.candidate, "lanes-h", `RAS 在 ${venue} 应推荐 lanes-h，实际 ${res.recommended.candidate}`);
  assert.equal(res.recommended.crowded, false, `RAS 在 ${venue} 的推荐候选不应拥挤`);
  assert.ok(res.recommended.labelPt >= 8.2, `RAS 在 ${venue} 推荐 labelPt 须 ≥8.2，实际 ${res.recommended.labelPt}`);
  const lanes = res.ranking.find((r) => r.candidate === "lanes-h");
  assert.ok(lanes.corridorSlack > 0, "lanes-h 走廊余量须为正");
  assert.equal(res.allCrowded, false, "RAS 存在非拥挤候选，allCrowded 应为 false");
  ok(`RAS ${venue} → lanes-h（labelPt=${res.recommended.labelPt}pt，走廊余量 ${res.recommended.corridorSlack}pt，非拥挤）`);
}

// 2. wine 原型 a4 / a4-25：spine-row 被标 crowded，且不得成为推荐
for (const venue of ["word-a4", "word-a4-25"]) {
  const res = await recommendLayout(wineIR(), { venue });
  const row = res.ranking.find((r) => r.candidate === "spine-row");
  assert.equal(row.crowded, true, `wine ${venue} spine-row 应判拥挤（labelPt=${row.labelPt}）`);
  assert.ok(row.labelPt < 8.2, `wine ${venue} spine-row labelPt 须 <8.2，实际 ${row.labelPt}`);
  assert.notEqual(res.recommended.candidate, "spine-row", `wine ${venue} 不得推荐拥挤的 spine-row`);
  assert.equal(res.recommended.crowded, false, "wine 推荐候选应来自非拥挤池");
  assert.match(res.recommended.reason, /8\.2pt/, "reason 须点出 8.2pt 阈值依据");
  ok(`wine ${venue} spine-row 拥挤（${row.labelPt}pt），改推荐 ${res.recommended.candidate}（非拥挤）`);
}

// 3. 小内容用例：spine-row 仍可被推荐且非拥挤
const resSmall = await recommendLayout(smallIR(), { venue: "word-a4" });
assert.equal(resSmall.recommended.candidate, "spine-row", `小内容应可推荐 spine-row，实际 ${resSmall.recommended.candidate}`);
assert.equal(resSmall.recommended.crowded, false, "小内容 spine-row 不应拥挤");
assert.ok(resSmall.recommended.labelPt >= 8.2, `小内容 spine-row labelPt 须 ≥8.2，实际 ${resSmall.recommended.labelPt}`);
ok("小内容（4 站短标签）word-a4 → spine-row 非拥挤，横排通道保留");

// 4. 阈值边界一致性：所有候选满足「labelPt < 8.2 ⇒ crowded=true」；非 crowded 候选 labelPt ≥ 8.2
for (const res of [await recommendLayout(rasIR(), { venue: "word-a4" }), await recommendLayout(wineIR(), { venue: "word-a4-25" }), resSmall]) {
  for (const r of res.ranking) {
    if (r.labelPt < 8.2) {
      assert.equal(r.crowded, true, `${r.candidate} labelPt=${r.labelPt}<8.2 应拥挤`);
    } else {
      // labelPt 达标时只可能因走廊余量判拥挤；非拥挤候选必须 labelPt 达标
      if (!r.crowded) assert.ok(r.labelPt >= 8.2, `${r.candidate} 非拥挤但 labelPt=${r.labelPt}`);
    }
  }
}
ok("拥挤标记与 8.2pt 阈值边界一致（低字号必拥挤，非拥挤候选字号必达标）");

// 5. 纯函数与 CLI 输出一致：RAS word-a4 推荐候选与 labelPt 必须相同
const probeDir = path.resolve(skillRoot, "..", "v2.15-终版横向等大框与全skill吸纳测试", "probes-a");
fs.mkdirSync(probeDir, { recursive: true });
const probeIr = path.join(probeDir, "cli-consistency-input.json");
fs.writeFileSync(probeIr, JSON.stringify(rasIR(), null, 2));
const cliOut = execFileSync(
  process.execPath,
  [path.join(skillRoot, "scripts", "recommend-layout.mjs"), probeIr, "--venue", "word-a4", "--json"],
  { encoding: "utf8" },
);
const cliRes = JSON.parse(cliOut);
const fnRes = await recommendLayout(rasIR(), { venue: "word-a4" });
assert.equal(cliRes.recommended.candidate, fnRes.recommended.candidate, "CLI 与纯函数推荐候选须一致");
assert.equal(cliRes.recommended.labelPt, fnRes.recommended.labelPt, "CLI 与纯函数 labelPt 须一致");
assert.equal(cliRes.comfortMinPt, 8.2, "CLI 输出须暴露舒适阈值 8.2pt");
assert.equal(cliRes.ranking.length, 4, "CLI 排名表须覆盖 4 个候选");
ok("CLI --json 与 recommendLayout 纯函数结果一致（候选 / labelPt / 阈值 / 排名表）");

// 6. 推荐条目结构完整：irPatch 语义不变，附带拥挤字段
const rec = fnRes.recommended;
assert.ok(rec.irPatch && typeof rec.irPatch === "object", "recommended.irPatch 必须为对象");
assert.equal(typeof rec.crowded, "boolean", "recommended.crowded 必须为布尔");
assert.ok(Array.isArray(rec.crowdReasons), "recommended.crowdReasons 必须为数组");
assert.ok(typeof rec.corridorSlack === "number", "recommended.corridorSlack 必须为数值");
ok("推荐条目含 irPatch / crowded / crowdReasons / corridorSlack，irPatch 语义不变");

console.log(`\n======== v2.15 选型器拥挤度专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
