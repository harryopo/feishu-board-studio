#!/usr/bin/env node
// render-ir.mjs — 布局坐标 layout.json → 飞书画板兼容的纯架构风 SVG
// 设计硬约束（均已对照 validate-diagram.mjs 源码与实测模板验证）：
//  1. 无 filter / pattern / clipPath / mask / radialGradient / font-family；文字 ≥14px（注释 14px，标题 ≥16px）
//  2. 节点为 <rect data-node data-box>（或菱形 polygon）；容器/色条/徽章/帧不带 data 属性，绝不误判重叠
//  3. 流向 polyline 必带 data-connector 且末端配 <polygon> 手绘三角箭头（polyline 截断到三角底边）
//  4. 带 data-for 的文字左对齐放置，满足校验器左对齐公式与垂直 padding 区间
//  5. 绘制顺序：背景 → 分区容器/时序底层（生命线/激活条/loop 帧）→ 连线 → 节点卡片 → 图标与文字
import fs from "node:fs";
import path from "node:path";
import { estWidth, escapeXml, arrowHead, segHitsRect } from "./lib/geometry.mjs";
import { resolveIcon, iconTag } from "./lib/icons.mjs";
import { FORBIDDEN_TEXT } from "./lib/ir.mjs";
import { renderThemedIR } from "./lib/styles/render-themed.mjs";
import { firstJsonPositional } from "./lib/cli-util.mjs";
import { layerArrowSvg } from "./lib/layer-arrows.mjs";

function fmtPts(pts) {
  return pts.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(" ");
}

function findPrevPoint(pts) {
  if (pts.length < 2) return [pts[0][0] - 20, pts[0][1]];
  // 取最后一个不等于终点的点作为方向参考（保证方向向量非零）
  const end = pts[pts.length - 1];
  for (let i = pts.length - 2; i >= 0; i -= 1) {
    if (Math.abs(pts[i][0] - end[0]) > 0.5 || Math.abs(pts[i][1] - end[1]) > 0.5) return pts[i];
  }
  return [end[0] - 20, end[1]];
}

