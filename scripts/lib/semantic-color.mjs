// semantic-color.mjs — 语义色角色系统与去 AI 味「双色对」色板（Semantic Color Roles & Editorial Duotones）
// 方法论来源（参考并超越 PaperDraw STANDARDS.md / kinds/first-figure/guide.md / colours.md 与 figkit.py）：
//  1. 「色相少、明度层次多」：一个主色（或一对协调色）+ 黑白灰中性色；深而艳的色只占小面积放在核心结论上。
//  2. 「避开 AI 默认配色套路」：紫+青+橙三色混杂是典型 AI 味；默认亮蓝平涂也有软件默认感。
//  3. 「一个色相只对应一种含义（one hue per meaning）」：废除按兄弟序号轮换彩虹色的 multiHue 做法，
//     颜色由模块的语义角色（输入/处理/核心/损失/故障/恢复/基线）决定，并让图例自动解释每种颜色的意思。
//  4. 我们比 PaperDraw 更进一步：把「语义一致性」写进确定性代码与自动图例，不依赖多模型反复出图赌审美。

export const SEMANTIC_ROLES = Object.freeze([
  "input", "process", "focus", "loss", "fault", "recovery", "baseline", "aux",
]);

export const SEMANTIC_ROLE_LABELS = Object.freeze({
  input: { zh: "输入 / 原始数据", en: "Input / source" },
  process: { zh: "常规处理模块", en: "Core modules" },
  focus: { zh: "核心贡献模块", en: "Proposed / novel" },
  loss: { zh: "监督损失 / 目标函数", en: "Loss / objective" },
  fault: { zh: "异常 / 故障状态", en: "Fault / error" },
  recovery: { zh: "恢复 / 保护动作", en: "Recovery / guard" },
  baseline: { zh: "基线 / 既有组件", en: "Baseline / prior" },
  aux: { zh: "外部辅助 / 工具", en: "Aux / external" },
});

// 将用户手写的 colorRole 归一（支持新语义角色名与旧槽位名映射）
export function normalizeColorRole(cr) {
  if (!cr) return null;
  const s = String(cr).trim().toLowerCase();
  const direct = {
    input: "input", source: "input", raw: "input", 输入: "input",
    process: "process", module: "process", 处理: "process",
    focus: "focus", proposed: "focus", ours: "focus", novel: "focus", 核心: "focus", 焦点: "focus",
    loss: "loss", supervision: "loss", grad: "loss", 损失: "loss", 监督: "loss",
    fault: "fault", error: "fault", alert: "fault", 故障: "fault", 错误: "fault", 异常: "fault",
    recovery: "recovery", success: "recovery", good: "recovery", protect: "recovery", guard: "recovery", 恢复: "recovery", 保护: "recovery",
    baseline: "baseline", prior: "baseline", frozen: "baseline", 基线: "baseline", 背景: "baseline",
    aux: "aux", external: "aux", tool: "aux", 辅助: "aux", 外部: "aux",
  };
  return direct[s] || null;
}

