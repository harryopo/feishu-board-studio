#!/usr/bin/env node
// test-portability.mjs — 可移植性、依赖完整性、IR/CLI 契约与脱离宿主私有目录（.workbuddy）的沙盒验证测试
// 目标：防止「本机硬编码路径掩盖漏依赖」「IR 字段未接线」「CLI 参数值误当输入文件」等回归。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { createRequire } from "node:module";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const load = (rel) => import(pathToFileURL(path.join(SK, rel)).href);

const { buildRetryPlan, reduceTransitiveEdges } = await load("scripts/build-diagram.mjs");
const { layoutIR } = await load("scripts/layout-diagram.mjs");
const { normalizeIR } = await load("scripts/lib/ir.mjs");
const { positionalArgs, firstJsonPositional } = await load("scripts/lib/cli-util.mjs");
const { resolveLarkCliEntry } = await load("scripts/lib/feishu-cli.mjs");

const outRoot = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-portability-"));
let allOk = true;
async function tryCase(name, fn) {
  try { const detail = await fn(); console.log(`PASS ${name}${detail ? ` | ${detail}` : ""}`); }
  catch (e) { allOk = false; console.log(`FAIL ${name} | ${String(e.stack || e.message || e)}`); }
}
const assert = (cond, msg) => { if (!cond) throw new Error(msg); };

await tryCase("深色画布风格（blueprint）原生编译自动铺底层画布底色防浅字白底隐形", async () => {
  const { compileFeishuNative } = await load("scripts/lib/feishu-native.mjs");
  const bpLayout = {
    style: "blueprint", width: 1200, height: 800, nodes: [{ id: "a", label: "模块A", x: 100, y: 200, w: 200, h: 80 }],
    containers: [], edges: [],
  };
  const bp = compileFeishuNative(bpLayout, { typographyPreset: "classic" });
  const firstLocal = bp.meta.localIds && bp.meta.localIds[0];
  assert(firstLocal && firstLocal.includes("canvas_bg"), `深色风格首层应为 canvas_bg，实际 ${firstLocal}`);
  const bgNode = bp.nodes[0];
  const fillHex = String((bgNode.style && (bgNode.style.fill_color || bgNode.style.fillColor)) || "").toUpperCase();
  assert(fillHex.includes("0B223D"), `canvas_bg 应填充主题深底色 #0B223D，实际 ${fillHex}`);
  assert(bgNode.width >= 1200 && bgNode.height >= 800 && bgNode.locked === false, "canvas_bg 尺寸应覆盖画布且 locked:false");
  // 浅色风格不应插入整张深色画布底色块
  const ed = compileFeishuNative({ style: "editorial", width: 1000, height: 700, nodes: [{ id: "a", label: "A", x: 100, y: 100, w: 180, h: 60 }], containers: [], edges: [] });
  assert(!(ed.meta.localIds && ed.meta.localIds.some((x) => String(x).includes("canvas_bg"))), "浅色风格不应插入深色 canvas_bg");
  return `canvas_bg fill=${fillHex} ${bgNode.width}x${bgNode.height} 首位且 locked:false，浅色风格不误插`;
});

await tryCase("静态扫描：scripts/ 源码无写死的个人用户目录或私有盘符硬编码路径", () => {
  // 构造检测模式避免本测试文件自身命中：匹配 X:/Users/<用户名>/ 字面量与写死的 D:/Tools/TinyTeX 路径
  const userDirRe = new RegExp("[A-Za-z]:[/\\\\]+Users[/\\\\]+[A-Za-z0-9_]+[/\\\\]+", "i");
  const badDrives = ["D:" + "/Tools/TinyTeX", "D:" + "\\Tools\\TinyTeX"];
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(p);
      else if (entry.name.endsWith(".mjs")) {
        const txt = fs.readFileSync(p, "utf8");
        if (userDirRe.test(txt)) offenders.push(path.relative(SK, p) + " (hardcoded user dir)");
        if (badDrives.some((b) => txt.includes(b))) offenders.push(path.relative(SK, p) + " (hardcoded D:/Tools)");
      }
    }
  };
  walk(path.join(SK, "scripts"));
  assert(offenders.length === 0, `发现硬编码个人路径：${offenders.join(", ")}`);
  return "scripts/ 0 处个人用户目录/私有盘符硬编码";
});

