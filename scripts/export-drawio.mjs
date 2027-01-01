#!/usr/bin/env node
// export-drawio.mjs — v2.15 原生可编辑 .drawio（mxfile / mxGraphModel）导出
// 契约：输入 layout.json（nodes / containers / edges / busBars / legend / title），输出 diagrams.net 原生 mxCell：
//   容器 = container=1 虚线圆角矩形容器；卡片 = rounded 顶点；标题 / 小注 / 角标分别成独立文本 cell；
//   连线 = edge=1 绑定 source/target，折点写 <Array as="points">；母线用无端点折线 edge 表达。
// CLI:
//   node scripts/export-drawio.mjs <layout.json> --out <diagram.drawio> [--no-containers] [--pretty]
// stdout: 单行 JSON 摘要 { ok, outPath, shapeCount, edgeCount, waypointCount, warnings, ... }
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getPaperCardStyle, getPaperEdgeVis } from "./lib/styles/render-paper.mjs";
import { texToPlain } from "./lib/math-tex.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function escapeXml(v) {
  return String(v ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/\n/g, "&#10;");
}

function hexOrDefault(h, fallback) {
  const s = String(h || "").trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : fallback;
}

// 角标语义色：低危绿 / 中危琥珀 / 高危朱红；未命中回退注记色
const BADGE_COLORS = {
  "低危": "#2E7D5B",
  "中危": "#8A6420",
  "高危": "#B25242",
};

function zoneFor(containerId, containers, zones) {
  const c = containers.find((z) => z.id === containerId);
  const ci = c ? Number(c.colorIndex) || 0 : 0;
  const z = zones[ci] || zones[0] || null;
  return z || { fill: "#FFFFFF", stroke: "#9AA7BD", bar: "#3B7BE0" };
}

function pointsArray(points) {
  const pts = Array.isArray(points) ? points : [];
  if (!pts.length) return "";
  const inner = pts
    .map(([x, y]) => `      <mxPoint x="${Math.round(x)}" y="${Math.round(y)}"/>`)
    .join("\n");
  return `    <Array as="points">\n${inner}\n    </Array>`;
}

