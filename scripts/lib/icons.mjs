// icons.mjs — 批量 IconPark 图标解析器（带同义词纠偏、本地磁盘缓存、手绘库兜底）
// 修复历史坑：database 误命中 database-alert、question 误命中 file-question、lock 误命中 alarm-clock 等。
import { createRequire } from "node:module";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

const NODE_MODULES_CANDIDATES = [
  path.join(SKILL_DIR, "node_modules"),
  process.env.NODE_PATH || "",
  // 兼容部分 Agent 宿主的全局 node_modules（不写死系统用户名）
  path.join(os.homedir(), ".workbuddy", "binaries", "node", "workspace", "node_modules"),
].filter(Boolean);

let iconParkState; // undefined = 未加载；null = 不可用；{ meta, park } = 可用

function loadIconPark() {
  if (iconParkState !== undefined) return iconParkState;
  const requirePaths = NODE_MODULES_CANDIDATES.flatMap((m) => [m, path.dirname(m)]);
  try {
    const pkgJsonPath = require.resolve("@icon-park/svg/package.json", { paths: requirePaths });
    const pkgDir = pkgJsonPath.replace(/[\\/]package\.json$/, "");
    const meta = JSON.parse(fs.readFileSync(path.join(pkgDir, "icons.json"), "utf8"));
    const park = require(path.join(pkgDir, "lib", "index.js"));
    iconParkState = { meta, park };
  } catch (e) {
    iconParkState = null;
    process.stderr.write(`[icons] @icon-park/svg 不可用（${e.code || e.message}），自动降级为内置手绘图标库。\n`);
  }
  return iconParkState;
}

// 显式语义纠偏词典：精确名在 IconPark 里歧义大或不存在时的指定映射
export const ICON_ALIASES = {
  database: "disk", db: "disk", sql: "disk", cache: "lightning", redis: "lightning", storage: "disk",
  queue: "exchange", mq: "exchange", broker: "exchange",
  model: "cpu", llm: "brain", ai: "robot", agent: "robot", 模型: "cpu", 大模型: "brain",
  question: "help", decision: "help", judge: "help", 判断: "help",
  mobile: "iphone", phone: "iphone", 手机: "iphone",
  lock: "protect", security: "shield", auth: "shield", 权限: "shield", 安全: "shield",
  api: "api", gateway: "exchange", 网关: "exchange", 接口: "api",
  user: "user", people: "people", team: "people", 用户: "user", 团队: "people",
  search: "search", retrieval: "search", 检索: "search",
  brain: "brain", think: "brain", reason: "brain", 思考: "brain", 推理: "brain",
  tool: "tool", tools: "toolkit", function: "tool", 工具: "tool",
  eye: "eye", observe: "eye", watch: "eyes", 观察: "eye", 监控: "alarm", monitor: "alarm",
  message: "message", chat: "message", answer: "message", 消息: "message", 回答: "message",
  doc: "document", document: "document", file: "file-text", text: "file-text", 文档: "document",
  computer: "computer", web: "computer", frontend: "computer", ui: "computer", 前端: "computer",
  server: "server", backend: "server", host: "server", 服务: "server", 后端: "server",
  cloud: "cloud-storage", 云: "cloud-storage",
  check: "check", done: "check", end: "check", finish: "check", 完成: "check", 结束: "check", 开始: "start-icon",
  start: "play", play: "play", 开始: "start", launch: "rocket", deploy: "rocket", 部署: "rocket",
  memory: "memory", ram: "memory", 记忆: "memory", 内存: "memory",
  network: "network-tree", topology: "network-tree", 网络: "network-tree", 拓扑: "network-tree",
  setting: "setting", settings: "setting", config: "config", gear: "setting", 配置: "setting",
  loop: "cycle", cycle: "cycle", repeat: "cycle", refresh: "refresh", 循环: "cycle",
  external: "link", link: "link", "api-call": "api", webhook: "link",
  code: "code", exec: "terminal", terminal: "terminal", shell: "terminal", 代码: "code", 执行: "terminal",
  folder: "folder", box: "box", container: "box", docker: "box", k8s: "layers", 容器: "box",
  plugin: "plugin", extension: "plugin", layer: "layers", layers: "layers", 插件: "plugin", 分层: "layers",
  guard: "shield", policy: "shield", rule: "list", audit: "search", 规则: "list",
  analytics: "chart", chart: "chart", metrics: "chart", 指标: "chart",
  time: "hourglass", delay: "hourglass", schedule: "time", timer: "time", 定时: "hourglass",
  warning: "attention", error: "close-one", fail: "close-one",
};