// 根据节点自身字段（label/note/math/kind/state/verdict）推断语义角色
export function resolveSemanticRole(n) {
  if (!n) return "process";
  const explicit = normalizeColorRole(n.colorRole);
  if (explicit) return explicit;
  if (n.focus || n._effectiveFocus) return "focus";
  if (n.state === "frozen") return "baseline";
  if (n.verdict === "good") return "recovery";
  if (n.verdict === "bad") return "fault";
  if (n.kind === "start") return "input";
  if (n.kind === "end") return "recovery";
  if (n.kind === "op") return "process";

  const raw = `${n.label || ""} ${n.note || ""} ${n.math || ""} ${n.badge || ""}`.replace(/\$/g, " ");
  // 分类/检测/监控类模块属于常规处理功能，不能因为名字里有 Fault/Error 就涂成故障色
  const isClassifierLike = /(classif|detect|monitor|filter|decod|encod|regress|predict|分类|检测|监控|滤波|判别)/i.test(raw);

  // 动作优先：先判「隔离/恢复/保护/修复」等保护动作（如 SIGBUS 隔离属于恢复保护机制，不是故障本身），再判故障/异常状态
  if (/(offlin|isolat|recover|protect|repair|mitigat|guard|容错|隔离|离线|恢复|保护|修复|规避|缓解)/i.test(raw)) return "recovery";
  if (!isClassifierLike && /(loss\b|损失|监督信号|cross[-\s]?entropy|\bBCE\b|\bMSE\b|KL\s*div|reward\b|objective)/i.test(raw)) return "loss";
  if (!isClassifierLike && /(panic|fatal|uncorrectable|SIGBUS|\bUE\b|崩溃|致命错误|致命异常|异常状态|不可纠正|故障发生|异常上报|错误状态)/i.test(raw)) return "fault";
  if (!isClassifierLike && /(loss\b|损失函数|监督)/i.test(raw)) return "loss";
  if (/(baseline|prior\b|frozen|pretrained|基线|原有方案|传统方法|冻结)/i.test(raw)) return "baseline";
  if (/(input|raw\b|source\b|输入|原始信号|数据源)/i.test(raw)) return "input";
  if (/(cache|buffer|tool\b|external|queue|缓存|外部工具|队列)/i.test(raw)) return "aux";
  return "process";
}

// 构造一套语义双色色板
// 参数：main 主色家族（深描边 deepStroke、浅底 paleFill、中调 midFill），accent 辅色（强调浅底 accFill、深描边 accStroke），
// 以及 loss/fault/recovery 三个克制的语义点缀色（在画面中只在对应语义节点少量出现，并自动进图例说明）
function makeDuotonePalette(key, spec) {
  const neutral = { fill: "#F3F2EE", stroke: "#8A857C", labelColor: "#262624", noteColor: "#57534B" };
  const process = spec.process || { fill: spec.mainFill, stroke: spec.mainStroke, labelColor: "#1E293B", noteColor: "#475569" };
  const semantics = {
    input: neutral,
    process,
    focus: spec.focus || { fill: spec.accentFill, stroke: spec.accentStroke, labelColor: spec.accentLabel || "#1E293B", noteColor: spec.accentNote || "#475569" },
    loss: spec.loss || { fill: "#FAF1DE", stroke: "#B58A33", labelColor: "#423211", noteColor: "#5F4B20" },
    fault: spec.fault || { fill: "#F8E8E4", stroke: "#B25242", labelColor: "#4A1B14", noteColor: "#6B3228" },
    recovery: spec.recovery || { fill: "#E5F1EB", stroke: "#3E7B5F", labelColor: "#163B2B", noteColor: "#2D5744" },
    baseline: { fill: "#EEEDEA", stroke: "#7D7B76", labelColor: "#2C2B29", noteColor: "#55534E" },
    aux: { fill: "#F4F1EA", stroke: "#948A76", labelColor: "#2E2A22", noteColor: "#5B5344" },
  };
  return {
    duotone: true, semanticRoles: true,
    sourceInspiration: spec.source,
    tints: {
      blue: { fill: process.fill, stroke: process.stroke },
      lavender: { fill: process.fill, stroke: process.stroke },
      mint: { fill: spec.tintMid || process.fill, stroke: process.stroke },
      cream: { fill: "#F4F3EF", stroke: "#8A857C" },
      neutral: { fill: "#EEEDEA", stroke: "#7D7B76" },
    },
    focus: { fill: semantics.focus.fill, stroke: semantics.focus.stroke },
    semantics,
    labelColor: "#1E293B", noteColor: "#475569",
    focusLabel: semantics.focus.labelColor, focusNote: semantics.focus.noteColor,
    zoneStrokes: [spec.zoneStroke || spec.mainStroke, "#B8B2A6", "#B8B2A6", "#B8B2A6"],
    zoneTexts: [spec.zoneText || spec.mainStroke, "#4B4740", "#4B4740", "#4B4740"],
    key,
  };
}

