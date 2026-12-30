#!/usr/bin/env node
// test-styles.mjs — 多风格端到端验收（四重门禁全过 + WCAG 对比度 0 warning）
// 用法：node tests/test-styles.mjs [--out-dir <dir>] [--skip-whiteboard-cli]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const { buildDiagram } = await import(pathToFileURL(path.join(SK, "scripts", "build-diagram.mjs")).href);

export const STYLE_SAMPLES = {
  "editorial": {
    style: "editorial",
    kind: "architecture",
    direction: "RIGHT",
    title: "Content Delivery Architecture",
    subtitle: "Reader request through CDN edge, application origin, and content pipeline",
    containers: [
      { id: "edge", label: "EDGE · 边缘分发" },
      { id: "app", label: "ORIGIN · 应用源站" },
    ],
    nodes: [
      { id: "reader", label: "Reader 读者", note: "HTTPS 请求入口", icon: "user" },
      { id: "cdn", label: "CDN Edge", note: "静态缓存与 TLS 卸载", icon: "cloud-storage", container: "edge" },
      { id: "cache", label: "Edge Cache", note: "热点页面缓存", icon: "lightning", container: "edge" },
      { id: "origin", label: "App Origin", note: "SSR 服务端渲染主节点", icon: "server", container: "app", focus: true },
      { id: "cms", label: "Content CMS", note: "内容源与版本管理", icon: "folder", container: "app" },
    ],
    edges: [
      { from: "reader", to: "cdn", label: "HTTPS", style: "link" },
      { from: "cdn", to: "cache" },
      { from: "cdn", to: "origin", label: "SSR", style: "main" },
      { from: "origin", to: "cms", label: "READ" },
    ],
  },
  "claude": {
    style: "claude",
    kind: "architecture",
    title: "多智能体协作平台架构",
    subtitle: "用户触点 → Agent 编排与规划 → 工具与知识能力 → 数据与模型支撑",
    containers: [
      { id: "touch", label: "触点与入口" },
      { id: "agent", label: "智能体编排层" },
      { id: "cap", label: "工具与能力层" },
      { id: "base", label: "数据与模型" },
    ],
    nodes: [
      { id: "chat", label: "对话工作台", note: "自然语言交互", icon: "message", container: "touch" },
      { id: "im", label: "企业 IM 插件", note: "消息机器人接入", icon: "robot", container: "touch" },
      { id: "lead", label: "主控 Agent", note: "任务规划与分派", icon: "brain", container: "agent", focus: true },
      { id: "worker", label: "专家子 Agent", note: "领域任务执行", icon: "user", container: "agent" },
      { id: "tool", label: "工具调用器", note: "函数与接口调用", icon: "tool", container: "cap" },
      { id: "rag", label: "知识检索", note: "向量与全文检索", icon: "search", container: "cap" },
      { id: "llm", label: "大模型服务", note: "推理与总结生成", icon: "cpu", container: "base" },
      { id: "mem", label: "记忆存储", note: "轨迹与长期记忆", icon: "disk", container: "base" },
    ],
    edges: [
      { from: "chat", to: "lead" }, { from: "im", to: "lead" },
      { from: "lead", to: "worker" }, { from: "lead", to: "tool" }, { from: "worker", to: "rag" },
      { from: "tool", to: "mem", label: "写入" }, { from: "lead", to: "llm" },
      { from: "mem", to: "lead", label: "上下文回流", style: "aux" },
    ],
  },
  "blueprint": {
    style: "blueprint",
    kind: "architecture",
    title: "云原生微服务部署拓扑",
    subtitle: "流量入口 → 服务网格治理 → 计算与数据工作负载分层",
    containers: [
      { id: "ingress", label: "流量接入域" },
      { id: "mesh", label: "服务网格域" },
      { id: "data", label: "数据持久化域" },
    ],
    nodes: [
      { id: "lb", label: "负载均衡 LB", note: "四层流量分发", icon: "exchange", container: "ingress" },
      { id: "waf", label: "WAF 防火墙", note: "Web 攻击防护", icon: "shield", container: "ingress" },
      { id: "gw", label: "API Gateway", note: "南北向路由与鉴权", icon: "api", container: "mesh", focus: true },
      { id: "svcA", label: "账户微服务", note: "K8s Deployment", icon: "box", container: "mesh" },
      { id: "svcB", label: "订单微服务", note: "弹性伸缩副本组", icon: "box", container: "mesh" },
      { id: "rds", label: "云数据库 RDS", note: "主备高可用集群", icon: "disk", container: "data" },
      { id: "redis", label: "缓存 Redis", note: "会话与热点缓存", icon: "lightning", container: "data" },
    ],
    edges: [
      { from: "lb", to: "waf" }, { from: "waf", to: "gw" },
      { from: "gw", to: "svcA" }, { from: "gw", to: "svcB" },
      { from: "svcA", to: "redis" }, { from: "svcB", to: "rds" }, { from: "svcB", to: "redis" },
    ],
  },
  "sketch": {
    style: "sketch",
    kind: "flowchart",
    title: "Agent 推理闭环草图",
    subtitle: "方案讨论稿：先跑通思考与工具循环，再收口到答案",
    nodes: [
      { id: "start", label: "接收问题", icon: "user", kind: "start" },
      { id: "think", label: "思考拆解", note: "规划第一步动作", icon: "brain" },
      { id: "act", label: "调用工具", note: "执行外部函数", icon: "tool" },
      { id: "obs", label: "观察反馈", note: "记录执行结果", icon: "eye" },
      { id: "done", label: "信息足够？", icon: "help", kind: "decision" },
      { id: "ans", label: "组织答案", note: "整合证据成文", icon: "message" },
      { id: "end", label: "交付用户", icon: "check", kind: "end" },
    ],
    edges: [
      { from: "start", to: "think" }, { from: "think", to: "act" }, { from: "act", to: "obs" },
      { from: "obs", to: "done" }, { from: "done", to: "ans", label: "够了" }, { from: "ans", to: "end" },
      { from: "done", to: "think", label: "继续迭代", style: "aux" },
    ],
  },
  "notion": {
    style: "notion",
    kind: "architecture",
    title: "Data Pipeline Overview",
    subtitle: "数据采集 → 流批一体处理 → 指标存储与服务消费",
    containers: [
      { id: "src", label: "SOURCES · 数据源" },
      { id: "proc", label: "PROCESSING · 处理引擎" },
      { id: "serve", label: "SERVING · 数据服务" },
    ],
    nodes: [
      { id: "app", label: "App 埋点", note: "客户端行为事件", icon: "iphone", container: "src" },
      { id: "api", label: "业务日志", note: "服务端结构化日志", icon: "document", container: "src" },
      { id: "kafka", label: "Kafka 消息流", note: "高吞吐实时队列", icon: "exchange", container: "proc", focus: true },
      { id: "flink", label: "Flink 计算", note: "实时窗口聚合", icon: "lightning", container: "proc" },
      { id: "olap", label: "ClickHouse", note: "OLAP 列式分析库", icon: "disk", container: "serve" },
      { id: "bi", label: "BI 看板", note: "业务自助分析", icon: "computer", container: "serve" },
    ],
    edges: [
      { from: "app", to: "kafka" }, { from: "api", to: "kafka" },
      { from: "kafka", to: "flink" }, { from: "flink", to: "olap" },
      { from: "olap", to: "bi", label: "SQL 查询" },
    ],
  },
};

