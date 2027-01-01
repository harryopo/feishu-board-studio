// tests/test-v215-drawio.mjs — v2.15 .drawio 导出器结构自检 + 真实 lanes-h layout 端到端测试
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildV215LanesH } from "./fixtures/v215-lanes-h.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, "..");
const { buildDrawioModel, validateDrawioXml } = await import(pathToFileURL(path.join(skillRoot, "scripts", "export-drawio.mjs")).href);

// 自包含 lanes-h 夹具：不依赖仓库外绝对路径，任何机器可复现
const { layout } = await buildV215LanesH();

let passed = 0;
function ok(name) { passed += 1; console.log("PASS " + name); }

// 1. 模型构建 + 结构自检：mxGraphModel/root 存在，0 悬空端点
const { xml, stats } = buildDrawioModel(layout, { containers: true });
const check = validateDrawioXml(xml);
assert.ok(/<mxGraphModel\b/.test(xml), "缺少 mxGraphModel 根");
assert.ok(/<root>/.test(xml), "缺少 root 层");
assert.ok(check.ok, "结构自检未通过: " + JSON.stringify(check));
assert.equal(check.danglingSources.length, 0, "存在悬空连线端点: " + JSON.stringify(check.danglingSources));
ok("mxGraphModel/root 存在，边全部绑定到真实卡片 cell，0 悬空");

// 2. cell 数 >= 节点数；边数与 IR 边数一致
assert.ok(check.nodeCells >= layout.nodes.length, `顶点 cell ${check.nodeCells} 应 >= 节点 ${layout.nodes.length}`);
const expectedEdgeCells = layout.edges.length + (layout.busBars || []).length;
assert.equal(check.edgeCells, expectedEdgeCells, "edge cell 数应与 IR 边 + 母线数一致");
assert.equal(stats.edgeCount, layout.edges.length);
ok(`顶点 cell ${check.nodeCells} >= 节点 ${layout.nodes.length}，edge cell ${check.edgeCells}（${layout.edges.length} 边 + ${(layout.busBars || []).length} 母线）`);

// 3. 关键文本存在：角标低危/中危/高危 + 关键 label
for (const text of ["低危", "中危", "高危"]) {
  assert.ok(xml.includes(text), `缺少角标文本: ${text}`);
}
for (const text of ["ECC SECDED", "故障风险评分", "Kernel Panic"]) {
  assert.ok(xml.includes(text), `缺少关键 label: ${text}`);
}
ok("角标 低危/中危/高危 与关键 label（ECC SECDED / 故障风险评分 / Kernel Panic）均存在");

// 4. waypoint 数与 layout 折点一致（edges + busBars）
const expectedPts =
  layout.edges.reduce((s, e) => s + (e.points || []).length, 0) +
  (layout.busBars || []).reduce((s, b) => s + (b.points || []).length, 0);
assert.equal(stats.waypointCount, expectedPts, `waypoint ${stats.waypointCount} != 预期 ${expectedPts}`);
ok(`waypoint 数与 layout 折点一致（${expectedPts}）`);

// 5. lanes-h 契约：容器等大；XML 中三个容器 cell 宽高分别相等
const containers = layout.containers || [];
if (containers.length >= 2) {
  const w0 = containers[0].w, h0 = containers[0].h;
  for (const c of containers) {
    assert.equal(c.w, w0, "容器宽必须相等");
    assert.equal(c.h, h0, "容器高必须相等");
  }
  const re = /<mxCell id="(c\d+)"[^>]*>\s*<mxGeometry x="(-?\d+)" y="(-?\d+)" width="(\d+)" height="(\d+)"/g;
  const seen = new Map();
  let m;
  while ((m = re.exec(xml)) !== null) seen.set(m[1], { w: Number(m[4]), h: Number(m[5]) });
  assert.equal(seen.size, containers.length, "XML 容器 cell 数与 layout 一致");
  for (const c of containers) {
    const g = seen.get(c.id);
    assert.ok(g, `XML 缺少容器 cell ${c.id}`);
    assert.equal(g.w, c.w, `容器 ${c.id} 宽不一致`);
    assert.equal(g.h, c.h, `容器 ${c.id} 高不一致`);
  }
  ok("lanes-h 三容器等大契约在 drawio XML 中成立");
}

// 6. 纯函数自检：悬空端点检测有效（人为制造一条 source 不存在的边，应被识别）
const broken = { ...layout, edges: [...layout.edges, { id: "x99", from: "nope", to: "ecc", points: [[1, 1], [2, 2]] }] };
const bad = buildDrawioModel(broken, { containers: true });
const badCheck = validateDrawioXml(bad.xml);
assert.equal(badCheck.ok, false, "悬空边应被判为自检不通过");
assert.ok(badCheck.danglingSources.some((d) => d.value === "nope"), "应报出悬空 source=nope");
ok("自检函数可识别悬空端点（故障路径有效）");

console.log(`\n======== v2.15 drawio 导出测试汇总：ALL PASS (${passed}/${passed}) ========`);
