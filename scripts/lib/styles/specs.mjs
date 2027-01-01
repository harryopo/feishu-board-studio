// specs.mjs — 多风格设计规范注册表（token 来自顶级设计系统一手规范，全部过 WCAG 对比度契约与画板硬限制）
// 支持风格：
//   pure-arch（纯架构风，默认）/ editorial（diagram-design 编辑级）/ claude（Anthropic 暖纸语义）/
//   blueprint（工程蓝图）/ sketch（手绘铅笔）/ notion（Notion 极简柔和）
import { estWidth, snap4 } from "../geometry.mjs";
import { richWidth, measureMath } from "../math-tex.mjs";

export const STYLE_NAMES = ["pure-arch", "editorial", "claude", "blueprint", "sketch", "notion", "paper"];

// 2.5D 张量块立体厚度偏移（7px：既具立体感，又使外轮廓端口距正面边框 ≤8px 稳过 endpoint-detached 门禁）
export const TENSOR_DEPTH = { dx: 7, dy: 7 };

export function resolveStyleName(raw) {
  if (raw && STYLE_NAMES.includes(raw)) return raw;
  return "pure-arch";
}

// 节点尺寸预算（供 IR 布局前调用，保证文字/图标位置不互压且满足 validate-diagram 左对齐公式）
// paper 右上角角标预留宽度（尺寸预算与渲染器共用同一口径，保证文字与角标水平分离）
export function paperCornerSpace(n) {
  if (n.verdict || n.state) return 34;
  if (n.badge) return Math.max(40, Math.round(estWidth(n.badge, 14)) + 16);
  if (n.stackLabel) return Math.max(40, Math.round(estWidth(n.stackLabel, 14)) + 16);
  return 0;
}

// 紧凑纯文字卡尺寸（compact 开关专用）：去掉 glyph/左侧图标占位。
// 各卡 n.w 与自身内容宽成同一比例（n.w_i = K·reqW_ref_i），reqW_ref 口径与导出器
// nodeContentMetrics 一致（textW + 8 + cr）；K 取满足 1.13 真实字宽余量 + 两侧留白 + 角标的
// 统一系数，minW 兜底时同步抬 K，保证全图同比例、不虚胖也不溢出。
export function compactCardSizes(nodes, refLabelPx = 16, refNotePx = 14) {
  const ref = nodes.map((n) => {
    const labelW = n.label ? richWidth(n.label, refLabelPx, true) : 0;
    const subW = n.math ? measureMath(n.math, refNotePx).w * 1.08 : (n.note ? richWidth(n.note, refNotePx) : 0);
    const textW = Math.max(labelW, subW);
    let cr = 0;
    if (n.stackLabel) cr = Math.max(12, Math.round(estWidth(n.stackLabel, refNotePx)) + 4);
    else if (n.badge) cr = Math.max(12, Math.round(estWidth(n.badge, refNotePx)) + 4);
    else if (n.verdict || n.state) cr = 10;
    const isP = n.kind === "start" || n.kind === "end" || n.kind === "pill";
    const padX = isP ? 28 : 32;
    const reqWref = textW + 8 + cr;
    // 渲染所需宽：1.13 真实 Noto 字宽余量 + 两侧 padX + 角标
    const needed = 1.13 * textW + padX * 2 + cr;
    return { n, isP, reqWref, needed };
  });
  let K = Math.max(...ref.map((r) => (r.reqWref > 0 ? r.needed / r.reqWref : 1)));
  for (const r of ref) {
    const floor = r.isP ? 120 : 112;
    if (K * r.reqWref < floor) K = floor / r.reqWref;
  }
  return ref.map((r) => ({
    w: snap4(Math.round(K * r.reqWref)),
    h: (r.n.math || r.n.note) ? 72 : 56,
  }));
}

