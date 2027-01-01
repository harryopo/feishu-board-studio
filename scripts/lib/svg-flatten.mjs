// svg-flatten.mjs — 将 SVG <g> 子树的嵌套 transform 矩阵全部烘焙进 <path> 坐标，输出零 transform 扁平矢量 SVG
// 背景：飞书画板 svg 节点解析器对含负 viewBox / scale(1,-1) / 多层 <g transform="translate(...) scale(...)"> 的公式（如 \frac 分式）
// 存在矩阵叠加兼容问题（实测分子分母重叠渲染成黑块）。烘焙成像素级绝对坐标 <path> 后任何 SVG 渲染器均严格一致。

// 仿射矩阵 [a, b, c, d, e, f]：x' = a*x + c*y + e, y' = b*x + d*y + f
const IDENTITY = [1, 0, 0, 1, 0, 0];

function mul(m1, m2) {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

export function parseSvgTransform(tStr) {
  if (!tStr) return [...IDENTITY];
  let m = [...IDENTITY];
  const re = /(matrix|translate|scale|rotate)\s*\(([^)]*)\)/g;
  let match;
  while ((match = re.exec(String(tStr))) !== null) {
    const kind = match[1];
    const nums = match[2].trim().split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isFinite);
    let local = [...IDENTITY];
    if (kind === "matrix" && nums.length >= 6) local = [nums[0], nums[1], nums[2], nums[3], nums[4], nums[5]];
    else if (kind === "translate" && nums.length >= 1) local = [1, 0, 0, 1, nums[0], nums.length >= 2 ? nums[1] : 0];
    else if (kind === "scale" && nums.length >= 1) local = [nums[0], 0, 0, nums.length >= 2 ? nums[1] : nums[0], 0, 0];
    else if (kind === "rotate" && nums.length >= 1) {
      const rad = (nums[0] * Math.PI) / 180, c = Math.cos(rad), s = Math.sin(rad);
      if (nums.length >= 3) local = mul(mul([1, 0, 0, 1, nums[1], nums[2]], [c, s, -s, c, 0, 0]), [1, 0, 0, 1, -nums[1], -nums[2]]);
      else local = [c, s, -s, c, 0, 0];
    }
    m = mul(m, local);
  }
  return m;
}

