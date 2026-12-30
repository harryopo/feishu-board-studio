// geometry.mjs — 纯几何原语库（无外部依赖）
// 所有函数输入输出均为 [x, y] 数组或 {x, y, w, h} 矩形，坐标为整数像素。

export const snap4 = (v) => Math.round(v / 4) * 4;

export function estWidth(text, fontSize) {
  let units = 0;
  for (const ch of String(text || "")) {
    if (/\s/.test(ch)) units += 0.32;
    else if (/[\u2E80-\u9FFF\u3000-\u303F\uFF01-\uFF60\uFFE0-\uFFE6\uF900-\uFAFF]/.test(ch)) units += 1;
    else if (/[A-Z0-9]/.test(ch)) units += 0.66;
    else units += 0.56;
  }
  return units * fontSize;
}

export function escapeXml(s) {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

// 将折线转为严格整数正交折线：不丢端点、不坍缩。
// 1) 真斜段（dx>tol 且 dy>tol）插入拐角点展开为 L 形（原端点保持不变）
// 2) 微小浮点偏差（≤tol）用链式吸平，多轮收敛
export function orthoSnap(points, tol = 4) {
  if (!points || points.length === 0) return [];
  let pts = [];
  for (const raw of points) {
    const p = [Math.round(raw[0]), Math.round(raw[1])];
    if (!pts.length) { pts.push(p); continue; }
    const prev = pts[pts.length - 1];
    if (prev[0] === p[0] || prev[1] === p[1]) { pts.push(p); continue; }
    // 判断插入拐角方向：优先延续前一段方向（前一段垂直则先垂直后水平，前一段水平则先水平后垂直）
    const prevPrev = pts.length >= 2 ? pts[pts.length - 2] : null;
    let corner;
    if (prevPrev && prevPrev[0] === prev[0] && prevPrev[1] !== prev[1]) corner = [prev[0], p[1]]; // 延续垂直
    else if (prevPrev && prevPrev[1] === prev[1] && prevPrev[0] !== prev[0]) corner = [p[0], prev[1]]; // 延续水平
    else corner = Math.abs(p[0] - prev[0]) >= Math.abs(p[1] - prev[1]) ? [p[0], prev[1]] : [prev[0], p[1]];
    pts.push(corner, p);
  }
  pts = dedupePoints(pts);
  // 链式吸平浮点残差（不会删点）
  for (let pass = 0; pass < 4; pass += 1) {
    for (let i = 1; i < pts.length; i += 1) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      if (ax !== bx && ay !== by) {
        if (Math.abs(bx - ax) <= tol) pts[i][0] = ax;
        else if (Math.abs(by - ay) <= tol) pts[i][1] = ay;
      }
    }
    pts = dedupePoints(pts);
  }
  // 去共线中间点（只删严格位于前后两点共线连线上的点，不移动任何端点）
  const out = [];
  for (const p of pts) {
    out.push(p);
    while (out.length >= 3) {
      const a = out[out.length - 3], b = out[out.length - 2], c = out[out.length - 1];
      const onVert = a[0] === c[0] && b[0] === a[0] && (b[1] - a[1]) * (b[1] - c[1]) <= 0;
      const onHoriz = a[1] === c[1] && b[1] === a[1] && (b[0] - a[0]) * (b[0] - c[0]) <= 0;
      if (onVert || onHoriz) out.splice(out.length - 2, 1);
      else break;
    }
  }
  return out;
}

// 菱形斜边端点贴合（唯一实现）：把外接矩形边界上的端点沿正交段方向推进到菱形斜边，保持正交
export function snapDiamondEnds(pts, node) {
  if (!node || node.kind !== "decision" || !pts || pts.length < 2) return pts;
  const cx = node.x + node.w / 2, cy = node.y + node.h / 2, hw = node.w / 2, hh = node.h / 2;
  const out = pts.map((p) => [p[0], p[1]]);
  const clampT = (v, span) => Math.min(Math.abs(v) / span, 0.985);
  const n = out.length - 1;
  // 起点：沿第一段方向（out[0] -> out[1]）推进
  {
    const [x0, y0] = out[0], [x1, y1] = out[1];
    if (Math.abs(x1 - x0) < 2) { // 第一段为垂直
      const t = clampT(x0 - cx, hw);
      const dirY = y1 >= y0 ? -1 : 1; // 目标在下，端点在上斜边；目标在上则在下斜边
      out[0] = [x0, Math.round(cy + dirY * hh * (1 - t))];
    } else if (Math.abs(y1 - y0) < 2) {
      const t = clampT(y0 - cy, hh);
      const dirX = x1 >= x0 ? -1 : 1;
      out[0] = [Math.round(cx + dirX * hw * (1 - t)), y0];
    }
  }
  // 终点：沿末段方向（out[n-1] -> out[n]）落到菱形斜边
  {
    const [xn, yn] = out[n], [xp, yp] = out[n - 1];
    if (Math.abs(yn - yp) < 2) {
      const t = clampT(xn - cx, hw);
      const dirY = yp <= yn ? -1 : 1; // 从上方来：贴在上斜边（cy - ...）
      out[n] = [xn, Math.round(cy + dirY * hh * (1 - t))];
    } else if (Math.abs(xn - xp) < 2) {
      const t = clampT(yn - cy, hh);
      const dirX = xp <= xn ? -1 : 1;
      out[n] = [Math.round(cx + dirX * hw * (1 - t)), yn];
    }
  }
  return out;
}

