// tests/test-v215-vsdx.mjs — v2.15 .vsdx 导出器端到端测试（Visio COM 16.0）
// 若无 Visio 环境：skip 并打印 [WARN] visio unavailable；本机已确认 Visio COM 可用，期望真实跑通。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

import { buildV215LanesH } from "./fixtures/v215-lanes-h.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const { runVsdxExport } = await import(pathToFileURL(path.join(skillRoot, "scripts", "export-vsdx.mjs")).href);
const JSZip = require("jszip");

// 自包含 lanes-h 夹具：不依赖仓库外绝对路径，任何机器可复现
const { layout } = await buildV215LanesH();

function visioAvailable() {
  const probe = spawnSync("powershell", ["-NoProfile", "-Command", "[type]::GetTypeFromProgID('Visio.Application') -ne $null"], { encoding: "utf8" });
  return probe.status === 0 && /True/i.test(probe.stdout);
}

if (!visioAvailable()) {
  console.log("[WARN] visio unavailable: 跳过 vsdx 端到端测试（本机若无 Visio COM 属预期 skip）");
  process.exit(0);
}

let passed = 0;
function ok(name) { passed += 1; console.log("PASS " + name); }

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-test-vsdx-"));
const outVsdx = path.join(tmpDir, "diagram.vsdx");
const outPng = path.join(tmpDir, "vsdx-preview.png");

// 1. 真实调用导出器（Visio COM 较慢，外部给予 60~120s 超时）
const result = runVsdxExport(layout, { outPath: outVsdx, png: outPng, widthPt: 415, force: true });
assert.ok(result.ok, "vsdx 导出失败: " + JSON.stringify(result));
ok("Visio COM 导出 .vsdx 成功");

// 2. .vsdx 存在且 >10KB（原生 OpenXML 包，非单文件位图）
assert.ok(fs.existsSync(outVsdx), "vsdx 文件不存在");
const vsdxBytes = fs.statSync(outVsdx).size;
assert.ok(vsdxBytes > 10 * 1024, `vsdx 体积 ${vsdxBytes} 字节，应 >10KB`);
ok(`vsdx 落盘存在，${vsdxBytes} 字节（>10KB）`);

// 3. 解包校验：zip 含 page1.xml，全是原生 Shape，无 visio/media 位图条目
const zip = await JSZip.loadAsync(fs.readFileSync(outVsdx));
const entries = Object.keys(zip.files);
assert.ok(entries.includes("visio/pages/page1.xml"), "缺少 visio/pages/page1.xml");
const mediaEntries = entries.filter((e) => e.startsWith("visio/media/"));
assert.equal(mediaEntries.length, 0, "vsdx 不应包含位图 media 条目: " + mediaEntries.join(","));
const pageXml = await zip.files["visio/pages/page1.xml"].async("string");
const shapeCount = (pageXml.match(/<Shape\b/g) || []).length;
assert.ok(shapeCount >= 12, `page1.xml 原生 Shape 数 ${shapeCount}，应 >=12`);
ok(`解包校验通过：page1.xml 存在，原生 Shape ${shapeCount} 个，media 位图 0 个`);

// 4. 文本内容存在：关键 label / 角标
for (const text of ["ECC SECDED", "故障风险评分", "低危"]) {
  assert.ok(pageXml.includes(text), `page1.xml 缺少文本: ${text}`);
}
ok("page1.xml 文本含 ECC SECDED / 故障风险评分 / 低危");

// 5. 预览 PNG 存在且 >5KB（Visio Page.Export 默认分辨率偏低，按契约接受低分辨率）
assert.ok(fs.existsSync(outPng), "预览 PNG 不存在");
const pngBytes = fs.statSync(outPng).size;
assert.ok(pngBytes > 5 * 1024, `PNG 体积 ${pngBytes} 字节，应 >5KB（分辨率偏低为已知限制）`);
ok(`预览 PNG 存在，${pngBytes} 字节（>5KB，分辨率以 Visio Page.Export 默认值为准）`);

// 6. 摘要字段完整
assert.equal(result.edgeCount, layout.edges.length, "摘要 edgeCount 与 IR 边数一致");
assert.ok(result.waypointCount > 0, "摘要 waypointCount > 0");
ok(`摘要字段完整：shape=${result.shapeCount}, edge=${result.edgeCount}, waypoint=${result.waypointCount}`);

console.log(`\n======== v2.15 vsdx 导出测试汇总：ALL PASS (${passed}/${passed}) ========`);
