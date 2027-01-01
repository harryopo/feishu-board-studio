// feishu-cli.mjs — 飞书 CLI 自动化闭环（lark-cli 连接检测 / 设备流授权引导 → token 解析 → dry-run → 幂等写入 → 读回复核）
// 遵循 lark-cli 官方 lark-whiteboard skill 与 board/v1 OpenAPI 数据结构（本机 lark-cli 1.0.100 实测核对）：
//   - 画板读写必须 --as user（bot 身份访问用户画板会返回空成功而非报错）
//   - --overwrite 清空整板，必须先 dry-run 探测并获得用户明确确认（yes:true）才执行
//   - --idempotent-token 最少 10 字符，同一次逻辑更新复用，重试不重新生成
//   - +export --output-type raw 用 --output <file> 落盘（终端输出带 { ok, identity, data } 包装，+update 无法直接解析）
//   - auth login --no-wait --json 返回顶层 { device_code, verification_url, expires_in }；二维码 PNG 必须位于 cwd / /tmp / ~/files 内
//   - 敏感信息保护：日志与返回对象中一律遮蔽 whiteboard token 中段；device_code 不写明文到日志
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { compileFeishuNative } from "./feishu-native.mjs";

export function maskToken(t) {
  const s = String(t || "");
  return s.length <= 10 ? "****" : `${s.slice(0, 6)}****${s.slice(-4)}`;
}

