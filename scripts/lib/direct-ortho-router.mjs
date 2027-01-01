// direct-ortho-router.mjs — 「清晰直接优先」正交布线器（v2.12）
// 解决用户与真实论文审稿痛点：连线来回拐、正上方有直线不走偏绕 3 弯、反馈线绕 6 弯蛇皮走位、横穿邻卡。
// 核心原则（严格优先级）：
//  1. 弯折数最少（bend 权重远高于像素长度：能 0 弯不 1 弯、能 1 弯 L 不 2 弯 Z、能 2 弯 Z 不 3+ 弯绕圈）
//  2. 流向单调不折返（对主轴目标方向的逆向段重罚，杜绝「先右后左再右」的蛇皮回头）
//  3. 端口法向进出、末段 ≥20px、离角 ≥12px、零穿卡、零十字交叉、不压容器标题文字（extraObstacles）
//  4. 显式 0~3 弯模板候选全部收集后统一打分选优（绝不「先到先得」）；模板全失败才回退高转弯代价 A*
import { cleanRoute, pathIsClean } from "./paper-route-util.mjs";
import { canPlaceLabelOnPts } from "./label-place.mjs";
import { routeOrthoAStar } from "./ortho-astar.mjs";
import { TENSOR_DEPTH } from "./styles/specs.mjs";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function effRightX(n) {
  return n.kind === "tensor" ? n.x + n.w + TENSOR_DEPTH.dx : n.x + n.w;
}
export function effTopY(n) {
  return n.kind === "tensor" ? n.y - TENSOR_DEPTH.dy : n.y;
}

function portL(n, y) { const r = effRightX(n); void r; return [Math.round(n.x), Math.round(clamp(y, n.y + 12, n.y + n.h - 12))]; }
function portR(n, y) { return [Math.round(effRightX(n)), Math.round(clamp(y, n.y + 12, n.y + n.h - 12))]; }
function portT(n, x) { return [Math.round(clamp(x, n.x + 14, n.x + n.w - 14)), Math.round(effTopY(n))]; }
function portB(n, x) { return [Math.round(clamp(x, n.x + 14, n.x + n.w - 14)), Math.round(n.y + n.h)]; }

// 严格线段相交 / 折点压线检测（补足 pathIsClean 不查十字交叉、不查中间折点压在别的线中段的问题）
function segOverlapLen(a, b) {
  if (a[0][0] === a[1][0] && b[0][0] === b[1][0] && a[0][0] === b[0][0]) {
    return Math.min(Math.max(a[0][1], a[1][1]), Math.max(b[0][1], b[1][1])) - Math.max(Math.min(a[0][1], a[1][1]), Math.min(b[0][1], b[1][1]));
  }
  if (a[0][1] === a[1][1] && b[0][1] === b[1][1] && a[0][1] === b[0][1]) {
    return Math.min(Math.max(a[0][0], a[1][0]), Math.max(b[0][0], b[1][0])) - Math.max(Math.min(a[0][0], a[1][0]), Math.min(b[0][0], b[1][0]));
  }
  return 0;
}

function pointStrictlyInsideSeg(p, s, tol = 2) {
  const [x, y] = p;
  if (s[0][0] === s[1][0]) {
    const x0 = s[0][0], y0 = Math.min(s[0][1], s[1][1]), y1 = Math.max(s[0][1], s[1][1]);
    return Math.abs(x - x0) <= tol && y > y0 + tol && y < y1 - tol;
  }
  if (s[0][1] === s[1][1]) {
    const y0 = s[0][1], x0 = Math.min(s[0][0], s[1][0]), x1 = Math.max(s[0][0], s[1][0]);
    return Math.abs(y - y0) <= tol && x > x0 + tol && x < x1 - tol;
  }
  return false;
}

