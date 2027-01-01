// tests/test-v217-layout-paradigms.mjs — v2.17 版式范式：bipanel / teaser / stacked 嵌套区块引擎
// 覆盖：normalizeIR 透传嵌套字段与节点视觉覆盖；layoutIR 的三种 blocks 引擎排序/对齐；
//       renderIR(editorial) 输出 data-zone-bg / data-zone-frame / number / aside / 节点填色 / icon:none。
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const load = (rel) => import(pathToFileURL(path.join(SK, rel)).href);

const { normalizeIR } = await load("scripts/lib/ir.mjs");
const { layoutIR } = await load("scripts/layout-diagram.mjs");
const { renderIR } = await load("scripts/render-ir.mjs");

let passed = 0;
const ok = (name, detail) => { passed += 1; console.log(`PASS ${name}${detail ? ` | ${detail}` : ""}`); };
const inside = (a, b) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

// ---------- 1. normalizeIR 透传 ----------
const stacked = {
  style: "editorial", layout: "stacked", kind: "architecture", title: "版式测试 · 纵向嵌套",
  containers: [
    { id: "c1", label: "Agent 智能体", number: "01", aside: "围绕目标决策与行动", fill: "#FFFFFF", stroke: "#2D3142", pad: 22, gap: 16, children: ["c1_row", "c1_out"] },
    { id: "c1_row", parent: "c1", dir: "row", fill: "none", stroke: "none", badge: false, label: "", header: 0, pad: 0, gap: 12, children: ["n1", "n2"] },
    { id: "c1_out", parent: "c1", dir: "stack", fill: "#F3F8FB", stroke: "#9EB9E8", badge: false, label: "", header: 0, pad: 12, gap: 0, children: ["n3"] },
  ],
  nodes: [
    { id: "n1", label: "Prompt", note: "目标与约束", icon: "none", container: "c1_row", kind: "card", width: 200, height: 88 },
    { id: "n2", label: "Memory", note: "历史与偏好", icon: "none", container: "c1_row", kind: "card", width: 200, height: 88 },
    { id: "n3", label: "Context 上下文", icon: "none", container: "c1_out", kind: "pill", fill: "#EAF2FF", stroke: "#7EA6E8", height: 56 },
  ],
  edges: [{ from: "n1", to: "n3" }, { from: "n2", to: "n3" }],
};
const norm = normalizeIR(stacked);
assert.equal(norm.containers[1].parent, "c1");
assert.equal(norm.containers[1].dir, "row");
assert.deepEqual(norm.containers[0].children, ["c1_row", "c1_out"]);
assert.equal(norm.containers[0].number, "01");
assert.equal(norm.containers[0].aside, "围绕目标决策与行动");
assert.equal(norm.nodes[0].icon, "none");
assert.equal(norm.nodes[0].hasExplicitIcon, false);
assert.equal(norm.nodes[2].fill, "#EAF2FF");
assert.equal(norm.nodes[2].radius, null);
ok("normalizeIR 透传嵌套容器字段与节点视觉覆盖");

// ---------- 2. stacked：根容器同宽纵向排列，子项在父容器内 ----------
const stLay = await layoutIR(stacked, { search: false });
assert.equal(stLay.engine, "blocks-stacked");
const sc = new Map(stLay.containers.map((c) => [c.id, c]));
const sn = new Map(stLay.nodes.map((n) => [n.id, n]));
assert.ok(sc.get("c1").w > 0 && sc.get("c1").h > 0);
assert.ok(sc.get("c1_row").depth === 1 && sc.get("c1_out").depth === 1);
assert.ok(inside(sc.get("c1_row"), sc.get("c1")) && inside(sc.get("c1_out"), sc.get("c1")));
assert.ok(sc.get("c1_out").y > sc.get("c1_row").y + sc.get("c1_row").h, "stack 子容器应在上一个下方");
assert.ok(inside(sn.get("n1"), sc.get("c1_row")) && inside(sn.get("n2"), sc.get("c1_row")));
assert.ok(sn.get("n2").x > sn.get("n1").x && sn.get("n1").y === sn.get("n2").y, "row 子项应横向并排同高");
assert.ok(sn.get("n3").w === sc.get("c1_out").w - 24, "stack 默认 stretch 撑满内宽");
assert.equal(sc.get("c1").badge, false);
ok("stacked：嵌套容器与节点归属/横排/撑满正确", `engine=${stLay.engine}`);