// Windows 下 lark-cli.cmd 是批处理垫片，Node 22 spawnSync 直接执行 .cmd 会 EINVAL。
// 解析 cmd 指向的真实 run.js（展开 %dp0% 占位），统一用 process.execPath 直跑（同时规避 URL 含 & 被 cmd 拆参）。
export function resolveLarkCliEntry() {
  const sep = process.platform === "win32" ? ";" : ":";
  const dirs = String(process.env.PATH || "").split(sep).filter(Boolean).map((d) => d.replace(/^"|"$/g, ""));
  const names = process.platform === "win32" ? ["lark-cli.cmd", "lark-cli", "lark-cli.ps1"] : ["lark-cli"];
  for (const dir of dirs) {
    for (const name of names) {
      const p = path.join(dir, name);
      if (!fs.existsSync(p)) continue;
      if (name.endsWith(".cmd")) {
        const body = fs.readFileSync(p, "utf8");
        const runJs = /(["']?)([^\s"']*@larksuite[\\/]cli[\\/]scripts[\\/]run\.js)\1/.exec(body);
        if (runJs) {
          const expanded = runJs[2].replace(/%dp0%\\?/gi, dir + path.sep).replace(/%dp0%/gi, dir);
          const candidate = path.isAbsolute(expanded) ? path.resolve(expanded) : path.resolve(dir, expanded);
          if (fs.existsSync(candidate)) return { ok: true, cmd: process.execPath, prefix: [candidate], entry: candidate, via: "cmd-entry" };
        }
        const fallback = path.join(dir, "node_modules", "@larksuite", "cli", "scripts", "run.js");
        if (fs.existsSync(fallback)) return { ok: true, cmd: process.execPath, prefix: [fallback], entry: fallback, via: "cmd-sibling" };
      } else if (!name.endsWith(".ps1")) {
        if (process.platform !== "win32") return { ok: true, cmd: p, prefix: [], entry: p, via: "bin" };
        return { ok: true, cmd: process.execPath, prefix: [p], entry: p, via: "shim" };
      }
    }
  }
  const npmPrefix = process.env.APPDATA ? path.join(process.env.APPDATA, "npm") : path.join(os.homedir(), ".npm-global");
  const fallback = path.join(npmPrefix, "node_modules", "@larksuite", "cli", "scripts", "run.js");
  if (fs.existsSync(fallback)) return { ok: true, cmd: process.execPath, prefix: [fallback], entry: fallback, via: "npm-global-fallback" };
  return { ok: false, error: "未找到 lark-cli。请先执行 npm install -g @larksuite/cli 安装飞书官方 CLI（Node ≥20）。" };
}

export function findLarkCli() {
  const r = resolveLarkCliEntry();
  if (!r.ok) return r;
  const run = runProcess(r.cmd, [...r.prefix, "--version"], 10000);
  if (!run.okExec) return { ok: false, error: `lark-cli 入口不可执行：${(run.stderr || "").slice(0, 200)}` };
  return { ok: true, bin: r.entry, version: run.stdout.trim(), via: r.via };
}

export function findWhiteboardCliEntry() {
  const candidates = [];
  const localRoot = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, "npm-cache", "_npx")
    : path.join(os.homedir(), ".npm", "_npx");
  const pushPkg = (p, source) => {
    try {
      const pkg = JSON.parse(fs.readFileSync(p, "utf8"));
      const bin = typeof pkg.bin === "string" ? pkg.bin : (pkg.bin && (pkg.bin["whiteboard-cli"] || Object.values(pkg.bin)[0]));
      if (!bin) return;
      const js = path.resolve(path.dirname(p), bin);
      if (fs.existsSync(js)) candidates.push({ entry: js, version: pkg.version || "0.0.0", mtime: fs.statSync(p).mtimeMs, source });
    } catch { /* ignore */ }
  };
  const skillDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
  const localPkg = path.join(skillDir, "node_modules", "@larksuite", "whiteboard-cli", "package.json");
  if (fs.existsSync(localPkg)) pushPkg(localPkg, "local-node_modules");
  if (fs.existsSync(localRoot)) {
    for (const d of fs.readdirSync(localRoot)) {
      const p = path.join(localRoot, d, "node_modules", "@larksuite", "whiteboard-cli", "package.json");
      if (fs.existsSync(p)) pushPkg(p, "npx-cache");
    }
  }
  candidates.sort((a, b) => b.version.localeCompare(a.version, undefined, { numeric: true }) || b.mtime - a.mtime);
  if (candidates.length) return { ok: true, ...candidates[0] };
  for (const dir of String(process.env.PATH || "").split(sep).filter(Boolean)) {
    const fallbackPkg = path.join(dir, "node_modules", "@larksuite", "whiteboard-cli", "package.json");
    if (fs.existsSync(fallbackPkg)) pushPkg(fallbackPkg, "path");
  }
  if (candidates.length) return { ok: true, ...candidates[candidates.length - 1] };
  return { ok: false, error: "未找到本地 @larksuite/whiteboard-cli（可执行 npx -y @larksuite/whiteboard-cli@^0.2.13 -v 预热缓存）" };
}

export function parseJsonLoose(stdout) {
  const s = String(stdout || "");
  const i = s.indexOf("{");
  const last = s.lastIndexOf("}");
  if (i < 0) return null;
  try { return JSON.parse(last > i ? s.slice(i, last + 1) : s.slice(i)); } catch {
    try { return JSON.parse(s.slice(i)); } catch { return null; }
  }
}

function runProcess(cmd, args, timeout = 120000) {
  try {
    const stdout = execFileSync(cmd, args, { encoding: "utf8", timeout, maxBuffer: 40 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    return { okExec: true, stdout, stderr: "" };
  } catch (e) {
    return { okExec: false, stdout: String(e.stdout || ""), stderr: String(e.stderr || e.message || e), status: e.status };
  }
}

export function runLark(args, timeout = 120000) {
  const r = resolveLarkCliEntry();
  if (!r.ok) return { okExec: false, stdout: "", stderr: r.error };
  const full = [...r.prefix, ...args];
  // 飞书画板写入后存在异步索引窗口：+export/+query 紧接着读取可能瞬态返回 2890007 (whiteboard is not ready yet)。
  // 此处按原参数（含原 --idempotent-token，保证幂等）做有限次同步退避重试，避免刚写完立即读回误报失败。
  const delays = [1500, 2000, 3000, 4000];
  const sleepSync = (ms) => { try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch { /* ignore */ } };
  let last = runProcess(r.cmd, full, timeout);
  for (let i = 0; i < delays.length; i += 1) {
    const txt = `${last.stdout || ""}\n${last.stderr || ""}`;
    if (!txt.includes("2890007") || (args.includes("--dry-run"))) break;
    sleepSync(delays[i]);
    last = runProcess(r.cmd, full, timeout);
  }
  return last;
}

export function checkAuthStatus() {
  const cli = findLarkCli();
  if (!cli.ok) return { ok: false, userReady: false, botReady: false, error: cli.error, hint: "请先安装 lark-cli：npm install -g @larksuite/cli" };
  const r = runLark(["auth", "status"], 15000);
  const j = parseJsonLoose(r.stdout);
  const user = j && j.identities && j.identities.user;
  const bot = j && j.identities && j.identities.bot;
  const userStatus = (user && user.status) || "not_logged_in";
  // ready 或 needs_refresh（refresh_token 未过期时 lark-cli 会自动刷新）均视为可用
  const userReady = Boolean(user && (user.status === "ready" || user.status === "needs_refresh") && user.available !== false);
  const scopes = String((user && user.scope) || "");
  const hasBoardScope = /board:whiteboard:node:create/.test(scopes);
  return {
    ok: true,
    cliVersion: cli.version,
    entryVia: cli.via,
    userReady,
    botReady: Boolean(bot && bot.status === "ready"),
    userName: (user && user.userName) || null,
    userStatus,
    tokenStatus: (user && user.tokenStatus) || null,
    hasBoardScope: userReady ? hasBoardScope : null,
    scope: scopes,
    hint: userReady
      ? (hasBoardScope ? null : "user 已登录，但当前 scope 列表中未检测到 board:whiteboard:node:create，若写入报权限不足请按 feishu-setup.mjs --login 重新授权并勾选画板权限")
      : "飞书 user 身份未连接（画板读写必须 user 身份）：执行 node <skill>/scripts/feishu-setup.mjs --login 生成授权链接与二维码，用户确认后执行 --complete-login",
  };
}

// 设备流登录 Step 1：发起授权，生成 verification_url + PNG 二维码，device_code 仅存系统临时会话文件（不写公开日志）
export function startDeviceLogin({ qrOutputPath } = {}) {
  const r = runLark([
    "auth", "login", "--no-wait", "--json",
    "--domain", "docs,drive",
    "--scope", "board:whiteboard:node:create board:whiteboard:node:read",
  ], 30000);
  const j = parseJsonLoose(r.stdout);
  if (!r.okExec || !j || !j.verification_url || !j.device_code) {
    return { ok: false, error: `发起设备流授权失败：${(r.stderr || r.stdout || "").slice(0, 400)}` };
  }
  const url = j.verification_url;
  const qrPath = path.resolve(qrOutputPath || path.join(process.cwd(), "lark-login-qr.png"));
  fs.mkdirSync(path.dirname(qrPath), { recursive: true });
  const qr = runWithLarkOutput(qrPath, (tmpQr) => runLark(["auth", "qrcode", url, "--output", tmpQr, "--size", "320"], 20000));
  const qrOk = qr.okExec && fs.existsSync(qrPath);
  const sessionFile = path.join(os.tmpdir(), `fbs-lark-device-${process.getuid ? process.getuid() : "win"}.json`);
  fs.writeFileSync(sessionFile, JSON.stringify({ deviceCode: j.device_code, verificationUrl: url, createdAt: Date.now() }), { encoding: "utf8", mode: 0o600 });
  return {
    ok: true,
    verificationUrl: url,
    qrPath: qrOk ? qrPath : null,
    qrGenerated: qrOk,
    qrError: qrOk ? null : (qr.stderr || qr.stdout || "").slice(0, 300),
    expiresIn: j.expires_in || 600,
    note: "请将 verification_url 原样发给用户（不要修改编码），并在 URL 下方展示二维码图片；用户确认授权后执行 feishu-setup.mjs --complete-login 收口。链接约 10 分钟有效。",
  };
}

// 设备流登录 Step 2：用户在浏览器确认后收口
export function completeDeviceLogin({ deviceCode, sessionFile } = {}) {
  const sf = sessionFile || path.join(os.tmpdir(), `fbs-lark-device-${process.getuid ? process.getuid() : "win"}.json`);
  let dc = deviceCode || "";
  if (!dc && fs.existsSync(sf)) {
    try { dc = JSON.parse(fs.readFileSync(sf, "utf8")).deviceCode || ""; } catch { /* ignore */ }
  }
  if (!dc) return { ok: false, error: "未找到 device_code，请先执行 --login 获取新的授权链接。" };
  const r = runLark(["auth", "login", "--device-code", dc, "--json"], 60000);
  if (fs.existsSync(sf)) { try { fs.unlinkSync(sf); } catch { /* ignore */ } }
  const auth = checkAuthStatus();
  const ok = auth.userReady;
  return {
    ok,
    userReady: auth.userReady,
    userName: auth.userName,
    userStatus: auth.userStatus,
    hasBoardScope: auth.hasBoardScope,
    error: ok ? null : (r.stderr || r.stdout || "登录未完成或授权尚未确认（若链接过期请重新执行 --login）").slice(0, 400),
  };
}

// 画板 token 两种真实形态（已实测）：
//   - 独立画板 token：通常 wbcn 开头；
//   - 文档内嵌画板：token 就是文档内 whiteboard 块的 block_token（如 27 位字母数字串，不以 wbcn 开头），lark-cli whiteboard +update/+export 直接支持。
export function isValidBoardToken(t) {
  return typeof t === "string" && /^[A-Za-z0-9_-]{12,}$/.test(t.trim());
}

export function extractWhiteboardTokensFromXml(xml) {
  const s = String(xml || "");
  const re = /<whiteboard[^>]*\btoken=["']([^"'\s<>]+)["']/gi;
  const out = [];
  let m;
  while ((m = re.exec(s)) !== null) {
    if (isValidBoardToken(m[1]) && !out.includes(m[1])) out.push(m[1]);
  }
  return out;
}

export function extractWhiteboardTokenFromXml(xml) {
  return extractWhiteboardTokensFromXml(xml)[0] || null;
}

// 从 docs +create / docs +update 响应 JSON 中提取新建的 whiteboard 块 token（实测位于 data.document.new_blocks，兼容 data.new_blocks）
export function extractNewBoardTokensFromResponse(j) {
  if (!j || typeof j !== "object") return [];
  const d = j.data || j;
  const lists = [
    (d && d.document && Array.isArray(d.document.new_blocks) && d.document.new_blocks) || null,
    (d && Array.isArray(d.new_blocks) && d.new_blocks) || null,
    (j.document && Array.isArray(j.document.new_blocks) && j.document.new_blocks) || null,
  ].filter(Boolean);
  const out = [];
  for (const arr of lists) {
    for (const b of arr) {
      if (b && (b.block_type === "whiteboard" || b.block_type === 43) && isValidBoardToken(b.block_token) && !out.includes(b.block_token)) {
        out.push(b.block_token);
      }
    }
  }
  return out;
}

function extractDocUrl(j) {
  if (!j) return null;
  const d = j.data || {};
  return d.url || d.doc_url || d.document_url || (d.document && (d.document.url || d.document.doc_url)) || j.url || null;
}

function extractDocToken(j) {
  if (!j) return null;
  const d = j.data || {};
  return d.document_id || d.doc_id || d.doc_token || (d.document && d.document.document_id) || d.obj_token || null;
}

// 解析画板 token：支持 wbcn 或文档内画板 block_token 直传、文档 URL 内已有画板、已有文档追加空白画板、仅传 --create-doc-title 一键新建文档+画板。
// 安全约束：创建文档或往已有文档追加空白画板属于写操作，仅在 allowWrite=true（已确认执行写入 --yes）时才真正落地。
export function resolveBoardToken({ whiteboardToken, docUrl, docId, createDocTitle, allowWrite = false, as = "user" } = {}) {
  if (whiteboardToken) {
    if (!isValidBoardToken(String(whiteboardToken))) return { ok: false, error: `无效的 whiteboard-token：${String(whiteboardToken).slice(0, 40)}（应为画板 token 或文档内画板 block_token）` };
    const tok = String(whiteboardToken).trim();
    return { ok: true, token: tok, via: "direct", masked: maskToken(tok) };
  }
  const doc = docUrl || docId;
  if (doc) {
    const fetch = runLark(["docs", "+fetch", "--doc", doc, "--as", as], 60000);
    const j = parseJsonLoose(fetch.stdout);
    const xml = (j && j.data && (j.data.content || (j.data.document && j.data.document.content))) || fetch.stdout || "";
    const existing = extractWhiteboardTokenFromXml(xml);
    if (existing) return { ok: true, token: existing, via: "doc-existing", masked: maskToken(existing) };
    if (!createDocTitle) return { ok: false, error: "文档中未找到已有画板。如需在该文档中新建空白画板，请加 --create-doc-title <标题> 并确认写入（--yes）。" };
    if (!allowWrite) {
      return { ok: true, pendingCreate: "board-in-doc", docRef: doc, masked: null, via: "pending-doc-board", note: "文档中暂无画板；用户确认执行写入（--yes）后将自动在该文档末尾追加空白画板。" };
    }
    const append = runLark(["docs", "+update", "--doc", doc, "--command", "append", "--content", '<whiteboard type="blank"></whiteboard>', "--as", as], 60000);
    const aj = parseJsonLoose(append.stdout);
    let token = extractNewBoardTokensFromResponse(aj)[0] || null;
    if (!token) {
      // 兜底：文档原本无画板时，fetch 到的第一个 whiteboard token 即新追加的画板
      const refetch = runLark(["docs", "+fetch", "--doc", doc, "--as", as], 60000);
      const fj = parseJsonLoose(refetch.stdout);
      const fxml = (fj && fj.data && (fj.data.content || (fj.data.document && fj.data.document.content))) || refetch.stdout || "";
      token = extractWhiteboardTokenFromXml(fxml);
    }
    if (token) return { ok: true, token, via: "doc-appended", masked: maskToken(token) };
    return { ok: false, error: `追加空白画板失败：${(append.stderr || append.stdout || "").slice(0, 300)}` };
  }
  if (createDocTitle) {
    if (!allowWrite) {
      return { ok: true, pendingCreate: "new-doc", docTitle: createDocTitle, masked: null, via: "pending-new-doc", note: `确认写入（--yes）后将新建飞书文档《${createDocTitle}》并在其中创建原生画板。` };
    }
    const created = runLark(["docs", "+create", "--title", createDocTitle, "--content", '<whiteboard type="blank"></whiteboard>', "--as", as], 90000);
    const cj = parseJsonLoose(created.stdout);
    const newUrl = extractDocUrl(cj);
    const newDocToken = extractDocToken(cj);
    // 1) 优先直接从创建响应的 data.document.new_blocks 读取精确新建画板 token（不产生多余画板）
    let token = extractNewBoardTokensFromResponse(cj)[0] || null;
    if (!token) token = extractWhiteboardTokenFromXml(created.stdout);
    // 2) 兜底只读拉取（绝不重复 append 造出多个空白画板）
    if (!token && (newUrl || newDocToken)) {
      const refetch = runLark(["docs", "+fetch", "--doc", newUrl || newDocToken, "--as", as], 60000);
      const fj = parseJsonLoose(refetch.stdout);
      const fxml = (fj && fj.data && (fj.data.content || (fj.data.document && fj.data.document.content))) || refetch.stdout || "";
      token = extractWhiteboardTokenFromXml(fxml);
    }
    if (!token) return { ok: false, error: `新建文档及空白画板失败（文档可能已创建，docId=${newDocToken || "unknown"}）：${(created.stderr || created.stdout || "").slice(0, 300)}` };
    return { ok: true, token, docUrl: newUrl, docToken: newDocToken, via: "doc-created", masked: maskToken(token) };
  }
  return { ok: false, error: "需提供 --whiteboard-token <画板token>、--doc-url <文档链接>，或 --create-doc-title <新文档标题>" };
}

export function whiteboardCliToOpenApi(svgPath, outPath) {
  const cli = findWhiteboardCliEntry();
  if (!cli.ok) return { ok: false, error: cli.error };
  const args = ["-i", path.resolve(svgPath), "-f", "svg", "-t", "openapi", "-F", "data", "-o", path.resolve(outPath)];
  const r = runProcess(process.execPath, [cli.entry, ...args], 120000);
  if (!fs.existsSync(outPath)) return { ok: false, error: `whiteboard-cli --to openapi 未产出文件：${(r.stdout || r.stderr || "").slice(0, 300)}` };
  const data = JSON.parse(fs.readFileSync(outPath, "utf8"));
  if (!Array.isArray(data.nodes)) return { ok: false, error: "openapi 输出缺少 nodes 数组" };
  return { ok: true, path: path.resolve(outPath), nodes: data.nodes, meta: { count: data.nodes.length, cliVersion: cli.version } };
}

// lark-cli 对本地文件参数（--source @file、--output 等）有内置路径白名单：
// 仅允许位于「当前进程 cwd、系统临时目录 os.tmpdir()、用户主目录 files」之内。
// 当用户把 --out-dir 指定到其它盘符/目录时会被拒绝（outside the built-in allowlist），此处统一做透明暂存/回拷兜底。
export function isLarkPathAllowed(filePath, cwd = process.cwd()) {
  if (!filePath) return false;
  const norm = (p) => { const a = path.resolve(p); return process.platform === "win32" ? a.toLowerCase() : a; };
  const abs = norm(filePath);
  const roots = [norm(cwd), norm(os.tmpdir()), norm(path.join(os.homedir(), "files"))];
  for (const root of roots) {
    const rel = path.relative(root, abs);
    if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) return true;
  }
  return false;
}

function larkStagingDir() {
  const d = path.join(os.tmpdir(), "fbs-lark-staging");
  fs.mkdirSync(d, { recursive: true });
  return d;
}

function runWithLarkInput(source, fn) {
  const abs = path.resolve(source);
  if (isLarkPathAllowed(abs)) return fn(abs);
  const tmp = path.join(larkStagingDir(), `in-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${path.extname(abs) || ".json"}`);
  fs.copyFileSync(abs, tmp);
  try { return fn(tmp); } finally { try { fs.unlinkSync(tmp); } catch { /* ignore */ } }
}

function runWithLarkOutput(output, fn) {
  const target = path.resolve(output);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (isLarkPathAllowed(target)) return fn(target);

  const ext = path.extname(target) || ".jpg";
  const baseName = path.basename(target, path.extname(target));
  const tmp = path.join(larkStagingDir(), `${baseName}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
  const candidates = [tmp, `${tmp}.jpg`, tmp.replace(/\.[^.]+$/, ".jpg"), tmp.replace(/\.[^.]+$/, ".png")];
  try {
    const res = fn(tmp);
    const hit = candidates.find((p) => p && fs.existsSync(p));
    if (hit) fs.copyFileSync(hit, target);
    return res;
  } finally {
    for (const c of [...new Set(candidates)]) { try { if (c && fs.existsSync(c)) fs.unlinkSync(c); } catch { /* ignore */ } }
  }
}

export function probeOverwrite({ whiteboardToken, source, inputFormat = "raw", idempotentToken, as = "user" } = {}) {
  return runWithLarkInput(source, (stagedSource) => {
    const args = [
      "whiteboard", "+update", "--as", as,
      "--whiteboard-token", whiteboardToken,
      "--input_format", inputFormat,
      "--source", `@${stagedSource}`,
      "--overwrite", "--dry-run",
    ];
    if (idempotentToken) args.push("--idempotent-token", idempotentToken);
    const r = runLark(args, 120000);
    const j = parseJsonLoose(r.stdout);
    return {
      ok: r.okExec && !(j && j.ok === false),
      token: maskToken(whiteboardToken),
      inputFormat,
      preview: (r.stdout || r.stderr || "").slice(0, 2000),
      parsed: j,
      note: "dry-run 仅打印将执行的请求，不会修改画板；--overwrite 实际写入前仍须用户明确确认",
    };
  });
}

export function writeWhiteboard({ whiteboardToken, source, inputFormat = "raw", idempotentToken, overwrite = false, yes = false, as = "user" } = {}) {
  if (overwrite && !yes) return { ok: false, refused: true, error: "拒绝执行 --overwrite：整板重建会删除原画板全部内容，必须先向用户列出影响并得到明确确认，再传 yes:true" };
  const idem = idempotentToken && String(idempotentToken).length >= 10 ? idempotentToken : null;
  return runWithLarkInput(source, (stagedSource) => {
    const args = [
      "whiteboard", "+update", "--as", as,
      "--whiteboard-token", whiteboardToken,
      "--input_format", inputFormat,
      "--source", `@${stagedSource}`,
    ];
    if (idem) args.push("--idempotent-token", idem);
    if (overwrite) args.push("--overwrite");
    const r = runLark(args, 180000);
    const j = parseJsonLoose(r.stdout);
    return {
      ok: r.okExec && !(j && j.ok === false),
      token: maskToken(whiteboardToken),
      mode: overwrite ? "overwrite" : "append",
      idempotentToken: idem,
      parsed: j,
      error: r.okExec ? (j && j.ok === false ? (r.stdout || "").slice(0, 600) : null) : (r.stderr || r.stdout || "").slice(0, 600),
    };
  });
}

export function exportWhiteboard({ whiteboardToken, outputType = "raw", output, as = "user" } = {}) {
  const run = (targetOut) => {
    const args = [
      "whiteboard", "+export", "--as", as,
      "--whiteboard-token", whiteboardToken,
      "--output-type", outputType,
    ];
    if (targetOut) args.push("--output", targetOut, "--overwrite");
    return runLark(args, 180000);
  };
  const r = output ? runWithLarkOutput(output, (tmpOut) => run(tmpOut)) : run(null);
  const j = parseJsonLoose(r.stdout);
  return {
    ok: r.okExec && !(j && j.ok === false),
    outputType,
    output: output ? path.resolve(output) : null,
    token: maskToken(whiteboardToken),
    parsed: j,
    error: r.okExec ? (j && j.ok === false ? (r.stdout || "").slice(0, 600) : null) : (r.stderr || r.stdout || "").slice(0, 600),
  };
}

export function queryWhiteboard({ whiteboardToken, outputAs = "raw", output, as = "user" } = {}) {
  const run = (targetOut) => {
    const args = [
      "whiteboard", "+query", "--as", as,
      "--whiteboard-token", whiteboardToken,
      "--output_as", outputAs,
    ];
    if (targetOut) args.push("--output", targetOut, "--overwrite");
    return runLark(args, 180000);
  };
  const r = output ? runWithLarkOutput(output, (tmpOut) => run(tmpOut)) : run(null);
  const j = parseJsonLoose(r.stdout);
  return {
    ok: r.okExec && !(j && j.ok === false),
    outputAs,
    output: output ? path.resolve(output) : null,
    token: maskToken(whiteboardToken),
    parsed: j,
    error: r.okExec ? null : (r.stderr || r.stdout || "").slice(0, 600),
  };
}

export function readbackVerify({ whiteboardToken, outDir, expected = {}, as = "user", rawData = null }) {
  fs.mkdirSync(outDir, { recursive: true });
  const rawPath = path.join(outDir, "feishu-readback.raw.json");
  let raw = rawData;
  if (!raw) {
    const exp = exportWhiteboard({ whiteboardToken, outputType: "raw", output: rawPath, as });
    if (!exp.ok || !fs.existsSync(rawPath)) {
      const result = { ok: false, token: maskToken(whiteboardToken), rawPath, exportOk: exp.ok, error: exp.error || "raw 导出失败" };
      fs.writeFileSync(path.join(outDir, "feishu-readback.json"), JSON.stringify(result, null, 2), "utf8");
      return result;
    }
    try { raw = JSON.parse(fs.readFileSync(rawPath, "utf8")); } catch (e) {
      return { ok: false, exportOk: true, token: maskToken(whiteboardToken), error: `读回 JSON 解析失败: ${e.message}` };
    }
  }
  const nodes = Array.isArray(raw) ? raw
    : (Array.isArray(raw.nodes) ? raw.nodes
      : (raw.data && Array.isArray(raw.data.nodes) ? raw.data.nodes
        : (raw.data && raw.data.result && Array.isArray(raw.data.result.nodes) ? raw.data.result.nodes : [])));

  const connectors = nodes.filter((n) => n.type === "connector");
  const hasAttach = (c, side) => Boolean(c.connector && c.connector[side] && c.connector[side].attached_object && c.connector[side].attached_object.id);
  const attachedBoth = connectors.filter((c) => hasAttach(c, "start") && hasAttach(c, "end"));
  const boundEndpointCount = connectors.reduce((acc, c) => acc + (hasAttach(c, "start") ? 1 : 0) + (hasAttach(c, "end") ? 1 : 0), 0);
  const arrows = connectors.filter((c) => c.connector && c.connector.end && c.connector.end.arrow_style && c.connector.end.arrow_style !== "none");
  const texts = nodes.filter((n) => (n.text && n.text.text && String(n.text.text).trim()) || (n.connector && n.connector.captions && n.connector.captions.data && n.connector.captions.data.length));

  const checks = [];
  if (expected.minNodes != null) checks.push({ check: "minNodes", ok: nodes.length >= expected.minNodes, actual: nodes.length, expected: expected.minNodes });
  if (expected.minConnectors != null) checks.push({ check: "minConnectors", ok: connectors.length >= expected.minConnectors, actual: connectors.length, expected: expected.minConnectors });
  // 口径严格统一：boundEndpoints 是端点数，与 boundEndpointCount（端点计数）比较，绝不与双端绑定连线数混用
  if (expected.minBoundEndpoints != null) checks.push({ check: "minBoundEndpoints", ok: boundEndpointCount >= expected.minBoundEndpoints, actual: boundEndpointCount, expected: expected.minBoundEndpoints });
  if (expected.minAttachedConnectors != null) checks.push({ check: "minAttachedConnectors", ok: attachedBoth.length >= expected.minAttachedConnectors, actual: attachedBoth.length, expected: expected.minAttachedConnectors });
  if (expected.minArrowConnectors != null) checks.push({ check: "minArrowConnectors", ok: arrows.length >= expected.minArrowConnectors, actual: arrows.length, expected: expected.minArrowConnectors });
  if (Array.isArray(expected.requiredTexts) && expected.requiredTexts.length) {
    const blob = nodes.map((n) => (n.text && n.text.text) || "").join("\n") + "\n" + connectors.map((c) => ((c.connector.captions && c.connector.captions.data) || []).map((d) => d.text).join(" ")).join("\n");
    for (const t of expected.requiredTexts) checks.push({ check: "requiredText", text: t, ok: blob.includes(String(t)) });
  }
  const ok = checks.every((c) => c.ok);
  const result = {
    ok, token: maskToken(whiteboardToken), exportOk: true,
    nodeCount: nodes.length,
    connectorCount: connectors.length,
    attachedConnectorCount: attachedBoth.length,
    boundEndpointCount,
    arrowConnectorCount: arrows.length,
    editableTextCount: texts.length,
    checks,
  };
  fs.writeFileSync(path.join(outDir, "feishu-readback.json"), JSON.stringify(result, null, 2), "utf8");
  return result;
}

export function buildIdempotentToken(tag = "fbs") {
  const now = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `${now}-${tag}-${Math.random().toString(36).slice(2, 6)}`;
}

function extractRequiredLabels(layout) {
  const out = [];
  for (const n of layout.nodes || []) {
    const raw = String(n.label || "");
    if (!raw || n.kind === "op") continue;
    const clean = raw.replace(/\$[^$]+\$/g, " ").replace(/\s+/g, " ").trim();
    if (clean.length >= 2) out.push(clean.slice(0, 20));
    if (out.length >= 3) break;
  }
  return out;
}

// 完整发布编排：
// - 始终生成 diagram.openapi.json；user 未就绪直接返回 ok:false 与引导提示
// - 未传 yes:true 时只执行 dry-run 探测（不新建文档、不写云端），成功返回 { ok:true, written:false, awaitingConfirmation:true }
// - 传 yes:true 才执行写入；overwrite 必须 yes:true；最终 ok 与写入、读回核对、预览导出结果绑定（失败即 ok:false 与非零退出码）
export function publishNativeToFeishu({ layout, outDir, svgText, whiteboardToken, docUrl, docId, createDocTitle, idempotentToken, typographyPreset = "classic", overwrite = false, yes = false, as = "user", readback = true, preview = false }) {
  fs.mkdirSync(outDir, { recursive: true });
  const resolvedSvg = svgText || (fs.existsSync(path.join(outDir, "diagram.svg")) ? fs.readFileSync(path.join(outDir, "diagram.svg"), "utf8") : "");
  const native = compileFeishuNative(layout, { typographyPreset, svgText: resolvedSvg });
  const openapiPath = path.join(outDir, "diagram.openapi.json");
  fs.writeFileSync(openapiPath, JSON.stringify({ nodes: native.nodes }, null, 2), "utf8");
  const auth = checkAuthStatus();
  const out = {
    ok: false,
    openapiPath,
    nativeMeta: native.meta,
    auth: { userReady: auth.userReady, botReady: auth.botReady, userName: auth.userName, hint: auth.hint },
  };
  if (!auth.userReady) {
    out.error = auth.hint || "飞书 user 身份未就绪";
    return out;
  }
  const resolved = resolveBoardToken({ whiteboardToken, docUrl, docId, createDocTitle, allowWrite: Boolean(yes), as });
  if (!resolved.ok) { out.error = resolved.error; return out; }

  const idem = idempotentToken || buildIdempotentToken("native");
  out.idempotentToken = idem;
  if (!yes) {
    if (resolved.pendingCreate) {
      out.ok = true;
      out.written = false;
      out.awaitingConfirmation = true;
      out.pendingCreate = resolved.pendingCreate;
      out.message = `${resolved.note}（本次未做任何云端写操作；确认后加 --yes 执行）`;
      return out;
    }
    out.board = { tokenMasked: resolved.masked, via: resolved.via };
    out.dryRun = probeOverwrite({ whiteboardToken: resolved.token, source: openapiPath, inputFormat: "raw", idempotentToken: idem, as });
    out.awaitingConfirmation = true;
    out.written = false;
    out.ok = Boolean(out.dryRun && out.dryRun.ok);
    out.message = out.ok
      ? "已完成原生节点生成与 dry-run 探测（未写入画板）。确认写入后加 --yes 执行（新建空白画板无需 --overwrite；往已有非空画板重绘须加 --overwrite --yes）。"
      : "dry-run 探测返回异常，请检查 board token 权限与输入格式后重试。";
    return out;
  }

  out.board = { tokenMasked: resolved.masked, via: resolved.via, docUrl: resolved.docUrl || null };
  out.write = writeWhiteboard({
    whiteboardToken: resolved.token, source: openapiPath, inputFormat: "raw",
    idempotentToken: idem, overwrite: Boolean(overwrite), yes: true, as,
  });
  if (!out.write.ok) {
    out.error = out.write.error || out.write.refused || "写入失败";
    return out;
  }
  out.written = true;
  let checksOk = true;
  const failures = [];
  if (readback) {
    out.readback = readbackVerify({
      whiteboardToken: resolved.token, outDir, as,
      expected: {
        minNodes: Math.max(1, Math.floor(native.meta.totalNodes * 0.8)),
        minConnectors: native.meta.connectors,
        minBoundEndpoints: Math.floor(native.meta.boundEndpoints * 0.9),
        minArrowConnectors: Math.floor(native.meta.arrowConnectors * 0.8),
        requiredTexts: extractRequiredLabels(layout),
      },
    });
    if (!out.readback.ok) {
      checksOk = false;
      failures.push(`读回核对未通过：${out.readback.checks ? out.readback.checks.filter((c) => !c.ok).map((c) => c.check + (c.text ? `(${c.text})` : "")).join(", ") : out.readback.error}`);
    }
  }
  if (preview) {
    out.preview = exportWhiteboard({ whiteboardToken: resolved.token, outputType: "preview", output: path.join(outDir, "feishu-board-final.jpg"), as });
    if (!out.preview.ok) { checksOk = false; failures.push("飞书画板预览图导出失败"); }
  }
  out.ok = checksOk;
  out.error = checksOk ? null : failures.join("；");
  if (resolved.docUrl) out.docUrl = resolved.docUrl;
  return out;
}
