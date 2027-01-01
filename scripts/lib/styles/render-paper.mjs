// render-paper.mjs — 学术论文范式（paper）渲染器 v2（对标 NeurIPS 2025 风格指南 + PaperVizAgent + FigGenie 3,274 张顶会首图统计）
// 核心升级（均有语料依据）：
//  - 纯排版学术模块为默认（model-anatomy 66% 无图标）；仅显式写 icon 时绘制 IconPark 单色图标；圆角给模块(rx=8)，直角给数据/张量/方格(rx=0~2)
//  - 学术图元：2.5D tensor 特征图块（顶/侧面同色明度 polygon，直角正面 data-box，dims 尺寸标注）、trapezoid 梯形编码/解码块（对称 taper）、
//    tokens 等宽方格条（外框单 rect + 分隔线 + 格内文字，零 nodeOverlap）、op 圆算子（⊗ 等无字体字形自动走 LaTeX 矢量公式）
//  - 行内 LaTeX 数学：label/note/dims 内 $...$ 与文字共基线混排；节点 math 字段独立公式行；变量自动衬线斜体 Computer Modern 轮廓
//  - 训练状态与裁决标记：state=frozen（雪花 snowflake）/ trainable（火焰 fire），verdict=good(✓)/bad(✗)/star(★)，badge 自定义短标签，stackLabel/repeat ×N
//  - 五套学术色板：neurips（Soft Tech Pastels）/ office（FigGenie AI 首选 office-pastel）/ state（frozen-trainable 蓝训灰冻杏新）/
//    verdict（对比图：灰 prior、蓝 ours、红✗绿✓）/ grayscale（黑白打印安全 + 学术蓝单焦点）
import { estWidth, escapeXml, arrowHead, segHitsRect } from "../geometry.mjs";
import { resolveIcon, iconTag } from "../icons.mjs";
import { renderRich, renderMath, measureMath, richWidth } from "../math-tex.mjs";
import { paperCornerSpace, TENSOR_DEPTH } from "./specs.mjs";
import { DUOTONE_PALETTES, buildJournalSemantics, resolveSemanticRole, normalizeColorRole } from "../semantic-color.mjs";
import { layerArrowSvg } from "../layer-arrows.mjs";
import { renderGlyphSvg } from "../glyphs.mjs";

