// tests/test-v216-layer-arrows.mjs — v2.16 混合连线：层级间大/粗/宽箭头 + 少量关键细边
// 覆盖：normalizeIR 透传 layerArrows；layoutIR 在相邻容器 gap 内生成 3 枚箭头（不压容器、不越界）；
//       renderIR 的 editorial / pure-arch / paper 三套渲染器都输出 3 个 data-layer-arrow 多边形。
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

const baseIR = (style = "editorial") => ({
  style, direction: "DOWN", kind: "architecture",
  title: "TDSF 三进程架构", subtitle: "桌面端 · Rust 主进程 · Python Sidecar",
  layerArrows: true,
  containers: [
    { id: "c1", label: "1 桌面端", colorIndex: 0 },
    { id: "c2", label: "2 Rust 主进程", colorIndex: 1 },
    { id: "c3", label: "3 Python Sidecar", colorIndex: 2 },
    { id: "c4", label: "4 外部资源", colorIndex: 3 },
  ],
  nodes: [
    { id: "ui", label: "终端工作台", container: "c1", icon: "computer" },
    { id: "hint", label: "纠错提示", container: "c1", icon: "search" },
    { id: "panel", label: "置信度面板", container: "c1", icon: "eye" },
    { id: "guard", label: "执行治理", container: "c2", icon: "shield" },
    { id: "pty", label: "PTY 会话", container: "c2", icon: "link" },
    { id: "audit", label: "审计控制", container: "c2", icon: "list" },
    { id: "loop", label: "ReAct 主循环", container: "c3", icon: "cycle", focus: true },
    { id: "tools", label: "工具编排", container: "c3", icon: "tool" },
    { id: "conv", label: "状态域收敛", container: "c3", icon: "setting" },
    { id: "llm", label: "云端大模型", container: "c4", icon: "brain" },
    { id: "host", label: "目标主机", container: "c4", icon: "terminal" },
    { id: "offline", label: "离线降级", container: "c4", icon: "refresh" },
  ],
  edges: [
    { from: "loop", to: "guard", label: "执行申请" },
    { from: "host", to: "loop", label: "观察回传", style: "aux" },
    { from: "audit", to: "panel", label: "审计回溯", style: "aux" },
  ],
});

assert.equal(normalizeIR(baseIR()).layerArrows, true, "normalizeIR 应透传 layerArrows:true");
assert.deepEqual(normalizeIR({ ...baseIR(), layerArrows: [{ from: "c1", to: "c2" }] }).layerArrows, [{ from: "c1", to: "c2" }]);
ok("IR 规范化透传 layerArrows（true 与显式 from/to 数组）");

const layout = await layoutIR(baseIR(), { engine: "tala-grid", search: false });
assert.equal(layout.layerArrows.length, 3, "四层容器应生成 3 枚层级大箭头");
const zones = new Map(layout.containers.map((c) => [c.id, c]));
for (const a of layout.layerArrows) {
  const ca = zones.get(a.from), cb = zones.get(a.to);
  assert.ok(ca && cb, "箭头必须绑定相邻容器");
  assert.ok(a.y >= ca.y + ca.h + 8, "箭头顶部应在上一容器下方留白内");
  assert.ok(a.y + a.h <= cb.y - 8, "箭头底部应在下一容器上方留白内");
  assert.ok(a.headW > a.shaftW && a.headW <= 30 && a.headW >= 20, "F2 箭头头宽 20~30px（v2.17.3 平衡比例）");
  assert.ok(a.h <= 40 && a.h >= 34, "F2 箭头总长 34~40px（v2.17.3）");
  assert.ok(a.h - a.headH >= 24, "F2 箭头尾巴要够长（≥24px，v2.17.3）");
  assert.ok(a.shaftW >= Math.round(a.headW * 0.35) && a.shaftW <= Math.round(a.headW * 0.45), "F2 杆宽 ≈ 头宽 40%（避免尾巴过窄）");
}
ok("layoutIR 生成 3 枚层间大箭头且均落在容器间隙内", layout.layerArrows.map((a) => `${a.from}->${a.to}`).join(","));

for (const st of ["editorial", "pure-arch", "paper"]) {
  const ir = baseIR(st);
  if (st === "paper") { ir.paperTheme = "ink-carmine"; ir.academicPreset = "academic-serif"; ir.venue = "word-a4-narrow"; }
  const lay = await layoutIR(ir, { engine: "tala-grid", search: false });
  assert.equal(lay.layerArrows.length, 3, `${st} layout 应有 3 枚大箭头`);
  const svg = renderIR(lay);
  const n = (svg.match(/data-layer-arrow="/g) || []).length;
  assert.equal(n, 3, `${st} 渲染器应输出 3 个 data-layer-arrow 多边形，实际 ${n}`);
  assert.ok(svg.includes("data-from-zone=\"c1\"") && svg.includes("data-to-zone=\"c4\""), `${st} 大箭头需带容器绑定属性`);
  if (st === "paper") {
    for (const a of lay.layerArrows) {
      assert.ok(a.headW > a.shaftW && a.headW <= 104 && a.headW >= 40, "paper 箭头保持论文块状（头宽 ≤104px）");
      assert.ok(a.h <= 40 && a.h >= 20, "paper 箭头高度 ≤40px");
      assert.ok(a.shaftW <= Math.round(a.headW * 0.4), "paper 杆宽 ≤ 头宽 40%");
    }
  }
  ok(`${st} 渲染器输出 3 个层级大箭头多边形`);
}

console.log(`\n======== v2.16 层级大箭头混合连线测试：ALL PASS (${passed}/${passed}) ========`);