// 6 套 PaperDraw 启发的「主色+辅色+中性灰」高品味配色（明确避开紫+青+橙 AI 三件套和默认高饱和亮蓝）
export const DUOTONE_PALETTES = {
  "ink-carmine": makeDuotonePalette("ink-carmine", {
    source: "ink black and warm grey with carmine（墨黑暖灰+胭脂红）",
    mainFill: "#F4F4F2", mainStroke: "#3A3B3E", zoneStroke: "#4A4B4E", zoneText: "#2B2C2E",
    accentFill: "#F6E3E6", accentStroke: "#B23A48", accentLabel: "#5E1620", accentNote: "#7C2A35",
    tintMid: "#E9E9E5",
  }),
  "midnight-copper": makeDuotonePalette("midnight-copper", {
    source: "midnight blue with copper（午夜蓝+铜色）",
    mainFill: "#EDF1F5", mainStroke: "#28435E", zoneStroke: "#425F7C", zoneText: "#233A52",
    accentFill: "#F6E8DA", accentStroke: "#B5672D", accentLabel: "#5C2E0D", accentNote: "#7A451E",
    tintMid: "#DFE8F0",
  }),
  "forest-ochre": makeDuotonePalette("forest-ochre", {
    source: "forest green with sand / ochre（森林绿+赭石）",
    mainFill: "#EDF3EE", mainStroke: "#2F5B47", zoneStroke: "#4F7A65", zoneText: "#284D3B",
    accentFill: "#F7EFDA", accentStroke: "#AE7E2B", accentLabel: "#533B0D", accentNote: "#75581E",
    tintMid: "#E1ECE3",
  }),
  "slate-ultramarine": makeDuotonePalette("slate-ultramarine", {
    source: "slate and ultramarine with a little soft yellow（板岩+群青+一点柔黄）",
    mainFill: "#EEF1F8", mainStroke: "#3D57A6", zoneStroke: "#5F74B8", zoneText: "#2E4382",
    accentFill: "#FBF3D6", accentStroke: "#B8942E", accentLabel: "#4D3B09", accentNote: "#6B5518",
    tintMid: "#E3E8F4",
  }),
  "earth-wine": makeDuotonePalette("earth-wine", {
    source: "earth brown with wine red（土棕+酒红）",
    mainFill: "#F4F1EE", mainStroke: "#6B5447", zoneStroke: "#867062", zoneText: "#544136",
    accentFill: "#F5E3E6", accentStroke: "#8E2D43", accentLabel: "#4E1222", accentNote: "#6F2336",
    tintMid: "#EAE3DD",
  }),
  "charcoal-vermilion": makeDuotonePalette("charcoal-vermilion", {
    source: "charcoal and warm grey with vermilion（炭灰+暖灰+朱砂）",
    mainFill: "#F1F2F1", mainStroke: "#3F4644", zoneStroke: "#5E6663", zoneText: "#333A38",
    accentFill: "#F9E7E0", accentStroke: "#C45034", accentLabel: "#5E1F0E", accentNote: "#7E3520",
    tintMid: "#E7E9E7",
  }),
};