// 由 layout IR 构建 drawio 模型；返回 { xml, stats }，供 CLI 与测试共用
export function buildDrawioModel(layout, opts = {}) {
  const warnings = [];
  const showContainers = opts.containers !== false;
  const nodes = Array.isArray(layout.nodes) ? layout.nodes : [];
  const containers = Array.isArray(layout.containers) ? layout.containers : [];
  const edges = Array.isArray(layout.edges) ? layout.edges : [];
  const busBars = Array.isArray(layout.busBars) ? layout.busBars : [];
  const freeTexts = Array.isArray(layout.freeTexts) ? layout.freeTexts : [];
  const legend = Array.isArray(layout.legend) ? layout.legend : [];
  const palette = layout.palette || {};
  const zones = Array.isArray(palette.zones) ? palette.zones : [];

  const cells = [];
  const vertexIds = new Set();
  const noteCells = [];
  const badgeCells = [];
  const containerCells = [];
  let waypointCount = 0;

  // 标题（顶层字段 layout.title）
  if (layout.title) {
    cells.push(
      `<mxCell id="__title" value="${escapeXml(layout.title)}" style="text;html=1;align=left;verticalAlign=middle;fontColor=${hexOrDefault(palette.text, "#172033")};fontSize=18;fontStyle=1;fontFamily=Microsoft YaHei;" vertex="1" parent="1">`,
      `  <mxGeometry x="56" y="40" width="700" height="28" as="geometry"/>`,
      `</mxCell>`,
    );
    vertexIds.add("__title");
  }

  // 图例（顶层字段 layout.legend）：小色块 + 标签一行排开
  legend.forEach((item, i) => {
    const lx = 56 + i * 168;
    const swatch = ["#3B7BE0", "#B25242", "#4FA572", "#7C8798"][i % 4];
    cells.push(
      `<mxCell id="__legend-sw-${i}" value="" style="rounded=1;arcSize=14;fillColor=${swatch};strokeColor=${swatch};" vertex="1" parent="1">`,
      `  <mxGeometry x="${lx}" y="96" width="26" height="14" as="geometry"/>`,
      `</mxCell>`,
      `<mxCell id="__legend-label-${i}" value="${escapeXml(item.label || "")}" style="text;html=1;align=left;verticalAlign=middle;fontColor=${hexOrDefault(palette.note, "#6B778C")};fontSize=11;fontFamily=Microsoft YaHei;" vertex="1" parent="1">`,
      `  <mxGeometry x="${lx + 34}" y="92" width="128" height="22" as="geometry"/>`,
      `</mxCell>`,
    );
  });

  // 容器（虚线淡色分区框）
  if (showContainers) {
    for (const c of containers) {
      const zone = zoneFor(c.id, containers, zones);
      const zoneText = hexOrDefault(zone.bar, hexOrDefault(palette.containerText, "#4B5C75"));
      cells.push(
        `<mxCell id="${escapeXml(c.id)}" value="${escapeXml(c.label || "")}" style="container=1;rounded=1;arcSize=8;fillColor=${hexOrDefault(zone.fill, "#FFFFFF")};strokeColor=${hexOrDefault(zone.stroke, "#9AA7BD")};dashed=1;dashPattern=6 4;verticalAlign=top;align=left;spacingLeft=10;spacingTop=6;fontColor=${zoneText};fontSize=12;fontStyle=1;fontFamily=Microsoft YaHei;" vertex="1" parent="1">`,
        `  <mxGeometry x="${Math.round(c.x)}" y="${Math.round(c.y)}" width="${Math.round(c.w)}" height="${Math.round(c.h)}" as="geometry"/>`,
        `</mxCell>`,
      );
      vertexIds.add(c.id);
      containerCells.push(c.id);
    }
  }

  // 卡片节点
  for (const n of nodes) {
    const st = getPaperCardStyle(n, layout);
    const zone = zoneFor(n.container, containers, zones);
    const fill = hexOrDefault(st.fill, hexOrDefault(zone.fill, "#EEF4FD"));
    const stroke = hexOrDefault(st.stroke, hexOrDefault(zone.stroke, "#4E78D6"));
    const labelColor = hexOrDefault(st.labelColor, hexOrDefault(palette.text, "#172033"));
    const noteColor = hexOrDefault(st.noteColor, hexOrDefault(palette.note, "#6B778C"));

    const mathPlain = n.math ? texToPlain(n.math) : "";
    const cardValue = [escapeXml(n.label), mathPlain && escapeXml(mathPlain)].filter(Boolean).join("&#10;");
    const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
    const arc = isPill ? 40 : 14;

    cells.push(
      `<mxCell id="${escapeXml(n.id)}" value="${cardValue}" style="rounded=1;arcSize=${arc};fillColor=${fill};strokeColor=${stroke};strokeWidth=${st.sw || 1.4};verticalAlign=top;spacingTop=12;align=center;fontColor=${labelColor};fontSize=12;fontFamily=Microsoft YaHei;" vertex="1" parent="1">`,
      `  <mxGeometry x="${Math.round(n.x)}" y="${Math.round(n.y)}" width="${Math.round(n.w)}" height="${Math.round(n.h)}" as="geometry"/>`,
      `</mxCell>`,
    );
    vertexIds.add(n.id);

    // 小注（独立文本 cell，卡片下半部）
    if (n.note) {
      const ny = Math.round(n.y + n.h / 2 + 2);
      cells.push(
        `<mxCell id="${escapeXml(n.id)}__note" value="${escapeXml(n.note)}" style="text;html=1;align=center;verticalAlign=middle;fontColor=${noteColor};fontSize=10;fontFamily=Microsoft YaHei;" vertex="1" parent="1">`,
        `  <mxGeometry x="${Math.round(n.x + 10)}" y="${ny}" width="${Math.round(n.w - 20)}" height="18" as="geometry"/>`,
        `</mxCell>`,
      );
      noteCells.push(`${n.id}__note`);
    }

    // 角标（右上角小字，语义色）
    if (n.badge) {
      const badgeColor = BADGE_COLORS[n.badge] || noteColor;
      cells.push(
        `<mxCell id="${escapeXml(n.id)}__badge" value="${escapeXml(n.badge)}" style="text;html=1;align=right;verticalAlign=top;fontColor=${badgeColor};fontSize=10;fontStyle=1;fontFamily=Microsoft YaHei;" vertex="1" parent="1">`,
        `  <mxGeometry x="${Math.round(n.x + n.w - 64)}" y="${Math.round(n.y + 6)}" width="56" height="18" as="geometry"/>`,
        `</mxCell>`,
      );
      badgeCells.push(`${n.id}__badge`);
    }
  }

  // 自由文本（IR freeTexts）
  for (const ft of freeTexts) {
    const fid = ft.id || `__free-${cells.length}`;
    cells.push(
      `<mxCell id="${escapeXml(fid)}" value="${escapeXml(ft.text || ft.label || "")}" style="text;html=1;align=${ft.align || "left"};verticalAlign=middle;fontColor=${hexOrDefault(ft.color, hexOrDefault(palette.note, "#6B778C"))};fontSize=${ft.size || 11};fontFamily=Microsoft YaHei;" vertex="1" parent="1">`,
      `  <mxGeometry x="${Math.round(ft.x)}" y="${Math.round(ft.y)}" width="${Math.round(ft.w || 200)}" height="${Math.round(ft.h || 20)}" as="geometry"/>`,
      `</mxCell>`,
    );
    vertexIds.add(fid);
  }

  // 连线（绑定 source/target，折点落 points Array）
  const edgeCells = [];
  for (const e of edges) {
    const vis = getPaperEdgeVis(e, layout.paperTheme);
    const dash = e.style === "aux" || e.style === "grad" || Boolean(vis.dash);
    const missingTarget = !vertexIds.has(e.from) || !vertexIds.has(e.to);
    if (missingTarget) warnings.push(`edge ${e.id}: source/target 不在节点集合 (${e.from}->${e.to})`);
    waypointCount += (e.points || []).length;
    const style = [
      "edgeStyle=orthogonalEdgeStyle",
      "endArrow=blockThin",
      "rounded=0",
      `strokeColor=${hexOrDefault(vis.stroke, "#334155")}`,
      `strokeWidth=${vis.width || 1.7}`,
      `fontColor=${hexOrDefault(vis.labelColor, "#334155")}`,
      "fontSize=10",
      dash ? "dashed=1" : "",
    ].filter(Boolean).join(";");
    const geom = pointsArray(e.points);
    cells.push(
      `<mxCell id="${escapeXml(e.id)}" value="${escapeXml(e.label || "")}" edge="1" parent="1" source="${escapeXml(e.from)}" target="${escapeXml(e.to)}" style="${style}">`,
      `  <mxGeometry relative="1" as="geometry">`,
      geom,
      `  </mxGeometry>`,
      `</mxCell>`,
    );
    edgeCells.push(e.id);
  }

  // 母线（busBars）：无端点折线，细灰
  const busCells = [];
  busBars.forEach((b, i) => {
    waypointCount += (b.points || []).length;
    cells.push(
      `<mxCell id="bus-${i}" edge="1" parent="1" style="endArrow=none;rounded=0;strokeColor=#7C8798;strokeWidth=1.2;">`,
      `  <mxGeometry relative="1" as="geometry">`,
      pointsArray(b.points),
      `  </mxGeometry>`,
      `</mxCell>`,
    );
    busCells.push(`bus-${i}`);
  });

  const pageWidth = Math.round(layout.width || 1200);
  const pageHeight = Math.round(layout.height || 800);
  const xml = [
    `<mxfile host="app.diagrams.net" agent="fbs-export-drawio" version="24.0.0" type="device">`,
    `  <diagram id="fbs-layout" name="Figure">`,
    `    <mxGraphModel dx="1200" dy="800" grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${pageWidth}" pageHeight="${pageHeight}" math="0" shadow="0">`,
    `      <root>`,
    `        <mxCell id="0"/>`,
    `        <mxCell id="1" parent="0"/>`,
    cells.join("\n"),
    `      </root>`,
    `    </mxGraphModel>`,
    `  </diagram>`,
    `</mxfile>`,
  ].join("\n");

  const stats = {
    shapeCount: vertexIds.size,
    edgeCount: edgeCells.length,
    waypointCount,
    nodeCells: nodes.length,
    noteCells: noteCells.length,
    badgeCells: badgeCells.length,
    containerCells: containerCells.length,
    busCells: busCells.length,
    warnings,
  };
  return { xml, stats };
}