export function hasBadIntersections(pts, existingEdges = [], busBars = [], { fromBus = false, allowMerge = false } = {}) {
  const segs = [];
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i], b = pts[i + 1];
    if (Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5) continue;
    segs.push([a, b]);
  }
  const otherSegs = [];
  for (const e of existingEdges) {
    const p = e.points || [];
    for (let i = 0; i < p.length - 1; i += 1) otherSegs.push({ s: [p[i], p[i + 1]], fromBusGroup: Boolean(e.fromBus), id: e.id });
  }
  for (let i = 0; i < (busBars || []).length; i += 1) {
    const p = busBars[i].points || [];
    for (let j = 0; j < p.length - 1; j += 1) otherSegs.push({ s: [p[j], p[j + 1]], isBus: true, busIdx: i });
  }
  for (let i = 0; i < segs.length; i += 1) {
    const sa = segs[i];
    const aHoriz = Math.abs(sa[0][1] - sa[1][1]) < 1;
    for (let j = 0; j < otherSegs.length; j += 1) {
      const ob = otherSegs[j], sb = ob.s;
      const bHoriz = Math.abs(sb[0][1] - sb[1][1]) < 1;
      // 横竖交叉（含 T 字相交：端点落在对方线段内部也算交叉，除非显式允许汇流合并）
      if (aHoriz !== bHoriz) {
        const hSeg = aHoriz ? sa : sb, vSeg = aHoriz ? sb : sa;
        const hy = hSeg[0][1], hx0 = Math.min(hSeg[0][0], hSeg[1][0]), hx1 = Math.max(hSeg[0][0], hSeg[1][0]);
        const vx = vSeg[0][0], vy0 = Math.min(vSeg[0][1], vSeg[1][1]), vy1 = Math.max(vSeg[0][1], vSeg[1][1]);
        const inH = vx >= hx0 - 1 && vx <= hx1 + 1, inV = hy >= vy0 - 1 && hy <= vy1 + 1;
        const strictInH = vx > hx0 + 1 && vx < hx1 - 1, strictInV = hy > vy0 + 1 && hy < vy1 - 1;
        if (strictInH && strictInV) return true; // 内部十字交叉一律禁止
        if (inH && inV) {
          // 边界接触（如从母线垂下的支线起点在母线上）：仅允许 fromBus 候选的第 1 段起点接触母线，或目标公共端口汇集场景
          const touchIsBusStart = fromBus && i === 0 && ob.isBus && Math.abs(sa[0][0] - vx) <= 1.5 && Math.abs(sa[0][1] - hy) <= 1.5;
          // 若接触点恰好是已有某条线的终点或起点（如多源汇流汇聚进同一个端口），允许汇聚于同一点
          const isSharedEndpoint = (Math.hypot(sa[0][0] - vx, sa[0][1] - hy) <= 1.5 || Math.hypot(sa[1][0] - vx, sa[1][1] - hy) <= 1.5) &&
            (Math.hypot(sa[1][0] - sb[0][0], sa[1][1] - sb[0][1]) <= 1.5 || Math.hypot(sa[1][0] - sb[1][0], sa[1][1] - sb[1][1]) <= 1.5);
          if (!touchIsBusStart && !(allowMerge && isSharedEndpoint)) return true;
        }
      } else {
        const ov = segOverlapLen(sa, sb);
        if (ov > 4) return true;
      }
    }
  }
  // 中间折点落在别的线段内部（形成意外 T 字汇流视觉）也拒绝（允许 bus 支线的首点或允许汇聚场景）
  for (let k = 1; k < pts.length - 1; k += 1) {
    for (const ob of otherSegs) {
      if (ob.isBus && fromBus && k === 0) continue;
      if (pointStrictlyInsideSeg(pts[k], ob.s, 2)) {
        // 若该折点就是相邻另一端的合法端口汇聚点则放行，否则拒绝
        if (!allowMerge) return true;
      }
    }
  }
  return false;
}

