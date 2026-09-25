#!/usr/bin/env node

import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
if (!args.length || args.includes("--help")) {
  console.log("Usage: node validate-diagram.mjs <diagram.svg> [--json <report.json>]");
  process.exit(args.length ? 0 : 2);
}

const input = path.resolve(args[0]);
const jsonIndex = args.indexOf("--json");
const jsonOutput = jsonIndex >= 0 ? path.resolve(args[jsonIndex + 1]) : null;
const svg = fs.readFileSync(input, "utf8");
const errors = [];
const warnings = [];
const info = [];

function attrs(source) {
  const out = {};
  for (const match of source.matchAll(/([\w:-]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
    out[match[1]] = match[3] ?? match[4] ?? "";
  }
  return out;
}

function number(value, fallback = 0) {
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function add(level, check, message, element) {
  const item = { check, message, ...(element ? { element } : {}) };
  (level === "error" ? errors : warnings).push(item);
}

const viewBoxMatch = svg.match(/<svg\b([^>]*)>/);
if (!viewBoxMatch) {
  add("error", "svg-root", "Missing <svg> root element.");
} else {
  const root = attrs(viewBoxMatch[1]);
  const values = (root.viewBox || "").trim().split(/\s+/).map(Number);
  if (values.length !== 4 || values.some((v) => !Number.isFinite(v))) {
    add("error", "viewBox", "SVG must define a numeric viewBox.");
  }
}

const vb = viewBoxMatch ? (attrs(viewBoxMatch[1]).viewBox || "0 0 0 0").split(/\s+/).map(Number) : [0, 0, 0, 0];
const [vx, vy, vw, vh] = vb;

for (const unsupported of ["filter", "mask", "clipPath", "pattern", "radialGradient"]) {
  if (new RegExp(`<${unsupported}\\b`, "i").test(svg)) {
    add("error", "unsupported-svg", `Feishu whiteboard does not support <${unsupported}>.`);
  }
}
if (/font-family\s*=|font-family\s*:/.test(svg)) {
  add("warning", "font-family", "Remove font-family; Feishu uses Noto Sans SC.");
}

const rects = [...svg.matchAll(/<rect\b([^>]*)\/?>/g)].map((m) => {
  const a = attrs(m[1]);
  return {
    id: a["data-node"] || a["data-box"] || "",
    x: number(a.x), y: number(a.y), w: number(a.width), h: number(a.height),
    fill: a.fill || "", stroke: a.stroke || "", raw: m[0],
  };
});
const nodes = rects.filter((r) => r.id && r.w > 0 && r.h > 0);
const nodeById = new Map(nodes.map((n) => [n.id, n]));

for (const node of nodes) {
  if (node.x < vx || node.y < vy || node.x + node.w > vx + vw || node.y + node.h > vy + vh) {
    add("error", "canvas-bounds", `Node ${node.id} exceeds the viewBox.`, node.id);
  }
}

function overlap(a, b, gap = 0) {
  return a.x < b.x + b.w + gap && a.x + a.w + gap > b.x &&
    a.y < b.y + b.h + gap && a.y + a.h + gap > b.y;
}
for (let i = 0; i < nodes.length; i += 1) {
  for (let j = i + 1; j < nodes.length; j += 1) {
    if (overlap(nodes[i], nodes[j], 0)) {
      add("error", "node-overlap", `Nodes ${nodes[i].id} and ${nodes[j].id} overlap.`);
    }
  }
}

function decode(text) {
  return text.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">").replace(/&quot;/g, "\"").trim();
}
function estimatedWidth(text, fontSize) {
  let units = 0;
  for (const char of text) {
    if (/\s/.test(char)) units += 0.32;
    else if (/[\u2E80-\u9FFF\uF900-\uFAFF]/.test(char)) units += 1;
    else if (/[A-Z0-9]/.test(char)) units += 0.66;
    else units += 0.56;
  }
  return units * fontSize;
}

const texts = [...svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)].map((m) => {
  const a = attrs(m[1]);
  return {
    target: a["data-for"] || "", x: number(a.x), y: number(a.y),
    fontSize: number(a["font-size"], 16), text: decode(m[2]),
  };
});
for (const text of texts) {
  if (text.fontSize < 12) add("error", "minimum-font", `Text "${text.text}" is below 12px.`);
  else if (text.fontSize < 14) add("warning", "minimum-font", `Text "${text.text}" is below the preferred 14px.`);
  if (text.x < vx || text.y < vy || text.x > vx + vw || text.y > vy + vh) {
    add("error", "text-bounds", `Text "${text.text}" is outside the viewBox.`);
  }
  if (text.target && nodeById.has(text.target)) {
    const box = nodeById.get(text.target);
    const available = box.x + box.w - text.x - 18;
    const estimated = estimatedWidth(text.text, text.fontSize);
    if (estimated > available) {
      add("error", "text-overflow", `Text "${text.text}" is ~${Math.ceil(estimated - available)}px too wide for ${text.target}.`, text.target);
    }
    if (text.y < box.y + 12 || text.y > box.y + box.h - 10) {
      add("error", "text-vertical-fit", `Text "${text.text}" is outside the vertical padding of ${text.target}.`, text.target);
    }
  }
}

function parsePoints(value) {
  return (value || "").trim().split(/\s+/).map((pair) => pair.split(",").map(Number))
    .filter((p) => p.length === 2 && p.every(Number.isFinite));
}
const connectors = [...svg.matchAll(/<polyline\b([^>]*)\/?>/g)].map((m) => {
  const a = attrs(m[1]);
  return { id: a["data-connector"] || "", from: a["data-from"] || "", to: a["data-to"] || "", points: parsePoints(a.points) };
}).filter((c) => c.id);

function segmentHitsRect(p1, p2, r) {
  const inset = 5;
  const left = r.x + inset, right = r.x + r.w - inset, top = r.y + inset, bottom = r.y + r.h - inset;
  if (p1[0] === p2[0]) return p1[0] > left && p1[0] < right && Math.max(p1[1], p2[1]) > top && Math.min(p1[1], p2[1]) < bottom;
  if (p1[1] === p2[1]) return p1[1] > top && p1[1] < bottom && Math.max(p1[0], p2[0]) > left && Math.min(p1[0], p2[0]) < right;
  return false;
}
for (const connector of connectors) {
  if (connector.points.length < 2) add("error", "connector-points", `Connector ${connector.id} needs at least two points.`);
  for (let i = 0; i < connector.points.length - 1; i += 1) {
    const [a, b] = [connector.points[i], connector.points[i + 1]];
    if (a[0] !== b[0] && a[1] !== b[1]) add("warning", "orthogonal-connector", `Connector ${connector.id} contains a diagonal segment.`);
    for (const node of nodes) {
      if (node.id === connector.from || node.id === connector.to) continue;
      if (segmentHitsRect(a, b, node)) add("error", "connector-crossing", `Connector ${connector.id} crosses node ${node.id}.`);
    }
  }
}

const ignoredFills = new Set(["", "none", "#FFFFFF", "#F8FAFC", "#172033", "#566176"]);
const semanticFills = new Set(rects.map((r) => r.fill.toUpperCase()).filter((f) => f && !ignoredFills.has(f)));
if (semanticFills.size > 7) add("warning", "color-roles", `Found ${semanticFills.size} non-neutral fills; prefer 4–6 semantic roles.`);

info.push({ check: "nodes", value: nodes.length });
info.push({ check: "connectors", value: connectors.length });
info.push({ check: "text-elements", value: texts.length });
info.push({ check: "semantic-fills", value: semanticFills.size });

const report = {
  file: input,
  ok: errors.length === 0,
  summary: { errors: errors.length, warnings: warnings.length },
  errors, warnings, info,
};
const output = `${JSON.stringify(report, null, 2)}\n`;
if (jsonOutput) {
  fs.mkdirSync(path.dirname(jsonOutput), { recursive: true });
  fs.writeFileSync(jsonOutput, output);
}
process.stdout.write(output);
process.exit(errors.length ? 1 : 0);
