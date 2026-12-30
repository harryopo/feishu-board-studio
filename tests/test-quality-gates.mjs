#!/usr/bin/env node
// test-quality-gates.mjs — 门禁红绿测试 + 4 类真实图端到端验收
// 红测试：对真实合格 SVG 做定向破坏，断言门禁必须报错且命中“指定检查项”（防“碰巧报错”假阳性）
// 绿测试：4 类不同构图端到端 buildDiagram，四重门禁全部通过
// 用法：node tests/test-quality-gates.mjs [--skip-whiteboard-cli] [--out-dir <dir>]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const { buildDiagram } = await import(pathToFileURL(path.join(SK, "scripts", "build-diagram.mjs")).href);
const { verifySvg } = await import(pathToFileURL(path.join(SK, "scripts", "verify-geometry.mjs")).href);

export const SAMPLE_IRS = {
  "agent-arch": {
    kind: "architecture",
    title: "企业级 ReAct Agent 平台架构",
    subtitle: "多端接入 → 网关调度与规划推理 → 工具执行生态 → 记忆与模型底座",
    containers: [
      { id: "access", label: "多端接入层" },
      { id: "core", label: "调度与推理核心" },
      { id: "tools", label: "工具执行生态" },
      { id: "infra", label: "记忆与模型底座" },
    ],
    nodes: [
      { id: "web", label: "Web 工作台", note: "可视化对话调试", icon: "computer", container: "access" },
      { id: "bot", label: "飞书机器人", note: "群聊与私聊触达", icon: "message", container: "access" },
      { id: "openapi", label: "开放 API", note: "第三方业务集成", icon: "api", container: "access" },
      { id: "gw", label: "统一接入网关", note: "鉴权限流与路由", icon: "exchange", container: "core" },
      { id: "planner", label: "Planner 规划器", note: "任务拆解与反思", icon: "brain", container: "core", focus: true },
      { id: "ctx", label: "上下文组装器", note: "Prompt 模板裁剪", icon: "layers", container: "core" },
      { id: "reg", label: "工具注册中心", note: "Schema 权限管理", icon: "toolkit", container: "tools" },
      { id: "exec", label: "代码沙箱", note: "隔离执行脚本", icon: "terminal", container: "tools" },
      { id: "rag", label: "检索增强 RAG", note: "混合检索重排", icon: "search", container: "tools" },
      { id: "mem", label: "会话轨迹记忆", note: "多轮 Observation", icon: "disk", container: "infra" },
      { id: "vec", label: "向量知识库", note: "长期语义索引", icon: "disk", container: "infra" },
      { id: "llm", label: "基础大模型", note: "推理与结构化生成", icon: "cpu", container: "infra" },
    ],
    edges: [
      { from: "web", to: "gw" }, { from: "bot", to: "gw" }, { from: "openapi", to: "gw" },
      { from: "gw", to: "planner" }, { from: "planner", to: "ctx" },
      { from: "planner", to: "reg", label: "派发" }, { from: "reg", to: "exec" }, { from: "reg", to: "rag" },
      { from: "exec", to: "mem", label: "回写" }, { from: "rag", to: "vec" },
      { from: "planner", to: "llm" },
      { from: "mem", to: "planner", label: "反馈", style: "aux" },
    ],
  },
  "react-flow": {
    kind: "flowchart",
    title: "ReAct Agent 流程图",
    subtitle: "思考 → 行动 → 观察 循环推进，判断完成即输出最终答案",
    containers: [{ id: "loopzone", label: "ReAct 循环" }],
    nodes: [
      { id: "s", label: "用户提问", icon: "user", kind: "start" },
      { id: "p1", label: "1 · 解析输入", note: "拆解问题 · 构建上下文", icon: "document", kind: "process" },
      { id: "th", label: "2 · 思考 Reason", note: "推理决定下一步", icon: "brain", kind: "process", container: "loopzone" },
      { id: "ac", label: "3 · 行动 Act", note: "调用工具执行", icon: "tool", kind: "process", container: "loopzone" },
      { id: "ob", label: "4 · 观察 Observe", note: "收集结果写上下文", icon: "eye", kind: "process", container: "loopzone" },
      { id: "j", label: "任务完成？", icon: "help", kind: "decision", container: "loopzone" },
      { id: "ans", label: "5 · 生成答案", note: "汇总观察组织回复", icon: "message", kind: "process" },
      { id: "e", label: "回复用户", icon: "check", kind: "end" },
    ],
    edges: [
      { from: "s", to: "p1" }, { from: "p1", to: "th" }, { from: "th", to: "ac" },
      { from: "ac", to: "ob" }, { from: "ob", to: "j" },
      { from: "j", to: "ans", label: "是 · 完成" }, { from: "ans", to: "e" },
      { from: "j", to: "th", label: "否 · 继续循环", style: "aux" },
    ],
  },
  "react-seq": {
    kind: "sequence",
    title: "ReAct Agent 时序图",
    subtitle: "一次完整推理循环的消息时序：提问 → 循环（思考/行动/观察） → 最终答案",
    nodes: [
      { id: "u", label: "用户", icon: "user" },
      { id: "a", label: "Agent 核心", icon: "robot" },
      { id: "t", label: "工具集", icon: "tool" },
      { id: "m", label: "记忆库", icon: "disk" },
    ],
    edges: [
      { id: "m1", from: "u", to: "a", label: "用户提问" },
      { id: "m2", from: "a", to: "m", label: "读取上下文", style: "aux" },
      { id: "m3", from: "a", to: "m", label: "注入历史轨迹", style: "aux" },
      { id: "m4", from: "a", to: "a", label: "Thought 思考下一步" },
      { id: "m5", from: "a", to: "t", label: "Action 调用工具" },
      { id: "m6", from: "t", to: "a", label: "Observation 结果", style: "aux" },
      { id: "m7", from: "a", to: "m", label: "写入轨迹" },
      { id: "m8", from: "a", to: "u", label: "最终答案" },
    ],
    loops: [{ label: "loop [结果不足]", from: "m3", to: "m7" }],
  },
  "micro-topology": {
    kind: "architecture",
    direction: "DOWN",
    title: "微服务电商系统依赖拓扑",
    subtitle: "服务注册发现、网关路由与异步消息驱动的事件协同网络",
    nodes: [
      { id: "web", label: "Web 前端", note: "SSR 渲染入口", icon: "computer" },
      { id: "ios", label: "移动端 App", note: "iOS / Android", icon: "iphone" },
      { id: "gw", label: "API 网关", note: "路由与限流熔断", icon: "exchange", focus: true },
      { id: "auth", label: "认证服务", note: "OAuth2 令牌签发", icon: "shield" },
      { id: "order", label: "订单服务", note: "下单与状态机", icon: "document" },
      { id: "pay", label: "支付服务", note: "支付渠道对接", icon: "box" },
      { id: "inv", label: "库存服务", note: "扣减与预占库存", icon: "layers" },
      { id: "mq", label: "消息队列", note: "削峰与事件解耦", icon: "exchange" },
      { id: "notify", label: "通知服务", note: "短信与推送", icon: "message" },
      { id: "db", label: "业务数据库", note: "分库分片集群", icon: "disk" },
      { id: "cache", label: "分布式缓存", note: "热点数据加速", icon: "lightning" },
      { id: "nacos", label: "注册配置中心", note: "服务发现与健康检查", icon: "setting" },
    ],
    edges: [
      { from: "web", to: "gw" }, { from: "ios", to: "gw" },
      { from: "gw", to: "auth" }, { from: "gw", to: "order" },
      { from: "order", to: "pay" }, { from: "order", to: "inv" }, { from: "order", to: "mq" },
      { from: "mq", to: "notify", style: "aux" }, { from: "mq", to: "inv", style: "aux" },
      { from: "pay", to: "db" }, { from: "order", to: "db" }, { from: "inv", to: "db" },
      { from: "gw", to: "cache" }, { from: "order", to: "cache" },
      { from: "auth", to: "db" }, { from: "gw", to: "nacos", style: "aux" },
      { from: "order", to: "nacos", style: "aux" },
    ],
  },
};