function applyPt(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

const fmt = (v) => {
  const r = Math.round(v * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
};

// 将 SVG path d 字符串转换到矩阵 m 下的绝对坐标命令串（支持 M L H V C S Q T A Z 大小写）
export function transformPathD(dStr, m) {
  const tokens = String(dStr || "").match(/[a-zA-Z]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g) || [];
  let i = 0, cmd = "";
  let cx = 0, cy = 0, sx = 0, sy = 0;
  let lastCtrl = null, lastCtrlCmd = "";
  const out = [];
  const num = () => Number(tokens[i++]);

  while (i < tokens.length) {
    if (/^[a-zA-Z]$/.test(tokens[i])) { cmd = tokens[i]; i += 1; }
    if (!cmd) break;
    const rel = cmd >= "a" && cmd <= "z";
    const C = cmd.toUpperCase();
    if (C === "Z") { out.push("Z"); cx = sx; cy = sy; cmd = ""; lastCtrl = null; continue; }
    const countMap = { M: 2, L: 2, T: 2, H: 1, V: 1, Q: 4, S: 4, C: 6, A: 7 };
    const n = countMap[C];
    if (!n || i + n > tokens.length) break;
    const a = tokens.slice(i, i + n).map(Number); i += n;

    if (C === "M") {
      const x = (rel ? cx : 0) + a[0], y = (rel ? cy : 0) + a[1];
      cx = x; cy = y; sx = x; sy = y;
      const [tx, ty] = applyPt(m, x, y);
      out.push(`M${fmt(tx)} ${fmt(ty)}`);
      // 后续隐式参数对为 L
      cmd = rel ? "l" : "L";
      lastCtrl = null;
    } else if (C === "L") {
      const x = (rel ? cx : 0) + a[0], y = (rel ? cy : 0) + a[1];
      cx = x; cy = y;
      const [tx, ty] = applyPt(m, x, y);
      out.push(`L${fmt(tx)} ${fmt(ty)}`);
      lastCtrl = null;
    } else if (C === "H") {
      const x = rel ? cx + a[0] : a[0];
      cx = x;
      const [tx, ty] = applyPt(m, x, cy);
      out.push(`L${fmt(tx)} ${fmt(ty)}`);
      lastCtrl = null;
    } else if (C === "V") {
      const y = rel ? cy + a[0] : a[0];
      cy = y;
      const [tx, ty] = applyPt(m, cx, y);
      out.push(`L${fmt(tx)} ${fmt(ty)}`);
      lastCtrl = null;
    } else if (C === "C") {
      const x1 = (rel ? cx : 0) + a[0], y1 = (rel ? cy : 0) + a[1];
      const x2 = (rel ? cx : 0) + a[2], y2 = (rel ? cy : 0) + a[3];
      const x = (rel ? cx : 0) + a[4], y = (rel ? cy : 0) + a[5];
      const p1 = applyPt(m, x1, y1), p2 = applyPt(m, x2, y2), p = applyPt(m, x, y);
      out.push(`C${fmt(p1[0])} ${fmt(p1[1])} ${fmt(p2[0])} ${fmt(p2[1])} ${fmt(p[0])} ${fmt(p[1])}`);
      cx = x; cy = y; lastCtrl = [x2, y2]; lastCtrlCmd = "C";
    } else if (C === "S") {
      let x1 = cx, y1 = cy;
      if (lastCtrl && (lastCtrlCmd === "C" || lastCtrlCmd === "S")) { x1 = 2 * cx - lastCtrl[0]; y1 = 2 * cy - lastCtrl[1]; }
      const x2 = (rel ? cx : 0) + a[0], y2 = (rel ? cy : 0) + a[1];
      const x = (rel ? cx : 0) + a[2], y = (rel ? cy : 0) + a[3];
      const p1 = applyPt(m, x1, y1), p2 = applyPt(m, x2, y2), p = applyPt(m, x, y);
      out.push(`C${fmt(p1[0])} ${fmt(p1[1])} ${fmt(p2[0])} ${fmt(p2[1])} ${fmt(p[0])} ${fmt(p[1])}`);
      cx = x; cy = y; lastCtrl = [x2, y2]; lastCtrlCmd = "C";
    } else if (C === "Q") {
      const x1 = (rel ? cx : 0) + a[0], y1 = (rel ? cy : 0) + a[1];
      const x = (rel ? cx : 0) + a[2], y = (rel ? cy : 0) + a[3];
      const p1 = applyPt(m, x1, y1), p = applyPt(m, x, y);
      out.push(`Q${fmt(p1[0])} ${fmt(p1[1])} ${fmt(p[0])} ${fmt(p[1])}`);
      cx = x; cy = y; lastCtrl = [x1, y1]; lastCtrlCmd = "Q";
    } else if (C === "T") {
      let x1 = cx, y1 = cy;
      if (lastCtrl && (lastCtrlCmd === "Q" || lastCtrlCmd === "T")) { x1 = 2 * cx - lastCtrl[0]; y1 = 2 * cy - lastCtrl[1]; }
      const x = (rel ? cx : 0) + a[0], y = (rel ? cy : 0) + a[1];
      const p1 = applyPt(m, x1, y1), p = applyPt(m, x, y);
      out.push(`Q${fmt(p1[0])} ${fmt(p1[1])} ${fmt(p[0])} ${fmt(p[1])}`);
      cx = x; cy = y; lastCtrl = [x1, y1]; lastCtrlCmd = "Q";
    } else if (C === "A") {
      // 近似处理椭圆弧：变换终点并按矩阵缩放半径（MathJax 字形路径不含 A，保留兜底不丢点）
      const rx = a[0] * Math.hypot(m[0], m[1]), ry = a[1] * Math.hypot(m[2], m[3]);
      const x = (rel ? cx : 0) + a[5], y = (rel ? cy : 0) + a[6];
      const p = applyPt(m, x, y);
      out.push(`A${fmt(rx)} ${fmt(ry)} ${fmt(a[2])} ${a[3] ? 1 : 0} ${a[4] ? 1 : 0} ${fmt(p[0])} ${fmt(p[1])}`);
      cx = x; cy = y; lastCtrl = null;
    }
  }
  return out.join(" ");
}

function getAttr(tag, name) {
  const m = new RegExp(`\\b${name}\\s*=\\s*"([^"]*)"`).exec(tag) || new RegExp(`\\b${name}\\s*=\\s*'([^']*)'`).exec(tag);
  return m ? m[1] : null;
}

/**
 * 将公式 <g> 的内层 HTML 与外层 transform 信息烘焙为扁平 SVG。
 * @param {object} opts
 *   innerHtml: 最外层 <g> 内部 HTML（含 scale(1,-1) 等子组）
 *   outerTransform: 最外层 <g> 的 transform（形如 translate(tx,ty) scale(s)）
 *   viewBox: [vx, vy, vw, vh]（data-vb 声明的局部坐标 viewBox）
 *   defaultFill: 默认填充色
 * 返回 { svgCode, x, y, width, height }（节点左上角屏幕坐标与像素宽高，与原渲染严格一致）
 */
export function flattenMathGroupToSvg({ innerHtml, outerTransform, viewBox, defaultFill = "#1E293B" }) {
  const [vx, vy, vw, vh] = viewBox;
  const outerM = parseSvgTransform(outerTransform);
  // 外层屏幕左上角 = outerM 作用于 (vx, vy)，像素宽高 = vw * scaleX, vh * scaleY
  const topLeft = applyPt(outerM, vx, vy);
  const endPt = applyPt(outerM, vx + vw, vy + vh);
  const wPx = Math.max(2, Math.round(Math.abs(endPt[0] - topLeft[0]) * 100) / 100);
  const hPx = Math.max(2, Math.round(Math.abs(endPt[1] - topLeft[1]) * 100) / 100);

  // 内部点 p 经外层 outerM 后映射到屏幕 outerM(p)，映射到节点局部像素坐标为 outerM(p) - topLeft
  // 对任意内部矩阵 m（不含最外层 translate 偏移，最外层统一按 outerM 算），局部坐标 = outerM * m * p - topLeft
  // 即先做 reduce 平移平移矩阵 T0 = translate(-topLeft.x, -topLeft.y) * outerM，再乘内部相对矩阵
  const baseM = mul([1, 0, 0, 1, -topLeft[0], -topLeft[1]], outerM);

  const paths = [];
  const tokenRe = /<(\/?)(g|path|polygon|rect)\b([^>]*?)(\/?)>/gi;
  let mStack = [[...baseM]];
  const styleStack = [{ fill: defaultFill, stroke: "none" }];
  let tm;
  while ((tm = tokenRe.exec(innerHtml)) !== null) {
    const closing = tm[1] === "/";
    const tag = tm[2].toLowerCase();
    const attrs = tm[3] || "";
    const selfClose = tm[4] === "/";
    if (tag === "g") {
      if (closing) {
        if (mStack.length > 1) { mStack.pop(); styleStack.pop(); }
      } else {
        const parentM = mStack[mStack.length - 1];
        const localM = parseSvgTransform(getAttr(attrs, "transform"));
        mStack.push(mul(parentM, localM));
        const st = { ...styleStack[styleStack.length - 1] };
        const f = getAttr(attrs, "fill"), s = getAttr(attrs, "stroke");
        if (f) st.fill = f;
        if (s) st.stroke = s;
        styleStack.push(st);
      }
      continue;
    }
    if (closing || (!selfClose && tag !== "path")) {
      // non-self-closing path/polygon/rect handled by reading content separately if needed; MathJax uses self-closing
    }
    if (closing) continue;
    const parentM = mStack[mStack.length - 1];
    const st = { ...styleStack[styleStack.length - 1] };
    const f = getAttr(attrs, "fill"), s = getAttr(attrs, "stroke"), sw = getAttr(attrs, "stroke-width");
    if (f) st.fill = f;
    if (s) st.stroke = s;
    const localTransform = getAttr(attrs, "transform");
    const elemM = localTransform ? mul(parentM, parseSvgTransform(localTransform)) : parentM;

    if (tag === "path") {
      const d = getAttr(attrs, "d");
      if (d) {
        const nd = transformPathD(d, elemM);
        if (nd) {
          const fillAttr = st.stroke && st.stroke !== "none" ? 'fill="none"' : `fill="${st.fill || defaultFill}"`;
          const strokeAttr = st.stroke && st.stroke !== "none" ? ` stroke="${st.stroke}" stroke-width="${sw || 1}"` : ' stroke="none"';
          paths.push(`<path d="${nd}" ${fillAttr}${strokeAttr}/>`);
        }
      }
    } else if (tag === "polygon") {
      const pts = getAttr(attrs, "points") || "";
      const nums = pts.trim().split(/[\s,]+/).filter(Boolean).map(Number).filter(Number.isFinite);
      if (nums.length >= 4) {
        const cmds = [];
        for (let k = 0; k + 1 < nums.length; k += 2) {
          const [tx, ty] = applyPt(elemM, nums[k], nums[k + 1]);
          cmds.push(`${k === 0 ? "M" : "L"}${fmt(tx)} ${fmt(ty)}`);
        }
        cmds.push("Z");
        paths.push(`<path d="${cmds.join(" ")}" fill="${st.fill || defaultFill}" stroke="none"/>`);
      }
    } else if (tag === "rect") {
      const rx = Number(getAttr(attrs, "x") || 0), ry = Number(getAttr(attrs, "y") || 0);
      const rw = Number(getAttr(attrs, "width") || 0), rh = Number(getAttr(attrs, "height") || 0);
      if (rw > 0 && rh > 0) {
        const corners = [[rx, ry], [rx + rw, ry], [rx + rw, ry + rh], [rx, ry + rh]].map(([x, y]) => applyPt(elemM, x, y));
        const d = corners.map(([x, y], idx) => `${idx === 0 ? "M" : "L"}${fmt(x)} ${fmt(y)}`).join(" ") + " Z";
        paths.push(`<path d="${d}" fill="${st.fill || defaultFill}" stroke="none"/>`);
      }
    }
  }

  const svgCode = `<svg viewBox="0 0 ${wPx} ${hPx}" width="${wPx}" height="${hPx}" xmlns="http://www.w3.org/2000/svg">${paths.join("")}</svg>`;
  return {
    svgCode,
    x: Math.round(topLeft[0]),
    y: Math.round(topLeft[1]),
    width: Math.max(2, Math.round(wPx)),
    height: Math.max(2, Math.round(hPx)),
    pathCount: paths.length,
  };
}