// 为顶刊多色板构建「按语义分配而非按位置乱涂」的语义色映射（保留各期刊品牌代表色）
export function buildJournalSemantics(pal, paletteName) {
  const baseSemantics = {
    input: { fill: "#F4F3EF", stroke: "#8A857C", labelColor: "#262624", noteColor: "#57534B" },
    process: { fill: pal.tints.blue.fill, stroke: pal.tints.blue.stroke, labelColor: pal.labelColor, noteColor: pal.noteColor },
    focus: { fill: pal.focus.fill, stroke: pal.focus.stroke, labelColor: pal.focusLabel, noteColor: pal.focusNote },
    loss: { fill: "#FAF1DE", stroke: "#B58A33", labelColor: "#423211", noteColor: "#5F4B20" },
    fault: { fill: pal.focus.fill, stroke: pal.focus.stroke, labelColor: pal.focusLabel, noteColor: pal.focusNote },
    recovery: { fill: pal.tints.mint.fill, stroke: pal.tints.mint.stroke, labelColor: pal.labelColor, noteColor: pal.noteColor },
    baseline: { fill: "#EEEDEA", stroke: "#7D7B76", labelColor: "#2C2B29", noteColor: "#55534E" },
    aux: { fill: pal.tints.cream.fill, stroke: pal.tints.cream.stroke, labelColor: pal.labelColor, noteColor: pal.noteColor },
  };
  if (paletteName === "nature") {
    // Nature NPG：主色青蓝，焦点朱红（仅焦点），恢复语义用 NPG 翡翠绿，输入/基线中性灰
    baseSemantics.process = { fill: "#E4F2F6", stroke: "#2C8AA3", labelColor: "#1E293B", noteColor: "#475569" };
    baseSemantics.recovery = { fill: "#E1F3EE", stroke: "#00876F", labelColor: "#1E293B", noteColor: "#3F5450" };
  } else if (paletteName === "science") {
    baseSemantics.process = { fill: "#E9EBF3", stroke: "#3B4992", labelColor: "#1E293B", noteColor: "#475569" };
    baseSemantics.recovery = { fill: "#E3F2EA", stroke: "#008B45", labelColor: "#1E293B", noteColor: "#3F5450" };
  } else if (paletteName === "jama") {
    baseSemantics.process = { fill: "#E3F3F9", stroke: "#008AB5", labelColor: "#1E293B", noteColor: "#475569" };
    baseSemantics.recovery = { fill: "#E7F2EC", stroke: "#4E8C70", labelColor: "#1E293B", noteColor: "#3F5450" };
  } else if (paletteName === "okabe-ito") {
    baseSemantics.process = { fill: "#E5F3FC", stroke: "#2A86BD", labelColor: "#1E293B", noteColor: "#475569" };
    baseSemantics.recovery = { fill: "#E3F4EF", stroke: "#007F5C", labelColor: "#1E293B", noteColor: "#3F5450" };
  }
  return baseSemantics;
}

// 生成与颜色含义严格对应的图例项（色块由渲染器根据 semanticRole 从当前色板取真实颜色）
export function buildSemanticLegendItems(nodes, edges, hasCJK) {
  const roleSet = new Set(nodes.map((n) => resolveSemanticRole(n)));
  const items = [];
  // 优先级：焦点 > 损失/故障/恢复等语义点色 > 输入/基线（输入与常规处理若不是必须可不占图例位，把位置留给特殊语义）
  const priority = ["focus", "loss", "fault", "recovery", "baseline", "input", "aux"];
  // 若除 process 外还有其它语义色在画面中出现，才为它们出图例；单色/纯处理时退回线型图例
  const nonProcessRoles = priority.filter((r) => roleSet.has(r));
  for (const r of nonProcessRoles.slice(0, 3)) {
    items.push({
      label: hasCJK ? SEMANTIC_ROLE_LABELS[r].zh : SEMANTIC_ROLE_LABELS[r].en,
      semanticRole: r,
      legendSwatch: true,
    });
  }
  const hasGrad = (edges || []).some((e) => e.style === "grad");
  const hasAux = (edges || []).some((e) => e.style === "aux");
  if (hasGrad && items.length < 4) items.push({ label: hasCJK ? "梯度 / 监督信号流" : "Gradient flow", role: "grad" });
  if (hasAux && items.length < 4) items.push({ label: hasCJK ? "辅助 / 反馈回路" : "Aux / feedback", role: "aux" });
  // 若不足 2 项，补充主流程实线说明，避免孤图例
  if (items.length === 1) items.push({ label: hasCJK ? "前向主数据流" : "Main data flow", role: "main" });
  return items;
}