await tryCase("依赖声明完整性：运行时核心包均在 dependencies 声明且可在本地 node_modules 解析", () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(SK, "package.json"), "utf8"));
  const deps = pkg.dependencies || {};
  const required = ["@icon-park/svg", "elkjs", "mathjax-full", "pptxgenjs", "playwright-core"];
  for (const r of required) {
    assert(Boolean(deps[r]), `package.json dependencies 缺少 ${r}`);
    const resolved = require.resolve(r, { paths: [SK] });
    assert(resolved.startsWith(SK), `${r} 解析到了 skill 目录之外（依赖外部环境）：${resolved}`);
  }
  // lock 文件同步包含 @icon-park/svg
  const lock = fs.readFileSync(path.join(SK, "package-lock.json"), "utf8");
  assert(lock.includes("node_modules/@icon-park/svg"), "package-lock.json 未包含 @icon-park/svg（lock 与 package.json 不同步）");
  return `dependencies=${Object.keys(deps).join(", ")}`;
});

await tryCase("IR engine 契约：默认值为 auto，非 paper 重试计划首轮尊重 IR.engine", async () => {
  const norm = normalizeIR({ kind: "architecture", nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }], edges: [{ from: "a", to: "b" }] });
  assert(norm.engine === "auto", `normalizeIR 默认 engine 应为 auto，实际 ${norm.engine}`);
  const plan = buildRetryPlan({ kind: "architecture", engine: "tala" }, {});
  assert(plan[0].engine === "tala", `IR engine=tala 未在首轮计划生效：${JSON.stringify(plan)}`);
  // 真实 layoutIR 不传 engine 参数时读取 IR.engine
  const l = await layoutIR({ kind: "flowchart", engine: "elk", nodes: [{ id: "a", label: "开始", kind: "start" }, { id: "b", label: "处理" }], edges: [{ from: "a", to: "b" }] }, {});
  assert(l.engine === "elk" || l.engine.startsWith("elk"), `layoutIR 未使用 IR.engine=elk：${l.engine}`);
  return "默认 auto + IR.engine 首轮计划生效";
});

await tryCase("allowTransitiveReduction 开关契约：显式 false 时任何重试轮都不精简边", () => {
  const base = {
    kind: "architecture",
    nodes: [{ id: "A", label: "A" }, { id: "B", label: "B" }, { id: "C", label: "C" }],
    edges: [{ from: "A", to: "B" }, { from: "B", to: "C" }, { from: "A", to: "C" }],
  };
  const defaultPlan = buildRetryPlan(base, {});
  assert(defaultPlan.some((p) => p.transitiveReduction === true), "默认 auto 重试计划未包含传递约简候选（破坏向后兼容）");
  const noTrPlan = buildRetryPlan({ ...base, allowTransitiveReduction: false }, {});
  assert(noTrPlan.length >= 3 && noTrPlan.every((p) => !p.transitiveReduction), `allowTransitiveReduction:false 仍有精简步骤：${JSON.stringify(noTrPlan)}`);
  // spine 永不精简
  const spinePlan = buildRetryPlan({ ...base, layout: "spine" }, {});
  assert(spinePlan.every((p) => !p.transitiveReduction), "spine 布局不应做传递约简");
  // 显式 true 与非 paper 兼容
  const yesTrPlan = buildRetryPlan({ ...base, allowTransitiveReduction: true }, {});
  assert(yesTrPlan.some((p) => p.transitiveReduction), "显式 allowTransitiveReduction:true 未开启精简");
  return "default / false / spine / true 四态开关断言通过";
});