// 纯 JS 结构自检：返回 { ok, nodeCells, edgeCells, boundEdges, danglingSources, warnings }
export function validateDrawioXml(xml) {
  const tagRe = /<mxCell\b[^>]*>/g;
  const vertexIds = new Set();
  const edgeCells = [];
  const danglingSources = [];
  let nodeCells = 0;
  let m;
  while ((m = tagRe.exec(xml)) !== null) {
    const tag = m[0];
    const id = (/id="([^"]+)"/.exec(tag) || [])[1] || null;
    const isVertex = /vertex="1"/.test(tag);
    const isEdge = /edge="1"/.test(tag);
    if (isVertex) {
      nodeCells += 1;
      if (id) vertexIds.add(id);
    }
    if (isEdge) {
      const source = (/source="([^"]+)"/.exec(tag) || [])[1] || null;
      const target = (/target="([^"]+)"/.exec(tag) || [])[1] || null;
      edgeCells.push({ id, source, target });
    }
  }
  const boundEdges = edgeCells.filter((e) => e.source && e.target);
  for (const e of edgeCells) {
    if (e.source && !vertexIds.has(e.source)) danglingSources.push({ id: e.id, endpoint: "source", value: e.source });
    if (e.target && !vertexIds.has(e.target)) danglingSources.push({ id: e.id, endpoint: "target", value: e.target });
  }
  const ok = /<mxGraphModel\b/.test(xml) && /<root>/.test(xml) && nodeCells > 0 && danglingSources.length === 0;
  return { ok, nodeCells, edgeCells: edgeCells.length, boundEdges: boundEdges.length, danglingSources, warnings: [] };
}