export function renderIR(layout) {
  if (layout.style && layout.style !== "pure-arch") {
    for (const t of [layout.title, layout.subtitle]) {
      for (const w of FORBIDDEN_TEXT) if (t && t.includes(w)) throw new Error(`标题/副标题含禁词：“${w}”`);
    }
    return renderThemedIR(layout);
  }
  const W = layout.width, H = layout.height;
  const P = layout.palette;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">`);
  out.push(`  <rect width="${W}" height="${H}" fill="#FFFFFF"/>`);
  if (layout.title) out.push(`  <text x="${Math.round(W / 2)}" y="60" text-anchor="middle" font-size="36" font-weight="700" fill="${P.text}">${escapeXml(layout.title)}</text>`);
  if (layout.subtitle) out.push(`  <text x="${Math.round(W / 2)}" y="96" text-anchor="middle" font-size="16" fill="#475569">${escapeXml(layout.subtitle)}</text>`);

  // 禁词前置检查（纯架构风零冗余文字）
  for (const t of [layout.title, layout.subtitle]) {
    for (const w of FORBIDDEN_TEXT) if (t && t.includes(w)) throw new Error(`标题/副标题含纯架构风禁词：“${w}”`);
  }

  const nodeColor = (n) => n.focus ? P.mainStroke : P.cardStroke;

  // 1) 分区容器（无 data 属性）
  for (const c of layout.containers) {
    const z = P.zones[c.colorIndex % P.zones.length];
    c._bar = z.bar; // 供卡片左色条复用
    out.push(`  <rect data-zone="${c.id}" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="12" fill="${z.fill}" stroke="${z.stroke}" stroke-width="1.5"/>`);
  }

  // 2) 时序图底层元素：生命线、激活条、loop 帧（均用 polyline/polygon，规避 rect 归属坑）
  if (layout.sequence) {
    const S = layout.sequence;
    for (const ll of S.lifelines) {
      out.push(`  <polyline points="${ll.x},${headerBottom(layout)} ${ll.x},${S.lifeBottom}" fill="none" stroke="#C9CFD8" stroke-width="1.5" stroke-dasharray="6 6"/>`);
    }
    for (const a of S.activations) {
      const h = Math.max(12, a.y2 - a.y1);
      out.push(`  <rect x="${a.cx - 4}" y="${a.y1}" width="8" height="${h}" fill="#E3EDFB" stroke="#4E78D6" stroke-width="1.5"/>`);
    }
    for (const l of S.loops) {
      const pts = `${l.x1},${l.y1} ${l.x2},${l.y1} ${l.x2},${l.y2} ${l.x1},${l.y2} ${l.x1},${l.y1}`;
      out.push(`  <polyline points="${pts}" fill="none" stroke="#3B7BE0" stroke-width="1.5"/>`);
      out.push(`  <polygon data-loop-tab="${l.label}" points="${l.x1},${l.y1 + 32} ${l.x1 + l.tabW},${l.y1 + 32} ${l.x1 + l.tabW},${l.y1} ${l.x1},${l.y1}" fill="#3B7BE0"/>`);
      out.push(`  <text x="${l.x1 + 14}" y="${l.y1 + 21}" font-size="14" font-weight="700" fill="#FFFFFF">${escapeXml(l.label)}</text>`);
    }
  }

  // 2.5) 层级间大/粗/宽流向箭头（混合连线模式）
  for (const a of (layout.layerArrows || [])) {
    out.push("  " + layerArrowSvg(a, { fill: "#EEF4FE", stroke: P.mainStroke, sw: 1.2 }));
  }

  // 2.9) 公共母线（Bus Bar：无箭头、不带 data-connector，线段互不重叠）
  if (layout.busBars && layout.busBars.length) {
    for (const b of layout.busBars) {
      out.push(`  <polyline data-bus-bar="1" points="${fmtPts(b.points)}" fill="none" stroke="${P.mainStroke}" stroke-width="2.2" stroke-linecap="round"/>`);
    }
  }

  // 3) 连线与箭头
  for (const e of layout.edges) {
    const isMain = layout.kind === "sequence" ? e.style === "main" : e.style === "main";
    const color = isMain ? P.mainStroke : P.auxStroke;
    const sw = isMain ? 2.5 : 1.8;
    const dash = isMain ? "" : ` stroke-dasharray="${layout.kind === "sequence" ? "7 7" : "6 5"}"`;
    let pts = e.points.map((p) => [p[0], p[1]]);
    if (pts.length < 2) continue;
    const prev = findPrevPoint(pts);
    if (e.isBranch) {
      const body = cleanPoly(pts);
      out.push(`  <polyline data-bus-branch="${escapeXml(e.id)}" data-from="${escapeXml(e.from)}" points="${fmtPts(body)}" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round"/>`);
      continue;
    }
    const ah = arrowHead(pts[pts.length - 1], prev, 14, 6.5);
    if (!ah) continue;
    // 线段主体截断到三角底边，最后一截改为从倒数第二参考点连到 lineEnd，确保线体直达底边中心
    const lineEnd = [Math.round(ah.lineEnd[0]), Math.round(ah.lineEnd[1])];
    let bodyPts = pts.slice(0, -1).concat([lineEnd]);
    // 清理共线/重复端点，保证严格正交
    bodyPts = cleanPoly(bodyPts);
    out.push(`  <polyline data-connector="${escapeXml(e.id)}" data-from="${e.isTrunk ? "bus" : escapeXml(e.from)}" data-to="${escapeXml(e.to)}"${e.fromBus ? ' data-from-bus="1"' : ""} points="${fmtPts(bodyPts)}" fill="none" stroke="${color}" stroke-width="${sw}"${dash}/>`);
    out.push(`  <polygon data-arrow-for="${escapeXml(e.id)}" points="${ah.pointsStr}" fill="${color}"/>`);
  }

  // 4) 节点卡片（rect 带 data-box，菱形 polygon）
  const iconColor = P.mainStroke;
  for (const n of layout.nodes) {
    const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
    if (layout.kind === "sequence" || n.kind === "card" || n.kind === "process") {
      out.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" fill="#FFFFFF" stroke="${nodeColor(n)}" stroke-width="${n.focus ? 2.8 : 2}"/>`);
      if (layout.kind !== "sequence") {
        const barColor = n._bar || n.barColor || (n.container ? (P.zones[containerColorIndex(layout, n.container)] || P.zones[0]).bar : P.zones[n.focus ? 0 : 0].bar);
        out.push(`  <rect x="${n.x + 1}" y="${n.y + 16}" width="4" height="${Math.max(16, n.h - 32)}" rx="2" fill="${barColor}"/>`);
      }
    } else if (isPill) {
      out.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${Math.round(n.h / 2)}" fill="${P.pillFill}" stroke="${P.mainStroke}" stroke-width="2.2"/>`);
    } else if (n.kind === "decision") {
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2, hw = n.w / 2, hh = n.h / 2;
      const pts = `${cx},${n.y} ${n.x + n.w},${cy} ${cx},${n.y + n.h} ${n.x},${cy}`;
      out.push(`  <polygon data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" points="${pts}" fill="${P.decisionFill}" stroke="${P.decisionStroke}" stroke-width="2.5" stroke-linejoin="round"/>`);
    }
  }

  // 4.5) 容器标题胶囊（带不透明衬底画在连线之上，但必须避开连线与箭头尖端，绝不挡箭头）
  for (const c of layout.containers) {
    const z = P.zones[c.colorIndex % P.zones.length];
    const labelW = estWidth(c.label, 15);
    const capW = Math.round(26 + 6 + labelW + 50), capH = 36;
    const deepBar = ["#2563EB", "#15803D", "#B45309"][c.colorIndex % 3];
    const ly = c.y + 10;
    const hitsEdge = (bx, by) => {
      const box = { x: bx, y: by, w: capW, h: capH };
      for (const e of layout.edges) {
        for (let i = 0; i < e.points.length - 1; i += 1) {
          if (segHitsRect(e.points[i], e.points[i + 1], box, 0)) return true;
        }
      }
      return false;
    };
    const hitsNode = (bx, by) => layout.nodes.some((n) => bx < n.x + n.w + 4 && bx + capW > n.x - 4 && by < n.y + n.h + 2 && by + capH > n.y - 2);
    let chosenX = null;
    for (let x = c.x + 12; x <= c.x + c.w - capW - 12; x += 10) {
      if (!hitsEdge(x, ly) && !hitsNode(x, ly)) { chosenX = x; break; }
    }
    if (chosenX === null) {
      // 顶行均被线穿过时，试下移一档到容器底部内侧空白（避开连线与节点）
      const lyBot = c.y + c.h - capH - 10;
      let bx2 = c.x + 12;
      for (let x = c.x + 12; x <= c.x + c.w - capW - 12; x += 10) {
        if (!hitsEdge(x, lyBot) && !hitsNode(x, lyBot)) { bx2 = x; break; }
      }
      out.push(`  <rect data-title-capsule="1" x="${bx2}" y="${lyBot}" width="${capW}" height="${capH}" rx="18" fill="#FFFFFF" stroke="${z.stroke}" stroke-width="1.5"/>`);
      out.push(`  <circle cx="${bx2 + 18}" cy="${lyBot + 18}" r="11" fill="${deepBar}"/>`);
      out.push(`  <text x="${bx2 + 18}" y="${lyBot + 23}" text-anchor="middle" font-size="14" font-weight="700" fill="#FFFFFF">${layout.containers.indexOf(c) + 1}</text>`);
      out.push(`  <text x="${bx2 + 35}" y="${lyBot + 23}" font-size="15" font-weight="700" fill="${deepBar}">${escapeXml(c.label)}</text>`);
      continue;
    }
    out.push(`  <rect data-title-capsule="1" x="${chosenX}" y="${ly}" width="${capW}" height="${capH}" rx="18" fill="#FFFFFF" stroke="${z.stroke}" stroke-width="1.5"/>`);
    out.push(`  <circle cx="${chosenX + 18}" cy="${ly + 18}" r="11" fill="${deepBar}"/>`);
    out.push(`  <text x="${chosenX + 18}" y="${ly + 23}" text-anchor="middle" font-size="14" font-weight="700" fill="#FFFFFF">${layout.containers.indexOf(c) + 1}</text>`);
    out.push(`  <text x="${chosenX + 35}" y="${ly + 23}" font-size="15" font-weight="700" fill="${deepBar}">${escapeXml(c.label)}</text>`);
  }

  // 5) 图标与文字（左对齐 data-for，精确满足校验器公式）
  const iconCache = new Map();
  const getIcon = (key) => {
    if (!iconCache.has(key)) iconCache.set(key, resolveIcon(key, { color: iconColor }));
    return iconCache.get(key);
  };

  for (const n of layout.nodes) {
    if (layout.kind === "sequence") {
      const icon = getIcon(n.icon || "box");
      out.push("  " + iconTag(icon, n.x + 18, n.y + Math.round((n.h - 30) / 2), 30, `data-icon-for="${n.id}"`));
      const tx = n.x + 58;
      const ty = n.y + 40;
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${ty}" font-size="17" font-weight="700" fill="${P.text}">${escapeXml(n.label)}</text>`);
      continue;
    }
    if (n.kind === "decision") {
      const iconKey = n.icon || "help";
      const dIcon = iconCache.get(`__d_${iconKey}`) || resolveIcon(iconKey, { color: P.decisionStroke });
      iconCache.set(`__d_${iconKey}`, dIcon);
      const cx = n.x + n.w / 2, cy = n.y + n.h / 2;
      out.push("  " + iconTag(dIcon, cx - 11, cy - 40, 22, `data-icon-for="${n.id}"`));
      const tw = estWidth(n.label, 16);
      const tx = Math.round(cx - tw / 2);
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${Math.round(cy + 14)}" font-size="16" font-weight="700" fill="${P.text}">${escapeXml(n.label)}</text>`);
      continue;
    }
    if (n.kind === "start" || n.kind === "end" || n.kind === "pill") {
      const icon = getIcon(n.icon || "user");
      const tw = estWidth(n.label, 17);
      const contentW = 28 + 14 + tw;
      const x0 = Math.round(n.x + (n.w - contentW) / 2);
      out.push("  " + iconTag(icon, x0, n.y + Math.round((n.h - 28) / 2), 28, `data-icon-for="${n.id}"`));
      const tx = x0 + 42;
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 40}" font-size="17" font-weight="700" fill="${P.text}">${escapeXml(n.label)}</text>`);
      continue;
    }
    // 普通卡片：图标 36px 左侧，名称与小注右侧
    const icon = getIcon(n.icon || "box");
    out.push("  " + iconTag(icon, n.x + 20, n.y + Math.round((n.h - 36) / 2), 36, `data-icon-for="${n.id}"`));
    const tx = n.x + 68;
    if (n.note) {
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 36}" font-size="17" font-weight="700" fill="${P.text}">${escapeXml(n.label)}</text>`);
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 64}" font-size="14" fill="${P.note}">${escapeXml(n.note)}</text>`);
    } else {
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 44}" font-size="17" font-weight="700" fill="${P.text}">${escapeXml(n.label)}</text>`);
    }
  }

  // 6) 连线标签（自由文字，不带 data-for；由 verify-geometry 实测不压线不碰节点）
  for (const e of layout.edges) {
    if (!e.label) continue;
    if (!e.labelBox) throw new Error(`边标签"${e.label}"(${e.id}) 无合法空位（未放置）`);
    const b = e.labelBox;
    const tw = estWidth(e.label, 14);
    const x = Math.round(b.x + (b.w - tw) / 2);
    const y = Math.round(b.y + 18); // 包络高 26，文字基线 y+19 → 实测框约 [y+4, y+23] 落于包络内
    const color = e.style === "main" ? "#1D4ED8" : "#475569";
    out.push(`  <text data-edge-label="${escapeXml(e.id)}" x="${x}" y="${y}" font-size="14" font-weight="600" fill="${color}">${escapeXml(e.label)}</text>`);
  }

  out.push(`</svg>`);
  return out.join("\n") + "\n";
}

