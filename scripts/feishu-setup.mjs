#!/usr/bin/env node
// feishu-setup.mjs — 新用户环境前置自检与飞书 CLI（lark-cli）安装 / 连接引导
//
// 用法：
//   node scripts/feishu-setup.mjs                       # 等同于 --doctor：检查全部前置环境并给出下一步指引
//   node scripts/feishu-setup.mjs --doctor              # 输出结构化环境检查报告（lark-cli 未安装时退出码 1）
//   node scripts/feishu-setup.mjs --install-deps        # 安装本 skill 的 npm 依赖（@icon-park/svg、elkjs、mathjax-full、pptxgenjs、playwright-core）
//   node scripts/feishu-setup.mjs --install-lark-cli    # 全局安装飞书官方 CLI：npm install -g @larksuite/cli
//   node scripts/feishu-setup.mjs --login [--qr <png>]  # 设备流登录 Step 1：输出 verificationUrl 并生成二维码 PNG（约 10 分钟有效）
//   node scripts/feishu-setup.mjs --complete-login      # 设备流登录 Step 2：用户确认授权后执行收口，核对 user 身份与画板权限
//
// 说明：
// - 画板读写必须使用 user 身份（--as user），bot 身份不具备用户画板权限。
// - 本脚本只读自检不会修改飞书云端；--login 仅发起 OAuth 设备授权请求，不写入任何画板或文档。
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { checkAuthStatus, findLarkCli, findWhiteboardCliEntry, startDeviceLogin, completeDeviceLogin } from "./lib/feishu-cli.mjs";
import { findD2Bin } from "./lib/layout-tala.mjs";
import { findLatexTools } from "./export-tikz.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, "..");
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const has = (k) => args.includes(k);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };

function checkNpmDeps() {
  const names = ["@icon-park/svg", "elkjs", "mathjax-full", "pptxgenjs", "playwright-core"];
  const out = [];
  for (const n of names) {
    try {
      require.resolve(n);
      let version = null;
      try {
        version = JSON.parse(fs.readFileSync(require.resolve(`${n}/package.json`), "utf8")).version;
      } catch {
        // 部分包（如 pptxgenjs v4）exports 未暴露 ./package.json，回退读取本地目录
        const localPkg = path.join(SKILL_DIR, "node_modules", ...n.split("/"), "package.json");
        if (fs.existsSync(localPkg)) version = JSON.parse(fs.readFileSync(localPkg, "utf8")).version;
      }
      out.push({ pkg: n, ok: true, version });
    } catch {
      out.push({ pkg: n, ok: false });
    }
  }
  return out;
}

function runDoctor() {
  const nodeMajor = Number(process.versions.node.split(".")[0]);
  const deps = checkNpmDeps();
  const depsOk = deps.every((d) => d.ok);
  const lark = findLarkCli();
  const auth = lark.ok ? checkAuthStatus() : { ok: false, userReady: false, error: lark.error, hint: "请先执行 --install-lark-cli 安装飞书官方 CLI" };
  const wb = findWhiteboardCliEntry();
  const d2 = findD2Bin();
  const tex = findLatexTools();
  const nextActions = [];
  if (!depsOk) nextActions.push(`安装 skill npm 依赖：node "${path.join(SKILL_DIR, "scripts", "feishu-setup.mjs")}" --install-deps`);
  if (!lark.ok) nextActions.push(`安装飞书官方 CLI（前置条件）：node "${path.join(SKILL_DIR, "scripts", "feishu-setup.mjs")}" --install-lark-cli`);
  else if (!auth.userReady) nextActions.push(`连接飞书 user 身份（画板读写必需）：node "${path.join(SKILL_DIR, "scripts", "feishu-setup.mjs")}" --login → 用户扫码/打开链接确认 → node "${path.join(SKILL_DIR, "scripts", "feishu-setup.mjs")}" --complete-login`);
  if (!wb.ok) nextActions.push("预热画板校验/渲染工具：npx -y @larksuite/whiteboard-cli@^0.2.13 -v");

  const report = {
    ok: Boolean(lark.ok && nodeMajor >= 20),
    skillDir: SKILL_DIR,
    node: { version: process.versions.node, ok: nodeMajor >= 20 },
    npmDeps: { ok: depsOk, items: deps },
    larkCli: { installed: lark.ok, version: lark.version || null, via: lark.via || null, error: lark.error || null },
    feishuAuth: {
      readyForLocal: nodeMajor >= 20 && depsOk,
      readyForFeishu: Boolean(lark.ok && auth.userReady),
      userReady: auth.userReady,
      userName: auth.userName || null,
      userStatus: auth.userStatus || null,
      hasBoardScope: auth.hasBoardScope,
      hint: auth.hint,
    },
    tools: {
      whiteboardCli: wb.ok ? { ok: true, version: wb.version } : { ok: false, error: wb.error },
      d2: d2 || null,
      latex: { pdflatex: Boolean(tex.pdflatex), xelatex: Boolean(tex.xelatex) },
    },
    nextActions,
  };
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.ok ? 0 : 1);
}

try {
  if (has("--install-lark-cli")) {
    const before = findLarkCli();
    if (before.ok && !has("--force")) {
      console.log(JSON.stringify({ ok: true, alreadyInstalled: true, version: before.version, message: "lark-cli 已安装；如需升级可加 --force 重新执行。" }, null, 2));
      process.exit(0);
    }
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    let run;
    try {
      const out = execFileSync(npmCmd, ["install", "-g", "@larksuite/cli", "--no-audit", "--no-fund"], { encoding: "utf8", timeout: 300000, maxBuffer: 20 * 1024 * 1024 });
      run = { ok: true, out: out.slice(-2000) };
    } catch (e) {
      run = { ok: false, err: String(e.stderr || e.message || e).slice(0, 600) };
    }
    const after = findLarkCli();
    console.log(JSON.stringify({ ok: run.ok && after.ok, installed: after.ok, version: after.version || null, output: run.out || null, error: run.ok ? null : run.err }, null, 2));
    process.exit(run.ok && after.ok ? 0 : 1);
  } else if (has("--install-deps")) {
    const npmCmd = process.platform === "win32" ? "npm.cmd" : "npm";
    try {
      const out = execFileSync(npmCmd, ["install", "--no-audit", "--no-fund"], { cwd: SKILL_DIR, encoding: "utf8", timeout: 300000, maxBuffer: 20 * 1024 * 1024 });
      const deps = checkNpmDeps();
      console.log(JSON.stringify({ ok: deps.every((d) => d.ok), deps, log: out.slice(-1000) }, null, 2));
      process.exit(deps.every((d) => d.ok) ? 0 : 1);
    } catch (e) {
      console.log(JSON.stringify({ ok: false, error: String(e.stderr || e.message || e).slice(0, 600) }, null, 2));
      process.exit(1);
    }
  } else if (has("--login")) {
    const r = startDeviceLogin({ qrOutputPath: opt("--qr", path.join(process.cwd(), "lark-login-qr.png")) });
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  } else if (has("--complete-login")) {
    const r = completeDeviceLogin({});
    console.log(JSON.stringify(r, null, 2));
    process.exit(r.ok ? 0 : 1);
  } else {
    runDoctor();
  }
} catch (e) {
  console.log(JSON.stringify({ ok: false, error: String(e.stack || e.message || e) }, null, 2));
  process.exit(1);
}