// ---------- 3. tease：根容器顶对齐横排、宽度按内容不等、可嵌套 row ----------
const teaser = {
  style: "editorial", layout: "teaser", kind: "architecture", title: "版式测试 · 横版阶段管线",
  containers: [
    { id: "t1", label: "阶段一", fill: "#F2F0FA", stroke: "#B8AEDF", pad: 18, gap: 12, children: ["a"] },
    { id: "t2", label: "阶段二", weight: 2, fill: "#EFF8F5", stroke: "#9FD3C6", pad: 18, gap: 12, children: ["b_row"] },
    { id: "b_row", parent: "t2", dir: "row", fill: "none", stroke: "none", badge: false, label: "", header: 0, pad: 0, gap: 10, children: ["b1", "b2"] },
  ],
  nodes: [
    { id: "a", label: "输入", icon: "none", container: "t1", kind: "pill", height: 52, width: 140 },
    { id: "b1", label: "视窗 A", icon: "none", container: "b_row", kind: "card", width: 100, height: 80 },
    { id: "b2", label: "视窗 B", icon: "none", container: "b_row", kind: "card", width: 100, height: 80 },
  ],
  edges: [],
};
const teLay = await layoutIR(teaser, { search: false });
assert.equal(teLay.engine, "blocks-teaser");
const tc = new Map(teLay.containers.map((c) => [c.id, c]));
const tn = new Map(teLay.nodes.map((n) => [n.id, n]));
assert.equal(tc.get("t1").y, tc.get("t2").y, "teaser 根容器应顶对齐");
assert.ok(tc.get("t2").x > tc.get("t1").x + tc.get("t1").w, "teaser 根容器应左到右排列");
assert.ok(inside(tc.get("b_row"), tc.get("t2")));
assert.ok(inside(tn.get("b1"), tc.get("b_row")) && inside(tn.get("b2"), tc.get("b_row")));
assert.ok(tn.get("b2").x > tn.get("b1").x && tn.get("b1").y === tn.get("b2").y);
ok("teaser：根容器顶对齐横排与嵌套 row 正确", `engine=${teLay.engine}`);

// ---------- 4. bipanel：两栏等外高、权重分配总宽、嵌套行 ----------
const bipanel = {
  style: "editorial", layout: "bipanel", kind: "architecture", title: "版式测试 · 左右对比", canvasWidth: 1200,
  containers: [
    { id: "L", label: "左侧", fill: "#F4F5F7", stroke: "#D8DCE3", pad: 20, gap: 12, children: ["l1", "l2"] },
    { id: "l1", parent: "L", dir: "row", fill: "none", stroke: "none", badge: false, label: "", header: 0, pad: 0, gap: 10, children: ["a1", "a2"] },
    { id: "R", label: "右侧", weight: 2, fill: "#FFFFFF", stroke: "#BBD0F0", pad: 20, gap: 12, children: ["r1"] },
  ],
  nodes: [
    { id: "a1", label: "Agent A", icon: "none", container: "l1", kind: "card", width: 120, height: 84 },
    { id: "a2", label: "Agent B", icon: "none", container: "l1", kind: "card", width: 120, height: 84 },
    { id: "l2", label: "结论", icon: "none", container: "L", kind: "card", height: 88 },
    { id: "r1", label: "项目 A", icon: "none", container: "R", kind: "card", height: 88 },
  ],
  edges: [],
};
const biLay = await layoutIR(bipanel, { search: false });
assert.equal(biLay.engine, "blocks-bipanel");
const bc = new Map(biLay.containers.map((c) => [c.id, c]));
assert.equal(bc.get("L").h, bc.get("R").h, "bipanel 两栏应等外高");
assert.ok(bc.get("R").x > bc.get("L").x + bc.get("L").w, "bipanel 右侧应在左侧右边");
assert.ok(bc.get("R").w > bc.get("L").w, "weight 2 的右栏应更宽");
assert.ok(inside(bc.get("l1"), bc.get("L")));
assert.ok(inside(biLay.nodes.find((n) => n.id === "l2"), bc.get("L")));
ok("bipanel：左右等外高、权重宽度与嵌套正确", `L=${bc.get("L").w}x${bc.get("L").h} R=${bc.get("R").w}x${bc.get("R").h}`);

// ---------- 5. renderIR 输出：嵌套区块双 polyline、编号/副标题、节点填色与 icon:none ----------
const svg = renderIR(stLay);
assert.ok(svg.includes('data-zone-bg="c1"') && svg.includes('data-zone-frame="c1"'));
assert.ok(svg.includes('data-zone-bg="c1"') && svg.includes('data-zone-frame="c1_out"'));
assert.ok(svg.includes('data-zone-aside="c1"') && svg.includes("01 Agent 智能体"), "容器编号与右对齐副标题应输出");
assert.ok(svg.includes('fill="#EAF2FF"') && svg.includes('stroke="#7EA6E8"'), "节点 fill/stroke 覆盖应输出");
assert.ok(!svg.includes('data-icon-for="n1"') && !svg.includes('data-icon-for="n3"'), "icon:none 节点不应绘制图标");
ok("renderIR(editorial)：嵌套区块底色/边框、编号副标题、节点覆盖与 icon:none 输出正确");

// ---------- 6. 未归属容器的节点应明确报错 ----------
await assert.rejects(
  () => layoutIR({ ...stacked, nodes: [...stacked.nodes, { id: "orphan", label: "孤儿", icon: "none" }] }, { search: false }),
  /未归属任何容器/,
  "blocks 布局下节点必须归属某个容器"
);
ok("未归属容器的节点在 blocks 布局中明确报错");

console.log(`\n======== v2.17 版式范式嵌套区块测试：ALL PASS (${passed}/${passed}) ========`);