await tryCase("CLI 参数解析：--requirements req.json 等选项值不被误识别为输入 IR 文件", () => {
  const args = ["--requirements", "requirements.json", "--out-dir", "out-dir-name", "my-ir.json", "--evidence-policy", "strict"];
  assert(firstJsonPositional(args) === "my-ir.json", `误把选项值当输入文件：${firstJsonPositional(args)}`);
  assert(positionalArgs(args).join(",") === "my-ir.json", "positionalArgs 未正确跳过带值 flag");
  // 真实 CLI 测试：--out 在输入文件之前
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-cli-order-"));
  const irPath = path.join(tmp, "input.ir.json");
  const layoutOut = path.join(tmp, "target-layout.json");
  fs.writeFileSync(irPath, JSON.stringify({ kind: "architecture", nodes: [{ id: "a", label: "甲" }, { id: "b", label: "乙" }], edges: [{ from: "a", to: "b" }] }), "utf8");
  const out = execFileSync(process.execPath, [path.join(SK, "scripts", "layout-diagram.mjs"), "--out", layoutOut, "--engine", "elk", irPath], { encoding: "utf8" });
  const j = JSON.parse(out.slice(out.indexOf("{")));
  assert(j.out === layoutOut && fs.existsSync(layoutOut), `--out 参数解析错误：${JSON.stringify(j)}`);
  return "options-first 真实 CLI 执行成功";
});

await tryCase("lark-cli.cmd 的 %dp0% 路径展开（模拟非标准安装目录解析）", () => {
  const fakeDir = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-fake-npm-"));
  const fakeRunJs = path.join(fakeDir, "node_modules", "@larksuite", "cli", "scripts", "run.js");
  fs.mkdirSync(path.dirname(fakeRunJs), { recursive: true });
  fs.writeFileSync(fakeRunJs, "console.log('lark-cli version 9.9.9');", "utf8");
  fs.writeFileSync(path.join(fakeDir, "lark-cli.cmd"), '@ECHO off\r\n"%dp0%\\node_modules\\@larksuite\\cli\\scripts\\run.js" %*\r\n', "utf8");
  const oldPath = process.env.PATH;
  try {
    process.env.PATH = fakeDir; // 仅放模拟目录，强制走 cmd-entry 正则分支
    const r = resolveLarkCliEntry();
    assert(r.ok, `模拟 cmd 解析失败：${r.error}`);
    assert(r.via === "cmd-entry" && path.resolve(r.entry) === path.resolve(fakeRunJs), `未通过 %dp0% 展开命中真实入口：${JSON.stringify(r)}`);
  } finally {
    process.env.PATH = oldPath;
  }
  return "模拟 %dp0% cmd 精确解析到 cmd-entry";
});

