// icon-tikz.mjs — IconPark 线性图标 → TikZ 矢量绘制（供 export-tikz 在 figure.pdf / figure.tex 中还原显式 icon）
// IconPark outline 图标是 48 基准的 stroke 路径（M/L/H/V/C 等）；此模块解析 path d 并转为 TikZ 折线/贝塞尔。
// 支持 M/m、L/l、H/h、V/v、C/c、S/s、Q/q、T/t、Z/z；A 圆弧指令安全跳过（不会编造路径）。
import { resolveIcon } from "./icons.mjs";

function tokenizePath(d) {
  const tokens = [];
  const re = /([MmLlHhVvCcSsQqTtZzAa])|(-?\d*\.?\d+(?:e[-+]?\d+)?)/g;
  let m;
  while ((m = re.exec(d)) !== null) {
    if (m[1]) tokens.push({ cmd: m[1] });
    else tokens.push({ num: Number(m[2]) });
  }
  return tokens;
}

function cubicFromQuad(p0, q, p1) {
  const c1 = [p0[0] + (2 / 3) * (q[0] - p0[0]), p0[1] + (2 / 3) * (q[1] - p0[1])];
  const c2 = [p1[0] + (2 / 3) * (q[0] - p1[0]), p1[1] + (2 / 3) * (q[1] - p1[1])];
  return [c1, c2, p1];
}

// 把一条 SVG path d 解析成子路径线段列表：{ start:[x,y], segs:[{type:"L", p} | {type:"C", c1, c2, p}] }
function parsePathToSubpaths(d) {
  const tokens = tokenizePath(String(d || ""));
  const subpaths = [];
  let cur = null; // { start, segs }
  let x = 0, y = 0, startX = 0, startY = 0;
  let lastC2 = null, lastQ = null;
  let i = 0;
  const hasNum = () => i < tokens.length && tokens[i].num !== undefined;
  const num = () => tokens[i++].num;
  const pushSub = () => { if (cur && cur.segs.length) subpaths.push(cur); cur = null; };
  const ensure = () => { if (!cur) { cur = { start: [x, y], segs: [] }; } };

  let cmd = null;
  while (i < tokens.length) {
    if (tokens[i].cmd) cmd = tokens[i++].cmd;
    else if (!cmd) { i += 1; continue; }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    if (C === "Z") {
      if (cur) cur.segs.push({ type: "L", p: [startX, startY] });
      pushSub();
      x = startX; y = startY;
      lastC2 = null; lastQ = null; cmd = null;
      continue;
    }
    if (!hasNum()) break;
    if (C === "M") {
      const nx = num() + (rel ? x : 0), ny = num() + (rel ? y : 0);
      pushSub();
      x = nx; y = ny; startX = x; startY = y;
      cur = { start: [x, y], segs: [] };
      cmd = rel ? "l" : "L";
      lastC2 = null; lastQ = null;
    } else if (C === "L") {
      const p = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      ensure(); cur.segs.push({ type: "L", p }); x = p[0]; y = p[1];
      lastC2 = null; lastQ = null;
    } else if (C === "H") {
      const nx = num() + (rel ? x : 0);
      ensure(); cur.segs.push({ type: "L", p: [nx, y] }); x = nx;
      lastC2 = null; lastQ = null;
    } else if (C === "V") {
      const ny = num() + (rel ? y : 0);
      ensure(); cur.segs.push({ type: "L", p: [x, ny] }); y = ny;
      lastC2 = null; lastQ = null;
    } else if (C === "C") {
      const c1 = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      const c2 = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      const p = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      ensure(); cur.segs.push({ type: "C", c1, c2, p }); x = p[0]; y = p[1];
      lastC2 = c2; lastQ = null;
    } else if (C === "S") {
      const c1 = lastC2 ? [2 * x - lastC2[0], 2 * y - lastC2[1]] : [x, y];
      const c2 = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      const p = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      ensure(); cur.segs.push({ type: "C", c1, c2, p }); x = p[0]; y = p[1];
      lastC2 = c2; lastQ = null;
    } else if (C === "Q") {
      const q = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      const p = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      const [c1, c2, pp] = cubicFromQuad([x, y], q, p);
      ensure(); cur.segs.push({ type: "C", c1, c2, p: pp }); x = p[0]; y = p[1];
      lastQ = q; lastC2 = null;
    } else if (C === "T") {
      const q = lastQ ? [2 * x - lastQ[0], 2 * y - lastQ[1]] : [x, y];
      const p = [num() + (rel ? x : 0), num() + (rel ? y : 0)];
      const [c1, c2, pp] = cubicFromQuad([x, y], q, p);
      ensure(); cur.segs.push({ type: "C", c1, c2, p: pp }); x = p[0]; y = p[1];
      lastQ = q; lastC2 = null;
    } else if (C === "A") {
      // 未实现椭圆弧：跳过 7 个参数并断开当前子路径（不编造近似曲线）
      for (let k = 0; k < 7 && hasNum(); k += 1) num();
      pushSub();
      lastC2 = null; lastQ = null;
    } else {
      i += 1;
    }
  }
  pushSub();
  return subpaths;
}

export function renderIconTikz(iconKey, xPt, yPt, wPt, hPt, colNameFn, colorHex = "#3A3B3E") {
  let icon;
  try { icon = resolveIcon(iconKey, { color: "#000000" }); } catch { return ""; }
  if (!icon || !icon.inner) return "";
  const base = Number(icon.baseSize) || 48;
  const size = Math.min(wPt, hPt);
  const ox = xPt + (wPt - size) / 2;
  const oyTop = yPt - (hPt - size) / 2;
  const col = colNameFn(colorHex);
  const sx = (v) => ox + (v / base) * size;
  const sy = (v) => oyTop - (v / base) * size;
  const f = (v) => v.toFixed(2);
  const strokeWidthMatch = /stroke-width="([0-9.]+)"/.exec(icon.inner || "");
  const strokeBase = strokeWidthMatch ? Number(strokeWidthMatch[1]) : 3;
  const lw = Math.max(0.28, strokeBase * (size / base));
  const ds = Array.from(String(icon.inner).matchAll(/d="([^"]+)"/g)).map((m) => m[1]);
  const out = [];
  for (const d of ds) {
    for (const sp of parsePathToSubpaths(d)) {
      const parts = [`(${f(sx(sp.start[0]))}pt,${f(sy(sp.start[1]))}pt)`];
      for (const sg of sp.segs) {
        if (sg.type === "L") {
          parts.push(`-- (${f(sx(sg.p[0]))}pt,${f(sy(sg.p[1]))}pt)`);
        } else {
          parts.push(`.. controls (${f(sx(sg.c1[0]))}pt,${f(sy(sg.c1[1]))}pt) and (${f(sx(sg.c2[0]))}pt,${f(sy(sg.c2[1]))}pt) .. (${f(sx(sg.p[0]))}pt,${f(sy(sg.p[1]))}pt)`);
        }
      }
      out.push(`\\draw[draw=${col}, line width=${f(lw)}pt, line cap=round, line join=round] ${parts.join(" ")};`);
    }
  }
  return out.join("\n");
}