async function main() {
  const args = process.argv.slice(2);
  const oi = args.indexOf("--out-dir");
  const outDir = oi >= 0 ? path.resolve(args[oi + 1]) : path.join(os.tmpdir(), `fbs-styles-${Date.now()}`);
  fs.mkdirSync(outDir, { recursive: true });
  const skipWb = args.includes("--skip-whiteboard-cli");

  // 跨图种验证：5 套新风格全部再各测一张时序图（验证生命线/激活条/loop 帧在各主题下的兼容性）
  const SEQ_BASE = {
    kind: "sequence",
    title: "Agent 消息时序",
    subtitle: "提问 → 循环（思考 / 行动 / 观察） → 最终答案",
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
  };
  const allCases = { ...STYLE_SAMPLES };
  for (const pk of ["paper-model", "paper-roadmap"]) {
    allCases[pk] = JSON.parse(fs.readFileSync(path.join(SK, "evals", "samples", pk + ".ir.json"), "utf8"));
  }
  for (const st of ["editorial", "claude", "blueprint", "sketch", "notion"]) {
    allCases[st + "-seq"] = { ...SEQ_BASE, style: st, title: `Agent 消息时序（${st}）` };
  }

  const results = [];
  for (const [key, ir] of Object.entries(allCases)) {
    const t0 = Date.now();
    const res = await buildDiagram(ir, { outDir: path.join(outDir, key), skipWhiteboardCli: skipWb, maxAttempts: 4 });
    const secs = ((Date.now() - t0) / 1000).toFixed(1);
    // 额外检查 WCAG 对比度 warning 必须为 0
    const gWarns = res.gates?.geometry?.warnings ?? 99;
    const ok = res.ok && (skipWb || gWarns === 0);
    results.push({ key, ok, engine: res.engine, secs, attempts: res.attemptsUsed, geometryWarnings: gWarns, svgPath: res.svgPath, pngPath: res.pngPath, gates: res.gates, attemptHistory: res.attemptHistory });
    console.log(`${ok ? "PASS" : "FAIL"} ${key} | engine=${res.engine} attempts=${res.attemptsUsed} ${secs}s geoWarn=${gWarns}`);
    if (!ok) console.log("   last issues:", JSON.stringify(res.attemptHistory?.slice(-1)?.[0]?.geometryIssues), "wb:", JSON.stringify(res.gates));
  }
  // 范式纪律测试：editorial 焦点配额（5 个 focus:true 输入，实际焦橘描边节点必须 ≤2）
  const fbIR = {
    style: "editorial", kind: "architecture", title: "多焦点配额测试",
    nodes: [
      { id: "a", label: "节点甲", icon: "server", focus: true },
      { id: "b", label: "节点乙", icon: "brain", focus: true },
      { id: "c", label: "节点丙", icon: "cpu", focus: true },
      { id: "d", label: "节点丁", icon: "disk", focus: true },
      { id: "e", label: "节点戊", icon: "tool", focus: true },
    ],
    edges: [{ from: "a", to: "b" }, { from: "b", to: "c" }, { from: "c", to: "d" }, { from: "d", to: "e" }],
  };
  const fbRes = await buildDiagram(fbIR, { outDir: path.join(outDir, "editorial-focus-budget"), skipWhiteboardCli: skipWb, maxAttempts: 2 });
  let orangeCount = -1;
  if (fbRes.ok) {
    const svgText = fs.readFileSync(fbRes.svgPath, "utf8");
    orangeCount = [...svgText.matchAll(/<rect[^>]*data-box="[^"]+"[^>]*>/g)].map((m) => m[0]).filter((b) => b.includes("stroke=\"#BF4520\"")).length;
  }
  const fbOk = fbRes.ok && orangeCount === 2;
  console.log(`${fbOk ? "PASS" : "FAIL"} editorial-focus-budget | 5 focus inputs → orange nodes = ${orangeCount} (expect 2)`);
  results.push({ key: "editorial-focus-budget", ok: fbOk, orangeCount });

  const allOk = results.every((r) => r.ok);
  fs.writeFileSync(path.join(outDir, "style-test-report.json"), JSON.stringify({ ok: allOk, results }, null, 2));
  console.log(`\n======== 多风格测试：${allOk ? "ALL PASS" : "SOME FAILED"} (${results.filter((r) => r.ok).length}/${results.length}) ========`);
  process.exit(allOk ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