await tryCase("脱离 .workbuddy 私有目录沙盒子进程：模拟外部机器无宿主目录仍能完整构建与原生编译", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-isolated-"));
  const guardPath = path.join(tmp, "guard.mjs");
  // 预加载拦截：所有对 .workbuddy 私有目录的 require/resolve/fs 访问一律视为不存在（模拟外部纯净机器）
  const guardSrc = `
import fs from 'node:fs';
import Module from 'node:module';
const isWb = (p) => typeof p === 'string' && /[\\\\/]\\.workbuddy[\\\\/]/.test(p);
const origExists = fs.existsSync.bind(fs);
fs.existsSync = (p) => isWb(String(p)) ? false : origExists(p);
const origReadFileSync = fs.readFileSync.bind(fs);
fs.readFileSync = (p, ...rest) => { if (isWb(String(p))) { const e = new Error('ENOENT simulated: ' + p); e.code = 'ENOENT'; throw e; } return origReadFileSync(p, ...rest); };
const origResolve = Module._resolveFilename.bind(Module);
Module._resolveFilename = function(request, ...rest) {
  if (isWb(String(request))) { const e = new Error('MODULE_NOT_FOUND simulated: ' + request); e.code = 'MODULE_NOT_FOUND'; throw e; }
  const r = origResolve(request, ...rest);
  if (isWb(String(r))) { const e = new Error('MODULE_NOT_FOUND in workbuddy: ' + r); e.code = 'MODULE_NOT_FOUND'; throw e; }
  return r;
};
`;
  fs.writeFileSync(guardPath, guardSrc, "utf8");
  const runnerPath = path.join(tmp, "runner.mjs");
  const runnerSrc = `
import { layoutIR } from ${JSON.stringify(pathToFileURL(path.join(SK, "scripts", "layout-diagram.mjs")).href)};
import { renderIR } from ${JSON.stringify(pathToFileURL(path.join(SK, "scripts", "render-ir.mjs")).href)};
import { compileFeishuNative } from ${JSON.stringify(pathToFileURL(path.join(SK, "scripts", "lib", "feishu-native.mjs")).href)};
const layout = await layoutIR({
  style: 'pure-arch', title: '外部纯净机器架构图',
  containers: [{ id: 'c1', label: '接入层' }],
  nodes: [{ id: 'u', label: '用户网关', icon: 'api', container: 'c1' }, { id: 's', label: '推理服务', icon: 'cpu', container: 'c1' }],
  edges: [{ from: 'u', to: 's', label: 'HTTPS' }],
}, { engine: 'elk' }); // 纯 ELK 路径（无 D2）
const svg = renderIR(layout);
const native = compileFeishuNative(layout, { svgText: svg });
if (native.meta.iconSvgs < 2 || native.meta.flowConnectors !== 1) {
  throw new Error('纯净沙盒下图标或连线编译异常: ' + JSON.stringify(native.meta));
}
console.log(JSON.stringify({ ok: true, icons: native.meta.iconSvgs, flow: native.meta.flowConnectors }));
`;
  fs.writeFileSync(runnerPath, runnerSrc, "utf8");
  const out = execFileSync(process.execPath, ["--import", pathToFileURL(guardPath).href, runnerPath], {
    encoding: "utf8",
    cwd: tmp,
    timeout: 90000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const line = out.trim().split("\n").filter((l) => l.startsWith("{")).pop();
  const res = JSON.parse(line);
  assert(res.ok && res.icons >= 2, `纯净沙盒结果异常：${out}`);
  return `无 .workbuddy 环境下 ELK + IconPark + 原生编译通过（icons=${res.icons}, flow=${res.flow}）`;
});

await tryCase("无 D2 纯净环境 ELK 分层间距回归：带多容器与回流的标准样例 agent-arch 通过四重门禁", () => {
  // 回归背景：此前子容器未声明 layered spacing，INCLUDE_CHILDREN 下回退 ELK 默认 20px 层距导致末端短段恒为 10px、4 轮重试全败
  const guardDir = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-elk-sandbox-"));
  const guardPath = path.join(guardDir, "guard.mjs");
  fs.writeFileSync(guardPath, `
import fs from 'node:fs';
const isWb = (p) => typeof p === 'string' && /[\\\\/]\\.workbuddy[\\\\/]/.test(p);
const origExists = fs.existsSync.bind(fs);
fs.existsSync = (p) => isWb(String(p)) ? false : origExists(p);
`, "utf8");
  const outDir = path.join(guardDir, "agent-arch-elk-out");
  const stdout = execFileSync(process.execPath, [
    "--import", pathToFileURL(guardPath).href,
    path.join(SK, "scripts", "build-diagram.mjs"),
    path.join(SK, "evals", "samples", "agent-arch.ir.json"),
    "--out-dir", outDir,
    "--no-openapi",
  ], { encoding: "utf8", cwd: guardDir, timeout: 120000, maxBuffer: 16 * 1024 * 1024 });
  const qa = JSON.parse(fs.readFileSync(path.join(outDir, "qa-report.json"), "utf8"));
  assert(qa.ok === true, `无 D2 ELK agent-arch 构建 qa.ok 非 true：${stdout.slice(-500)}`);
  assert(String(qa.engine).includes("elk"), `预期回退 ELK 引擎，实际：${qa.engine}`);
  assert(fs.existsSync(path.join(outDir, "diagram.svg")) && fs.existsSync(path.join(outDir, "diagram.png")), "正式产物未生成");
  return `无 D2 回退 engine=${qa.engine} 四重门禁通过`;
});

console.log(`\n${allOk ? "ALL PASS" : "HAS FAILURES"} | ${outRoot}`);
process.exit(allOk ? 0 : 1);