// 每套色板严格 ≤5 种模块底色 + 1 种焦点底色（确保 rect 语义填充色总数 ≤7 门禁裕量）
const PALETTES = {
  neurips: {
    tints: {
      blue: { fill: "#E6F1FD", stroke: "#5B8DEF" },
      cream: { fill: "#FBF4E4", stroke: "#C7A157" },
      mint: { fill: "#E4F5EC", stroke: "#3F9E74" },
      lavender: { fill: "#F0ECFA", stroke: "#8E76CC" },
      neutral: { fill: "#F3F5F7", stroke: "#8A97A6" },
    },
    focus: { fill: "#FEF3E2", stroke: "#C2610C" },
    labelColor: "#1E293B", noteColor: "#475569", focusLabel: "#7C2D12", focusNote: "#9A3412",
    zoneStrokes: ["#7FA8F5", "#B39DDB", "#C7A157", "#5BB892"],
    zoneTexts: ["#2F5EA8", "#6D4FB0", "#8A6420", "#2B7A57"],
  },
  office: {
    tints: {
      blue: { fill: "#DEEBF7", stroke: "#5B9BD5" },
      cream: { fill: "#FFF2CC", stroke: "#BF9000" },
      mint: { fill: "#E2F0D9", stroke: "#70AD47" },
      lavender: { fill: "#D9D2E9", stroke: "#8064A2" },
      neutral: { fill: "#FBE5D6", stroke: "#ED7D31" }, // office 的 neutral 槽即第 5 色桃橙（office 家族第 5 常用填充）
    },
    focus: { fill: "#FBE5D6", stroke: "#C55A11" },
    labelColor: "#1E293B", noteColor: "#475569", focusLabel: "#7C2D12", focusNote: "#9A3412",
    zoneStrokes: ["#5B9BD5", "#8064A2", "#BF9000", "#70AD47"],
    zoneTexts: ["#2E5B8A", "#6D4FB0", "#8A6420", "#2B7A57"],
  },
  state: {
    tints: {
      blue: { fill: "#DEEBF7", stroke: "#4472C4" },       // trainable 蓝
      neutral: { fill: "#E7E6E6", stroke: "#7F7F7F" },    // frozen 灰
      cream: { fill: "#FFF2CC", stroke: "#BF9000" },
      mint: { fill: "#E2F0D9", stroke: "#70AD47" },
      lavender: { fill: "#D9D2E9", stroke: "#8064A2" },
    },
    focus: { fill: "#FBE5D6", stroke: "#ED7D31" },        // new block 杏橙
    labelColor: "#1E293B", noteColor: "#475569", focusLabel: "#7C2D12", focusNote: "#9A3412",
    zoneStrokes: ["#5B9BD5", "#7F7F7F", "#ED7D31", "#70AD47"],
    zoneTexts: ["#2E5B8A", "#4B5563", "#9A4A0A", "#2B7A57"],
  },
  verdict: {
    tints: {
      blue: { fill: "#DEEBF7", stroke: "#4472C4" },       // ours 蓝
      neutral: { fill: "#F2F2F2", stroke: "#7F7F7F" },    // prior 灰
      cream: { fill: "#FFF2CC", stroke: "#BF9000" },
      mint: { fill: "#E2F0D9", stroke: "#548235" },       // right 绿
      lavender: { fill: "#F8D7DA", stroke: "#C00000" },   // wrong 红浅底（深字保证对比度）
    },
    focus: { fill: "#DEEBF7", stroke: "#2B5CB8" },
    labelColor: "#1E293B", noteColor: "#475569", focusLabel: "#1E3A8A", focusNote: "#1D4ED8",
    zoneStrokes: ["#9CA3AF", "#4472C4", "#7FA8F5", "#5BB892"],
    zoneTexts: ["#4B5563", "#1D4ED8", "#2F5EA8", "#2B7A57"],
  },
  // grayscale 升级为纯正黑白灰（严格 R=G=B 零偏色）：多档中性灰阶 tint + 深墨黑粗框焦点，灰度/黑白打印 100% 安全
  grayscale: {
    tints: {
      blue: { fill: "#FFFFFF", stroke: "#525252" },
      cream: { fill: "#F7F7F7", stroke: "#525252" },
      mint: { fill: "#ECECEC", stroke: "#525252" },
      lavender: { fill: "#F2F2F2", stroke: "#525252" },
      neutral: { fill: "#E6E6E6", stroke: "#3F3F3F" },
    },
    focus: { fill: "#E4E4E4", stroke: "#181818" },
    labelColor: "#181818", noteColor: "#3F3F3F", focusLabel: "#090909", focusNote: "#262626",
    zoneStrokes: ["#A1A1A1", "#A1A1A1", "#A1A1A1", "#A1A1A1"],
    zoneTexts: ["#3F3F3F", "#3F3F3F", "#3F3F3F", "#3F3F3F"],
  },
  // nature：NPG（Nature Publishing Group）科研配色，色值灵感源自 Nature Reviews Cancer（开源项目 ggsci 的 npg 色板），淡化做底、加深描边
  nature: {
    multiHue: true,
    tints: {
      blue: { fill: "#E1F3F8", stroke: "#2C8AA3" },       // 源 #4DBBD5 天青
      mint: { fill: "#D6F0EC", stroke: "#00876F" },        // 源 #00A087 翡翠绿
      lavender: { fill: "#E8EAF1", stroke: "#3C5488" },    // 源 #3C5488 藏蓝
      cream: { fill: "#FDEBE5", stroke: "#D97955" },       // 源 #F39B7F 杏粉
      neutral: { fill: "#F1EDE9", stroke: "#7E6148" },     // 源 #B09C85 沙棕
    },
    focus: { fill: "#FDEBE8", stroke: "#E64B35" },         // NPG 标志性朱红 #E64B35 作焦点
    labelColor: "#1E293B", noteColor: "#475569", focusLabel: "#7F1D1D", focusNote: "#991B1B",
    zoneStrokes: ["#4DBBD5", "#00A087", "#3C5488", "#B09C85"],
    zoneTexts: ["#1F6E82", "#00735E", "#3C5488", "#7E6148"],
  },
  // nature-schematic：Nature 风科研示意图（schematic-figure 路线，对照 lgwrightlab/schematic-figure 262 星）
  // 细描边（0.9pt 等效）、淡彩分区带（低饱和浅底 + 无重边）、去阴影去渐变；配 fontFamily:"sans"（Arial/Helvetica + 微软雅黑）
  "nature-schematic": {
    thinStroke: 0.9,
    edgeWidth: 1.0,
    zoneStrokeWidth: 0.9,
    tints: {
      blue: { fill: "#EEF4FA", stroke: "#7C9DB8" },
      mint: { fill: "#EDF5F1", stroke: "#7FAE97" },
      lavender: { fill: "#F0F1F7", stroke: "#8B93B8" },
      cream: { fill: "#F7F1E8", stroke: "#B8A684" },
      neutral: { fill: "#F2F3F5", stroke: "#9AA3AD" },
    },
    focus: { fill: "#FBEDE9", stroke: "#C0563B" },
    labelColor: "#1F2937", noteColor: "#5B6573", focusLabel: "#7F1D1D", focusNote: "#991B1B",
    zoneStrokes: ["#9DB8CC", "#A9C7B8", "#B9B3D6", "#C9BC9F"],
    zoneTexts: ["#3F5A70", "#3F6B5C", "#4A4F7A", "#7A6A45"],
  },
  // science：AAAS（Science）科技配色，色值灵感源自 ggsci aaas 色板的安全子集（避开 ΔE 接近的蓝紫对），焦点用 Science 正红
  science: {
    multiHue: true,
    tints: {
      blue: { fill: "#E9EBF3", stroke: "#3B4992" },        // 源 #3B4992 靛蓝
      mint: { fill: "#DBEFE5", stroke: "#008B45" },        // 源 #008B45 绿
      cream: { fill: "#DBEEED", stroke: "#008280" },       // 源 #008280 青
      lavender: { fill: "#EEE6F0", stroke: "#631879" },    // 源 #631879 紫
      neutral: { fill: "#EBEBEB", stroke: "#6B6B6B" },     // 源 #808180 灰
    },
    focus: { fill: "#FBEAEA", stroke: "#E00000" },         // 源 #EE0000 正红焦点
    labelColor: "#1E293B", noteColor: "#475569", focusLabel: "#7F0000", focusNote: "#991B1B",
    zoneStrokes: ["#3B4992", "#008B45", "#008280", "#808180"],
    zoneTexts: ["#3B4992", "#006B36", "#006B6A", "#4B5563"],
  },
  // jama：JAMA（美国医学会杂志）色板，经 Machado 色盲模型模拟在绿盲/红盲/蓝黄盲下均无冲突，色值源自 ggsci jama
  jama: {
    multiHue: true,
    tints: {
      blue: { fill: "#D6F0F8", stroke: "#008AB5" },        // 源 #00A1D5 天蓝
      mint: { fill: "#E4EFEA", stroke: "#4E8C70" },        // 源 #79AF97 豆绿
      cream: { fill: "#F9EBDD", stroke: "#C47025" },       // 源 #DF8F44 暖橙
      lavender: { fill: "#EAE9F1", stroke: "#6A6599" },    // 源 #6A6599 紫灰
      neutral: { fill: "#E1E4E6", stroke: "#374E55" },     // 源 #374E55 深青灰
    },
    focus: { fill: "#F8E7E7", stroke: "#B24745" },         // 源 #B24745 砖红焦点（与蓝明度差大，色盲可辨）
    labelColor: "#1E293B", noteColor: "#475569", focusLabel: "#6B2321", focusNote: "#7F1D1D",
    zoneStrokes: ["#00A1D5", "#79AF97", "#DF8F44", "#374E55"],
    zoneTexts: ["#0082AD", "#3F735C", "#A85B18", "#374E55"],
  },
  // okabe-ito：Okabe & Ito 色盲通用设计色板（Wong 2011 Nature Methods 推荐），红绿色盲模拟最小色差最高
  "okabe-ito": {
    multiHue: true,
    tints: {
      blue: { fill: "#DDF0FB", stroke: "#2A86BD" },        // 源 #56B4E9 天蓝
      mint: { fill: "#D9F0EA", stroke: "#007F5C" },        // 源 #009E73 蓝绿
      cream: { fill: "#FBEED1", stroke: "#B57B00" },       // 源 #E69F00 橙（深金棕描边防浅）
      lavender: { fill: "#F6E7EF", stroke: "#A64D82" },    // 源 #CC79A7 紫红
      neutral: { fill: "#DEEDF5", stroke: "#0072B2" },     // 源 #0072B2 深蓝
    },
    focus: { fill: "#FCE9E3", stroke: "#D55E00" },         // 源 #D55E00 朱橙焦点（蓝橙互补，色盲安全）
    labelColor: "#1E293B", noteColor: "#475569", focusLabel: "#7C2D12", focusNote: "#9A3412",
    zoneStrokes: ["#56B4E9", "#009E73", "#E69F00", "#0072B2"],
    zoneTexts: ["#1D6A96", "#006B4C", "#8A5E00", "#005D94"],
  },
};
// 三套内置单色明度纯度梯度色板（Monochromatic：同一色相不同明度/纯度，灰度打印仍有自然层次）
PALETTES["mono-blue"] = generateMonochromePalette("#1D4ED8");
PALETTES["mono-teal"] = generateMonochromePalette("#0F766E");
PALETTES["mono-violet"] = generateMonochromePalette("#6D28D9");

