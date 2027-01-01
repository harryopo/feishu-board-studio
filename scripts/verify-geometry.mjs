#!/usr/bin/env node
// verify-geometry.mjs — 硬质量门禁（对标 diagram-design verify_geometry + self_check，并升级为 Chromium 实测）
// 三层检查：
//  1. 静态几何层（零依赖秒级）：结构禁项、字体、铁律禁词、图标覆盖率 100%、节点重叠（含菱形 polygon）、
//     正交性、箭头存在性、连线穿非端点节点、画布边距 ≥40px、容器内边距、线线交叉数/折点指标
//  2. 真实渲染 DOM 层（本机 Chromium getBBox 实测）：文字溢出节点/菱形斜边、字与字碰撞、线穿任何文字
//  3. 退出码：有 error 退 1；--strict 时 warning 也退 1
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL, fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { segHitsRect, segCross } from "./lib/geometry.mjs";
import { pathHitsNodes, distToRectBorder } from "./lib/port-fix.mjs";
import { estWidth } from "./lib/geometry.mjs";
import { FORBIDDEN_TEXT } from "./lib/ir.mjs";
import { positionalArgs } from "./lib/cli-util.mjs";

function attrs(src) {
  const out = {};
  for (const m of src.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) out[m[1]] = m[3] ?? m[4] ?? "";
  return out;
}
function parsePoints(v) {
  return (v || "").trim().split(/\s+/).map((s) => s.split(",").map(Number)).filter((p) => p.length === 2 && p.every(Number.isFinite));
}
function decode(s) {
  return s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").trim();
}
function bboxOf(pts) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

