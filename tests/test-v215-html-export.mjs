// tests/test-v215-html-export.mjs — v2.15 自包含交互 HTML 导出专项测试（Archify / Cocoon 路线）
// 覆盖：单文件零外链（无 CDN 脚本/样式/字体 URL）、内联 SVG、滚轮缩放/拖拽平移/复位/导出 SVG/导出 PNG/打印控件、
// light/dark 双主题、纯函数 buildHtml 契约、CLI JSON 摘要字段、产物无 emoji。
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const load = (rel) => import(pathToFileURL(path.join(SK, rel)).href);

const { buildHtml, resolveSvgPath, EXPORT_HTML_VERSION } = await load("scripts/export-html.mjs");
const { buildV215LanesH } = await load("tests/fixtures/v215-lanes-h.mjs");

let passed = 0;
const ok = (name, detail) => { passed += 1; console.log(`PASS ${name}${detail ? ` | ${detail}` : ""}`); };

// —— 自包含 lanes-h 夹具：不依赖仓库外绝对路径 ——
const { layout, svgText } = await buildV215LanesH();
ok("输入定位", "自包含 v2.15 lanes-h 夹具");

// 1. 双主题均生成且体积 >8KB，含内联 SVG
const light = buildHtml(layout, svgText, { theme: "light", title: "测试图" });
const dark = buildHtml(layout, svgText, { theme: "dark" });
assert.ok(Buffer.byteLength(light, "utf8") > 8192, `light HTML 体积应 >8KB，实际 ${Buffer.byteLength(light, "utf8")}`);
assert.ok(Buffer.byteLength(dark, "utf8") > 8192, `dark HTML 体积应 >8KB，实际 ${Buffer.byteLength(dark, "utf8")}`);
assert.ok(/<svg[\s>]/.test(light), "light 应含内联 <svg>");
assert.ok(/<svg[\s>]/.test(dark), "dark 应含内联 <svg>");
// 回归锁：来源 SVG 常只带 viewBox、不带 width/height；内联到绝对定位层后盒尺寸会塌成 0（图区空白），构建器须补固有宽高
for (const [name, html] of [["light", light], ["dark", dark]]) {
  const open = /<svg\b[^>]*>/i.exec(html);
  assert.ok(open, `${name} 应能取到根 <svg>`);
  assert.ok(/\bwidth\s*="[\d.]+"/.test(open[0]), `${name} 根 svg 应注入固有 width`);
  assert.ok(/\bheight\s*="[\d.]+"/.test(open[0]), `${name} 根 svg 应注入固有 height`);
}
ok("双主题生成 >8KB 且含内联 SVG", `light=${Buffer.byteLength(light, "utf8")}B dark=${Buffer.byteLength(dark, "utf8")}B`);