function makeRedCases(goodSvg, layout) {
  // 找一个非两端节点不在中间的连线，把其 points 改到横穿某张卡片的文字区域
  const boxNodes = layout.nodes.filter((n) => n.kind !== "decision");
  const target = boxNodes[Math.min(2, boxNodes.length - 1)];
  const ty = Math.round(target.y + 36); // 名称文字行基线附近
  const tx1 = target.x - 80, tx2 = target.x + target.w + 80;

  return [
    {
      name: "R1 线穿过卡片文字",
      expect: "dom-line-over-text",
      mutate: (svg) => svg.replace("</svg>", `  <polyline data-connector="evil" data-from="${target.id}" data-to="${target.id}" points="${tx1},${ty} ${tx2},${ty}" fill="none" stroke="#3B7BE0" stroke-width="2.5"/>\n</svg>`),
    },
    {
      name: "R2 连线斜切穿入节点身体",
      expect: "edge-pierces-own-node",
      mutate: (svg) => svg.replace(/(<polyline data-connector="[^"]+"[^>]*points=")[^"]+(")/, `$1${target.x - 30},${target.y + target.h + 60} ${Math.round(target.x + target.w / 2)},${Math.round(target.y + target.h / 2)} ${target.x - 30},${target.y - 60}$2`),
    },
    {
      name: "R3 孤儿标签远离所属线",
      expect: "orphan-edge-label",
      mutate: (svg) => svg.replace(/(<text[^>]*data-edge-label="[^"]+"[^>]*x=")([\d.]+)(")/, `$1${Math.max(60, Number(layout.width) - 120)}$3`).replace(/(<text[^>]*x="[\d.]+"[^>]*data-edge-label="[^"]+"[^>]*y=")([\d.]+)(")/, (m, p1, y, p3) => `${p1}${y}${p3}`),
    },
    {
      name: "R4 箭头缺失（断头线）",
      expect: "missing-arrow",
      mutate: (svg) => svg.replace(/<polygon data-arrow-for="[^"]+"[^>]*\/>\n?/, ""),
    },
    {
      name: "R5 节点图标缺失（覆盖率不足 100%）",
      expect: "icon-coverage",
      mutate: (svg) => svg.replace(`data-icon-for="${boxNodes[0].id}"`, 'data-icon-for="__removed__"'),
    },
    {
      name: "R6 卡片文字严重超长溢出",
      expect: "dom-text-overflow",
      mutate: (svg) => svg.replace(/(<text data-for="[^"]+"[^>]*>)([^<]{2,6})(<\/text>)/, `$1${"超".repeat(36)}$3`),
    },
    {
      name: "R7 禁用 filter 与金句铁律违规",
      expect: "unsupported-element",
      mutate: (svg) => svg.replace("</svg>", '<defs><filter id="f"><feDropShadow dx="2" dy="2"/></filter></defs><text x="100" y="120" font-size="16">核心启示金句收尾</text>\n</svg>'),
    },
  ];
}