// 单卡尺寸（向后兼容入口，内部按等比例批算）
export function compactCardSize(n, refLabelPx = 15, refNotePx = 14) {
  return compactCardSizes([n], refLabelPx, refNotePx)[0];
}

export function styleNodeSize(n, style, kind) {
  if (kind === "sequence") return { w: snap4(208), h: 68 };
  if (n.kind === "op") return { w: 56, h: 56 };
  if (n.kind === "decision") return { w: 248, h: 148 };
  if (style === "paper") {
    const icon = Boolean(n.glyph || (n.hasExplicitIcon ?? (n.icon && n.icon !== "box")));
    const cs = paperCornerSpace(n);
    // 飞书 whiteboard-cli 用真实 Noto Sans 测宽，宽字母/M/W/括号组合比公式估算宽约 10~14%，预算统一加 13% 真实字宽余量
    const wf = (s, px, b = false) => richWidth(s, px, b) * 1.13;
    const noteTextW = n.math ? measureMath(n.math, 14).w * 1.08 : (n.note ? wf(n.note, 14) : 0);
    if (n.kind === "tensor") {
      const l1 = wf(n.label, 15, true) + (icon ? 30 : 0);
      const l2 = n.dims ? wf(n.dims, 14) : noteTextW;
      return { w: snap4(Math.max(112, Math.max(l1, l2) + 38 + cs)), h: (l2 > 0 ? 76 : 60) };
    }
    if (n.kind === "tokens") {
      const toks = Array.isArray(n.tokens) && n.tokens.length ? n.tokens : ["x1", "x2", "…", "xn"];
      const maxTok = Math.max(...toks.map((t) => wf(t, 14, true)));
      const cellW = snap4(Math.max(44, maxTok + 40));
      return { w: snap4(cellW * toks.length), h: 48 };
    }
    if (n.kind === "trapezoid") {
      const tw = Math.max(wf(n.label, 16, true) + (icon ? 34 : 0), noteTextW);
      return { w: snap4(Math.max(184, tw + 92 + cs * 0.5)), h: n.math || n.note ? 88 : 76 };
    }
    const isP = n.kind === "start" || n.kind === "end" || n.kind === "pill";
    if (isP) {
      const pw = wf(n.label, 16, true) + (icon ? 86 : 44) + cs;
      return { w: snap4(Math.max(164, pw)), h: 56 };
    }
    const l1 = wf(n.label, 16, true) + (icon ? 32 : 0);
    const textMax = Math.max(l1, noteTextW);
    const padX = icon ? 50 : 40;
    const mh = n.math ? measureMath(n.math, 14).h : 0;
    const baseH = (n.math || n.note) ? Math.max(72, Math.ceil((mh + 52) / 4) * 4) : 56;
    return { w: snap4(Math.max(140, textMax + padX + cs)), h: baseH };
  }
  const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";

  if (style === "claude") {
    if (isPill) return { w: snap4(Math.max(220, estWidth(n.label, 17) + 110)), h: 64 };
    const tw = estWidth(n.label, 17), nw = n.note ? estWidth(n.note, 14) : 0;
    return { w: snap4(Math.max(248, tw + 52, nw + 44)), h: n.note ? 116 : 96 };
  }
  if (isPill) {
    return { w: snap4(Math.max(216, estWidth(n.label, 17) + 116)), h: 64 };
  }
  if (style === "editorial") {
    // 文字主导 + 右上角小图标：标题宽 + 右侧图标与安全留白（≥72px）
    return { w: snap4(Math.max(252, Math.min(380, estWidth(n.label, 18) + 88, estWidth(n.note || "", 14) + 40))), h: n.note ? 88 : 72 };
  }
  if (style === "notion") {
    // 左侧 44px 图标底托 + 12px 间距 → 文字 x+72，校验器需右侧 ≥18px
    return { w: snap4(Math.max(260, Math.min(384, Math.max(estWidth(n.label, 17), n.note ? estWidth(n.note, 14) : 0) + 104))), h: n.note ? 88 : 76 };
  }
  // blueprint / sketch：左置图标，文字 x+68，沿用校验器余量公式
  return { w: snap4(Math.max(256, Math.min(384, Math.max(estWidth(n.label, 17), n.note ? estWidth(n.note, 14) : 0) + 104))), h: n.note ? 88 : 72 };
}