// 手绘 35 图标兜底（来自 assets/icons/icons.svg，28×28 坐标系）
let builtinCache = null;
function loadBuiltinIcons() {
  if (builtinCache) return builtinCache;
  const file = path.join(SKILL_DIR, "assets", "icons", "icons.svg");
  const map = new Map();
  if (fs.existsSync(file)) {
    const raw = fs.readFileSync(file, "utf8");
    for (const m of raw.matchAll(/<g\b[^>]*id="([^"]+)"[^>]*>([\s\S]*?)<\/g>/g)) {
      map.set(m[1], m[2]);
    }
  }
  builtinCache = map;
  return map;
}
// 内置手绘 35 图标关键词映射（IconPark 缺失或关键词未命中时的降级底库，覆盖 ICON_ALIASES 全部目标值与常见词）
const BUILTIN_KEY_MAP = {
  chat: "i-chat", message: "i-chat", dialog: "i-chat",
  terminal: "i-terminal", code: "i-code", script: "i-terminal", exec: "i-terminal", computer: "i-terminal",
  robot: "i-robot", ai: "i-robot", agent: "i-robot", llm: "i-robot", model: "i-robot", brain: "i-robot",
  user: "i-user", people: "i-user", users: "i-users", team: "i-users", group: "i-users",
  shield: "i-shield", security: "i-shield", protect: "i-shield", guard: "i-shield",
  "shield-check": "i-shield-check", audit: "i-shield-check", policy: "i-shield-check",
  lock: "i-lock", auth: "i-lock", permission: "i-lock", key: "i-key", token: "i-key",
  gear: "i-gear", setting: "i-gear", settings: "i-gear", config: "i-gear", tool: "i-gear", toolkit: "i-gear", engine: "i-gear",
  database: "i-database", db: "i-database", disk: "i-database", storage: "i-database", memory: "i-database", cache: "i-database",
  layers: "i-layers", layer: "i-layers", stack: "i-layers",
  grid: "i-grid", box: "i-grid", container: "i-grid", registry: "i-grid", iphone: "i-grid",
  api: "i-plug", gateway: "i-plug", plug: "i-plug", plugin: "i-plug", bridge: "i-plug", webhook: "i-plug", link: "i-link", external: "i-link",
  exchange: "i-flow", flow: "i-flow", process: "i-flow", workflow: "i-flow",
  lightning: "i-refresh", refresh: "i-refresh", loop: "i-refresh", cycle: "i-refresh", retry: "i-refresh",
  list: "i-list", task: "i-list",
  check: "i-check-circle", "check-circle": "i-check-circle", done: "i-check-circle", success: "i-check-circle",
  warning: "i-warning", alarm: "i-warning", alert: "i-warning", risk: "i-warning", error: "i-warning", attention: "i-warning", "close-one": "i-warning",
  rocket: "i-rocket", deploy: "i-rocket", launch: "i-rocket", start: "i-rocket", play: "i-rocket", target: "i-target", goal: "i-target",
  help: "i-bulb", bulb: "i-bulb", idea: "i-bulb", plan: "i-bulb", think: "i-bulb",
  eye: "i-eye", eyes: "i-eye", view: "i-eye", watch: "i-eye", monitor: "i-eye", search: "i-search", retrieval: "i-search",
  doc: "i-doc", document: "i-doc", "file-text": "i-doc", file: "i-doc", folder: "i-doc", book: "i-book", knowledge: "i-book", wiki: "i-book",
  cloud: "i-cloud", "cloud-storage": "i-cloud",
  cpu: "i-server", server: "i-server", host: "i-server", backend: "i-server", compute: "i-server", service: "i-server", microservice: "i-server",
  network: "i-network", "network-tree": "i-network", topology: "i-network",
  chart: "i-chart", metric: "i-chart", metrics: "i-chart", analytics: "i-chart",
  funnel: "i-funnel", filter: "i-funnel", sliders: "i-sliders", mode: "i-sliders",
  clock: "i-clock", timer: "i-clock", queue: "i-clock", wait: "i-clock", schedule: "i-clock", hourglass: "i-clock", time: "i-clock",
};
const BUILTIN_IDS = new Set(Object.values(BUILTIN_KEY_MAP));

const pascal = (s) => s.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());

function cleanSvgInner(svg, color) {
  return svg
    .replace(/<title[\s\S]*?<\/title>/gi, "")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<defs>[\s\S]*?<\/defs>/gi, "")
    .replace(/<mask\b[\s\S]*?<\/mask>/gi, "")
    .replace(/<filter\b[\s\S]*?<\/filter>/gi, "")
    .replace(/\s(filter|mask|clip-path)="[^"]*"/gi, "")
    .replace(/^[\s\S]*?<svg[^>]*>/i, "")
    .replace(/<\/svg>[\s\S]*$/i, "")
    .replace(/#000000|#000/gi, color)
    .replace(/currentColor/gi, color)
    .replace(/\s*\n\s*/g, "");
}

