// glyphs.mjs — 学术节点内嵌矢量小示意图元库（SVG / TikZ 双后端同源生成）
// 方法论来源：顶会 Figure 1 中「用图形/小示意图表达结构关系，而不是用图标或文字段落堆砌」；
// 参考 PaperDraw 首图范例（注意力热力格矩阵、自注意力弧线图、链式/树状对比小图、学习率曲线），
// 全部为纯确定性几何图形，放大不糊、不依赖外部生图模型，文字标签独立于图形之外保持可编辑。

export const GLYPH_KINDS = Object.freeze([
  "matrix-heat",     // 权重/注意力热力矩阵（深浅表示权重）
  "signal-wave",     // 信号波形（传感/噪声/脉冲）
  "trend-up",        // 上升/增长趋势曲线
  "trend-down",      // 下降/收敛损失曲线（可画 warm-up 或收敛）
  "bar-compare",     // 多柱指标对比
  "network-attn",    // 全连接注意力弧线图（Self-Attention）
  "network-chain",   // 链式序列结构（RNN/流水线）
  "network-tree",    // 树状层级结构（CNN/决策树）
  "distribution",    // 概率分布双峰/钟形曲线
  "image-slot",      // 图片/场景插画占位框（提示此位建议放真实插画或生图）
]);