function hitsExtraObstacles(pts, extraObstacles = [], fromId, toId) {
  if (!extraObstacles || !extraObstacles.length) return false;
  for (let i = 0; i < pts.length - 1; i += 1) {
    const a = pts[i], b = pts[i + 1];
    for (const ob of extraObstacles) {
      if (ob.skipForFrom && ob.skipForFrom === fromId) continue;
      if (ob.skipForTo && ob.skipForTo === toId) continue;
      // 线段与障碍盒有正面积重叠（不把仅贴边擦过算撞，留 2px 余量）
      const ax0 = Math.min(a[0], b[0]), ax1 = Math.max(a[0], b[0]);
      const ay0 = Math.min(a[1], b[1]), ay1 = Math.max(a[1], b[1]);
      const bx0 = ob.x + 2, bx1 = ob.x + ob.w - 2, by0 = ob.y + 2, by1 = ob.y + ob.h - 2;
      if (ax1 > bx0 && ax0 < bx1 && ay1 > by0 && ay0 < by1) return true;
    }
  }
  return false;
}

// 生成覆盖 0~3 弯的正交路径模板（全部精确起止于边框、法向进出，不留悬空）
export function genOrthoCandidates(s, t, opts = {}) {
  const scx = Math.round(s.x + s.w / 2), scy = Math.round(s.y + s.h / 2);
  const tcx = Math.round(t.x + t.w / 2), tcy = Math.round(t.y + t.h / 2);
  const sR = effRightX(s), sB = s.y + s.h, sT = effTopY(s);
  const tR = effRightX(t), tB = t.y + t.h, tT = effTopY(t);
  const minGap = Number(opts.corridorGap) || 36;
  const cands = [];
  const push = (pts) => cands.push(cleanRoute(pts));

  // —— 0 弯：在公共重叠投影区间内取直连通道（不强行死磕中心 x/y，避免差几像素就拐小碎步） ——
  const hOverlapL = Math.max(s.x, t.x) + 14, hOverlapR = Math.min(sR, tR) - 14;
  if (hOverlapL <= hOverlapR) {
    const vx = clamp(scx, hOverlapL, hOverlapR);
    if (sB <= tT + 2) push([[vx, sB], [vx, tT]]);
    if (sT >= tB - 2) push([[vx, sT], [vx, tB]]);
  }
  const vOverlapT = Math.max(s.y, t.y) + 14, vOverlapB = Math.min(sB, tB) - 14;
  if (vOverlapT <= vOverlapB) {
    const hy = clamp(scy, vOverlapT, vOverlapB);
    if (sR <= t.x + 2) push([[sR, hy], [t.x, hy]]);
    if (s.x >= tR - 2) push([[s.x, hy], [tR, hy]]);
  }

  // —— 1 弯 L 型：源水平出（左右法向）-> 拐角 (txIn, scy) -> 垂直进目标顶/底 ——
  const targetXIn = [tcx, clamp(scx, t.x + 16, t.x + t.w - 16), t.x + Math.round(t.w * 0.28), t.x + Math.round(t.w * 0.72)];
  for (const fromLeft of [false, true]) {
    const p0 = fromLeft ? portL(s, scy) : portR(s, scy);
    for (const tx of targetXIn) {
      // 右端口出须向右走（tx >= p0.x - 4），左端口出须向左走（tx <= p0.x + 4）
      if ((!fromLeft && tx < p0[0] - 4) || (fromLeft && tx > p0[0] + 4)) continue;
      // 进目标顶（从上方下进）：要求 scy <= tT - 16；进目标底（从下方上入）：scy >= tB + 16
      if (scy <= tT - 16) push([p0, [tx, scy], [tx, tT]]);
      if (scy >= tB + 16) push([p0, [tx, scy], [tx, tB]]);
    }
  }
  // 1 弯 L 型：源垂直出（顶底法向）-> 拐角 (scx, tyIn) -> 水平进目标左/右
  const targetYIn = [tcy, clamp(scy, t.y + 16, t.y + t.h - 16)];
  for (const fromTop of [false, true]) {
    const p0 = fromTop ? portT(s, scx) : portB(s, scx);
    for (const ty of targetYIn) {
      if ((!fromTop && ty < p0[1] - 4) || (fromTop && ty > p0[1] + 4)) continue;
      if (scx <= t.x - 16) push([p0, [scx, ty], [t.x, ty]]);
      if (scx >= tR + 16) push([p0, [scx, ty], [tR, ty]]);
    }
  }

  // —— 2 弯 Z 型 / U 型：源左/右出 -> 竖直桥接 mx -> 目标左/右进 ——
  const horizBridgeX = [];
  if (sR <= t.x) {
    const span = Math.max(8, t.x - sR);
    for (const f of [0.35, 0.5, 0.65]) horizBridgeX.push(Math.round(sR + span * f));
    horizBridgeX.push(Math.round(t.x - minGap), Math.round(sR + minGap));
  }
  if (s.x >= tR) {
    const span = Math.max(8, s.x - tR);
    for (const f of [0.35, 0.5, 0.65]) horizBridgeX.push(Math.round(s.x - span * f));
    horizBridgeX.push(Math.round(s.x - minGap), Math.round(tR + minGap));
  }
  // 外侧走廊（左外、右外）：最近干净通道优先
  for (const off of [minGap + 8, minGap + 28, minGap + 52, minGap + 84]) {
    horizBridgeX.push(Math.round(Math.min(s.x, t.x) - off));
    horizBridgeX.push(Math.round(Math.max(sR, tR) + off));
  }
  const srcSideOut = (t.x >= sR - 8) ? [portR(s, scy), portL(s, scy)] : (s.x >= tR + 8 ? [portL(s, scy), portR(s, scy)] : [portL(s, scy), portR(s, scy)]);
  const dstSideIn = (s.x < t.x) ? [portL(t, tcy), portR(t, tcy)] : [portR(t, tcy), portL(t, tcy)];
  const srcYChoices = [scy, clamp(tcy, s.y + 14, sB - 14)];
  const dstYChoices = [tcy, clamp(scy, t.y + 14, tB - 14)];
  for (const mx of horizBridgeX) {
    for (let i = 0; i < srcSideOut.length; i += 1) {
      const p0 = srcSideOut[i];
      // 端口水平出方向检查：左端口必须 mx <= p0.x，右端口必须 mx >= p0.x
      const isLeftPort = i > 0 && srcSideOut.length > 1 ? p0[0] === s.x : (srcSideOut.length === 1 && p0[0] === s.x);
      if ((p0[0] === s.x && mx > p0[0] - 6) || (p0[0] !== s.x && mx < p0[0] + 6)) continue;
      void isLeftPort;
      for (const p3 of dstSideIn) {
        const targetYs = (dstYChoices.includes(p3[1]) ? [p3[1]] : [p3[1], tcy]);
        for (const ty of targetYs) {
          // 目标端口 x 位置不变，末段从 mx 水平走进目标端口 x（须方向朝卡：目标左端口要求 mx <= t.x，右端口要求 mx >= tR）
          if (p3[0] === t.x && mx > t.x - 6) continue;
          if (p3[0] === tR && mx < tR + 6) continue;
          push([p0, [mx, p0[1]], [mx, ty], [p3[0], ty]]);
        }
      }
    }
    void srcYChoices;
  }

  // 2 弯 Z 型：源顶/底出 -> 水平桥接 my -> 目标顶/底进（跨行 Z 型主力）
  const vertBridgeY = [];
  if (sB <= tT) {
    const span = Math.max(8, tT - sB);
    for (const f of [0.3, 0.45, 0.6, 0.75]) vertBridgeY.push(Math.round(sB + span * f));
  }
  if (sT >= tB) {
    const span = Math.max(8, sT - tB);
    for (const f of [0.3, 0.45, 0.6, 0.75]) vertBridgeY.push(Math.round(sT - span * f));
  }
  for (const off of [minGap + 8, minGap + 28, minGap + 56, minGap + 92]) {
    vertBridgeY.push(Math.round(Math.min(sT, tT) - off));
    vertBridgeY.push(Math.round(Math.max(sB, tB) + off));
  }
  const srcVertOut = (tT >= sB - 8) ? [portB(s, scx), portT(s, scx)] : [portT(s, scx), portB(s, scx)];
  const dstVertIn = (sT >= tB - 8) ? [portT(t, tcx), portB(t, tcx)] : [portB(t, tcx), portT(t, tcx)];
  const extraTopX = opts.extraPortX || [];
  for (const p0 of srcVertOut) {
    for (const p3 of dstVertIn) {
      for (const my of vertBridgeY) {
        if (p0[1] === sB && my < sB + 12) continue; // 底端口向下出
        if (p0[1] === sT && my > sT - 12) continue; // 顶端口向上出
        const txTarget = p3[0];
        if (p3[1] === tT && my > tT - 12) continue; // 须从目标顶上方进入
        if (p3[1] === tB && my < tB + 12) continue; // 须从目标底下方进入
        push([p0, [p0[0], my], [txTarget, my], p3]);
      }
    }
  }
  void extraTopX;

  // —— 3 弯外环拱型（左外环+顶部拱进目标顶、右外环+顶部拱进目标顶、底部外环等） ——
  // 用于目标左端口被同行邻卡挡住时的干净顶入回路，规整大方，杜绝绕 5~6 弯蛇皮
  for (const off of [minGap + 8, minGap + 28, minGap + 56, minGap + 96]) {
    const chL = Math.round(Math.min(s.x, t.x) - off);
    const chR = Math.round(Math.max(sR, tR) + off);
    // 左侧外通道 + 顶部拱到目标顶
    const archYTop = Math.round(Math.min(sT, tT) - off * 0.85);
    push([portL(s, scy), [chL, scy], [chL, archYTop], [tcx, archYTop], [tcx, tT]]);
    // 右侧外通道 + 顶部拱到目标顶
    push([portR(s, scy), [chR, scy], [chR, archYTop], [tcx, archYTop], [tcx, tT]]);
    // 左侧外通道 + 底部拱到目标底
    const archYBot = Math.round(Math.max(sB, tB) + off * 0.85);
    push([portL(s, scy), [chL, scy], [chL, archYBot], [tcx, archYBot], [tcx, tB]]);
    push([portR(s, scy), [chR, scy], [chR, archYBot], [tcx, archYBot], [tcx, tB]]);
  }

  // 去重
  const seen = new Set(), uniq = [];
  for (const c of cands) {
    if (c.length < 2) continue;
    const key = JSON.stringify(c);
    if (!seen.has(key)) { seen.add(key); uniq.push(c); }
  }
  return uniq;
}