export function dedupePoints(points) {
  const out = [];
  for (const p of points) {
    if (!out.length || out[out.length - 1][0] !== p[0] || out[out.length - 1][1] !== p[1]) out.push(p);
  }
  return out;
}

// Liang-Barsky：线段与轴对齐矩形内部（内缩 inset）是否相交
export function segHitsRect(p1, p2, r, inset = 3) {
  const L = r.x + inset, R = r.x + r.w - inset, T = r.y + inset, B = r.y + r.h - inset;
  if (L >= R || T >= B) return false;
  let x1 = p1[0], y1 = p1[1], x2 = p2[0], y2 = p2[1];
  let u1 = 0, u2 = 1;
  const dx = x2 - x1, dy = y2 - y1;
  const tests = [[-dx, x1 - L], [dx, R - x1], [-dy, y1 - T], [dy, B - y1]];
  for (const [p, q] of tests) {
    if (p === 0) { if (q < 0) return false; }
    else {
      const t = q / p;
      if (p < 0) { if (t > u2) return false; if (t > u1) u1 = t; }
      else { if (t < u1) return false; if (t < u2) u2 = t; }
    }
  }
  if (u2 - u1 < 1e-6) return false;
  // 相交段长度（近似像素）
  const len = Math.hypot(dx, dy) * (u2 - u1);
  return len > 2;
}

// 线段相交（严格相交，排除共端点与贴边接触）
export function segCross(p1, p2, q1, q2) {
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const d1 = cross(p1, p2, q1), d2 = cross(p1, p2, q2);
  const d3 = cross(q1, q2, p1), d4 = cross(q1, q2, p2);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}

export function polyCrossCount(polys) {
  let count = 0;
  const pairs = [];
  for (let i = 0; i < polys.length; i += 1) {
    for (let j = i + 1; j < polys.length; j += 1) {
      const a = polys[i], b = polys[j];
      if (a.from === b.from || a.to === b.to || a.from === b.to || a.to === b.from) continue; // 同源/汇的扇出线允许分流
      let hit = false;
      outer: for (let s = 0; s < a.pts.length - 1; s += 1) {
        for (let t = 0; t < b.pts.length - 1; t += 1) {
          if (segCross(a.pts[s], a.pts[s + 1], b.pts[t], b.pts[t + 1])) { hit = true; break outer; }
        }
      }
      if (hit) { count += 1; if (pairs.length < 30) pairs.push([a.id, b.id]); }
    }
  }
  return { count, pairs };
}

// 多边形（顺时针/逆时针点列）与从内部中心点 (cx,cy) 指向外部 (px,py) 的射线交点
export function rayToPolygon(cx, cy, px, py, verts) {
  const dx = px - cx, dy = py - cy;
  if (dx === 0 && dy === 0) return [cx, cy];
  let bestT = Infinity, best = null;
  for (let i = 0; i < verts.length; i += 1) {
    const a = verts[i], b = verts[(i + 1) % verts.length];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const denom = dx * ey - dy * ex;
    if (Math.abs(denom) < 1e-9) continue;
    const t = ((a[0] - cx) * ey - (a[1] - cy) * ex) / denom;
    const u = ((a[0] - cx) * dy - (a[1] - cy) * dx) / denom;
    if (t >= 0 && u >= -1e-6 && u <= 1 + 1e-6 && t < bestT) { bestT = t; best = [cx + t * dx, cy + t * dy]; }
  }
  return best || [px, py];
}

// 由折线末段方向生成 14px 长 polygon 三角箭头：尖头精确落在 target 边界点 tip，线体止于底边
export function arrowHead(tip, prev, length = 14, halfWidth = 6.5) {
  let dx = tip[0] - prev[0], dy = tip[1] - prev[1];
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  dx /= len; dy /= len;
  const bx = tip[0] - dx * length, by = tip[1] - dy * length;
  const px = -dy, py = dx;
  const p1 = [tip[0], tip[1]];
  const p2 = [bx + px * halfWidth, by + py * halfWidth];
  const p3 = [bx - px * halfWidth, by - py * halfWidth];
  const pts = (arr) => arr.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  return { lineEnd: [bx, by], pointsStr: pts([p1, p2, p3]) };
}

export function bboxOfPoints(pts) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}