async function main() {
  const args = process.argv.slice(2);
  const skipWb = args.includes("--skip-whiteboard-cli");
  const oi = args.indexOf("--out-dir");
  const outRoot = oi >= 0 ? path.resolve(args[oi + 1]) : path.join(os.tmpdir(), `fbs-tests-${Date.now()}`);
  fs.mkdirSync(outRoot, { recursive: true });

  const report = { outRoot, green: [], red: [], ok: false };
  console.log("=========== 绿测试：4 类真实场景端到端四重门禁 ===========");
  for (const [name, ir] of Object.entries(SAMPLE_IRS)) {
    const t0 = Date.now();
    const res = await buildDiagram(ir, { outDir: path.join(outRoot, name), skipWhiteboardCli: skipWb, maxAttempts: 4 });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    report.green.push({ name, ok: res.ok, engine: res.engine, attempts: res.attemptsUsed, secs, gates: res.gates, svgPath: res.svgPath, pngPath: res.pngPath, layoutPath: res.layoutPath });
    console.log(`${res.ok ? "PASS" : "FAIL"} ${name} | engine=${res.engine} attempts=${res.attemptsUsed} ${secs}s | svg=${res.svgPath}`);
    if (!res.ok) console.log("   details:", JSON.stringify(res.attemptHistory?.slice(-2)));
  }

  console.log("\n=========== 红测试：门禁对破坏样本必须拦截 ===========");
  // 取 react-flow 作为破坏基线
  const flowGreen = report.green.find((g) => g.name === "react-flow");
  const flowSvgPath = path.join(outRoot, "react-flow", "diagram.svg");
  const flowLayoutPath = path.join(outRoot, "react-flow", "layout.json");
  const stgSvg = path.join(outRoot, "react-flow", ".staging", "diagram.svg");
  const stgLayout = path.join(outRoot, "react-flow", ".staging", "layout.json");
  const svgSrc = fs.existsSync(flowSvgPath) ? flowSvgPath : stgSvg;
  const laySrc = fs.existsSync(flowLayoutPath) ? flowLayoutPath : stgLayout;
  const goodSvg = fs.readFileSync(svgSrc, "utf8");
  const goodLayout = JSON.parse(fs.readFileSync(laySrc, "utf8"));
  const redDir = path.join(outRoot, "red-mutations");
  fs.mkdirSync(redDir, { recursive: true });

  const cases = makeRedCases(goodSvg, goodLayout);
  for (let i = 0; i < cases.length; i += 1) {
    const rc = cases[i];
    const svg = rc.mutate(goodSvg);
    const p = path.join(redDir, `red-${i + 1}.svg`);
    fs.writeFileSync(p, svg);
    const v = await verifySvg(p, { layout: goodLayout });
    const hitChecks = new Set(v.errors.map((e) => e.check));
    // R7 还要额外确认禁词也被抓
    const expectedHit = rc.expect === "unsupported-element" && !hitChecks.has("forbidden-text") ? false : true;
    const pass = v.ok === false && hitChecks.has(rc.expect) && expectedHit;
    report.red.push({ name: rc.name, expect: rc.expect, pass, gotChecks: [...hitChecks] });
    console.log(`${pass ? "PASS (已拦截)" : "FAIL (漏拦或未命中预期门禁)"} ${rc.name} → 期望 ${rc.expect} | 实际命中 [${[...hitChecks].join(", ")}]`);
  }

  report.ok = report.green.every((g) => g.ok) && report.red.every((r) => r.pass);
  fs.writeFileSync(path.join(outRoot, "test-report.json"), JSON.stringify(report, null, 2));
  console.log(`\n=========== 汇总：${report.ok ? "ALL PASS" : "SOME FAILED"} | 绿 ${report.green.filter((g) => g.ok).length}/${report.green.length} | 红 ${report.red.filter((r) => r.pass).length}/${report.red.length} ===========`);
  process.exit(report.ok ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