// 连线颜色与箭头尺寸配置（每个风格独立的色彩角色规则，非纯换色调）
export function edgeVisual(e, styleSpec, layout) {
  if (styleSpec.name === "paper") {
    if (e.style === "aux") return { stroke: "#64748B", width: 1.5, dash: "5 4", labelColor: "#475569", arrowLen: 10, halfW: 4.6 };
    if (e.style === "grad") return { stroke: "#B45309", width: 1.5, dash: "2.5 3", labelColor: "#92400E", arrowLen: 10, halfW: 4.6 };
    if (e.style === "link") return { stroke: "#2563EB", width: 1.9, dash: "", labelColor: "#1D4ED8", arrowLen: 11, halfW: 5 };
    return { stroke: "#334155", width: 1.7, dash: "", labelColor: "#334155", arrowLen: 11, halfW: 5 };
  }
  const targetNode = layout.nodes.find((n) => n.id === e.to);
  if (styleSpec.name === "editorial") {
    // diagram-design 色彩角色：默认蓝石灰 muted、外部 link 蓝 #2E5AA8、仅焦点链路用焦橘 accent
    if (e.style === "link" || e.role === "api") return { stroke: "#2E5AA8", width: 1.8, dash: "", labelColor: "#2E5AA8", arrowLen: 11, halfW: 5 };
    if (targetNode && (targetNode._effectiveFocus ?? targetNode.focus) && e.style === "main") return { stroke: "#BF4520", width: 2, dash: "", labelColor: "#BF4520", arrowLen: 11, halfW: 5 };
    return e.style === "aux"
      ? { stroke: "#4F5D75", width: 1.4, dash: "4 3", labelColor: "#4F5D75", arrowLen: 10, halfW: 4.8 }
      : { stroke: "#4F5D75", width: 1.8, dash: "", labelColor: "#4F5D75", arrowLen: 11, halfW: 5 };
  }
  if (styleSpec.name === "notion") {
    // Notion Clean：全图统一单一蓝色箭头
    return e.style === "aux"
      ? { stroke: "#3B82F6", width: 1.6, dash: "4 3", labelColor: "#2563EB", arrowLen: 11, halfW: 5 }
      : { stroke: "#3B82F6", width: 2, dash: "", labelColor: "#2563EB", arrowLen: 11, halfW: 5 };
  }
  if (styleSpec.name === "claude") {
    return e.style === "aux"
      ? { stroke: "#7A756E", width: 1.6, dash: "5 4", labelColor: "#5A5550", arrowLen: 11, halfW: 5.5 }
      : { stroke: "#5A5A5A", width: 2.2, dash: "", labelColor: "#4A4A4A", arrowLen: 12, halfW: 6 };
  }
  if (styleSpec.name === "blueprint") {
    return e.style === "aux"
      ? { stroke: "#5AA9D6", width: 1.5, dash: "6 4", labelColor: "#8FD8FF", arrowLen: 12, halfW: 5.5 }
      : { stroke: "#4CC3F0", width: 2.2, dash: "", labelColor: "#8FD8FF", arrowLen: 12, halfW: 5.5 };
  }
  if (styleSpec.name === "sketch") {
    return e.style === "aux"
      ? { stroke: "#6E675C", width: 1.6, dash: "5 4", labelColor: "#5E574B", arrowLen: 12, halfW: 6.5 }
      : { stroke: "#3D3A33", width: 2, dash: "", labelColor: "#3D3A33", arrowLen: 13, halfW: 7 };
  }
  return null; // 由 pure-arch 默认逻辑处理
}
