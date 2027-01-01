// layout-tala.mjs — 基于 D2（TALA 布局引擎）正交架构布局后端
// 设计原则：D2 只做坐标求解器，输出 JSON 坐标；渲染由 render-ir.mjs 的纯架构风渲染器完成。
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { orthoSnap } from "./geometry.mjs";
import { computeMetrics, scoreMetrics } from "./score-layout.mjs";
import { placeLabelsForEdges } from "./label-place.mjs";
import { computeGridPositions } from "./grid-plan.mjs";

export function findD2Bin() {
  if (process.env.D2_BIN && fs.existsSync(process.env.D2_BIN)) return process.env.D2_BIN;
  // 通用探测 PATH 中的 d2
  try {
    const out = execFileSync("d2", ["--version"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] });
    if (out && /v?\d+\.\d+/.test(out)) return "d2";
  } catch { /* 未安装 */ }
  // 常见本机便携安装目录（按用户 home 目录解析，不写死用户名）
  const toolsDir = path.join(os.homedir(), ".workbuddy", "tools", "d2");
  if (fs.existsSync(toolsDir)) {
    const candidates = [];
    for (const d of fs.readdirSync(toolsDir)) {
      const p = path.join(toolsDir, d, "bin", process.platform === "win32" ? "d2.exe" : "d2");
      if (fs.existsSync(p)) candidates.push(p);
    }
    if (candidates.length) return candidates.sort().reverse()[0];
  }
  return null;
}


function estLabelW(t) {
  return Math.ceil(Array.from(t).reduce((s, ch) => s + (/[\u2E80-\u9FFF]/.test(ch) ? 14 : 9), 0)) + 12;
}