function createContext({ color = "#3B7BE0", theme = "outline", stroke = 3 } = {}) {
  const loaded = loadIconPark();
  const meta = loaded ? loaded.meta : [];
  const park = loaded ? loaded.park : {};
  const names = new Set(meta.map((m) => m.name));
  const byName = new Map(meta.map((m) => [m.name, m]));
  const memCache = new Map();
  return { meta, names, byName, park, color, theme, stroke, memCache };
}

function findIconParkName(ctx, rawKey) {
  const key = String(rawKey || "box").trim().toLowerCase();
  if (!key) return "box";
  // 1. 显式别名（含中文 key）
  const mapped = ICON_ALIASES[key];
  const candidates = mapped ? [mapped, key] : [key];
  for (const c of candidates) {
    if (ctx.names.has(c)) return c;
  }
  // 2. 名称包含匹配（避免 database-alert / file-question 类前缀劫持：优先短名字与词边界）
  for (const c of candidates) {
    const hits = ctx.meta.filter((m) => m.name.includes(c))
      .sort((a, b) => a.name.length - b.name.length || (a.name.split("-")[0] === c ? -1 : 1));
    // 过滤掉含明显歧义后缀的长名，若存在纯短名优先短名
    if (hits.length) return hits[0].name;
  }
  // 3. 分类与标签匹配
  for (const c of candidates) {
    if (c.length < 2) continue;
    const hit = ctx.meta.find((m) => `${m.category} ${(m.labels || []).join(" ")}`.toLowerCase().includes(c));
    if (hit) return hit.name;
  }
  // 4. 英文单词 fallback（如 "search-db" 失败时尝试首词 "search"）
  const first = key.split(/[-_\s]/)[0];
  if (first && first !== key) return findIconParkName(ctx, first);
  return null;
}

const ctxCache = new Map();
function getContext(opts) {
  const k = `${opts.color}|${opts.theme || "outline"}|${opts.stroke || 3}`;
  if (!ctxCache.has(k)) ctxCache.set(k, createContext(opts));
  return ctxCache.get(k);
}

// 返回 { inner, baseSize, source, matchedName }：inner 为未包 transform 的内部 SVG 元素（局部 0..baseSize）
export function resolveIcon(keyword, opts = {}) {
  const color = opts.color || "#3B7BE0";
  const ctx = getContext({ color, theme: opts.theme || "outline", stroke: opts.stroke || 3 });
  const key = String(keyword || "box").toLowerCase();
  const cacheKey = `${key}|${color}|${opts.theme || "outline"}`;
  if (ctx.memCache.has(cacheKey)) return ctx.memCache.get(cacheKey);

  let result = null;
  const parkName = ctx.meta.length ? findIconParkName(ctx, key) : null;
  if (parkName && ctx.park[pascal(parkName)]) {
    const size = 48;
    const rawSvg = ctx.park[pascal(parkName)]({
      theme: opts.theme || "outline",
      size,
      strokeWidth: opts.stroke || 3,
      strokeLinecap: "round",
      strokeLinejoin: "round",
      colors: [color],
    });
    result = { inner: cleanSvgInner(rawSvg, color), baseSize: size, source: "iconpark", matchedName: parkName };
  } else {
    // 手绘兜底（IconPark 包不可用或关键词未命中 IconPark 时启用，保证出图不崩溃）
    const map = loadBuiltinIcons();
    const bk = ICON_ALIASES[key] || key;
    const id = BUILTIN_KEY_MAP[bk] || BUILTIN_KEY_MAP[key] || (BUILTIN_IDS.has(key) ? key : (BUILTIN_IDS.has(bk) ? bk : null));
    const resolvedId = id && map.has(id) ? id : (map.has("i-grid") ? "i-grid" : null);
    if (resolvedId) {
      const inner = map.get(resolvedId).replace(/#3D3229|#B8863B|#5B7A4A/gi, color).replace(/\s*\n\s*/g, "");
      result = { inner, baseSize: 28, source: "builtin", matchedName: resolvedId, genericFallback: !id };
    }
  }
  if (!result) throw new Error(`图标解析失败（IconPark 与内置兜底均无可用图标）："${keyword}"`);
  ctx.memCache.set(cacheKey, result);
  return result;
}

// 并发安全批量预热（共享同一进程内缓存）
export function resolveMany(keywords, opts = {}) {
  return keywords.map((k) => resolveIcon(k, opts));
}

// 产出定位好的 <g> 片段（data-icon-base 记录局部坐标系边长 48/28，供原生节点精确换算 viewBox）
export function iconTag(icon, x, y, boxSize, extra = "") {
  const s = boxSize / icon.baseSize;
  const tx = Number(x.toFixed(2)), ty = Number(y.toFixed(2));
  return `<g data-icon-base="${icon.baseSize}" transform="translate(${tx},${ty}) scale(${s.toFixed(4)})" fill="none" ${extra}>${icon.inner}</g>`;
}