function containerColorIndex(layout, cid) {
  const c = layout.containers.find((x) => x.id === cid);
  return c ? c.colorIndex : 0;
}

function headerBottom(layout) {
  // 时序图头卡底 = 头卡节点最小 y + h
  if (!layout.nodes.length) return 216;
  return Math.min(...layout.nodes.map((n) => n.y + n.h));
}

// 折线截断到箭头底边后清理重复点与共线中间点
function cleanPoly(pts) {
  const out = [];
  for (const p of pts) {
    const q = [Math.round(p[0]), Math.round(p[1])];
    if (!out.length || out[out.length - 1][0] !== q[0] || out[out.length - 1][1] !== q[1]) out.push(q);
  }
  for (let i = out.length - 2; i >= 1; i -= 1) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    if ((a[0] === b[0] && b[0] === c[0]) || (a[1] === b[1] && b[1] === c[1])) out.splice(i, 1);
  }
  return out;
}

// CLI
if (process.argv[1] && process.argv[1].endsWith("render-ir.mjs")) {
  const args = process.argv.slice(2);
  const input = firstJsonPositional(args);
  const oi = args.indexOf("--out");
  const outPath = oi >= 0 ? args[oi + 1] : path.join(path.dirname(path.resolve(input || ".")), "diagram.svg");
  if (!input) { console.log("Usage: node render-ir.mjs <layout.json> [--out diagram.svg]"); process.exit(2); }
  const layout = JSON.parse(fs.readFileSync(path.resolve(input), "utf8"));
  const svg = renderIR(layout);
  fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
  fs.writeFileSync(path.resolve(outPath), svg);
  console.log(JSON.stringify({ ok: true, out: outPath, bytes: svg.length }));
}