export function scoreOrthoPath(pts, s, t, labelW = 0) {
  const clean = cleanRoute(pts);
  const bends = Math.max(0, clean.length - 2);
  let len = 0, backLen = 0, maxHRun = 0, maxVRun = 0;
  const dx = (t.x + t.w / 2) - (s.x + s.w / 2), dy = (t.y + t.h / 2) - (s.y + s.h / 2);
  const horizDominant = Math.abs(dx) > Math.abs(dy) * 0.9;
  for (let i = 0; i < clean.length - 1; i += 1) {
    const a = clean[i], b = clean[i + 1];
    const sx = b[0] - a[0], sy = b[1] - a[1];
    const segL = Math.abs(sx) + Math.abs(sy);
    len += segL;
    if (Math.abs(sy) < 1) {
      maxHRun = Math.max(maxHRun, Math.abs(sx));
      if (horizDominant && Math.sign(sx) !== Math.sign(dx) && Math.sign(dx) !== 0) backLen += Math.abs(sx);
    } else {
      maxVRun = Math.max(maxVRun, Math.abs(sy));
      if (!horizDominant && Math.sign(sy) !== Math.sign(dy) && Math.sign(dy) !== 0) backLen += Math.abs(sy);
    }
  }
  // 标签友好度：有标签的边需要有足够长的横段或竖段挂标签，避免标签被迫漂到远处别的横段上
  let labelPenalty = 0;
  if (labelW > 0) {
    if (maxHRun < labelW + 16 && maxVRun < 42) labelPenalty = 650;
  }
  // 末端直段过短的额外厌恶（尽管 pathIsClean 保证 >=20，稍长一点更舒展）
  return bends * 1200 + backLen * 2.4 + len + labelPenalty;
}