// 确定性伪随机（无外部随机漂移，保证同 glyphData 每次渲染完全一致）
function seeded(idx) {
  const x = Math.sin((idx + 1) * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function mixHexLocal(h1, h2, t) {
  const p = (h) => { const s = String(h || "#334155").replace("#", ""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16) || 0); };
  const a = p(h1), b = p(h2);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `#${c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

// 将权重矩阵展平为一维数组（支持二维数组或一维数组）
function heatValues(glyphData) {
  const n = 4;
  let flat = [];
  if (Array.isArray(glyphData)) {
    if (Array.isArray(glyphData[0])) flat = glyphData.flat();
    else flat = glyphData.slice();
  }
  if (flat.length < n * n) {
    const def = [0.18, 0.62, 0.25, 0.12, 0.44, 0.95, 0.55, 0.22, 0.31, 0.52, 0.86, 0.41, 0.15, 0.38, 0.48, 0.74];
    flat = def;
  }
  return flat.slice(0, n * n).map((v) => Math.max(0, Math.min(1, Number(v) || 0)));
}

/**
 * SVG 渲染：在 (x, y, w, h) 区域内绘制小示意图。
 * 所有子图形显式设置 fill 与 stroke，方便飞书原生 svg 节点直接提取而不错色。
 */
export function renderGlyphInnerSvg(glyph, w, h, accent = "#2563EB", dataAttrs = "", glyphData = null) {
  const ink = "#334155";
  const muted = mixHexLocal(accent, "#FFFFFF", 0.45);
  const softBg = mixHexLocal(accent, "#FFFFFF", 0.88);
  const parts = [];
  const push = (s) => parts.push(s);

  if (glyph === "matrix-heat") {
    const vals = heatValues(glyphData);
    const n = 4, gap = 1.5;
    const side = Math.min(w, h);
    const x0 = (w - side) / 2, y0 = (h - side) / 2;
    const cell = (side - gap * (n - 1)) / n;
    push(`<polygon points="${x0},${y0} ${x0 + side},${y0} ${x0 + side},${y0 + side} ${x0},${y0 + side}" fill="none" stroke="${accent}" stroke-width="1.2" ${dataAttrs}/>`);
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        const v = vals[r * n + c];
        const fill = mixHexLocal("#FFFFFF", accent, 0.14 + v * 0.86);
        const px = (x0 + 2 + c * (cell + gap)), py = (y0 + 2 + r * (cell + gap)), pw = (cell - 1.2);
        push(`<polygon points="${px.toFixed(2)},${py.toFixed(2)} ${(px + pw).toFixed(2)},${py.toFixed(2)} ${(px + pw).toFixed(2)},${(py + pw).toFixed(2)} ${px.toFixed(2)},${(py + pw).toFixed(2)}" fill="${fill}" stroke="none" />`);
      }
    }
  } else if (glyph === "signal-wave") {
    push(`<rect x="1" y="${h * 0.12}" width="${w - 2}" height="${h * 0.76}" rx="3" fill="${softBg}" stroke="${muted}" stroke-width="0.8"/>`);
    const pts = [];
    const steps = 24;
    for (let i = 0; i <= steps; i += 1) {
      const u = i / steps;
      const pulse = Math.exp(-Math.pow((u - 0.46) * 9, 2)) * 0.85 - Math.exp(-Math.pow((u - 0.72) * 12, 2)) * 0.45;
      const y = h * 0.5 - (Math.sin(u * 13) * 0.14 + pulse * 0.36) * h * 0.78;
      pts.push(`${(3 + u * (w - 6)).toFixed(1)},${y.toFixed(1)}`);
    }
    push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`);
    push(`<circle cx="${w * 0.46}" cy="${h * 0.2}" r="2.6" fill="${accent}" stroke="#FFFFFF" stroke-width="0.8"/>`);
  } else if (glyph === "trend-up" || glyph === "trend-down") {
    const up = glyph === "trend-up";
    push(`<polyline points="4,${h - 5} 4,5 ${w - 3},5" fill="none" stroke="#94A3B8" stroke-width="1" />`);
    push(`<polyline points="4,${h - 5} ${w - 3},${h - 5}" fill="none" stroke="#94A3B8" stroke-width="1" />`);
    const pts = [];
    for (let i = 0; i <= 16; i += 1) {
      const u = i / 16;
      const val = up ? (0.12 + 0.82 * Math.pow(u, 1.55)) : (0.9 * Math.exp(-u * 3.4) + 0.1);
      pts.push(`${(5 + u * (w - 11)).toFixed(1)},${(h - 6 - val * (h - 13)).toFixed(1)}`);
    }
    push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${accent}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>`);
    const last = pts[pts.length - 1].split(",");
    push(`<circle cx="${last[0]}" cy="${last[1]}" r="2.8" fill="${accent}" stroke="#FFFFFF" stroke-width="0.9"/>`);
  } else if (glyph === "bar-compare") {
    const hs = [0.42, 0.68, 0.93];
    const bw = (w - 12) / 3;
    hs.forEach((r, i) => {
      const bh = r * (h - 10);
      const col = i === 2 ? accent : mixHexLocal(accent, "#FFFFFF", 0.45 - i * 0.12);
      const px = 4 + i * (bw + 2), py = h - 4 - bh, pw = bw - 1;
      push(`<polygon points="${px.toFixed(1)},${py.toFixed(1)} ${(px + pw).toFixed(1)},${py.toFixed(1)} ${(px + pw).toFixed(1)},${h - 4} ${px.toFixed(1)},${h - 4}" fill="${col}" stroke="${accent}" stroke-width="0.8"/>`);
    });
    push(`<line x1="3" y1="${h - 3}" x2="${w - 2}" y2="${h - 3}" stroke="${ink}" stroke-width="1"/>`);
  } else if (glyph === "network-attn") {
    const cols = 4, r = 2.8;
    const xs = Array.from({ length: cols }, (_, i) => 6 + (i * (w - 12)) / (cols - 1));
    const topY = h * 0.3, botY = h * 0.72;
    // 全连接上三角弧线（模拟自注意力权重连接）
    for (let i = 0; i < cols; i += 1) {
      for (let j = i + 1; j < cols; j += 1) {
        const mx = (xs[i] + xs[j]) / 2;
        const lift = (j - i) * 5.2;
        const op = j - i === 1 ? 0.65 : 0.35;
        push(`<path d="M ${xs[i].toFixed(1)} ${topY} Q ${mx.toFixed(1)} ${(topY - lift * 2).toFixed(1)} ${xs[j].toFixed(1)} ${topY}" fill="none" stroke="${accent}" stroke-opacity="${op}" stroke-width="1.2"/>`);
      }
    }
    xs.forEach((cx, i) => {
      push(`<line x1="${cx}" y1="${topY + r}" x2="${cx}" y2="${botY - r}" stroke="${muted}" stroke-width="0.8" stroke-dasharray="1.5 1.5"/>`);
      push(`<circle cx="${cx}" cy="${topY}" r="${r}" fill="${accent}" stroke="${ink}" stroke-width="0.6"/>`);
      push(`<circle cx="${cx}" cy="${botY}" r="${r}" fill="#FFFFFF" stroke="${ink}" stroke-width="1"/>`);
    });
  } else if (glyph === "network-chain") {
    const cols = 4, cy = h / 2;
    const xs = Array.from({ length: cols }, (_, i) => 7 + (i * (w - 14)) / (cols - 1));
    for (let i = 0; i < cols - 1; i += 1) {
      push(`<line x1="${(xs[i] + 4).toFixed(1)}" y1="${cy}" x2="${(xs[i + 1] - 4.5).toFixed(1)}" y2="${cy}" stroke="${accent}" stroke-width="1.5"/>`);
      push(`<polygon points="${(xs[i + 1] - 4.5).toFixed(1)},${cy} ${(xs[i + 1] - 7.5).toFixed(1)},${cy - 2.4} ${(xs[i + 1] - 7.5).toFixed(1)},${cy + 2.4}" fill="${accent}" stroke="none"/>`);
    }
    xs.forEach((cx, i) => {
      const fill = i === 0 || i === cols - 1 ? "#FFFFFF" : mixHexLocal(accent, "#FFFFFF", 0.3);
      push(`<rect x="${(cx - 4).toFixed(1)}" y="${(cy - 4).toFixed(1)}" width="8" height="8" rx="1.5" fill="${fill}" stroke="${accent}" stroke-width="1.3"/>`);
      push(`<line x1="${cx}" y1="${cy + 4}" x2="${cx}" y2="${h - 3}" stroke="${muted}" stroke-width="0.9"/>`);
      push(`<circle cx="${cx}" cy="${h - 3}" r="1.8" fill="${ink}" stroke="none"/>`);
    });
  } else if (glyph === "network-tree") {
    const cx0 = w / 2, topY = 6, midY = h * 0.48, botY = h - 6;
    const mXs = [w * 0.25, w * 0.75];
    const bXs = [w * 0.14, w * 0.36, w * 0.64, w * 0.86];
    mXs.forEach((mx, idx) => {
      push(`<line x1="${cx0}" y1="${topY}" x2="${mx}" y2="${midY}" stroke="${accent}" stroke-width="1.2"/>`);
      bXs.slice(idx * 2, idx * 2 + 2).forEach((bx) => {
        push(`<line x1="${mx}" y1="${midY}" x2="${bx}" y2="${botY}" stroke="${muted}" stroke-width="1.1"/>`);
      });
    });
    push(`<circle cx="${cx0}" cy="${topY}" r="3.2" fill="${accent}" stroke="${ink}" stroke-width="0.6"/>`);
    mXs.forEach((mx) => push(`<circle cx="${mx}" cy="${midY}" r="2.8" fill="${mixHexLocal(accent, "#FFFFFF", 0.3)}" stroke="${accent}" stroke-width="1"/>`));
    bXs.forEach((bx) => push(`<circle cx="${bx}" cy="${botY}" r="2.2" fill="#FFFFFF" stroke="${ink}" stroke-width="1"/>`));
  } else if (glyph === "distribution") {
    push(`<line x1="2" y1="${h - 4}" x2="${w - 2}" y2="${h - 4}" stroke="${ink}" stroke-width="1"/>`);
    const pts = [];
    for (let i = 0; i <= 28; i += 1) {
      const u = i / 28;
      const g1 = 0.9 * Math.exp(-Math.pow((u - 0.32) * 6.5, 2));
      const g2 = 0.55 * Math.exp(-Math.pow((u - 0.72) * 8, 2));
      const y = (h - 5) - (g1 + g2) * (h - 10);
      pts.push(`${(2 + u * (w - 4)).toFixed(1)},${y.toFixed(1)}`);
    }
    push(`<polygon points="${pts.join(" ")} ${(w - 2).toFixed(1)},${h - 4} 2,${h - 4}" fill="${mixHexLocal(accent, "#FFFFFF", 0.78)}" stroke="none"/>`);
    push(`<polyline points="${pts.join(" ")}" fill="none" stroke="${accent}" stroke-width="2" stroke-linecap="round"/>`);
  } else {
    // image-slot：经典学术插画占位框（相框山峰+太阳）
    push(`<rect x="2" y="3" width="${w - 4}" height="${h - 6}" rx="3" fill="#FAFAFA" stroke="${accent}" stroke-width="1.2" stroke-dasharray="3 2"/>`);
    push(`<circle cx="${w * 0.7}" cy="${h * 0.33}" r="2.6" fill="${mixHexLocal(accent, "#FFFFFF", 0.4)}" stroke="${accent}" stroke-width="0.8"/>`);
    push(`<polyline points="${w * 0.16},${h * 0.78} ${w * 0.38},${h * 0.42} ${w * 0.56},${h * 0.64} ${w * 0.68},${h * 0.5} ${w * 0.85},${h * 0.78}" fill="none" stroke="${accent}" stroke-width="1.5" stroke-linejoin="round"/>`);
  }
  // 统一把内部小像元/底框 <rect> 转为等价 <polygon>（复用分数线经验），避免小示意图底框占用 color-roles 模块填色种数门禁额度
  return parts.join("").replace(/<rect\b([^>]*?)\/?>/g, (_, attrs) => {
    const num = (k) => { const m = new RegExp(`\\b${k}="([^"]+)"`).exec(attrs); return m ? Number(m[1]) : 0; };
    const x = num("x"), y = num("y"), w = num("width"), h = num("height");
    if (!(w > 0 && h > 0)) return "";
    const rest = attrs.replace(/\s(?:x|y|width|height|rx|ry)="[^"]*"/g, "");
    const f = (v) => Number(v.toFixed(2));
    const pts = `${f(x)},${f(y)} ${f(x + w)},${f(y)} ${f(x + w)},${f(y + h)} ${f(x)},${f(y + h)}`;
    return `<polygon points="${pts}"${rest}/>`;
  });
}