function d2Quote(s) {
  return `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function buildD2Source(ir, { pinGrid = false } = {}) {
  const contD2 = new Map(), nodeD2 = new Map(), contToD2 = new Map(), nodeToD2 = new Map();
  ir.containers.forEach((c, i) => { contD2.set(c.id, `z${i + 1}`); contToD2.set(`z${i + 1}`, c.id); });
  ir.nodes.forEach((n, i) => { nodeD2.set(n.id, `n${i + 1}`); nodeToD2.set(`n${i + 1}`, n.id); });

  const fullNodeD2 = (id) => {
    const n = ir.nodes.find((x) => x.id === id);
    return n && n.container ? `${contD2.get(n.container)}.${nodeD2.get(id)}` : nodeD2.get(id);
  };
  for (const n of ir.nodes) {
    nodeToD2.set(fullNodeD2(n.id), n.id); // D2 对容器内节点使用全路径 id
  }

  let gp = null;
  const posOf = new Map();
  if (pinGrid) {
    gp = computeGridPositions(ir);
    for (const cp of gp.contPlans) {
      for (const [nid, lp] of cp.positions) posOf.set(nid, lp);
    }
  }

  const lines = [`direction: ${ir.direction.toLowerCase()}`];
  const nodeBlock = (n, indent) => {
    const pad = "  ".repeat(indent);
    lines.push(`${pad}${nodeD2.get(n.id)}: ${d2Quote(n.label)} {`);
    if (n.kind === "decision") lines.push(`${pad}  shape: diamond`);
    lines.push(`${pad}  width: ${n.w}`);
    lines.push(`${pad}  height: ${n.h}`);
    if (pinGrid && posOf.has(n.id)) {
      const lp = posOf.get(n.id);
      lines.push(`${pad}  top: ${lp.top}`);
      lines.push(`${pad}  left: ${lp.left}`);
    }
    lines.push(`${pad}}`);
  };

  for (const cp of (gp ? gp.contPlans : ir.containers.map((c) => ({ c })))) {
    const cid = cp.c.id;
    lines.push(`${contD2.get(cid)}: ${d2Quote(cp.c.label)} {`);
    if (pinGrid && cp.top != null) {
      lines.push(`  top: ${cp.top}`);
      lines.push(`  left: ${cp.left}`);
    }
    for (const n of ir.nodes.filter((x) => x.container === cid)) nodeBlock(n, 1);
    lines.push(`}`);
  }
  // 无容器归属的顶层节点（含在 grid 中游离被并入容器的情况：IR 内 container 已被 grid-plan 改过副本，此处按原 container 兜底）
  for (const n of ir.nodes.filter((x) => !x.container || (pinGrid && gp && !ir.containers.some((c) => c.id === x.container)))) {
    if (pinGrid) {
      // 若 grid-plan 将该节点并入了某容器，但原 container 为 null，这里仍按容器归属写入对应容器块（上面 filter 已按原 container，下面单独补齐游离）
    }
  }
  for (const n of ir.nodes.filter((x) => !x.container)) nodeBlock(n, 0);

  const edgeLines = [];
  for (const e of ir.edges) {
    const head = `${fullNodeD2(e.from)} -> ${fullNodeD2(e.to)}`;
    const lbl = e.label ? `: ${d2Quote(e.label)}` : "";
    const style = e.style === "aux" ? " {\n    style.stroke-dash: 4\n  }" : "";
    edgeLines.push(`${head}${lbl}${style}`);
  }
  return { text: [...lines, ...edgeLines].join("\n") + "\n", contToD2, nodeToD2, pinGrid };
}

export function layoutWithTala(ir, { seed = null, d2Bin = null, pinGrid = false } = {}) {
  const bin = d2Bin || findD2Bin();
  if (!bin) throw new Error("未找到 d2 可执行文件（设置 D2_BIN 或安装 D2）");

  const { text, contToD2, nodeToD2 } = buildD2Source(ir, { pinGrid });
  const args = ["--layout=tala", "--theme=0", "--pad=40", "--stdout-format=json"];
  if (seed != null) args.push(`--seed=${seed}`);
  args.push("-", "-");
  let stdout;
  try {
    stdout = execFileSync(bin, args, { input: text, encoding: "utf8", maxBuffer: 50 * 1024 * 1024 });
  } catch (err) {
    throw new Error(`d2 (tala) 执行失败：${(err.stderr || err.message || "").toString().slice(0, 400)}`);
  }
  const data = JSON.parse(stdout);
  const nodeById = new Map(ir.nodes.map((n) => [n.id, n]));

  const outContainers = [];
  const outNodes = [];
  for (const s of data.shapes || []) {
    const cid = contToD2.get(s.id);
    const nid = nodeToD2.get(s.id);
    if (cid) {
      outContainers.push({ ...ir.containers.find((c) => c.id === cid), x: Math.round(s.pos.x), y: Math.round(s.pos.y), w: Math.round(s.width), h: Math.round(s.height) });
    } else if (nid) {
      const n = nodeById.get(nid);
      outNodes.push({ ...n, x: Math.round(s.pos.x), y: Math.round(s.pos.y), w: n.w, h: n.h });
    }
  }
  if (outNodes.length !== ir.nodes.length) {
    throw new Error(`TALA JSON 节点数不匹配：期望 ${ir.nodes.length}，实得 ${outNodes.length}`);
  }
  // 补齐 D2 未返回（若无容器）的容器
  for (const c of ir.containers) if (!outContainers.find((x) => x.id === c.id)) {
    outContainers.push({ ...c, x: 0, y: 0, w: 0, h: 0 });
  }

  const laidNodeMap = new Map(outNodes.map((n) => [n.id, n]));
  const rawEdges = [];
  for (const e of ir.edges) {
    const match = (data.connections || []).find((c) => nodeToD2.get(c.src) === e.from && nodeToD2.get(c.dst) === e.to);
    if (!match || !match.route || match.route.length < 2) continue;
    let pts = orthoSnap(match.route.map((p) => [p.x, p.y]));
    const sN = laidNodeMap.get(e.from), tN = laidNodeMap.get(e.to);
    pts = orthoSnap(pts, 2);
    let labelBox = null;
    if (e.label && pts.length >= 2) {
      const midIdx = Math.floor((pts.length - 1) / 2);
      const a = pts[midIdx], b = pts[midIdx + 1];
      const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
      const w = estLabelW(e.label), h = 22;
      const lp = match.labelPosition || "";
      if (lp.includes("LEFT")) labelBox = { x: mx - w - 12, y: my - h / 2, w, h };
      else if (lp.includes("RIGHT")) labelBox = { x: mx + 12, y: my - h / 2, w, h };
      else if (lp.includes("BOTTOM")) labelBox = { x: mx - w / 2, y: my + 8, w, h };
      else labelBox = { x: mx - w / 2, y: my - h - 8, w, h };
    }
    rawEdges.push({ ...e, points: pts, labelBox });
  }

  const labelMap = placeLabelsForEdges(rawEdges, outNodes, outContainers);
  const outEdges = rawEdges.map((e) => ({ ...e, labelBox: e.label ? labelMap.get(e.id) : null }));
  const metrics = computeMetrics(outNodes, outEdges, outContainers);
  return {
    engine: pinGrid ? "tala-grid" : "tala",
    nodes: outNodes,
    containers: outContainers,
    edges: outEdges,
    metrics,
    score: scoreMetrics(metrics),
    meta: { seed },
    width: Math.max(...outContainers.map((c) => c.x + c.w), ...outNodes.map((n) => n.x + n.w)),
    height: Math.max(...outContainers.map((c) => c.y + c.h), ...outNodes.map((n) => n.y + n.h)),
  };
}