export function runStaticChecks(svg, opts = {}) {
  const errors = [], warnings = [];
  const add = (lvl, check, message, extra) => (lvl === "error" ? errors : warnings).push({ check, message, ...(extra ? { extra } : {}) });

  const rootM = svg.match(/<svg\b([^>]*)>/);
  const rootA = rootM ? attrs(rootM[1]) : {};
  const vb = (rootA.viewBox || "0 0 1600 1200").split(/\s+/).map(Number);
  const W = vb[2], H = vb[3];

  for (const bad of ["filter", "pattern", "clipPath", "mask", "radialGradient", "linearGradient", "foreignObject", "image"]) {
    if (new RegExp(`<${bad}\\b`, "i").test(svg)) add("error", "unsupported-element", `包含画板不支持/禁用的元素 <${bad}>`);
  }
  if (/font-family\s*=|font-family\s*:/.test(svg)) add("error", "font-family", "不得写 font-family（画板硬编码 Noto Sans SC）");

  // 文本解析
  const texts = [...svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)].map((m) => {
    const a = attrs(m[1]);
    return {
      x: Number(a.x || 0), y: Number(a.y || 0), size: Number(a["font-size"] || 16),
      anchor: a["text-anchor"] || "start", target: a["data-for"] || "", labelForEdge: a["data-edge-label"] || "", fill: a.fill || "",
      text: decode(m[2]),
    };
  });
  // 飞书画板字体实测无字形的字符（会渲染成豆腐块 □；↔ 会渲染成突兀彩色 emoji）——硬门禁拦截并给出数学公式替代方案
  const TOFU_RE = /[₀₁₂₃₄₅₆₇₈₉₊₋₌ₙₜᵢ⁰ᵀ⊗∇∉⊂⊆∅∗⋆∘↔]/;
  for (const t of texts) {
    const bad = t.text.match(TOFU_RE);
    if (bad) add("error", "unsupported-glyph", `文字"${t.text}"含画板字体不支持/易变形的字符"${bad[0]}"（实测渲染为豆腐块或异常图标）——请改用 paper 范式 LaTeX 数学写法，如 label:"$x_1$" 或 symbol/math 字段（自动矢量公式渲染）`);
    if (t.size < 12) add("error", "minimum-font", `字号 ${t.size} < 12："${t.text}"`);
    else if (t.size < 14) add("warning", "font-below-14", `字号 ${t.size} < 14："${t.text}"`);
    for (const w of FORBIDDEN_TEXT) if (t.text.includes(w)) add("error", "forbidden-text", `命中纯架构风铁律禁词“${w}”："${t.text}"`);
  }

  // 节点解析：rect 带 data-node/data-box + polygon 带 data-box（菱形）
  const nodes = [];
  for (const m of svg.matchAll(/<rect\b([^>]*)\/?>/g)) {
    const a = attrs(m[1]);
    const id = a["data-node"] || a["data-box"];
    if (!id) continue;
    const x = Number(a.x || 0), y = Number(a.y || 0), w = Number(a.width || 0), h = Number(a.height || 0);
    nodes.push({ id, kind: "rect", op: a["data-kind"] === "op", noIcon: a["data-no-icon"] === "1", x, y, w, h, shape: "rect" });
  }
  for (const m of svg.matchAll(/<polygon\b([^>]*)\/?>/g)) {
    const a = attrs(m[1]);
    const id = a["data-box"] || a["data-node"];
    if (!id) continue;
    const b = bboxOf(parsePoints(a.points));
    nodes.push({ id, kind: "diamond", noIcon: a["data-no-icon"] === "1", ...b, shape: "polygon" });
  }
  const nodeIds = new Set(nodes.map((n) => n.id));

  // 图标覆盖率：每个非豁免节点恰好一个 data-icon-for（op 算子圆、data-no-icon 学术纯排版块豁免）
  const iconTags = new Set([...svg.matchAll(/data-icon-for="([^"]+)"/g)].map((m) => m[1]));
  const iconRequiredIds = new Set(nodes.filter((n) => !n.op && !n.noIcon).map((n) => n.id));
  const missingIcons = [...iconRequiredIds].filter((id) => !iconTags.has(id));
  if (missingIcons.length) add("error", "icon-coverage", `图标未 100% 覆盖，缺图标节点：${missingIcons.join(", ")}`);
  const iconCount = iconTags.size;
  if (iconCount !== iconRequiredIds.size) warnings.push({ check: "icon-count", message: `图标标记数 ${iconCount} 与应配图标节点数 ${iconRequiredIds.size} 不等` });

  // 节点重叠（外接 bbox）
  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const a = nodes[i], b = nodes[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 0 && oy > 0) add("error", "node-overlap", `节点重叠：${a.id} × ${b.id}（${Math.round(ox)}×${Math.round(oy)}）`);
    }
  }

  // 画布边距 ≥40px（节点、文字 bbox、连线点）
  for (const n of nodes) {
    if (n.x < 40 || n.y < 40 || n.x + n.w > W - 40 || n.y + n.h > H - 40) add("error", "canvas-margin", `节点 ${n.id} 距画布边缘不足 40px`);
  }

  // 容器内边距（data-zone）
  const zones = [...svg.matchAll(/<rect\b([^>]*data-zone="[^"]+"[^>]*)\/?>/g)].map((m) => {
    const a = attrs(m[1]);
    return { id: a["data-zone"], x: Number(a.x), y: Number(a.y), w: Number(a.width), h: Number(a.height) };
  });
  const layoutZones = new Map((opts.layoutContainers || []).map((c) => [c.id, c]));
  for (const z of zones) {
    const lzc = layoutZones.get(z.id);
    const kids = nodes.filter((n) => (lzc ? inRectCenter(n, z) : inRectCenter(n, z)));
    for (const k of kids) {
      if (k.x - z.x < 30 || (z.x + z.w) - (k.x + k.w) < 30 || k.y - z.y < 46 || (z.y + z.h) - (k.y + k.h) < 30) {
        add("error", "container-padding", `节点 ${k.id} 在容器 ${z.id} 内内边距不足（左右下≥30/顶≥46）`);
      }
    }
  }

  // 连线检查（带 data-connector 的 polyline）
  const polylines = [...svg.matchAll(/<polyline\b([^>]*)\/?>/g)].map((m) => ({ a: attrs(m[1]), pts: parsePoints(attrs(m[1]).points) }));
  const connectors = polylines.filter((p) => p.a["data-connector"]);
  const branches = polylines.filter((p) => p.a["data-bus-branch"]);
  const arrows = new Set([...svg.matchAll(/<polygon\b([^>]*data-arrow-for="[^"]+"[^>]*)\/?>/g)].map((m) => attrs(m[1])["data-arrow-for"]));
  for (const c of connectors) {
    const cid = c.a["data-connector"], from = c.a["data-from"], to = c.a["data-to"];
    if (!arrows.has(cid)) add("error", "missing-arrow", `连线 ${cid} 缺少 polygon 箭头（断头线）`);
    for (let i = 0; i < c.pts.length - 1; i += 1) {
      const [p1, p2] = [c.pts[i], c.pts[i + 1]];
      if (p1[0] !== p2[0] && p1[1] !== p2[1]) add("error", "diagonal-segment", `连线 ${cid} 含非正交斜段 (${p1})->(${p2})`);
      for (const n of nodes) {
        if (n.id === from || n.id === to) continue;
        if (segHitsRect(p1, p2, n, 4)) add("error", "edge-cross-node", `连线 ${cid} 穿过节点 ${n.id}（线段 (${p1})->(${p2})）`);
      }
      if (p1[0] < 40 || p1[0] > W - 40 || p1[1] < 40 || p1[1] > H - 40) add("error", "line-canvas-margin", `连线 ${cid} 超出 40px 画布安全边距`);
    }
  }

  // 母线支线门禁：正交、不穿非源节点、边距（不要求箭头，因末端接在母线上）
  for (const b of branches) {
    const from = b.a["data-from"];
    for (let i = 0; i < b.pts.length - 1; i += 1) {
      const [p1, p2] = [b.pts[i], b.pts[i + 1]];
      if (p1[0] !== p2[0] && p1[1] !== p2[1]) add("error", "diagonal-segment", `母线支线含非正交段`);
      for (const n of nodes) {
        if (n.id === from) continue;
        if (segHitsRect(p1, p2, n, 4)) add("error", "edge-cross-node", `母线支线穿过节点 ${n.id}`);
      }
    }
  }
  // 线段重叠门禁：任意两条流向线/支线之间若存在共线重叠 >4px（画板里叠压线、视觉加重），直接拦截
  {
    const flowLines = [...connectors.map((c) => ({ id: c.a["data-connector"], pts: c.pts })), ...branches.map((b) => ({ id: b.a["data-bus-branch"], pts: b.pts }))];
    for (let i = 0; i < flowLines.length; i += 1) {
      for (let j = i + 1; j < flowLines.length; j += 1) {
        const a = flowLines[i], b = flowLines[j];
        for (const sa of segsOf(a.pts)) {
          for (const sb of segsOf(b.pts)) {
            const ov = overlapLength(sa, sb);
            if (ov > 4) { add("error", "overlapping-segments", `线段重叠（>4px）：${a.id} 与 ${b.id}（重叠约 ${Math.round(ov)}px）`); break; }
          }
        }
      }
    }
  }

  // —— 布局方法论门禁（吸收 Archify / diagram-design / drawio-skill / ELK 调研规则）——
  // 箭头尖端坐标映射（箭头 polygon 的第 1 个点是尖端）
  const arrowTipMap = new Map();
  for (const m of svg.matchAll(/<polygon\b([^>]*data-arrow-for="[^"]+"[^>]*)\/?>/g)) {
    const a = attrs(m[1]);
    const pts = parsePoints(a.points);
    if (pts.length) arrowTipMap.set(a["data-arrow-for"], pts[0]);
  }

  // N0. 箭头多边形有效性（禁止 points=undefined 或退化空箭头）
  for (const m of svg.matchAll(/<polygon\b([^>]*data-arrow-for="[^"]+"[^>]*)\/?>/g)) {
    const a = attrs(m[1]);
    const pts = parsePoints(a.points);
    if (pts.length < 3) add("error", "invalid-arrow", `箭头 ${a["data-arrow-for"]} 多边形点数不足或 points 无效`);
    else {
      const b = bboxOf(pts);
      if (b.w < 2 || b.h < 2) add("error", "invalid-arrow", `箭头 ${a["data-arrow-for"]} 尺寸退化（${b.w}x${b.h}）`);
    }
  }
  // N1. 角点端口禁令（来源：diagram-design 规则 4 / next-ai-draw-io Rule 7 / bilingual 连接点规则：禁角点，离角 ≥12px）
  for (const c of connectors) {
    const cid = c.a["data-connector"], from = c.a["data-from"], to = c.a["data-to"];
    const endpoints = [
      { pt: c.pts[0], node: nodes.find((n) => n.id === from), role: "起点" },
      { pt: arrowTipMap.get(cid) || c.pts[c.pts.length - 1], node: nodes.find((n) => n.id === to), role: "终点" },
    ];
    for (const ep of endpoints) {
      if (!ep.node || !ep.pt) continue;
      const n = ep.node;
      const borderDist = distToRectBorder(ep.pt, n);
      // 仅在端口确实贴着节点边缘（±12px）时判断离角距离，避免悬空点重复报错
      if (borderDist >= -12 && borderDist <= 12) {
        const corners = [[n.x, n.y], [n.x + n.w, n.y], [n.x, n.y + n.h], [n.x + n.w, n.y + n.h]];
        let minD = Infinity;
        for (const [cx, cy] of corners) minD = Math.min(minD, Math.hypot(ep.pt[0] - cx, ep.pt[1] - cy));
        if (minD < 12) {
          add("error", "corner-port", `连线 ${cid} ${ep.role}端口距节点 ${n.id} 角点过近（${minD.toFixed(1)}px < 12px）`, { evidence: { actual: Number(minD.toFixed(1)), required: 12, relation: "corner-clearance" } });
        }
      }
    }
  }

  // N2. 末段节奏（来源：drawio-skill「最后弯折到目标入口直段 ≥20px，防箭头压弯折断裂」）
  for (const c of connectors) {
    const cid = c.a["data-connector"];
    const tip = arrowTipMap.get(cid) || c.pts[c.pts.length - 1];
    const prev = c.pts[c.pts.length - 2];
    if (!prev || !tip) continue;
    const segLen = Math.hypot(tip[0] - prev[0], tip[1] - prev[1]);
    if (segLen < 20) {
      add("error", "short-terminal-segment", `连线 ${cid} 末端直段过短（${segLen.toFixed(1)}px < 20px），箭头紧贴弯折`, { evidence: { actual: Number(segLen.toFixed(1)), required: 20, relation: "terminal-length" } });
    }
  }

  // N3. 容器/节点边框平行摩擦（来源：Archify container_border_runs）：线段与非端点节点外框平行滑动 >30px 且净距 <8px
  for (const c of [...connectors, ...branches]) {
    const id = c.a["data-connector"] || c.a["data-bus-branch"], from = c.a["data-from"], to = c.a["data-to"];
    for (let i = 0; i < c.pts.length - 1; i += 1) {
      const p1 = c.pts[i], p2 = c.pts[i + 1];
      for (const n of nodes) {
        if (n.id === from || n.id === to) continue;
        const edgesH = [[n.x, n.y, n.x + n.w, n.y], [n.x, n.y + n.h, n.x + n.w, n.y + n.h]];
        const edgesV = [[n.x, n.y, n.x, n.y + n.h], [n.x + n.w, n.y, n.x + n.w, n.y + n.h]];
        // 垂线段 vs 竖边框
        if (p1[0] === p2[0]) {
          for (const e of edgesV) {
            const d = Math.abs(p1[0] - e[0]);
            const ov = Math.min(Math.max(p1[1], p2[1]), e[3]) - Math.max(Math.min(p1[1], p2[1]), e[1]);
            if (d < 8 && ov > 30) {
              add("error", "container-border-run", `连线 ${id} 贴节点 ${n.id} 侧边平行摩擦（净距 ${d.toFixed(1)}px < 8px，平行长 ${Math.round(ov)}px）`, { evidence: { actual: Number(d.toFixed(1)), required: 8, relation: "clearance" } });
            }
          }
        } else if (p1[1] === p2[1]) {
          for (const e of edgesH) {
            const d = Math.abs(p1[1] - e[1]);
            const ov = Math.min(Math.max(p1[0], p2[0]), e[2]) - Math.max(Math.min(p1[0], p2[0]), e[0]);
            if (d < 8 && ov > 30) {
              add("error", "container-border-run", `连线 ${id} 贴节点 ${n.id} 横边平行摩擦（净距 ${d.toFixed(1)}px < 8px，平行长 ${Math.round(ov)}px）`, { evidence: { actual: Number(d.toFixed(1)), required: 8, relation: "clearance" } });
            }
          }
        }
      }
    }
  }

  // N4. 平行线净距（来源：ELK 默认 edgeEdge=10px、diagram-design 平行线 ≥12px）：非母线平行线段净距 1~10px 且重叠 >24px → warning
  {
    const segs = [];
    for (const c of connectors) {
      for (let i = 0; i < c.pts.length - 1; i += 1) segs.push({ id: c.a["data-connector"], a: c.pts[i], b: c.pts[i + 1], from: c.a["data-from"], to: c.a["data-to"] });
    }
    for (let i = 0; i < segs.length; i += 1) {
      for (let j = i + 1; j < segs.length; j += 1) {
        const s1 = segs[i], s2 = segs[j];
        if (s1.id === s2.id) continue;
        if (s1.a[0] === s1.b[0] && s2.a[0] === s2.b[0]) {
          const d = Math.abs(s1.a[0] - s2.a[0]);
          const ov = Math.min(Math.max(s1.a[1], s1.b[1]), Math.max(s2.a[1], s2.b[1])) - Math.max(Math.min(s1.a[1], s1.b[1]), Math.min(s2.a[1], s2.b[1]));
          if (d >= 1 && d < 10 && ov > 24) {
            add("warning", "parallel-lines-too-close", `平行线净距过近：${s1.id} 与 ${s2.id}（净距 ${d.toFixed(1)}px < 10px）`, { evidence: { actual: Number(d.toFixed(1)), required: 10, relation: "edge-edge-spacing" } });
          }
        } else if (s1.a[1] === s1.b[1] && s2.a[1] === s2.b[1]) {
          const d = Math.abs(s1.a[1] - s2.a[1]);
          const ov = Math.min(Math.max(s1.a[0], s1.b[0]), Math.max(s2.a[0], s2.b[0])) - Math.max(Math.min(s1.a[0], s1.b[0]), Math.min(s2.a[0], s2.b[0]));
          if (d >= 1 && d < 10 && ov > 24) {
            add("warning", "parallel-lines-too-close", `平行线净距过近：${s1.id} 与 ${s2.id}（净距 ${d.toFixed(1)}px < 10px）`, { evidence: { actual: Number(d.toFixed(1)), required: 10, relation: "edge-edge-spacing" } });
          }
        }
      }
    }
  }

  // 指标：交叉、折点
  let crossings = 0, totalBends = 0, maxBends = 0;
  for (let i = 0; i < connectors.length; i += 1) {
    const a = connectors[i];
    totalBends += Math.max(0, a.pts.length - 2);
    maxBends = Math.max(maxBends, Math.max(0, a.pts.length - 2));
    for (let j = i + 1; j < connectors.length; j += 1) {
      const b = connectors[j];
      if (a.a["data-from"] === b.a["data-from"] || a.a["data-to"] === b.a["data-to"] || a.a["data-from"] === b.a["data-to"] || a.a["data-to"] === b.a["data-from"]) continue;
      let hit = false;
      outer: for (let s = 0; s < a.pts.length - 1; s += 1) {
        for (let t = 0; t < b.pts.length - 1; t += 1) {
          if (segCross(a.pts[s], a.pts[s + 1], b.pts[t], b.pts[t + 1])) { hit = true; break outer; }
        }
      }
      if (hit) crossings += 1;
    }
  }

  // 焦点克制：琥珀焦点菱形/focus 卡 ≤ max(2, 25% 节点)
  const focusCount = nodes.filter((n) => n.kind === "diamond").length;
  if (focusCount > Math.max(2, Math.ceil(nodes.length * 0.25))) warnings.push({ check: "focus-budget", message: `焦点菱形 ${focusCount} 个偏多，建议 ≤2 个` });


  // —— 新增几何硬规则（针对目检暴露的问题闭环）——
  // A. 连线不深入自身源/目标节点身体（含回环穿菱形内部）
  const isSeq = opts.kind === "sequence";
  const busBarSegs = [...svg.matchAll(/<polyline\b([^>]*data-bus-bar="1"[^>]*)\/?>/g)].flatMap((m) => segsOf(parsePoints(attrs(m[1]).points)));
  for (const c of connectors) {
    const from = c.a["data-from"], to = c.a["data-to"];
    if (pathHitsNodes(c.pts, nodes, from, to)) {
      add("error", "edge-pierces-own-node", `连线 ${c.a["data-connector"]} 穿入源/目标节点内部身体`);
    }
    // B. 起点连接完整性：普通线贴源节点轮廓；母线分配线（data-from-bus）起点必须精确落在公共母线段上
    const sN = nodes.find((n) => n.id === from);
    if (!isSeq && sN && c.pts.length) {
      if (c.a["data-from-bus"]) {
        const dBus = distPointToPolylineExact(c.pts[0], busBarSegs);
        if (dBus > 2) add("error", "bus-branch-off-bus", `分配支线 ${c.a["data-connector"]} 起点未接在母线上（距离 ${dBus.toFixed(1)}px）`);
      } else {
        const d0 = distToRectBorder(c.pts[0], sN);
        if (d0 > 8 || d0 < -10) add("error", "endpoint-detached", `连线 ${c.a["data-connector"]} 起点距源节点 ${from} 轮廓异常（距离 ${Math.round(d0)}px）`);
      }
    }
  }
  // B2. 汇流支线（无箭头）终点必须精确落在公共母线上
  for (const br of branches) {
    if (br.pts.length >= 2) {
      const endPt = br.pts[br.pts.length - 1];
      const dEnd = distPointToPolylineExact(endPt, busBarSegs);
      if (dEnd > 2) add("error", "bus-branch-off-bus", `汇流支线 ${br.a["data-bus-branch"]} 终点未接在母线上（距离 ${dEnd.toFixed(1)}px）`);
    }
  }
  // C. loop 标签块不被任何连线穿过
  const loopTabs = [...svg.matchAll(/<polygon\b([^>]*data-loop-tab="[^"]+"[^>]*)\/?>/g)].map((m) => ({ label: attrs(m[1])["data-loop-tab"], box: bboxOf(parsePoints(attrs(m[1]).points)) }));
  for (const lt of loopTabs) {
    for (const c of connectors) {
      for (let i = 0; i < c.pts.length - 1; i += 1) {
        if (segHitsRect(c.pts[i], c.pts[i + 1], lt.box, 3)) { add("error", "loop-tab-crossed", `连线穿过 loop 标签块 "${lt.label}"`); break; }
      }
    }
  }
  // E. 任何文字不得骑跨分区容器边界（whiteboard-cli 会判 text-overflow，视觉拦腰截断）
  for (const t of texts) {
    const tw = estWidth(t.text, t.size);
    const tb = { x: t.anchor === "middle" ? t.x - tw / 2 : t.x, y: t.y - t.size + 2, w: tw, h: t.size + 3 };
    for (const z of zones) {
      const xOverlap = tb.x < z.x + z.w - 2 && (tb.x + tb.w) > z.x + 2;
      if (xOverlap && ((tb.y < z.y && tb.y + tb.h > z.y - 6) || (tb.y < z.y + z.h - 6 && tb.y + tb.h > z.y + z.h + 6))) {
        // 骑跨或紧贴顶/底边线（在内部但贴边 ≤6px 或在边界外跨线）
        const insideNear = (tb.y >= z.y && tb.y - z.y < 6) || (tb.y + tb.h <= z.y + z.h && (z.y + z.h) - (tb.y + tb.h) < 6);
        const straddle = (tb.y < z.y && tb.y + tb.h > z.y) || (tb.y < z.y + z.h && tb.y + tb.h > z.y + z.h);
        if (straddle || (t.labelForEdge && insideNear)) add("error", "text-crosses-zone-border", `文字"${t.text}"骑跨/紧贴分区容器 ${z.id} 边界`);
      }
    }
  }

  // D. 边标签：不贴节点框（净距 ≥5px），且不离所属连线太远（≤52px，防孤儿标签）
  const connMap = new Map(connectors.map((c) => [c.a["data-connector"], c.pts]));
  for (const t of texts) {
    if (!t.labelForEdge) continue;
    const tw = estWidth(t.text, t.size);
    const tb = { x: t.x - 2, y: t.y - t.size - 2, w: tw + 4, h: t.size + 6 };
    for (const n of nodes) {
      if (touchesExpandedRect(tb, n, 4)) add("error", "edge-label-touches-node", `边标签"${t.text}"贴近/侵入节点 ${n.id} 外框`);
    }
    const linePts = connMap.get(t.labelForEdge);
    if (linePts) {
      const d = distRectToPolyline(tb, linePts);
      if (d > 52) add("error", "orphan-edge-label", `边标签"${t.text}"距所属连线 ${Math.round(d)}px（>52px，归属不清）`);
    }
  }

  // F. WCAG 对比度契约（严格按 DOM 绘制顺序：文字只把“在它之前绘制、位于其下层的最小填充形状”当背景）
  {
    const items = [];
    for (const m of svg.matchAll(/<(rect|polygon|circle|text)\b([^>]*)>([\s\S]*?)<\/\2>|<(rect|polygon|circle)\b([^>]*)\/?>/g)) { /* 占位 */ }
    // 用简洁的顺序扫描（分别匹配开标签位置排序）
    const shapes = [], textsSeq = [];
    for (const m of svg.matchAll(/<(rect|polygon|circle)\b([^>]*)\/?>|<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
      if (m[4] !== undefined) {
        const a = attrs(m[3]);
        textsSeq.push({ text: decode(m[4]), x: Number(a.x || 0), y: Number(a.y || 0), size: Number(a["font-size"] || 16), fill: a.fill || "", anchor: a["text-anchor"] || "start", order: m.index });
      } else {
        const tag = m[1], a = attrs(m[2]);
        const fill = a.fill || "";
        if (!fill || fill === "none" || fill === "transparent" || a["data-arrow-for"]) continue;
        if (tag === "rect") {
          const x = Number(a.x || 0), y = Number(a.y || 0), w = Number(a.width || 0), h = Number(a.height || 0);
          shapes.push({ x, y, w, h, fill, area: w * h, order: m.index });
        } else if (tag === "polygon") {
          const b = bboxOf(parsePoints(a.points));
          shapes.push({ ...b, fill, area: b.w * b.h, order: m.index });
        } else {
          const cx = Number(a.cx || 0), cy = Number(a.cy || 0), r = Number(a.r || 0);
          shapes.push({ x: cx - r, y: cy - r, w: r * 2, h: r * 2, fill, area: r * r * Math.PI, order: m.index });
        }
      }
    }
    const circles = shapes.filter((s) => Math.abs(s.area / (s.w * s.h || 1) - Math.PI / 4) < 0.08);
    for (const t of textsSeq) {
      if (!t.text.trim()) continue;
      if (/^\d{1,2}$/.test(t.text)) {
        const onCircle = circles.some((c) => c.r >= 8 && c.r <= 20 && Math.abs(t.x - c.x - c.w / 2) < 18 && Math.abs(t.y - (c.y + c.h)) < 22);
        if (onCircle) continue;
      }
      const tw = estWidth(t.text, t.size);
      const cx = t.anchor === "middle" ? t.x : t.x + tw / 2, cy = t.y - t.size * 0.55;
      const behind = shapes.filter((s) => s.order < t.order && cx >= s.x - 1 && cx <= s.x + s.w + 1 && cy >= s.y - 1 && cy <= s.y + s.h + 1)
        .sort((a, b) => a.area - b.area);
      const bg = behind.length ? behind[0].fill : "#FFFFFF";
      const ratio = contrastRatio(t.fill || "", bg);
      if (ratio < 4.2) add("warning", "contrast-ratio", `文字"${t.text}"对比度 ${ratio.toFixed(2)}:1 低于 4.2:1（WCAG 契约要求 ≥4.5）`);
    }
  }

  return {
    errors, warnings,
    metrics: {
      nodes: nodes.length, connectors: connectors.length, icons: iconCount, iconCoverage: iconRequiredIds.size ? iconCount / iconRequiredIds.size : 1,
      crossings, totalBends, maxBends, zones: zones.length,
    },
  };
}


function hexToRgb(h) {
  const s = String(h || "").trim().replace(/^#/, "");
  if (s.length === 3) return [parseInt(s[0] + s[0], 16), parseInt(s[1] + s[1], 16), parseInt(s[2] + s[2], 16)];
  if (s.length >= 6) return [parseInt(s.slice(0, 2), 16), parseInt(s.slice(2, 4), 16), parseInt(s.slice(4, 6), 16)];
  return null;
}
function relLum(rgb) {
  const f = (v) => { const c = v / 255; return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  return 0.2126 * f(rgb[0]) + 0.7152 * f(rgb[1]) + 0.0722 * f(rgb[2]);
}
function contrastRatio(hex1, hex2) {
  const a = hexToRgb(hex1), b = hexToRgb(hex2);
  if (!a || !b || hex1 === "none" || hex2 === "none") return 21; // 非实色不做该判定
  const l1 = relLum(a), l2 = relLum(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function distPointToPolylineExact(p, segs) {
  let best = Infinity;
  for (const [a, b] of segs) {
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const d = Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
    if (d < best) best = d;
  }
  return best;
}
function segsOf(pts) {
  const s = [];
  for (let i = 0; i < pts.length - 1; i += 1) s.push([pts[i], pts[i + 1]]);
  return s;
}
function overlapLength(a, b) {
  const x1 = a[0][0], y1 = a[0][1], x2 = a[1][0], y2 = a[1][1];
  const X1 = b[0][0], Y1 = b[0][1], X2 = b[1][0], Y2 = b[1][1];
  if (x1 === x2 && X1 === X2 && x1 === X1) return Math.min(Math.max(y1, y2), Math.max(Y1, Y2)) - Math.max(Math.min(y1, y2), Math.min(Y1, Y2));
  if (y1 === y2 && Y1 === Y2 && y1 === Y1) return Math.min(Math.max(x1, x2), Math.max(X1, X2)) - Math.max(Math.min(x1, x2), Math.min(X1, X2));
  return 0;
}

function inRectCenter(n, z) {
  const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
  return cx >= z.x && cx <= z.x + z.w && cy >= z.y && cy <= z.y + z.h;
}

// DOM 实测（Chromium getBBox）

function touchesExpandedRect(r, n, pad) {
  return r.x < n.x + n.w + pad && r.x + r.w > n.x - pad && r.y < n.y + n.h + pad && r.y + r.h > n.y - pad;
}
function distPointToSeg(px, py, a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const L2 = dx * dx + dy * dy;
  if (!L2) return Math.hypot(px - a[0], py - a[1]);
  const t = Math.max(0, Math.min(1, ((px - a[0]) * dx + (py - a[1]) * dy) / L2));
  return Math.hypot(px - (a[0] + t * dx), py - (a[1] + t * dy));
}
function distRectToPolyline(r, pts) {
  // 精确解析解：矩形与线段不相交时，最小距离必在“矩形角点→线段垂足”或“线段端点→矩形”处取得（无需离散采样）
  const ptSeg = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
    let t = L2 ? ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
  };
  const ptRect = (p) => Math.hypot(Math.max(r.x - p[0], 0, p[0] - (r.x + r.w)), Math.max(r.y - p[1], 0, p[1] - (r.y + r.h)));
  const corners = [[r.x, r.y], [r.x + r.w, r.y], [r.x, r.y + r.h], [r.x + r.w, r.y + r.h]];
  let best = Infinity;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i], b = pts[i + 1];
    if (segHitsRect(a, b, r, 0)) return 0;
    for (const c of corners) best = Math.min(best, ptSeg(c, a, b));
    best = Math.min(best, ptRect(a), ptRect(b));
  }
  return best;
}

function findChromiumExecutable() {
  const home = os.homedir();
  const envRoots = String(process.env.PLAYWRIGHT_BROWSERS_PATH || "").split(/[;:,]/).map((s) => s.trim()).filter((s) => s && !/^0|false$/i.test(s));
  const roots = [
    ...envRoots,
    path.join(home, "AppData", "Local", "ms-playwright"),
    path.join(home, "Library", "Caches", "ms-playwright"),
    path.join(home, ".cache", "ms-playwright"),
  ];
  const subPaths = [
    "chrome-win/chrome.exe", "chrome-win64/chrome.exe",
    "chrome-headless-shell-win64/chrome-headless-shell.exe", "chrome-win/headless_shell.exe",
    "chrome-linux/chrome", "chrome-linux64/chrome", "chrome-headless-shell-linux64/chrome-headless-shell",
    "chrome-mac/Chromium.app/Contents/MacOS/Chromium", "chrome-mac-arm64/Chromium.app/Contents/MacOS/Chromium",
  ];
  const hits = [];
  for (const root of roots) {
    if (!root || !fs.existsSync(root)) continue;
    for (const d of fs.readdirSync(root)) {
      if (!/^chromium(?:_headless_shell)?-\d+$/.test(d)) continue;
      const base = path.join(root, d);
      for (const sub of subPaths) {
        const p = path.join(base, sub);
        if (fs.existsSync(p)) { hits.push({ num: Number(d.split("-")[1]), p }); break; }
      }
    }
  }
  hits.sort((a, b) => b.num - a.num);
  if (hits.length) return hits[0].p;
  // 系统浏览器兜底（Windows Edge/Chrome、macOS Chrome、Linux Chrome/Chromium）
  const sysCandidates = [
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
  ];
  return sysCandidates.find((p) => fs.existsSync(p)) || null;
}

function loadPlaywright() {
  const require = createRequire(import.meta.url);
  try { return require("playwright-core"); } catch { /* try explicit */ }
  const skillRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  return require(path.join(skillRoot, "node_modules", "playwright-core"));
}

function intersectSegRect(p1, p2, r) {
  // Liang-Barsky 求线段与矩形相交的参数区间 [u1, u2]，返回区间中点坐标
  let u1 = 0, u2 = 1;
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
  const tests = [[-dx, p1[0] - r.x], [dx, r.x + r.w - p1[0]], [-dy, p1[1] - r.y], [dy, r.y + r.h - p1[1]]];
  for (const [p, q] of tests) {
    if (p === 0) { if (q < 0) return null; }
    else {
      const t = q / p;
      if (p < 0) { if (t > u2) return null; if (t > u1) u1 = t; }
      else { if (t < u1) return null; if (t < u2) u2 = t; }
    }
  }
  const len = Math.hypot(dx, dy) * (u2 - u1);
  if (len < 1.5) return null; // 擦边 <1.5px 不算穿字
  const um = (u1 + u2) / 2;
  return [p1[0] + dx * um, p1[1] + dy * um];
}

async function browserVisCheck(browser, svgPath, candPairs, data) {
  if (!candPairs.length) return [];
  const page = await browser.newPage({ viewport: { width: 2000, height: 2400 } });
  try {
    await page.goto(pathToFileURL(svgPath).href);
    await page.waitForSelector("svg");
    const tIndexList = data.texts.map((t, i) => i); void tIndexList;
  const visible = await page.evaluate((pairs) => {
      const root = document.querySelector("svg");
      const ctm = root.getScreenCTM();
      const allPl = [...root.querySelectorAll("polyline")];
      const out = [];
      for (const c of pairs) {
        // 在 text DOM 中按文本与坐标匹配原 polyline 元素
        const plEls = allPl.filter((el) => {
          const b = el.getBBox ? null : null;
          void b;
          const pts = (el.getAttribute("points") || "").trim().split(/\s+/).map((s) => s.split(",").map(Number));
          return pts.length >= 2;
        });
        // 直接看栈里前几个元素：有没有不透明块或文字挡在线前面
        const [cx, cy] = (() => { const p = new DOMPoint(c.x, c.y).matrixTransform(ctm); return [p.x, p.y]; })();
        const stack = document.elementsFromPoint(cx, cy);
        // 找到“候选线”的位置：点在 polyline 上且其归属 index 对应（按几何距离最近的那条 polyline）
        let plIdxInStack = -1;
        let bestD = Infinity;
        let targetEl = null;
        for (const el of stack) {
          if (el.tagName && el.tagName.toLowerCase() === "polyline") {
            const pts = (el.getAttribute("points") || "").trim().split(/\s+/).map((s) => s.split(",").map(Number));
            for (let i = 0; i < pts.length - 1; i += 1) {
              const a = pts[i], b = pts[i + 1];
              const dx = b[0] - a[0], dy = b[1] - a[1], L2 = dx * dx + dy * dy;
              let t = L2 ? ((c.x - a[0]) * dx + (c.y - a[1]) * dy) / L2 : 0;
              t = Math.max(0, Math.min(1, t));
              const d = Math.hypot(c.x - (a[0] + t * dx), c.y - (a[1] + t * dy));
              if (d < bestD) { bestD = d; targetEl = el; }
            }
          }
        }
        void plEls;
        // 重新遍历栈，检查排在 targetEl 前面的元素是否遮挡了该交点
        for (const el of stack) {
          if (el === targetEl) { out.push(`线段穿文字：文字"${c.text}"在交点处可见线笔画穿过`); break; }
          const tg = el.tagName ? el.tagName.toLowerCase() : "";
          if (tg === "rect" || tg === "polygon" || tg === "circle") {
            const fl = el.getAttribute("fill") || "";
            if (fl && fl !== "none" && fl !== "transparent") break; // 被不透明块盖住 → 不可见，不报错
          }
          if (tg === "text") { const tEls = [...root.querySelectorAll("text")]; if (el !== tEls[c.ti]) { out.push(`文字被上方文字遮挡："${c.text}"`); break; } }
        }
      }
      return out;
    }, candPairs);
    return visible;
  } finally {
    await page.close();
  }
}

function pointInPoly(px, py, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const xi = pts[i][0], yi = pts[i][1], xj = pts[j][0], yj = pts[j][1];
    if (((yi > py) !== (yj > py)) && (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi)) inside = !inside;
  }
  return inside;
}

export function evaluateDomData(data) {
  const errors = [], warnings = [];
  const boxMap = new Map(data.boxes.map((b) => [b.id, b]));
  // 1. 文字溢出所属 box / 梯形 / 菱形安全区
  for (const t of data.texts) {
    if (!t.target) continue;
    const b = boxMap.get(t.target);
    if (!b) continue;
    if (b.tag === "rect") {
      if (t.x < b.x + 6 || t.x + t.w > b.x + b.w - 8 || t.y < b.y + 4 || t.y + t.h > b.y + b.h - 4) {
        errors.push({ check: "dom-text-overflow", message: `文字"${t.text}"实测框超出节点 ${t.target}` });
      }
    } else if (b.shape === "trapezoid" && b.pts && b.pts.length >= 3) {
      const corners = [[t.x + 3, t.y + 2], [t.x + t.w - 3, t.y + 2], [t.x + 3, t.y + t.h - 2], [t.x + t.w - 3, t.y + t.h - 2]];
      for (const [px, py] of corners) {
        if (!pointInPoly(px, py, b.pts)) { errors.push({ check: "dom-trapezoid-overflow", message: `文字"${t.text}"超出梯形模块 ${t.target} 安全区` }); break; }
      }
    } else {
      const cx = b.x + b.w / 2, cy = b.y + b.h / 2, hw = b.w / 2, hh = b.h / 2;
      const corners = [[t.x, t.y], [t.x + t.w, t.y], [t.x, t.y + t.h], [t.x + t.w, t.y + t.h]];
      for (const [px, py] of corners) {
        if (Math.abs(px - cx) / hw + Math.abs(py - cy) / hh > 0.94) { errors.push({ check: "dom-diamond-overflow", message: `文字"${t.text}"超出菱形 ${t.target} 安全区` }); break; }
      }
    }
  }
  // 1.6 数学公式矢量组（LaTeX MathJax paths）实测框检查
  if (data.mathBoxes && data.mathBoxes.length) {
    const rectConnPts = new Map(data.pls.filter((p) => p.conn).map((p) => [p.conn, p.pts]));
    for (const m of data.mathBoxes) {
      if (m.forId) {
        const b = boxMap.get(m.forId);
        if (b && (m.x < b.x + 2 || m.x + m.w > b.x + b.w - 4 || m.y < b.y + 1 || m.y + m.h > b.y + b.h - 2)) {
          errors.push({ check: "dom-math-overflow", message: `公式${m.label ? `"${m.label}"` : ""}超出所属模块 ${m.forId}` });
        }
      }
      if (m.edgeId) {
        for (const b of data.boxes) {
          if (b.tag !== "rect") continue;
          const ox = Math.min(m.x + m.w, b.x + b.w) - Math.max(m.x, b.x);
          const oy = Math.min(m.y + m.h, b.y + b.h) - Math.max(m.y, b.y);
          if (ox > -2 && oy > -2) { errors.push({ check: "edge-label-touches-node", message: `公式边标签贴近/侵入节点 ${b.id}` }); break; }
        }
        const lp = rectConnPts.get(m.edgeId);
        if (lp && distRectToPolyline({ x: m.x, y: m.y, w: m.w, h: m.h }, lp) > 52) {
          errors.push({ check: "dom-orphan-edge-label", message: `公式边标签距所属连线过远（>52px）` });
        }
      }
      for (const t of data.texts) {
        const ox = Math.min(m.x + m.w, t.x + t.w) - Math.max(m.x, t.x);
        const oy = Math.min(m.y + m.h, t.y + t.h) - Math.max(m.y, t.y);
        if (ox > 2 && oy > 2) errors.push({ check: "dom-math-overlap", message: `公式与文字"${t.text}"碰撞重叠` });
      }
    }
  }
  // 1.5 边标签不得骑跨/紧贴分区容器四边（至少留 8px 净距，消除 whiteboard-cli 判容器 text-overflow）
  for (const t of data.texts) {
    if (!t.edgeLabel || !data.zones) continue;
    for (const z of data.zones) {
      const xOverlap = t.x < z.x + z.w - 2 && (t.x + t.w) > z.x + 2;
      const yOverlap = t.y < z.y + z.h - 2 && (t.y + t.h) > z.y + 2;
      if (xOverlap) {
        // 顶线 z.y 与底线 z.y+z.h：文字要么整体在上方 ≥8px（t.y+t.h <= line-8），要么整体在下方 ≥8px（t.y >= line+8）
        for (const line of [z.y, z.y + z.h]) {
          const above = (t.y + t.h) <= (line - 7.5), below = t.y >= (line + 7.5);
          if (!above && !below) errors.push({ check: "dom-text-zone-border", message: `边标签"${t.text}"骑跨/贴近容器 ${z.id} 边线` });
        }
      }
      if (yOverlap) {
        for (const line of [z.x, z.x + z.w]) {
          const left = (t.x + t.w) <= (line - 7.5), right = t.x >= (line + 7.5);
          if (!left && !right) errors.push({ check: "dom-text-zone-border", message: `边标签"${t.text}"骑跨/贴近容器 ${z.id} 侧边线` });
        }
      }
    }
  }
  // 2. 字与字碰撞
  for (let i = 0; i < data.texts.length; i += 1) {
    for (let j = i + 1; j < data.texts.length; j += 1) {
      const a = data.texts[i], b = data.texts[j];
      const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
      if (ox > 2 && oy > 2) errors.push({ check: "dom-text-overlap", message: `文字碰撞："${a.text}" × "${b.text}"` });
    }
  }
  // 3. 像素级遮挡命中（浏览器 elementsFromPoint 采样，自动处理不透明块遮挡、描边宽度与层级）
  if (data.lineOverTextHits && data.lineOverTextHits.length) {
    for (const msg of data.lineOverTextHits) errors.push({ check: "dom-line-over-text", message: msg });
  } else if (!data.usedPixelSampling) {
    for (const t of data.texts) {
      const r = { x: t.x + 2, y: t.y + 2, w: Math.max(1, t.w - 4), h: Math.max(1, t.h - 4) };
      for (const pl of data.pls) {
        let hit = false;
        for (let i = 0; i < pl.pts.length - 1; i += 1) if (segHitsRect(pl.pts[i], pl.pts[i + 1], r, 1)) { hit = true; break; }
        if (hit) { errors.push({ check: "dom-line-over-text", message: `连线/生命线穿过文字"${t.text}"` }); break; }
      }
    }
  }
  // 4. 边标签不贴节点外框、且不离所属线太远（用实测文字框精算）
  const connPts = new Map(data.pls.filter((p) => p.conn).map((p) => [p.conn, p.pts]));
  const allConnList = data.pls.filter((p) => p.conn);
  for (const t of data.texts) {
    if (!t.edgeLabel) continue;
    const tr = { x: t.x, y: t.y, w: t.w, h: t.h };
    for (const b of data.boxes) {
      if (b.tag !== "rect") continue;
      const pad = 3;
      const ox = Math.min(tr.x + tr.w, b.x + b.w + pad) - Math.max(tr.x, b.x - pad);
      const oy = Math.min(tr.y + tr.h, b.y + b.h + pad) - Math.max(tr.y, b.y - pad);
      if (ox > 0 && oy > 0) errors.push({ check: "dom-edge-label-touches-node", message: `边标签"${t.text}"贴近/侵入节点 ${b.id} 外框` });
    }
    const lp = connPts.get(t.edgeLabel);
    if (lp) {
      const d = distRectToPolyline(tr, lp);
      if (d > 52) errors.push({ check: "dom-orphan-edge-label", message: `边标签"${t.text}"距所属连线 ${Math.round(d)}px（实测框孤儿化）` });
    }
  }
  return { errors, warnings };
}

export async function runDomChecks(svgPath) {
  let pw;
  try { pw = loadPlaywright(); } catch (e) { return { mode: "skipped", reason: `playwright-core 不可用：${e.message}` }; }
  const exe = findChromiumExecutable();
  let browser = null;
  try {
    browser = await pw.chromium.launch(exe ? { executablePath: exe, headless: true } : { headless: true });
  } catch (e) {
    return { mode: "skipped", reason: `Chromium 启动失败：${String(e.message || e).slice(0, 200)}` };
  }
  try {
    const page = await browser.newPage({ viewport: { width: 2000, height: 2400 } });
    await page.goto(pathToFileURL(svgPath).href);
    await page.waitForSelector("svg");
    const data = await page.evaluate(() => {
      const root = document.querySelector("svg");
      const vb = root.viewBox.baseVal;
      const texts = [...root.querySelectorAll("text")].map((t) => {
        const b = t.getBBox();
        return { text: t.textContent, x: b.x, y: b.y, w: b.width, h: b.height, target: t.getAttribute("data-for") || "", edgeLabel: t.getAttribute("data-edge-label") || "" };
      });
      const boxes = [...root.querySelectorAll("[data-box]")].map((el) => {
        const b = el.getBBox();
        const rawPts = (el.getAttribute("data-pts") || "").trim();
        const pts = rawPts ? rawPts.split(/\s+/).map((s) => s.split(",").map(Number)).filter((p) => p.length === 2) : null;
        return { id: el.getAttribute("data-box"), tag: el.tagName, shape: el.getAttribute("data-shape") || "", pts, x: b.x, y: b.y, w: b.width, h: b.height };
      });
      const rootScreenInv = root.getScreenCTM().inverse();
      const mathBoxes = [...root.querySelectorAll("[data-math]")].map((el) => {
        // getBBox() 不含元素自身 transform，必须用 ScreenCTM 相对矩阵把四角变换回根 SVG 用户坐标
        const b = el.getBBox();
        const m = rootScreenInv.multiply(el.getScreenCTM());
        const corners = [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]].map(([px, py]) => {
          const p = new DOMPoint(px, py).matrixTransform(m);
          return [p.x, p.y];
        });
        const xs = corners.map((p) => p[0]), ys = corners.map((p) => p[1]);
        const x = Math.min(...xs), y = Math.min(...ys);
        return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y, forId: el.getAttribute("data-math-for") || "", edgeId: el.getAttribute("data-math-edge") || "" };
      });
      const allPlEls = [...root.querySelectorAll("polyline")].filter((el) => {
        const pts = (el.getAttribute("points") || "").trim().split(/\s+/).map((s) => s.split(",").map(Number));
        return pts.length >= 2 && pts.every((p) => p.length === 2 && p.every(Number.isFinite));
      });
      const pls = allPlEls.map((p) => ({
        conn: p.getAttribute("data-connector") || "", stroke: p.getAttribute("stroke") || "",
        pts: (p.getAttribute("points") || "").trim().split(/\s+/).map((s) => s.split(",").map(Number)),
      }));
      // 像素级遮挡采样：只看 elementsFromPoint 的栈顶元素（该像素视觉最上层的可见对象）
      const lineOverTextHits = [];
      const svgRect = root.getBoundingClientRect();
      const scaleX = svgRect.width / vb.width, scaleY = svgRect.height / vb.height;
      const ctm = root.getScreenCTM();
      const toClient = (sx, sy) => { const p = new DOMPoint(sx, sy).matrixTransform(ctm); return [p.x, p.y]; };
      const tEls = [...root.querySelectorAll("text")];
      for (const t of tEls) {
        const label = t.textContent || "";
        if (!label.trim()) continue;
        const b = t.getBBox();
        const stepX = Math.max(4, b.width / 28), stepY = Math.max(4, b.height / 4);
        let topKind = null;
        for (let gx = b.x + stepX / 2; gx < b.x + b.width && !topKind; gx += stepX) {
          for (let gy = b.y + stepY / 2; gy < b.y + b.height; gy += stepY) {
            const [cx, cy] = toClient(gx, gy);
            const stack = document.elementsFromPoint(cx, cy);
            const top = stack[0];
            if (!top) continue;
            if (top === t || (top.tagName && top.tagName.toLowerCase() === "tspan" && top.parentElement === t)) continue; // 文字自身最上，正常
            const tag = top.tagName ? top.tagName.toLowerCase() : "";
            if (tag === "polyline" || tag === "line") {
              // data-zone-bg 是嵌套区块的底色填充层（不是连线/边框），在文字下层时放行；真正的边框与连线仍照常拦截
              if (top.getAttribute && top.getAttribute("data-zone-bg")) continue;
              topKind = "line"; break;
            } // 连线笔画直接压在文字上方
            if (tag === "text") { if (t.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING) { topKind = "text"; break; } continue; }
            if (tag === "path") {
              // 只有箭头/连接线 path 才算线，图标在 <g transform="..."> 内
              const inIcon = top.parentElement && top.parentElement.tagName && top.parentElement.tagName.toLowerCase() === "g";
              if (!inIcon) { topKind = "line"; break; }
              // 图标覆盖文字：若图标在文字之后绘制则属遮挡
              if (t.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING) { topKind = "icon"; break; }
              continue;
            }
            if (tag === "rect" || tag === "polygon" || tag === "circle") {
              // 该元素在 DOM 顺序中晚于文字绘制（在文字上层）且不透明 → 遮挡文字
              const afterText = Boolean(t.compareDocumentPosition(top) & Node.DOCUMENT_POSITION_FOLLOWING);
              const fill = (top.getAttribute && top.getAttribute("fill")) || "";
              const isOpaque = fill && fill !== "none" && fill !== "transparent";
              if (afterText && isOpaque) { topKind = "cover"; break; }
              continue; // 背景/卡片底/loop 蓝块在文字下层：正常
            }
          }
        }
        if (topKind === "line") lineOverTextHits.push(`像素遮挡：连线笔画直接穿过文字"${label}"`);
        else if (topKind === "text") lineOverTextHits.push(`像素重叠：文字"${label}"被另一文字压住`);
        else if (topKind === "cover" || topKind === "icon") lineOverTextHits.push(`遮挡：文字"${label}"被后绘制的块/图标覆盖`);
      }
      // 计算每条 polyline 每一线段是否被上层不透明块遮挡（如生命线在 loop 蓝块/卡片底下方）
      const segOccluded = allPlEls.map((plEl) => {
        const pStr = (plEl.getAttribute("points") || "").trim().split(/\s+/).map((s) => s.split(",").map(Number)).filter((p) => p.length === 2);
        const flags = [];
        for (let i = 0; i < pStr.length - 1; i += 1) {
          let hiddenVotes = 0, samples = 0;
          for (const f of [0.2, 0.5, 0.8]) {
            const sx = pStr[i][0] + (pStr[i + 1][0] - pStr[i][0]) * f, sy = pStr[i][1] + (pStr[i + 1][1] - pStr[i][1]) * f;
            const [cx, cy] = toClient(sx, sy);
            const stack = document.elementsFromPoint(cx, cy);
            let covered = false;
            for (const el of stack) {
              if (el === plEl) break; // 到达线本身（线未被挡住），停止
              const tg = el.tagName ? el.tagName.toLowerCase() : "";
              if (tg === "rect" || tg === "polygon" || tg === "circle") {
                // 判断是否在该 polyline 之后绘制（上层）
                if (plEl.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) {
                  const fl = el.getAttribute("fill") || "";
                  if (fl && fl !== "none" && fl !== "transparent") { covered = true; break; }
                }
              } else if (tg === "text") {
                if (plEl.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING) { covered = true; break; }
              }
            }
            samples += 1;
            if (covered) hiddenVotes += 1;
          }
          flags.push(hiddenVotes >= 2); // 多数采样点被上层块遮住才算整段被遮（保守防漏判跨区遮挡）
        }
        return flags;
      });
      const zones = [...root.querySelectorAll("[data-zone]")].map((z) => { const b = z.getBBox(); return { id: z.getAttribute("data-zone"), x: b.x, y: b.y, w: b.width, h: b.height }; });
      const arrowOccluded = [];
      for (const ap of root.querySelectorAll("polygon[data-arrow-for]")) {
        const b = ap.getBBox();
        const ax = b.x + b.width / 2, ay = b.y + b.height / 2;
        const [cx, cy] = toClient(ax, ay);
        const stack = document.elementsFromPoint(cx, cy);
        for (const el of stack) {
          if (el === ap) break; // 箭头在最上层可见 → 正常
          const tg = el.tagName ? el.tagName.toLowerCase() : "";
          if (tg === "rect" || tg === "polygon" || tg === "circle") {
            const fl = el.getAttribute("fill") || "";
            if (fl && fl !== "none" && fl !== "transparent") { arrowOccluded.push(`箭头遮挡：箭头 ${ap.getAttribute("data-arrow-for")} 被上层不透明块遮住（不可见）`); break; }
          } else if (tg === "text") { arrowOccluded.push(`箭头遮挡：箭头 ${ap.getAttribute("data-arrow-for")} 被文字覆盖`); break; }
        }
      }
      return { vb: { x: vb.x, y: vb.y, w: vb.width, h: vb.height }, texts, boxes, mathBoxes, zones, pls, lineOverTextHits, arrowOccluded, segOccluded, usedPixelSampling: true };
    });
    // Node 侧精确双保险：未被遮挡线段（occluded=false）与文字实测 bbox 的 Liang-Barsky 相交检测（不漏细线/笔画间隙）
    if (data.usedPixelSampling) {
      // 先算所有几何相交的“交点区间中点”，再回浏览器只核实这些精确交点是否被上层不透明块遮挡
      const candPairs = [];
      for (let ti = 0; ti < data.texts.length; ti += 1) {
        const t = data.texts[ti];
        const r = { x: t.x + 1, y: t.y + 1, w: Math.max(1, t.w - 2), h: Math.max(1, t.h - 2) };
        for (let pi = 0; pi < data.pls.length; pi += 1) {
          const pl = data.pls[pi];
          for (let si = 0; si < pl.pts.length - 1; si += 1) {
            const seg = intersectSegRect(pl.pts[si], pl.pts[si + 1], r);
            if (seg) candPairs.push({ ti, pi, x: seg[0], y: seg[1], text: t.text });
          }
        }
      }
      const visibleHits = await browserVisCheck(browser, svgPath, candPairs, data);
      for (const h of visibleHits) data.lineOverTextHits.push(h);

      data.lineOverTextHits = [...new Set(data.lineOverTextHits)];
    }
    const res = evaluateDomData(data);
    for (const h of (data.arrowOccluded || [])) res.errors.push({ check: "dom-arrow-occluded", message: h });
    return { mode: "chromium-getBBox", errors: res.errors, warnings: res.warnings, measuredTexts: data.texts.length };
  } finally {
    await browser.close();
  }
}

export async function verifySvg(svgPath, { strict = false, noDom = false, layout = null } = {}) {
  const svg = fs.readFileSync(svgPath, "utf8");
  const st = runStaticChecks(svg, { kind: layout ? layout.kind : null, layoutContainers: layout ? layout.containers : [] });
  const dom = noDom ? { mode: "disabled", errors: [], warnings: [] } : await runDomChecks(svgPath);
  if (layout) {
    for (const e of (layout.edges || [])) {
      if (e.label && !e.labelBox) st.errors.push({ check: "unplaced-label", message: `边标签"${e.label}"(${e.id})在当前布局找不到不违规的空位` });
    }
  }
  const errors = [...st.errors, ...dom.errors];
  const warnings = [...st.warnings, ...dom.warnings];
  const ok = errors.length === 0 && (!strict || warnings.length === 0);
  return { ok, summary: { errors: errors.length, warnings: warnings.length }, errors, warnings, domMode: dom.mode, domSkippedReason: dom.reason || null, measuredTexts: dom.measuredTexts || 0, metrics: st.metrics };
}

if (process.argv[1] && process.argv[1].endsWith("verify-geometry.mjs")) {
  const args = process.argv.slice(2);
  const input = positionalArgs(args)[0];
  if (!input || args.includes("--help")) {
    console.log("Usage: node verify-geometry.mjs <diagram.svg> [--layout layout.json] [--json report.json] [--no-dom] [--strict]");
    process.exit(input ? 0 : 2);
  }
  const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
  const layoutPath = opt("--layout", null);
  const layout = layoutPath ? JSON.parse(fs.readFileSync(path.resolve(layoutPath), "utf8")) : null;
  verifySvg(path.resolve(input), { strict: args.includes("--strict"), noDom: args.includes("--no-dom"), layout }).then((rep) => {
    const full = { file: path.resolve(input), ...rep };
    const jsonOut = opt("--json", null);
    if (jsonOut) { fs.mkdirSync(path.dirname(path.resolve(jsonOut)), { recursive: true }); fs.writeFileSync(path.resolve(jsonOut), JSON.stringify(full, null, 2)); }
    console.log(JSON.stringify(full, null, 2));
    process.exit(rep.ok ? 0 : 1);
  }).catch((e) => { console.error(e); process.exit(1); });
}