function parseArgs(argv) {
  const args = argv.slice(2);
  const pos = args.filter((a) => !a.startsWith("--"));
  const opt = (k, d) => {
    const i = args.indexOf(k);
    return i >= 0 ? args[i + 1] : d;
  };
  return {
    layoutPath: pos[0] || null,
    outPath: opt("--out", null),
    noContainers: args.includes("--no-containers"),
    pretty: args.includes("--pretty"),
    help: args.includes("--help") || args.includes("-h"),
  };
}

function main() {
  const a = parseArgs(process.argv);
  if (a.help || !a.layoutPath) {
    console.log("Usage: node scripts/export-drawio.mjs <layout.json> --out <diagram.drawio> [--no-containers] [--pretty]");
    process.exit(a.help ? 0 : 2);
  }
  const layoutPath = path.resolve(a.layoutPath);
  const layout = JSON.parse(fs.readFileSync(layoutPath, "utf8"));
  const { xml, stats } = buildDrawioModel(layout, { containers: !a.noContainers });

  const check = validateDrawioXml(xml);
  if (!check.ok) {
    console.log(JSON.stringify({ ok: false, reason: "drawio 结构自检未通过", check }, null, 2));
    process.exit(1);
  }

  const outPath = a.outPath ? path.resolve(a.outPath) : path.join(path.dirname(layoutPath), "diagram.drawio");
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, a.pretty ? xml : xml.replace(/\s*\n\s*/g, ""), "utf8");

  const summary = {
    ok: true,
    outPath,
    shapeCount: stats.shapeCount,
    edgeCount: stats.edgeCount,
    waypointCount: stats.waypointCount,
    nodeCells: stats.nodeCells,
    noteCells: stats.noteCells,
    badgeCells: stats.badgeCells,
    containerCells: stats.containerCells,
    busCells: stats.busCells,
    check,
    warnings: stats.warnings,
  };
  console.log(JSON.stringify(summary));
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__dirname, "export-drawio.mjs")) {
  main();
}