// 2. 零外链：禁止 <script src>、<link stylesheet href>、@import url(、cdn.；http(s) 仅允许 SVG xmlns 声明
const FORBIDDEN = [
  /<script\s+src\s*=/i,
  /<link[^>]+rel\s*=\s*"stylesheet"[^>]+href\s*=/i,
  /@import\s+url\(/i,
  /cdn\./i,
];
for (const [name, html] of [["light", light], ["dark", dark]]) {
  for (const re of FORBIDDEN) assert.ok(!re.test(html), `${name} 命中禁止外链模式 ${re}`);
  const urls = [...html.matchAll(/https?:\/\/[^"'\s)]+/g)].map((m) => m[0]);
  for (const u of urls) assert.equal(u, "http://www.w3.org/2000/svg", `${name} 出现非 xmlns 外链：${u}`);
}
ok("零外链：无 script src / stylesheet href / @import / cdn，http(s) 仅 svg xmlns");

// 3. 交互与导出控件齐全
for (const [name, html] of [["light", light], ["dark", dark]]) {
  for (const needle of ["addEventListener(\"wheel\"", "addEventListener(\"pointerdown\"", "dblclick", "btn-reset", "btn-svg", "btn-png", "btn-print"]) {
    assert.ok(html.includes(needle), `${name} 缺少交互/控件片段：${needle}`);
  }
  for (const label of ["复位 1:1", "导出 SVG", "导出 PNG 2x", "打印"]) {
    assert.ok(html.includes(label), `${name} 缺少工具栏按钮：${label}`);
  }
}
ok("控件齐全：缩放/平移/复位/导出 SVG/导出 PNG/打印");

// 4. 主题色与 data-theme 分支
assert.match(light, /data-theme="light"/);
assert.match(dark, /data-theme="dark"/);
assert.ok(light.includes("#F5F5F5"), "light 应用纸白底 #F5F5F5");
assert.ok(light.includes("#2D3142"), "light 应用墨色 #2D3142");
assert.ok(light.includes("#BF4520"), "light 应用陶土橙 #BF4520");
assert.ok(dark.includes("#0B1220"), "dark 应用 slate-950 底 #0B1220");
assert.ok(dark.includes("#E2E8F0"), "dark 应用浅色文字 #E2E8F0");
ok("light/dark 主题色与 data-theme 分支正确");

// 5. 页脚来源标注：skill 名 + 版本 + 导出时间
assert.ok(light.includes("feishu-board-studio"), "页脚应标注来源 skill");
assert.ok(light.includes(EXPORT_HTML_VERSION), `页脚应标注版本 ${EXPORT_HTML_VERSION}`);
assert.ok(/导出时间 \d{4}-\d{2}-\d{2}T/.test(light), "页脚应标注导出时间 ISO");
ok("页脚来源/版本/导出时间齐全");

// 6. 纯函数错误契约：空 SVG 抛清晰错误；resolveSvgPath 缺文件抛错
assert.throws(() => buildHtml(layout, "", {}), /svgText 为空/);
assert.throws(() => buildHtml(layout, "   ", {}), /svgText 为空/);
assert.throws(() => resolveSvgPath(path.join(os.tmpdir(), "no-such-layout.json"), null), /未找到内联 SVG/);
ok("错误契约：空 SVG / 缺文件均抛清晰错误，不编造产物");

// 7. CLI 实跑：写临时目录，执行 export-html.mjs，解析 stdout JSON 摘要
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-html-export-"));
fs.writeFileSync(path.join(tmpDir, "layout.json"), JSON.stringify(layout, null, 2));
fs.writeFileSync(path.join(tmpDir, "diagram.svg"), svgText, "utf8");
const cli = path.join(SK, "scripts", "export-html.mjs");
const outHtml = path.join(tmpDir, "diagram.html");
const stdout = execFileSync(process.execPath, [cli, path.join(tmpDir, "layout.json"), "--out", outHtml, "--theme", "light"], { encoding: "utf8" });
const summary = JSON.parse(stdout.trim());
assert.equal(summary.ok, true, "CLI 摘要 ok=true");
assert.ok(summary.outPath && fs.existsSync(summary.outPath), "CLI 应写出 HTML 文件");
assert.ok(summary.bytes > 8192, `CLI 摘要 bytes>8192，实际 ${summary.bytes}`);
assert.equal(summary.theme, "light");
assert.equal(summary.hasInlineSvg, true);
for (const c of ["pan", "zoom", "reset", "export-svg", "export-png", "print"]) {
  assert.ok(summary.controls.includes(c), `CLI 摘要 controls 缺少 ${c}`);
}
const cliHtml = fs.readFileSync(outHtml, "utf8");
assert.ok(cliHtml.includes("data-theme=\"light\""), "CLI 产物应为 light 主题");
ok("CLI 实跑：JSON 摘要字段 ok/outPath/bytes/theme/hasInlineSvg/controls 齐全");

// 8. 产物 HTML 外壳（排除内联 SVG 图体）无 emoji
const EMOJI_RE = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/u;
const stripSvg = (html) => html.replace(/<svg[\s\S]*?<\/svg>/g, "");
for (const [name, html] of [["light", light], ["dark", dark]]) {
  assert.ok(!EMOJI_RE.test(stripSvg(html)), `${name} 外壳出现 emoji`);
}
ok("产物外壳无 emoji");

console.log(`\n======== v2.15 HTML 导出专项测试汇总：ALL PASS (${passed}/${passed}) ========`);
process.exit(0);