function hexToHsl(hex) {
  const h = String(hex || "#2563EB").replace(/^#/, "");
  const full = h.length === 3 ? h.split("").map((c) => c + c).join("") : h.padEnd(6, "0");
  const r = parseInt(full.slice(0, 2), 16) / 255, g = parseInt(full.slice(2, 4), 16) / 255, b = parseInt(full.slice(4, 6), 16) / 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let hh = 0, s = 0; const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) hh = ((g - b) / d + (g < b ? 6 : 0)); else if (max === g) hh = (b - r) / d + 2; else hh = (r - g) / d + 4;
    hh *= 60;
  }
  return [hh, s, l];
}

function hslToHex(h, s, l) {
  h = ((h % 360) + 360) % 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2;
  let r = 0, g = 0, b = 0;
  if (h < 60) [r, g, b] = [c, x, 0]; else if (h < 120) [r, g, b] = [x, c, 0]; else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c]; else if (h < 300) [r, g, b] = [x, 0, c]; else [r, g, b] = [c, 0, x];
  return "#" + [r + m, g + m, b + m].map((v) => Math.round(v * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
}

function relLuminanceHex(hex) {
  const s = hex.replace("#", "");
  const ch = [0, 2, 4].map((i) => {
    const c = parseInt(s.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

function wcagContrastRatio(hex1, hex2) {
  const l1 = relLuminanceHex(hex1), l2 = relLuminanceHex(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

// 深色焦点块自适应压暗：保持色相 H 与饱和度不变，逐步降低 HSL 明度直到白字对比度 ≥6.2（覆盖亮青/亮黄/亮绿等高亮度主色）
function ensureDarkFocusFill(h, sat, initL, targetRatio = 6.2) {
  let l = initL;
  let hex = hslToHex(h, sat, l);
  for (let i = 0; i < 60 && wcagContrastRatio(hex, "#FFFFFF") < targetRatio; i += 1) {
    l = Math.max(0.08, l - 0.012);
    hex = hslToHex(h, sat, l);
    if (l <= 0.081) break;
  }
  return hex;
}

// 任意主色生成同色系「明度纯度梯度」色板（Monochromatic Tints & Tones）：
// Tint = 加白（高明度做卡片底色，保证深字可读）；Shade = 加深（低明度做边框与焦点粗线）；Tone = 加灰（中性过渡槽）。
export function generateMonochromePalette(hex) {
  let raw = String(hex || "#2563EB").trim();
  if (!raw.startsWith("#")) raw = "#" + raw;
  if (!/^#[0-9a-fA-F]{6}$/.test(raw)) raw = "#2563EB";
  const [h, s0] = hexToHsl(raw);
  // 若主色本身极灰（饱和度 <0.12），退化为纯正灰阶梯度而非硬加饱和彩色
  const isGray = s0 < 0.12;
  const sB = isGray ? 0 : Math.min(0.95, Math.max(0.32, s0));
  const tint = (sFactor, lVal, strokeL, strokeSF = 0.78) => ({ fill: hslToHex(h, sB * sFactor, lVal), stroke: hslToHex(h, isGray ? 0 : sB * strokeSF, strokeL) });
  return {
    monochrome: true, sourceHex: raw.toUpperCase(),
    tints: {
      blue: tint(0.52, 0.945, 0.44),       // 极浅底（L=94.5%，主浅底）
      lavender: tint(0.68, 0.875, 0.40),   // 中浅底（L=87.5%）
      mint: tint(0.86, 0.785, 0.36),       // 饱满中调底（L=78.5%，明显深一档且深字高对比）
      cream: tint(0.34, 0.95, 0.46, 0.45), // 柔灰 tone 过渡槽（低饱和浅底）
      neutral: tint(0.72, 0.845, 0.40),    // 中浅偏饱满过渡槽（L=84.5%）
    },
    focus: { fill: ensureDarkFocusFill(h, isGray ? 0 : Math.min(0.95, sB * 0.95), 0.31), stroke: hslToHex(h, isGray ? 0 : Math.min(1, sB), isGray ? 0.14 : 0.24) },
    labelColor: "#1E293B", noteColor: "#273549",
    focusLabel: "#FFFFFF", focusNote: "#E2E8F0",
    zoneStrokes: [hslToHex(h, sB * 0.50, 0.62), hslToHex(h, sB * 0.55, 0.52), hslToHex(h, sB * 0.45, 0.66), hslToHex(h, sB * 0.55, 0.48)],
    zoneTexts: [hslToHex(h, isGray ? 0 : sB * 0.55, 0.30), hslToHex(h, isGray ? 0 : sB * 0.55, 0.26), hslToHex(h, isGray ? 0 : sB * 0.55, 0.32), hslToHex(h, isGray ? 0 : sB * 0.55, 0.24)],
  };
}

function resolvePalette(layout) {
  return (layout && layout.customPalette) || PALETTES[layout && layout.paperTheme] || PALETTES.neurips;
}

const ROLE_ALIAS = { orange: "neutral", peach: "neutral", purple: "lavender", green: "mint", yellow: "cream", gray: "neutral", grey: "neutral", prior: "neutral", ours: "blue" };

function mixHex(hex1, hex2, t) {
  const p = (h) => { const s = h.replace("#", ""); return [0, 2, 4].map((i) => parseInt(s.slice(i, i + 2), 16)); };
  const a = p(hex1), b = p(hex2);
  const c = a.map((v, i) => Math.round(v + (b[i] - v) * t));
  return `#${c.map((v) => Math.max(0, Math.min(255, v)).toString(16).padStart(2, "0")).join("")}`;
}

function cardStyle(n, layout, pal) {
  const P = pal;
  const theme = layout.paperTheme || "neurips";
  let t;
  const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
  const crIsSlot = Boolean(n.colorRole && (P.tints[n.colorRole] || ROLE_ALIAS[n.colorRole]) && !normalizeColorRole(n.colorRole));
  if (!n.focus && !n._effectiveFocus && P.semantics && !crIsSlot && !(isPill && !n.colorRole)) {
    const role = resolveSemanticRole(n);
    const sem = P.semantics[role] || P.semantics.process;
    return {
      fill: sem.fill, stroke: sem.stroke,
      sw: role === "focus" ? 2 : 1.4,
      iconColor: sem.stroke,
      labelColor: sem.labelColor || P.labelColor,
      noteColor: sem.noteColor || P.noteColor,
    };
  }
  if (n.focus || n._effectiveFocus) t = P.focus;
  else if (theme === "state" && n.state === "frozen") t = P.tints.neutral;
  else if (theme === "state" && n.state === "trainable") t = P.tints.blue;
  else if (isPill) t = theme === "grayscale" ? P.tints.neutral : (n.kind === "end" ? P.tints.mint : P.tints.cream);
  else if (n.colorRole) {
    const key = P.tints[n.colorRole] ? n.colorRole : (ROLE_ALIAS[n.colorRole] || "blue");
    t = P.tints[key] || P.tints.blue;
  } else if (P.monochrome) {
    // 单色明度纯度梯度：沿主阅读方向（横向按 x、纵向按 y）分档由浅入深递进，灰度打印仍有清晰层次
    const isHorizontal = (layout.direction || "RIGHT") !== "DOWN";
    const posRatio = isHorizontal ? ((n.x + n.w / 2) / Math.max(1, layout.width || 1200)) : ((n.y + n.h / 2) / Math.max(1, layout.height || 800));
    const bucket = posRatio < 0.40 ? 0 : (posRatio < 0.68 ? 1 : 2);
    const keys = ["blue", "lavender", "mint"];
    t = P.tints[keys[bucket]];
  } else if (n.container) {
    const c = layout.containers.find((z) => z.id === n.container);
    const ci = c ? c.colorIndex % 5 : 0;
    t = [P.tints.blue, P.tints.lavender, P.tints.cream, P.tints.mint, P.tints.blue][ci];
  } else {
    t = theme === "state" ? P.tints.blue : P.tints.blue; // 默认同类模块统一浅蓝（色彩分组逻辑而非随机装饰）
  }
  const baseSw = P.thinStroke || 1.4;
  return {
    fill: t.fill,
    stroke: t.stroke,
    sw: (n.focus || n._effectiveFocus) ? baseSw + 0.5 : baseSw,
    iconColor: (n.focus || n._effectiveFocus) ? P.focus.stroke : "#3D526B",
    labelColor: (n.focus || n._effectiveFocus) ? P.focusLabel : P.labelColor,
    noteColor: (n.focus || n._effectiveFocus) ? P.focusNote : P.noteColor,
  };
}

function edgeVis(e, theme) {
  // nature-schematic 范式：细线 1.0pt 等效、箭头略收窄（对照 Nature 示意图细描边惯例）
  const thin = theme === "nature-schematic";
  const w = thin ? 1.0 : 1.7;
  const arrowLen = thin ? 9 : 11;
  const halfW = thin ? 4.2 : 5;
  if (e.style === "aux") return { stroke: "#64748B", width: thin ? 1.0 : 1.5, dash: "5 4", labelColor: "#475569", arrowLen, halfW };
  if (e.style === "grad") return theme === "grayscale" ? { stroke: "#3F3F46", width: thin ? 1.0 : 1.6, dash: "2 2.5", labelColor: "#3F3F46", arrowLen, halfW } : { stroke: "#B45309", width: thin ? 1.0 : 1.5, dash: "2.5 3", labelColor: "#92400E", arrowLen, halfW };
  if (e.style === "link") return { stroke: "#2563EB", width: thin ? 1.1 : 1.9, dash: "", labelColor: "#1D4ED8", arrowLen, halfW };
  return { stroke: theme === "grayscale" ? "#1F2937" : "#334155", width: w, dash: "", labelColor: "#334155", arrowLen, halfW };
}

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

function fmtPts(pts) { return pts.map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(" "); }

function hasIcon(n) {
  return Boolean(n.hasExplicitIcon ?? (n.icon && n.icon !== "box"));
}

export function tensorFacePolys(n, cs = null) {
  const { dx, dy } = TENSOR_DEPTH;
  const stroke = cs ? cs.stroke : "#5B8DEF";
  const fill = cs ? cs.fill : "#E6F1FD";
  return {
    top: { pts: [[n.x, n.y], [n.x + dx, n.y - dy], [n.x + n.w + dx, n.y - dy], [n.x + n.w, n.y]], fill: mixHex(fill, stroke, 0.14) },
    side: { pts: [[n.x + n.w, n.y], [n.x + n.w + dx, n.y - dy], [n.x + n.w + dx, n.y + n.h - dy], [n.x + n.w, n.y + n.h]], fill: mixHex(fill, stroke, 0.26) },
  };
}

export function trapezoidVerts(n) {
  const x0 = n.x, x1 = n.x + n.w, y0 = n.y, y1 = n.y + n.h, inset = 22;
  return n.taper === "left"
    ? [[x0, y0 + inset], [x1, y0], [x1, y1], [x0, y1 - inset]]
    : [[x0, y0], [x1, y0 + inset], [x1, y1 - inset], [x0, y1]];
}

export function paperLegendGeom(layout) {
  const theme = layout.paperTheme || "neurips";
  const pal = resolvePalette(layout);
  if (!layout.legend || !layout.legend.length) return [];
  const ys = [
    ...layout.nodes.map((n) => n.y - (n.kind === "tensor" ? TENSOR_DEPTH.dy : 0)),
    ...layout.containers.map((c) => c.y),
    ...layout.edges.flatMap((e) => (e.points || []).map((pt) => pt[1])),
    ...(layout.busBars || []).flatMap((b) => b.points.map((pt) => pt[1])),
    ...layout.edges.filter((e) => e.labelBox).map((e) => e.labelBox.y),
  ];
  const minAllY = ys.length ? Math.min(...ys) : 160;
  let lx = 56;
  const ly = Math.max(layout.title ? 88 : 68, Math.round(minAllY - 44));
  const out = [];
  for (const rawItem of layout.legend) {
    let rolePatch = {};
    if (rawItem.role === "focus") rolePatch = { color: pal.focus.fill, stroke: pal.focus.stroke };
    else if (rawItem.role === "aux") rolePatch = { color: "#64748B", dashed: true };
    else if (rawItem.role === "grad") rolePatch = layout.paperTheme === "grayscale" ? { color: "#3F3F46", stroke: "#3F3F46", dashed: true, dash: "2 2.5" } : { color: "#B45309", dashed: true, dash: "2.5 3" };
    else if (rawItem.role === "main") rolePatch = { color: "#334155", dashed: false, lineStyle: "solid" };
    if (rawItem.semanticRole && pal.semantics && pal.semantics[rawItem.semanticRole]) {
      const sc = pal.semantics[rawItem.semanticRole];
      rolePatch = { color: sc.fill, stroke: sc.stroke, dashed: undefined, lineStyle: "", line: false, swatch: "rect", type: "rect" };
    }
    const item = { ...rawItem, ...rolePatch };
    const label = String(item.label || "");
    const tw = richWidth(label, 14);
    const itemW = item.icon ? 24 : 32;
    const isLine = !item.icon && (item.dashed !== undefined || item.lineStyle || item.swatch === "line" || item.type === "line" || item.line);
    const isD = item.dashed === true || item.lineStyle === "dashed" || item.lineStyle === "aux" || item.lineStyle === "grad";
    out.push({
      item, label, x: lx, ly, tw, swatchKind: item.icon ? "icon" : (isLine ? "line" : "rect"),
      stroke: item.color || item.stroke || (isLine ? "#334155" : "#5B8DEF"),
      fill: item.color || "#E6F1FD",
      strokeCol: item.stroke || item.color || "#5B8DEF",
      dash: isD ? (item.dash || (item.lineStyle === "grad" ? "2.5 3" : "5 4")) : "",
      lineWidth: item.strokeWidth || 1.8,
      swatchW: itemW,
    });
    lx += Math.round(itemW + tw + 30);
  }
  return out;
}

// 注册 6 套去 AI 味语义双色色板，并为顶刊色板挂载「语义色角色」映射（颜色对应含义而非按位置换色）
Object.assign(PALETTES, DUOTONE_PALETTES);
for (const nm of ["nature", "science", "jama", "okabe-ito"]) {
  if (PALETTES[nm]) {
    PALETTES[nm].semantics = buildJournalSemantics(PALETTES[nm], nm);
    PALETTES[nm].semanticRoles = true;
  }
}

// 已注册 paperTheme 名注册表（供 IR 规范化与测试校验；未知名由 resolvePaperTheme 返回 null，不静默回退成错误值）
export const PAPER_THEME_NAMES = Object.freeze(Object.keys(PALETTES));
export function resolvePaperTheme(name) { return PALETTES[name] || null; }

export function getPaperPalette(name, customPalette) {
  if (customPalette) return customPalette;
  if (PALETTES[name]) return PALETTES[name];
  if (typeof name === "string" && /^#?[0-9a-fA-F]{6}$/.test(name.trim())) return generateMonochromePalette(name.trim());
  return PALETTES.neurips;
}
export function getPaperCardStyle(n, layout) {
  const pal = resolvePalette(layout);
  return cardStyle(n, layout, pal);
}
export function getPaperEdgeVis(e, theme) { return edgeVis(e, theme); }

export function renderPaperIR(rawLayout) {
  // 学术焦点配额：最多 2 个强强调模块（FigGenie：one strong colour among pale fills，面积小而醒目）
  const focusIds = new Set(rawLayout.nodes.filter((n) => n.focus).slice(0, 2).map((n) => n.id));
  const layout = { ...rawLayout, nodes: rawLayout.nodes.map((n) => ({ ...n, focus: focusIds.has(n.id) })) };

  const W = layout.width, H = layout.height;
  const theme = layout.paperTheme || "neurips";
  const pal = resolvePalette(layout);
  const zoneLayer = [];  // 逻辑阶段/面板容器
  const layerArrowLayer = []; // 层级间大/粗/宽流向箭头（混合连线模式）
  const decor = [];      // 节点下层装饰（tensor 顶/侧面、堆叠线，画在连线与箭头之下）
  const busLayer = [];   // 公共母线
  const edgeLayer = [];  // 连线与箭头
  const bodies = [];     // 节点主体（带 data-box）
  const texts = [];      // 图标、文字、公式与角标（最上层）

  const head = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">`,
    `  <rect width="${W}" height="${H}" fill="#FFFFFF"/>`,
  ];

  if (layout.title) {
    texts.push(`  <text x="56" y="44" font-size="22" font-weight="700" fill="#0F172A">${escapeXml(layout.title)}</text>`);
  }

  const legendLines = [];
  for (const g of paperLegendGeom(layout)) {
    const { lx, ly, item } = { lx: g.x, ly: g.ly, item: g.item };
    if (g.swatchKind === "icon") {
      const ic = resolveIcon(item.icon, { color: item.stroke || item.color || "#475569" });
      legendLines.push("  " + iconTag(ic, lx + 2, ly - 18, 16, 'data-legend-swatch="1"'));
    } else if (g.swatchKind === "line") {
      legendLines.push(`  <polyline data-legend-swatch="1" points="${lx},${ly - 5} ${lx + 26},${ly - 5}" fill="none" stroke="${g.stroke}" stroke-width="${g.lineWidth}"${g.dash ? ` stroke-dasharray="${g.dash}"` : ""}/>`);
    } else {
      legendLines.push(`  <rect data-legend-swatch="1" x="${lx}" y="${ly - 15}" width="24" height="16" rx="3" fill="${g.fill}" stroke="${item.stroke || "#5B8DEF"}" stroke-width="1.3"/>`);
    }
    const r = renderRich(g.label, { x: lx + 32, baselineY: ly, sizePx: 14, color: "#334155", textAttrs: 'data-legend-text="1"' });
    legendLines.push("  " + r.svg);
  }

  // 1. 逻辑阶段/面板容器（圆角虚线框 = 阶段/作用域；c.tinted 或 theme 默认白底避免喧宾夺主）
  for (const c of layout.containers) {
    const ci = c.colorIndex % 4;
    const accentStroke = pal.zoneStrokes[ci];
    const labelCol = pal.zoneTexts[ci];
    const isPanel = Boolean(c.panel || c.square);
    const rx = isPanel ? 4 : 10;
    const zoneSw = pal.zoneStrokeWidth || 1.2;
    zoneLayer.push(`  <rect data-zone="${escapeXml(c.id)}" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="${rx}" fill="${c.fill || "#FFFFFF"}" stroke="${accentStroke}" stroke-width="${zoneSw}"${isPanel ? ' stroke-dasharray=""' : ' stroke-dasharray="6 4"'}/>`);
    const title = c.tag ? `${c.tag} ${c.label}` : c.label;
    if (title.trim()) {
      const plainW = estWidth(title.replace(/\$[^$]+\$/g, "m"), 15);
      const textBoxW = plainW + 10; // 与 Chromium <text> 实测宽度匹配的包络
      const minTx = c.x + 12, maxTx = Math.max(minTx, c.x + c.w - plainW - 16);
      const candidates = [];
      for (const band of [{ base: c.y + 28 }, { base: c.y + c.h - 13 }]) {
        const xs = [minTx, maxTx];
        for (let x = minTx; x <= maxTx; x += 8) xs.push(x);
        if (!xs.includes(maxTx)) xs.push(maxTx);
        for (const rawX of xs) {
          const tx = Math.round(Math.max(minTx, Math.min(maxTx, rawX)));
          candidates.push({ tx, base: band.base, box: { x: tx, y: band.base - 16, w: textBoxW, h: 20 } });
        }
      }
      const scoreCand = (cd) => {
        let cost = 0;
        const box = cd.box;
        const hitPoly = (pts) => {
          for (let i = 0; i < pts.length - 1; i += 1) if (segHitsRect(pts[i], pts[i + 1], box, 0)) return true;
          return false;
        };
        for (const e of layout.edges || []) if (hitPoly(e.points || [])) cost += 10;
        for (const b of layout.busBars || []) if (hitPoly(b.points || [])) cost += 10;
        for (const n of layout.nodes || []) {
          const nr = { x: n.x - 4, y: n.y - 4, w: n.w + 8, h: n.h + 8 };
          if (box.x < nr.x + nr.w && box.x + box.w > nr.x && box.y < nr.y + nr.h && box.y + box.h > nr.y) cost += 20;
        }
        cost += (cd.base < c.y + 40 ? 0 : 1.5) + (cd.tx - minTx) * 0.001;
        return cost;
      };
      candidates.sort((a, b) => scoreCand(a) - scoreCand(b));
      const chosen = candidates[0] || { tx: minTx, base: c.y + 28 };
      const rr = renderRich(title, { x: chosen.tx, baselineY: chosen.base, sizePx: 15, weight: 700, color: labelCol, textAttrs: 'data-zone-title="1"' });
      texts.push("  " + rr.svg);
    }
  }

  // 2. 节点下层装饰：2.5D tensor 顶/侧面 + 堆叠层叠线（均在连线与箭头下层绘制，绝不遮箭头）
  layout.nodes.forEach((n) => {
    const cs = cardStyle(n, layout, pal);
    if (n.kind === "tensor") {
      const fp = tensorFacePolys(n, cs);
      decor.push(`  <polygon data-tensor-part="1" points="${fmtPts(fp.top.pts)}" fill="${fp.top.fill}" stroke="${cs.stroke}" stroke-width="1.2" stroke-linejoin="round"/>`);
      decor.push(`  <polygon data-tensor-part="1" points="${fmtPts(fp.side.pts)}" fill="${fp.side.fill}" stroke="${cs.stroke}" stroke-width="1.2" stroke-linejoin="round"/>`);
      if (n.stackLabel) {
        for (const d of [6, 12]) {
          decor.push(`  <polyline data-stack-line="1" points="${n.x + 8},${n.y + n.h + d} ${n.x + n.w - 4},${n.y + n.h + d}" fill="none" stroke="${cs.stroke}" stroke-width="1.2" stroke-linecap="round"/>`);
        }
      }
    } else if (n.stackLabel) {
      for (const d of [6, 12]) {
        const pts = `${n.x + 6},${n.y + n.h + d} ${n.x + n.w + d},${n.y + n.h + d} ${n.x + n.w + d},${n.y + 6}`;
        decor.push(`  <polyline data-stack-line="1" points="${pts}" fill="none" stroke="${cs.stroke}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
    }
  });

  // 3. 公共母线（学术细线，无箭头）
  if (layout.busBars) {
    for (const b of layout.busBars) {
      busLayer.push(`  <polyline data-bus-bar="1" points="${b.points.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(" ")}" fill="none" stroke="#475569" stroke-width="1.7" stroke-linecap="round"/>`);
    }
  }

  // 3.5 层级间大/粗/宽箭头：中性主色浅填充 + 主描边，放在分区之间空隙中央
  for (const a of (layout.layerArrows || [])) {
    const tb = (pal.tints && pal.tints.blue) || { fill: "#F3F4F6", stroke: "#475569" };
    const arrowFill = mixHex(tb.fill, tb.stroke, 0.12);
    layerArrowLayer.push("  " + layerArrowSvg(a, { fill: arrowFill, stroke: tb.stroke, sw: 1.0 }));
  }

  // 4. 连线与手绘箭头（画在节点主体之下，端点贴边不压卡）
  for (const e of layout.edges) {
    const vis = edgeVis(e, theme);
    const pts = (e.points || []).map((p) => [p[0], p[1]]);
    if (pts.length < 2) continue;
    const dashAttr = vis.dash ? ` stroke-dasharray="${vis.dash}"` : "";
    if (e.isBranch) {
      const body = cleanPoly(pts);
      edgeLayer.push(`  <polyline data-bus-branch="${escapeXml(e.id)}" data-from="${escapeXml(e.from)}" points="${fmtPts(body)}" fill="none" stroke="${vis.stroke}" stroke-width="${vis.width}"${dashAttr}/>`);
      continue;
    }
    const prev = pts.length >= 2 ? pts[pts.length - 2] : [pts[0][0] - 20, pts[0][1]];
    const ah = arrowHead(pts[pts.length - 1], prev, vis.arrowLen, vis.halfW);
    if (!ah) continue;
    const body = cleanPoly(pts.slice(0, -1).concat([ah.lineEnd]));
    edgeLayer.push(`  <polyline data-connector="${escapeXml(e.id)}" data-from="${e.isTrunk ? "bus" : escapeXml(e.from)}" data-to="${escapeXml(e.to)}"${e.fromBus ? ' data-from-bus="1"' : ""} points="${fmtPts(body)}" fill="none" stroke="${vis.stroke}" stroke-width="${vis.width}"${dashAttr}/>`);
    edgeLayer.push(`  <polygon data-arrow-for="${escapeXml(e.id)}" points="${ah.pointsStr}" fill="${vis.stroke}"/>`);
  }

  // 5. 节点主体（带 data-box）与文字/图标/角标
  const iconCache = new Map();
  const getIcon = (key, color) => {
    const k = `${key}|${color}`;
    if (!iconCache.has(k)) iconCache.set(k, resolveIcon(key, { color }));
    return iconCache.get(k);
  };

  for (const n of layout.nodes) {
    const cs = cardStyle(n, layout, pal);
    if (n.kind === "op") {
      bodies.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" data-kind="op" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${Math.round(n.w / 2)}" fill="#FFFFFF" stroke="#334155" stroke-width="1.6"/>`);
      const sym = n.symbol || n.label || "+";
      const SAFE_OP = ["+", "⊕", "⊙", "×", "-", "C"];
      if (SAFE_OP.includes(sym)) {
        const fs = sym.length > 1 ? 17 : 21;
        const tw = estWidth(sym, fs);
        const tx = Math.max(n.x + 8, Math.min(Math.round(n.x + n.w / 2 - tw / 2), Math.floor(n.x + n.w - tw - 20)));
        texts.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${Math.round(n.y + n.h / 2 + fs * 0.34)}" font-size="${fs}" font-weight="700" fill="${cs.labelColor}">${escapeXml(sym)}</text>`);
      } else {
        const tex = sym.startsWith("\\") ? sym : (sym === "⊗" ? "\\otimes" : sym);
        const sizePx = 20;
        const m = measureMath(tex, sizePx);
        const baseline = n.y + n.h / 2 + (m.asc - m.desc) / 2;
        const r = renderMath(tex, { x: n.x + n.w / 2, baselineY: baseline, sizePx, align: "center", color: cs.labelColor, dataAttrs: `data-math-for="${n.id}" data-math-kind="block"` });
        texts.push("  " + r.svg);
      }
      continue;
    }

    if (n.kind === "tensor") {
      const noIconAttr = hasIcon(n) ? "" : ' data-no-icon="1"';
      bodies.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" data-kind="tensor"${noIconAttr} x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="0" fill="${cs.fill}" stroke="${cs.stroke}" stroke-width="${cs.sw}"/>`);
      if (hasIcon(n)) texts.push("  " + iconTag(getIcon(n.icon, cs.iconColor), n.x + 12, n.y + Math.round((n.h - 20) / 2), 20, `data-icon-for="${n.id}"`));
      const tx = hasIcon(n) ? n.x + 40 : n.x + 14;
      const sub = n.dims || n.note || "";
      if (sub) {
        const r1 = renderRich(n.label, { x: tx, baselineY: n.y + 27, sizePx: 15, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` });
        texts.push("  " + r1.svg);
        const r2 = renderRich(sub, { x: tx, baselineY: n.y + 54, sizePx: 14, color: cs.noteColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` });
        texts.push("  " + r2.svg);
      } else {
        const r1 = renderRich(n.label, { x: tx, baselineY: n.y + Math.round(n.h / 2 + 5), sizePx: 15, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` });
        texts.push("  " + r1.svg);
      }
      pushCornerMarks(n, texts, cs, getIcon);
      continue;
    }

    if (n.kind === "tokens") {
      bodies.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" data-kind="tokens" data-no-icon="1" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="2" fill="${cs.fill}" stroke="${cs.stroke}" stroke-width="${cs.sw}"/>`);
      const toks = n.tokens && n.tokens.length ? n.tokens : [];
      const cellW = toks.length ? n.w / toks.length : n.w;
      for (let k = 1; k < toks.length; k += 1) {
        const lx = Math.round(n.x + k * cellW);
        texts.push(`  <polyline data-token-sep="1" points="${lx},${n.y + 3} ${lx},${n.y + n.h - 3}" fill="none" stroke="${cs.stroke}" stroke-width="1"/>`);
      }
      toks.forEach((t, k) => {
        const cx = n.x + (k + 0.5) * cellW;
        const r = renderRich(t, { x: cx, baselineY: n.y + 30, sizePx: 14, weight: 600, align: "center", color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` });
        texts.push("  " + r.svg);
      });
      continue;
    }

    if (n.kind === "trapezoid") {
      const verts = trapezoidVerts(n);
      const noIconAttr = hasIcon(n) ? "" : ' data-no-icon="1"';
      bodies.push(`  <polygon data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" data-shape="trapezoid" data-pts="${fmtPts(verts)}"${noIconAttr} points="${fmtPts(verts)}" fill="${cs.fill}" stroke="${cs.stroke}" stroke-width="${cs.sw}" stroke-linejoin="round"/>`);
      const tx = n.x + (n.taper === "left" ? 44 : 16) + (hasIcon(n) ? 26 : 0);
      if (hasIcon(n)) texts.push("  " + iconTag(getIcon(n.icon, cs.iconColor), tx - 28, n.y + Math.round(n.h / 2 - 10), 20, `data-icon-for="${n.id}"`));
      const second = n.math || n.note || "";
      if (second) {
        const r1 = renderRich(n.label, { x: tx, baselineY: n.y + 35, sizePx: 16, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` });
        texts.push("  " + r1.svg);
        if (n.math) {
          const m = measureMath(n.math, 14);
          const b2 = n.y + 66 + (m.asc - m.desc) / 2 - 5;
          texts.push("  " + renderMath(n.math, { x: tx, baselineY: Math.round(b2), sizePx: 14, color: cs.noteColor, dataAttrs: `data-math-for="${n.id}" data-math-kind="block"` }).svg);
        } else {
          texts.push("  " + renderRich(second, { x: tx, baselineY: n.y + 62, sizePx: 14, color: cs.noteColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` }).svg);
        }
      } else {
        texts.push("  " + renderRich(n.label, { x: tx, baselineY: Math.round(n.y + n.h / 2 + 5), sizePx: 16, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` }).svg);
      }
      pushCornerMarks(n, texts, cs, getIcon);
      continue;
    }

    // 常规学术模块卡 / pill（支持 glyph 矢量小示意图替代泛泛图标）
    const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
    const rx = isPill ? Math.round(n.h / 2) : 8;
    const showLeftVisual = Boolean(n.glyph) || hasIcon(n);
    const iconAttr = showLeftVisual ? "" : ' data-no-icon="1"';
    bodies.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}"${iconAttr} x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${rx}" fill="${cs.fill}" stroke="${cs.stroke}" stroke-width="${cs.sw}"/>`);
    if (n.glyph) {
      const gs = Math.min(44, Math.round(n.h * 0.64));
      const gx = n.x + 12, gy = Math.round(n.y + (n.h - gs) / 2);
      texts.push("  " + renderGlyphSvg(n.glyph, gx, gy, gs, gs, cs.stroke, { nodeId: n.id, glyphData: n.glyphData }));
    }

    const csSpace = paperCornerSpace(n);
    if (isPill) {
      const tw = richWidth(n.label, 16);
      if (hasIcon(n)) {
        const x0 = Math.round(n.x + (n.w - csSpace - (24 + 10 + tw)) / 2);
        texts.push("  " + iconTag(getIcon(n.icon, cs.iconColor), x0, n.y + Math.round((n.h - 24) / 2), 24, `data-icon-for="${n.id}"`));
        texts.push("  " + renderRich(n.label, { x: x0 + 34, baselineY: n.y + Math.round(n.h / 2 + 5), sizePx: 16, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` }).svg);
      } else {
        const leftX = Math.max(n.x + 20, Math.round(n.x + (n.w - csSpace - tw) / 2));
        texts.push("  " + renderRich(n.label, { x: leftX, baselineY: n.y + Math.round(n.h / 2 + 5), sizePx: 16, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` }).svg);
      }
    } else {
      const tx = n.glyph ? n.x + 66 : (hasIcon(n) ? n.x + 44 : n.x + 16);
      if (hasIcon(n) && !n.glyph) texts.push("  " + iconTag(getIcon(n.icon, cs.iconColor), n.x + 14, n.y + Math.round((n.h - 22) / 2), 22, `data-icon-for="${n.id}"`));
      if (n.math) {
        texts.push("  " + renderRich(n.label, { x: tx, baselineY: n.y + 28, sizePx: 16, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` }).svg);
        const m = measureMath(n.math, 14);
        const slotCenter = n.y + n.h - 20;
        const b2 = slotCenter + (m.asc - m.desc) / 2;
        texts.push("  " + renderMath(n.math, { x: tx, baselineY: Math.round(b2), sizePx: 14, color: cs.noteColor, dataAttrs: `data-math-for="${n.id}" data-math-kind="block"` }).svg);
      } else if (n.note) {
        texts.push("  " + renderRich(n.label, { x: tx, baselineY: n.y + 28, sizePx: 16, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` }).svg);
        texts.push("  " + renderRich(n.note, { x: tx, baselineY: n.y + 54, sizePx: 14, color: cs.noteColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` }).svg);
      } else {
        texts.push("  " + renderRich(n.label, { x: tx, baselineY: n.y + Math.round(n.h / 2 + 5), sizePx: 16, weight: 600, color: cs.labelColor, textAttrs: `data-for="${n.id}"`, mathAttrs: `data-math-for="${n.id}"` }).svg);
      }
    }
    pushCornerMarks(n, texts, cs, getIcon);
  }

  // 6. 边标签（支持 $...$ 行内公式与文字混排；严格居中在 labelBox 包络内）
  for (const e of layout.edges) {
    if (!e.label || !e.labelBox || e.isBranch) continue;
    const b = e.labelBox;
    const vis = edgeVis(e, theme);
    const r = renderRich(e.label, {
      x: b.x + b.w / 2, baselineY: b.y + 19, sizePx: 14, weight: 500, align: "center", color: vis.labelColor,
      textAttrs: `data-edge-label="${escapeXml(e.id)}"`, mathAttrs: `data-math-edge="${escapeXml(e.id)}"`,
    });
    texts.push("  " + r.svg);
  }

  // 7. 自由注记文本（区域名、面板公式注、Encoder/Decoder 标注等，支持 $...$）
  for (const ft of (layout.freeTexts || [])) {
    const r = renderRich(ft.text, {
      x: ft.x, baselineY: ft.y, sizePx: ft.size || 16, weight: ft.bold === false ? 400 : 700, align: ft.align || "left",
      color: ft.color || "#334155", textAttrs: 'data-free-text="1"',
    });
    texts.push("  " + r.svg);
  }

  const assembled = [...head, ...zoneLayer, ...layerArrowLayer, ...decor, ...busLayer, ...edgeLayer, ...bodies, ...texts, ...legendLines, `</svg>`];
  return assembled.join("\n") + "\n";
}

function pushCornerMarks(n, texts, cs, getIcon) {
  const isPill = n.kind === "start" || n.kind === "end" || n.kind === "pill";
  const bx = n.x + n.w - (isPill ? 32 : 28);
  const by = isPill ? Math.round(n.y + n.h / 2 - 10) : n.y + 8;
  if (n.verdict) {
    // 纯矢量折线勾叉（不用带圆圈底的图标，印刷清爽且绝不会误读为 ⊗ 算子）
    if (n.verdict === "good") {
      texts.push(`  <polyline data-verdict-mark="1" points="${bx + 2},${by + 10} ${bx + 7},${by + 15} ${bx + 17},${by + 3}" fill="none" stroke="#15803D" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`);
    } else if (n.verdict === "bad") {
      texts.push(`  <polyline data-verdict-mark="1" points="${bx + 3},${by + 3} ${bx + 16},${by + 16}" fill="none" stroke="#B91C1C" stroke-width="2.4" stroke-linecap="round"/>`);
      texts.push(`  <polyline data-verdict-mark="1" points="${bx + 16},${by + 3} ${bx + 3},${by + 16}" fill="none" stroke="#B91C1C" stroke-width="2.4" stroke-linecap="round"/>`);
    } else {
      texts.push("  " + iconTag(getIcon("star", "#B45309"), bx, by, 18, 'data-badge-icon="1"'));
    }
    return;
  }
  if (n.state) {
    const key = n.state === "frozen" ? "snowflake" : "fire";
    const col = n.state === "frozen" ? "#475569" : "#C2610C";
    texts.push("  " + iconTag(getIcon(key, col), bx + 1, by + 1, 17, 'data-badge-icon="1"'));
    return;
  }
  if (n.badge) {
    const bw = estWidth(n.badge, 14);
    const bx = Math.max(n.x + 10, Math.round(n.x + n.w - 12 - bw));
    const byy = isPill ? Math.round(n.y + n.h / 2 + 5) : n.y + 21;
    texts.push(`  <text data-badge-text="1" x="${bx}" y="${byy}" font-size="14" font-weight="700" fill="${cs.noteColor}">${escapeXml(n.badge)}</text>`);
    return;
  }
  if (n.stackLabel) {
    const sw = estWidth(n.stackLabel, 14);
    const sx = Math.max(n.x + 10, Math.round(n.x + n.w - 12 - sw));
    const syy = isPill ? Math.round(n.y + n.h / 2 + 5) : n.y + 21;
    texts.push(`  <text data-stack-label="1" x="${sx}" y="${syy}" font-size="14" font-weight="700" fill="${cs.noteColor}">${escapeXml(n.stackLabel)}</text>`);
  }
}