export function chooseDirectOrtho(s, t, allNodes, existingEdges = [], busBars = [], opts = {}) {
  const prefRaw = opts.preferred || [];
  const genRaw = genOrthoCandidates(s, t, opts);
  const labelW = s && t && opts.label ? Number(opts.labelWidth || 44) : 0;
  const pool = [];
  const seen = new Set();
  const addPool = (raw, bonus) => {
    const pts = cleanRoute(raw);
    if (!pts || pts.length < 2) return;
    const key = JSON.stringify(pts);
    if (seen.has(key)) return;
    seen.add(key);
    pool.push({ pts, bonus });
  };
  for (const c of prefRaw) addPool(c, -240);
  for (const c of genRaw) addPool(c, 0);

  const routeLabelW = (opts.label || opts.labelWidth > 0) ? (opts.labelWidth || 48) : 0;
  const tmplCands = [];
  for (const item of pool) {
    const { pts } = item;
    if (!pathIsClean(pts, allNodes, s.id, t.id, existingEdges, busBars)) continue;
    if (hasBadIntersections(pts, existingEdges, busBars, { fromBus: Boolean(opts.fromBus), allowMerge: Boolean(opts.allowMerge) })) continue;
    if (hitsExtraObstacles(pts, opts.extraObstacles, s.id, t.id)) continue;
    const sc = scoreOrthoPath(pts, s, t, routeLabelW) + item.bonus;
    tmplCands.push({ pts, sc, fromAStar: false });
  }
  // 标签感知选优：带标签的边不能只图 0 弯最短而挤进塞不下标签的窄缝（H2 卡片外扩 8px + H1 不压线），
  // 在排序后的候选里优先选「真实能通过标签硬约束落位」的最少弯路径。
  const pickWithLabel = (cands) => {
    if (!cands.length) return null;
    const sorted = [...cands].sort((a, b) => a.sc - b.sc);
    if (!routeLabelW) return sorted[0];
    const limit = Math.min(sorted.length, 32);
    for (let i = 0; i < limit; i += 1) {
      if (canPlaceLabelOnPts(sorted[i].pts, routeLabelW, allNodes, existingEdges, busBars, opts.zones || [])) {
        return { ...sorted[i], labelFits: true };
      }
    }
    return sorted[0];
  };
  let best = pickWithLabel(tmplCands);
  if (best && best.labelFits !== false && best.sc < (opts.earlyAcceptBelow || Infinity)) return best.pts;
  // 显式模板全失败（或结果不够好且允许 A*）时，走高转弯惩罚 A* 网格避障寻路，并同样过严格交叉与标签终检
  if (opts.useAStar !== false) {
    const astarTries = [
      { bendPenalty: 150, margin: 200 },
      { bendPenalty: 110, margin: 320, relaxed: true },
      { bendPenalty: 80, margin: 480, relaxed: true },
    ];
    const aCands = [];
    for (const at of astarTries) {
      const pts = routeOrthoAStar(s, t, allNodes, existingEdges, { ...at, busBars });
      if (!pts) continue;
      const c = cleanRoute(pts);
      if (!pathIsClean(c, allNodes, s.id, t.id, existingEdges, busBars)) continue;
      if (hasBadIntersections(c, existingEdges, busBars, { fromBus: Boolean(opts.fromBus), allowMerge: Boolean(opts.allowMerge) })) continue;
      if (hitsExtraObstacles(c, opts.extraObstacles, s.id, t.id)) continue;
      const sc = scoreOrthoPath(c, s, t, routeLabelW) + 400; // A* 无模板规整先加少量惩罚，同等条件模板胜
      aCands.push({ pts: c, sc, fromAStar: true });
      const aBest = pickWithLabel(aCands);
      if (aBest && aBest.labelFits !== false && c.length - 2 <= 3 && aBest.sc < 6000) break;
    }
    const aBest = pickWithLabel(aCands);
    if (aBest && (!best || aBest.sc < best.sc || (best.labelFits === false && aBest.labelFits === true))) best = aBest;
  }
  return best ? best.pts : null;
}

