// feishu-cli.mjs — 飞书 CLI 全能力自动化闭环（认证 → token 解析 → dry-run 探测 → 幂等写入 → 读回复核）
// 严格遵循 lark-cli 官方 lark-whiteboard skill（lark-cli skills read lark-whiteboard）与 board/v1 OpenAPI 数据结构：
//   - 画板读写必须 --as user（bot 身份无 user 画板写权限）
//   - --overwrite 会清空整板，必须先 --dry-run 探测并获得用户明确确认（yes:true）才执行
//   - --idempotent-token 同一次逻辑更新复用，重试不重新生成
//   - +export --output-type raw 必须 --output 落盘（终端输出带包装，+update 无法解析）
//   - 敏感信息保护：日志记录中一律遮蔽 whiteboard token 中段
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { compileFeishuNative } from "./feishu-native.mjs";

export function maskToken(t) {
  const s = String(t || "");
  return s.length <= 10 ? "****" : `${s.slice(0, 6)}****${s.slice(-4)}`;
}

// Windows 下 lark-cli.cmd 是批处理垫片，Node 22 spawnSync 直接执行 .cmd 会 EINVAL。
// 解析 cmd 指向的真实 JS 入口，统一用 process.execPath 直跑（同时规避 URL 含 & 被 cmd 拆参）。
function resolveLarkCliEntry() {
  const sep = process.platform === "win32" ? ";" : ":";
  const dirs = String(process.env.PATH || "").split(sep).filter(Boolean);
  const names = process.platform === "win32" ? ["lark-cli.cmd", "lark-cli"] : ["lark-cli"];
  for (const dir of dirs) {
    for (const name of names) {
      const p = path.join(dir, name);
      if (!fs.existsSync(p)) continue;
      if (name.endsWith(".cmd")) {
        const body = fs.readFileSync(p, "utf8");
        const runJs = /(["']?)([^\s"']*@larksuite[\\/]cli[\\/]scripts[\\/]run\.js)\1/.exec(body);
        if (runJs) {
          const candidate = path.resolve(dir, runJs[2].replace(/[\\/]+/g, path.sep));
          if (fs.existsSync(candidate)) return { ok: true, cmd: process.execPath, prefix: [candidate], entry: candidate, via: "cmd-entry" };
        }
        const fallback = path.join(dir, "node_modules", "@larksuite", "cli", "scripts", "run.js");
        if (fs.existsSync(fallback)) return { ok: true, cmd: process.execPath, prefix: [fallback], entry: fallback, via: "cmd-sibling" };
      } else {
        return { ok: true, cmd: process.execPath, prefix: [p], entry: p, via: "shim" };
      }
    }
  }
  return { ok: false, error: "未在 PATH 找到 lark-cli（Windows 需 lark-cli.cmd 及其 @larksuite/cli 安装）" };
}

export function findLarkCli() {
  const r = resolveLarkCliEntry();
  if (!r.ok) return r;
  const run = runProcess(r.cmd, [...r.prefix, "--version"], 10000);
  if (!run.okExec) return { ok: false, error: `lark-cli 入口不可执行：${(run.stderr || "").slice(0, 200)}` };
  return { ok: true, bin: r.entry, version: run.stdout.trim() };
}

export function findWhiteboardCliEntry() {
  const localRoot = process.env.LOCALAPPDATA || path.join(process.env.HOME || "", ".npm", "_npx");
  const dir = path.join(localRoot, "npm-cache", "_npx");
  if (fs.existsSync(dir)) {
    for (const d of fs.readdirSync(dir)) {
      const p = path.join(dir, d, "node_modules", "@larksuite", "whiteboard-cli", "package.json");
      if (fs.existsSync(p)) {
        try {
          const pkg = JSON.parse(fs.readFileSync(p, "utf8"));
          const bin = typeof pkg.bin === "string" ? pkg.bin : (pkg.bin && (pkg.bin["whiteboard-cli"] || Object.values(pkg.bin)[0]));
          return { ok: true, entry: path.join(path.dirname(p), bin), version: pkg.version };
        } catch { /* try next */ }
      }
    }
  }
  return { ok: false, error: "未找到本地 @larksuite/whiteboard-cli 缓存" };
}

export function parseJsonLoose(stdout) {
  const s = String(stdout || "");
  const i = s.indexOf("{");
  if (i < 0) return null;
  try { return JSON.parse(s.slice(i)); } catch { return null; }
}

function runProcess(cmd, args, timeout = 120000) {
  try {
    const stdout = execFileSync(cmd, args, { encoding: "utf8", timeout, maxBuffer: 40 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
    return { okExec: true, stdout, stderr: "" };
  } catch (e) {
    return { okExec: false, stdout: String(e.stdout || ""), stderr: String(e.stderr || e.message || e), status: e.status };
  }
}

function runLark(args, timeout = 120000) {
  const r = resolveLarkCliEntry();
  if (!r.ok) return { okExec: false, stdout: "", stderr: r.error };
  return runProcess(r.cmd, [...r.prefix, ...args], timeout);
}

export function checkAuthStatus() {
  const cli = findLarkCli();
  if (!cli.ok) return { ok: false, userReady: false, botReady: false, error: `lark-cli 不可用: ${cli.error}` };
  const r = runLark( ["auth", "status"], 15000);
  const j = parseJsonLoose(r.stdout);
  const user = j && j.identities && j.identities.user;
  const bot = j && j.identities && j.identities.bot;
  const userReady = Boolean(user && user.status === "ready" && user.available);
  return {
    ok: true,
    cliVersion: cli.version,
    userReady,
    botReady: Boolean(bot && bot.status === "ready"),
    userName: (user && user.userName) || null,
    tokenStatus: (user && user.tokenStatus) || null,
    scope: (user && user.scope) || "",
    hint: userReady ? null : "user 身份未就绪：执行 lark-cli auth login --recommend --no-wait --json --domain docs,drive > login.json，再按两步设备流 lark-cli auth login --device-code <device_code> 完成授权（画板写入必须 user 身份）",
  };
}

export function resolveBoardToken({ whiteboardToken, docUrl, docId, createDocTitle, as = "user" } = {}) {
  if (whiteboardToken) {
    if (!/^wbcn/i.test(String(whiteboardToken))) return { ok: false, error: "whiteboard-token 应以 wbcn 开头（block_token）" };
    return { ok: true, token: String(whiteboardToken), via: "direct", masked: maskToken(whiteboardToken) };
  }
  const doc = docUrl || docId;
  if (!doc) return { ok: false, error: "需提供 --whiteboard-token <wbcn...> 或 --doc-url / --doc-id" };
  const fetch = runLark( ["docs", "+fetch", "--doc", doc, "--as", as], 60000);
  const j = parseJsonLoose(fetch.stdout);
  const xml = j && j.data && (j.data.content || j.data.document && j.data.document.content) || fetch.stdout;
  const hit = /<whiteboard\s+token="(wbcn[^"]+)"/i.exec(String(xml));
  if (hit) return { ok: true, token: hit[1], via: "doc-existing", masked: maskToken(hit[1]) };
  if (!createDocTitle) return { ok: false, error: "文档中未找到已有画板，且未提供 --create-doc-title（追加空白画板需显式授权）" };
  const append = runLark( ["docs", "+update", "--doc", doc, "--command", "append", "--content", '<whiteboard type="blank"></whiteboard>', "--as", as], 60000);
  const aj = parseJsonLoose(append.stdout);
  const blocks = (aj && aj.data && aj.data.new_blocks) || [];
  const wb = blocks.find((b) => (b.block_type === "whiteboard" || b.block_type === 43) && b.block_token);
  if (wb) return { ok: true, token: wb.block_token, via: "doc-appended", masked: maskToken(wb.block_token) };
  return { ok: false, error: `追加空白画板失败：${(append.stderr || append.stdout || "").slice(0, 300)}` };
}

export function whiteboardCliToOpenApi(svgPath, outPath) {
  const cli = findWhiteboardCliEntry();
  if (!cli.ok) return { ok: false, error: cli.error };
  const args = ["-i", path.resolve(svgPath), "-f", "svg", "-t", "openapi", "-F", "data", "-o", path.resolve(outPath)];
  const r = runProcess(process.execPath, [cli.entry, ...args], 120000);
  if (!fs.existsSync(outPath)) return { ok: false, error: `whiteboard-cli --to openapi 未产出文件：${(r.stdout || r.stderr).slice(0, 300)}` };
  const data = JSON.parse(fs.readFileSync(outPath, "utf8"));
  if (!Array.isArray(data.nodes)) return { ok: false, error: "openapi 输出缺少 nodes 数组" };
  return { ok: true, path: path.resolve(outPath), nodes: data.nodes, meta: { count: data.nodes.length, cliVersion: cli.version } };
}

export function probeOverwrite({ whiteboardToken, source, inputFormat = "raw", idempotentToken, as = "user" } = {}) {
  const args = [
    "whiteboard", "+update", "--as", as,
    "--whiteboard-token", whiteboardToken,
    "--input_format", inputFormat,
    "--source", `@${path.resolve(source)}`,
    "--overwrite", "--dry-run",
  ];
  if (idempotentToken) args.push("--idempotent-token", idempotentToken);
  const r = runLark( args, 120000);
  const j = parseJsonLoose(r.stdout);
  return {
    ok: r.okExec && !(j && j.ok === false),
    token: maskToken(whiteboardToken),
    inputFormat,
    preview: (r.stdout || r.stderr || "").slice(0, 2000),
    parsed: j,
    note: "dry-run 仅打印将执行的请求，不会修改画板；--overwrite 实际写入前仍须用户明确确认",
  };
}

export function writeWhiteboard({ whiteboardToken, source, inputFormat = "raw", idempotentToken, overwrite = false, yes = false, as = "user" } = {}) {
  if (overwrite && !yes) return { ok: false, refused: true, error: "拒绝执行 --overwrite：整板重建会删除原画板全部内容，必须先向用户列出影响并得到明确确认，再传 yes:true" };
  const args = [
    "whiteboard", "+update", "--as", as,
    "--whiteboard-token", whiteboardToken,
    "--input_format", inputFormat,
    "--source", `@${path.resolve(source)}`,
  ];
  if (idempotentToken) args.push("--idempotent-token", idempotentToken);
  if (overwrite) args.push("--overwrite");
  const r = runLark( args, 180000);
  const j = parseJsonLoose(r.stdout);
  return {
    ok: r.okExec && !(j && j.ok === false),
    token: maskToken(whiteboardToken),
    mode: overwrite ? "overwrite" : "append",
    idempotentToken: idempotentToken || null,
    parsed: j,
    error: r.okExec ? null : (r.stderr || r.stdout || "").slice(0, 600),
  };
}

export function exportWhiteboard({ whiteboardToken, outputType = "raw", output, as = "user", overwrite = true } = {}) {
  const args = [
    "whiteboard", "+export", "--as", as,
    "--whiteboard-token", whiteboardToken,
    "--output-type", outputType,
  ];
  if (output) args.push("--output", path.resolve(output), "--overwrite");
  const r = runLark( args, 180000);
  const j = parseJsonLoose(r.stdout);
  return {
    ok: r.okExec && !(j && j.ok === false),
    outputType,
    output: output ? path.resolve(output) : null,
    token: maskToken(whiteboardToken),
    parsed: j,
    error: r.okExec ? null : (r.stderr || r.stdout || "").slice(0, 600),
  };
}

export function queryWhiteboard({ whiteboardToken, outputAs = "raw", output, as = "user" } = {}) {
  const args = [
    "whiteboard", "+query", "--as", as,
    "--whiteboard-token", whiteboardToken,
    "--output_as", outputAs,
  ];
  if (output) args.push("--output", path.resolve(output), "--overwrite");
  const r = runLark( args, 180000);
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

export function readbackVerify({ whiteboardToken, outDir, expected = {}, as = "user" }) {
  fs.mkdirSync(outDir, { recursive: true });
  const rawPath = path.join(outDir, "feishu-readback.raw.json");
  const exp = exportWhiteboard({ whiteboardToken, outputType: "raw", output: rawPath, as });
  const result = { ok: false, token: maskToken(whiteboardToken), rawPath, exportOk: exp.ok, error: exp.error };
  if (!exp.ok || !fs.existsSync(rawPath)) return result;
  let raw;
  try { raw = JSON.parse(fs.readFileSync(rawPath, "utf8")); } catch (e) { return { ...result, error: `读回 JSON 解析失败: ${e.message}` }; }
  const nodes = Array.isArray(raw.nodes) ? raw.nodes : ((raw.data && raw.data.nodes) || []);
  const connectors = nodes.filter((n) => n.type === "connector");
  const attached = connectors.filter((c) => c.connector && c.connector.start && c.connector.start.attached_object && c.connector.end && c.connector.end.attached_object);
  const arrows = connectors.filter((c) => c.connector && c.connector.end && c.connector.end.arrow_style && c.connector.end.arrow_style !== "none");
  const texts = nodes.filter((n) => (n.text && n.text.text) || (n.connector && n.connector.captions && n.connector.captions.data && n.connector.captions.data.length));
  const checks = [];
  if (expected.minNodes != null) checks.push({ check: "minNodes", ok: nodes.length >= expected.minNodes, actual: nodes.length, expected: expected.minNodes });
  if (expected.minConnectors != null) checks.push({ check: "minConnectors", ok: connectors.length >= expected.minConnectors, actual: connectors.length, expected: expected.minConnectors });
  if (expected.minAttachedConnectors != null) checks.push({ check: "minAttachedConnectors", ok: attached.length >= expected.minAttachedConnectors, actual: attached.length, expected: expected.minAttachedConnectors });
  if (expected.minArrowConnectors != null) checks.push({ check: "minArrowConnectors", ok: arrows.length >= expected.minArrowConnectors, actual: arrows.length, expected: expected.minArrowConnectors });
  if (Array.isArray(expected.requiredTexts) && expected.requiredTexts.length) {
    const blob = nodes.map((n) => n.text && n.text.text || "").join("\n") + "\n" + connectors.map((c) => (c.connector.captions && c.connector.captions.data || []).map((d) => d.text).join(" ")).join("\n");
    for (const t of expected.requiredTexts) checks.push({ check: "requiredText", text: t, ok: blob.includes(String(t)) });
  }
  result.ok = checks.every((c) => c.ok);
  Object.assign(result, {
    nodeCount: nodes.length,
    connectorCount: connectors.length,
    attachedConnectorCount: attached.length,
    arrowConnectorCount: arrows.length,
    editableTextCount: texts.length,
    checks,
  });
  fs.writeFileSync(path.join(outDir, "feishu-readback.json"), JSON.stringify(result, null, 2), "utf8");
  return result;
}

export function buildIdempotentToken(tag = "fbs") {
  const now = new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  return `${now}-${tag}`;
}

// 完整发布编排：仅在 yes:true 且 user 身份就绪时执行真实写入
export function publishNativeToFeishu({ layout, outDir, svgText, whiteboardToken, docUrl, docId, createDocTitle, idempotentToken, typographyPreset = "classic", overwrite = false, yes = false, as = "user", readback = true, preview = false }) {
  fs.mkdirSync(outDir, { recursive: true });
  const native = compileFeishuNative(layout, { typographyPreset, svgText });
  const openapiPath = path.join(outDir, "diagram.openapi.json");
  fs.writeFileSync(openapiPath, JSON.stringify({ nodes: native.nodes }, null, 2), "utf8");
  const auth = checkAuthStatus();
  const out = {
    ok: false,
    openapiPath,
    nativeMeta: native.meta,
    auth: { userReady: auth.userReady, botReady: auth.botReady, userName: auth.userName, hint: auth.hint },
  };
  if (!auth.userReady) { out.error = auth.hint || "飞书 user 身份未就绪"; return out; }
  const resolved = resolveBoardToken({ whiteboardToken, docUrl, docId, createDocTitle, as });
  if (!resolved.ok) { out.error = resolved.error; return out; }
  out.board = { tokenMasked: resolved.masked, via: resolved.via };
  const token = resolved.token;
  const idem = idempotentToken || buildIdempotentToken("native");
  out.idempotentToken = idem;
  out.dryRun = probeOverwrite({ whiteboardToken: token, source: openapiPath, inputFormat: "raw", idempotentToken: idem, as });
  if (!yes) {
    out.ok = false;
    out.awaitingConfirmation = true;
    out.message = "已生成原生 OpenAPI 节点并完成 dry-run 探测；确认写入后传 yes:true 执行（--overwrite 将整板重建）";
    return out;
  }
  out.write = writeWhiteboard({ whiteboardToken: token, source: openapiPath, inputFormat: "raw", idempotentToken: idem, overwrite, yes, as });
  if (!out.write.ok) { out.error = out.write.error || out.write.refused || "写入失败"; return out; }
  if (readback) {
    out.readback = readbackVerify({
      whiteboardToken: token, outDir, as,
      expected: {
        minNodes: Math.max(1, Math.floor(native.meta.totalNodes * 0.8)),
        minConnectors: native.meta.connectors,
        minAttachedConnectors: Math.floor(native.meta.boundEndpoints * 0.6),
        requiredTexts: layout.nodes.filter((n) => n.label).slice(0, 3).map((n) => String(n.label).replace(/\$[^$]+\$/g, "").trim()).filter(Boolean),
      },
    });
  }
  if (preview) {
    out.preview = exportWhiteboard({ whiteboardToken: token, outputType: "preview", output: path.join(outDir, "feishu-board-final.jpg"), as });
  }
  out.ok = true;
  return out;
}