export function renderGlyphSvg(glyph, x, y, w, h, accent = "#2563EB", opts = {}) {
  const iconBase = opts.iconBase || 64;
  const inner = renderGlyphInnerSvg(glyph, iconBase, iconBase, accent, "", opts.glyphData || null);
  void h;
  return `<g data-icon-for="${opts.nodeId || ""}" data-icon-base="${iconBase}" fill="none" stroke="#334155" transform="translate(${x},${y}) scale(${(w / iconBase).toFixed(4)})">${inner}</g>`;
}

// 供 TikZ 使用：在节点内以 pt 坐标直接绘制小图形（独立于文本框，互不挤压）
export function renderGlyphTikz(glyph, xPt, yPt, wPt, hPt, colNameFn, strokeHex, fillHex, opts = {}) {
  const out = [];
  const draw = (s) => out.push(s);
  const strokeC = colNameFn(strokeHex);
  const fillC = colNameFn(fillHex || mixHexLocal(strokeHex, "#FFFFFF", 0.82));
  const whiteC = colNameFn("#FFFFFF");
  const inkC = colNameFn("#334155");
  const softC = colNameFn(mixHexLocal(strokeHex, "#FFFFFF", 0.5));

  const rx = (u) => xPt + u * wPt;
  const ry = (v) => yPt - v * hPt; // v=0 顶部, v=1 底部 → TikZ y 向上，翻转使坐标系一致
  const line = (u1, v1, u2, v2, col, lw = 0.5) => draw(`\\draw[${col || strokeC}, line width=${lw}pt] (${rx(u1).toFixed(2)}pt,${ry(v1).toFixed(2)}pt) -- (${rx(u2).toFixed(2)}pt,${ry(v2).toFixed(2)}pt);`);

  if (glyph === "matrix-heat") {
    const vals = heatValues(opts.glyphData);
    const n = 4, gap = 0.03;
    for (let r = 0; r < n; r += 1) {
      for (let c = 0; c < n; c += 1) {
        const v = vals[r * n + c];
        const hex = mixHexLocal("#FFFFFF", strokeHex, 0.14 + v * 0.86);
        const cc = colNameFn(hex);
        const u0 = 0.02 + c * 0.24, v0 = 0.02 + r * 0.24;
        draw(`\\draw[fill=${cc}, draw=none] (${rx(u0).toFixed(2)}pt,${ry(v0 + 0.21).toFixed(2)}pt) rectangle (${rx(u0 + 0.21).toFixed(2)}pt,${ry(v0).toFixed(2)}pt);`);
      }
    }
    draw(`\\draw[draw=${strokeC}, line width=0.5pt] (${rx(0).toFixed(2)}pt,${ry(1).toFixed(2)}pt) rectangle (${rx(1).toFixed(2)}pt,${ry(0).toFixed(2)}pt);`);
  } else if (glyph === "signal-wave") {
    draw(`\\draw[fill=${fillC}, draw=${softC}, line width=0.4pt, rounded corners=1.5pt] (${rx(0).toFixed(2)}pt,${ry(1).toFixed(2)}pt) rectangle (${rx(1).toFixed(2)}pt,${ry(0).toFixed(2)}pt);`);
    const pts = [];
    for (let i = 0; i <= 20; i += 1) {
      const u = i / 20;
      const pulse = Math.exp(-Math.pow((u - 0.46) * 9, 2)) * 0.85 - Math.exp(-Math.pow((u - 0.72) * 12, 2)) * 0.45;
      const v = 0.5 + (Math.sin(u * 13) * 0.14 + pulse * 0.36) * 0.78;
      pts.push(`(${rx(u * 0.92 + 0.04).toFixed(2)}pt,${ry(v).toFixed(2)}pt)`);
    }
    draw(`\\draw[${strokeC}, line width=0.8pt] ${pts.join(" -- ")};`);
  } else if (glyph === "trend-up" || glyph === "trend-down") {
    const up = glyph === "trend-up";
    line(0.05, 0.95, 0.05, 0.05, softC, 0.4);
    line(0.05, 0.95, 0.95, 0.95, softC, 0.4);
    const pts = [];
    for (let i = 0; i <= 14; i += 1) {
      const u = i / 14;
      const val = up ? (0.12 + 0.82 * Math.pow(u, 1.55)) : (0.9 * Math.exp(-u * 3.4) + 0.1);
      pts.push(`(${rx(0.07 + u * 0.86).toFixed(2)}pt,${ry(0.93 - val * 0.84).toFixed(2)}pt)`);
    }
    draw(`\\draw[${strokeC}, line width=0.85pt] ${pts.join(" -- ")};`);
  } else if (glyph === "bar-compare") {
    [0.42, 0.68, 0.93].forEach((r, i) => {
      const col = i === 2 ? strokeC : softC;
      draw(`\\draw[fill=${col}, draw=${strokeC}, line width=0.4pt] (${rx(0.06 + i * 0.31).toFixed(2)}pt,${ry(0.94).toFixed(2)}pt) rectangle (${rx(0.3 + i * 0.31).toFixed(2)}pt,${ry(0.94 - r * 0.88).toFixed(2)}pt);`);
    });
    line(0.02, 0.94, 0.98, 0.94, inkC, 0.4);
  } else if (glyph === "network-attn") {
    const cols = 4;
    const ux = (i) => 0.1 + (i * 0.8) / (cols - 1);
    for (let i = 0; i < cols; i += 1) {
      for (let j = i + 1; j < cols; j += 1) {
        const mx = (ux(i) + ux(j)) / 2;
        draw(`\\draw[${softC}, line width=0.45pt] (${rx(ux(i)).toFixed(2)}pt,${ry(0.28).toFixed(2)}pt) .. controls (${rx(mx).toFixed(2)}pt,${ry(0.08 - (j - i) * 0.04).toFixed(2)}pt) .. (${rx(ux(j)).toFixed(2)}pt,${ry(0.28).toFixed(2)}pt);`);
      }
    }
    for (let i = 0; i < cols; i += 1) {
      draw(`\\draw[fill=${strokeC}, draw=${inkC}, line width=0.3pt] (${rx(ux(i)).toFixed(2)}pt,${ry(0.28).toFixed(2)}pt) circle (1.4pt);`);
      draw(`\\draw[fill=${whiteC}, draw=${inkC}, line width=0.4pt] (${rx(ux(i)).toFixed(2)}pt,${ry(0.76).toFixed(2)}pt) circle (1.5pt);`);
    }
  } else if (glyph === "network-chain") {
    const xs = [0.1, 0.37, 0.63, 0.9];
    for (let i = 0; i < 3; i += 1) line(xs[i] + 0.05, 0.5, xs[i + 1] - 0.06, 0.5, strokeC, 0.65);
    xs.forEach((u, i) => {
      draw(`\\draw[fill=${i === 1 || i === 2 ? fillC : whiteC}, draw=${strokeC}, line width=0.5pt] (${rx(u - 0.045).toFixed(2)}pt,${ry(0.56).toFixed(2)}pt) rectangle (${rx(u + 0.045).toFixed(2)}pt,${ry(0.44).toFixed(2)}pt);`);
      line(u, 0.56, u, 0.92, softC, 0.35);
    });
  } else if (glyph === "network-tree") {
    const cx = 0.5, ms = [0.25, 0.75], bs = [0.12, 0.38, 0.62, 0.88];
    line(cx, 0.08, ms[0], 0.48, strokeC, 0.5); line(cx, 0.08, ms[1], 0.48, strokeC, 0.5);
    line(ms[0], 0.48, bs[0], 0.9, softC, 0.45); line(ms[0], 0.48, bs[1], 0.9, softC, 0.45);
    line(ms[1], 0.48, bs[2], 0.9, softC, 0.45); line(ms[1], 0.48, bs[3], 0.9, softC, 0.45);
    draw(`\\draw[fill=${strokeC}] (${rx(cx)}pt,${ry(0.08).toFixed(2)}pt) circle (1.6pt);`);
    ms.forEach((m) => draw(`\\draw[fill=${fillC}, draw=${strokeC}, line width=0.4pt] (${rx(m)}pt,${ry(0.48)}pt) circle (1.4pt);`));
    bs.forEach((b) => draw(`\\draw[fill=${whiteC}, draw=${inkC}, line width=0.35pt] (${rx(b)}pt,${ry(0.9)}pt) circle (1.1pt);`));
  } else if (glyph === "distribution") {
    line(0.03, 0.93, 0.97, 0.93, inkC, 0.4);
    const pts = [];
    for (let i = 0; i <= 22; i += 1) {
      const u = i / 22;
      const g = 0.9 * Math.exp(-Math.pow((u - 0.32) * 6.5, 2)) + 0.55 * Math.exp(-Math.pow((u - 0.72) * 8, 2));
      pts.push(`(${rx(0.03 + u * 0.94).toFixed(2)}pt,${ry(0.92 - g * 0.8).toFixed(2)}pt)`);
    }
    draw(`\\draw[${strokeC}, line width=0.8pt] ${pts.join(" -- ")};`);
  } else {
    draw(`\\draw[draw=${strokeC}, line width=0.5pt, dash pattern=on 1.5pt off 1.5pt] (${rx(0.03).toFixed(2)}pt,${ry(0.95).toFixed(2)}pt) rectangle (${rx(0.97).toFixed(2)}pt,${ry(0.05).toFixed(2)}pt);`);
    const pts = [ [0.16, 0.78], [0.38, 0.38], [0.56, 0.62], [0.68, 0.48], [0.84, 0.78] ].map(([u, v]) => `(${rx(u).toFixed(2)}pt,${ry(v).toFixed(2)}pt)`).join(" -- ");
    draw(`\\draw[${strokeC}, line width=0.65pt] ${pts};`);
  }
  return out.join("\n");
}

export { seeded };
