// illustration-advisor.mjs — 「能用图表述就用图」的视觉表达与建议生图顾问
// 原则（融合 PaperDraw STANDARDS.md 与 artist.md）：
//  - Richness comes from graphics, not accumulated text：能用小示意图表达的结构不要用文字段落解释；
//  - 文字与数字永远是可编辑的矢量文本，绝不烘进插画里（Words and numbers are live text, never part of an illustration）；
//  - 当位置适合真实场景插画/样本图片而本 Skill 不直接调用生图模型时，明确给出「建议生图」的位置、理由、
//    贴合本图色板与风格的中英双语 Prompt、推荐比例与尺寸，以及拿到图后怎么填回去。

import { GLYPH_KINDS } from "./glyphs.mjs";
import { getPaperPalette } from "./styles/render-paper.mjs";

// 从节点文字语义推荐适合的本地矢量 glyph（零生图成本，立即可用）
export function recommendLocalGlyph(n) {
  const s = `${n.label || ""} ${n.note || ""} ${n.math || ""}`;
  if (/(注意力|attention|权重|热力|相关性|weight|similarity)/i.test(s)) return "matrix-heat";
  if (/(波形|信号|脉冲|噪声|干扰|signal|wave|pulse|比特|bit)/i.test(s)) return "signal-wave";
  if (/(提升|增长|增益|加速|提升率|accuracy.*up|improve|gain|throughput)/i.test(s)) return "trend-up";
  if (/(下降|收敛|损失下降|延迟降低|loss.*down|latency|reduc|warm-?up|error.*down)/i.test(s)) return "trend-down";
  if (/(对比|基线|相比|提升对比|versus|vs\.?|compare|消融)/i.test(s)) return "bar-compare";
  if (/(全连接|自注意|全局依赖|global|self-attention)/i.test(s)) return "network-attn";
  if (/(循环|递归|序列依赖|RNN|recurrent|链式|串行)/i.test(s)) return "network-chain";
  if (/(层级|树状|金字塔|层级结构|tree|hierarchy|多尺度|卷积层级)/i.test(s)) return "network-tree";
  if (/(分布|概率|先验|后验|density|distribution|高斯|正态)/i.test(s)) return "distribution";
  return null;
}

// 判断该节点是否更建议配「真实图片 / AI 生成插画」而非纯几何 glyph
const VISUAL_SCENE_RE = /(实景|场景|图像|图片|照片|样本|实验对象|机器人实物|传感器实物|硬件板|芯片外观|人脸|医学影像|遥感|卫星图|显微|剖面|材质|外观|illustration|scene|sample|image|photo)/i;

export function generateIllustrationSuggestions(ir, layout = {}) {
  const nodes = (layout.nodes && layout.nodes.length ? layout.nodes : (ir.nodes || []));
  const theme = (layout.paperTheme || (ir && ir.paperTheme) || "neurips");
  const pal = getPaperPalette(theme, layout.customPalette);
  const mainStroke = (pal.semantics && pal.semantics.focus && pal.semantics.focus.stroke) || (pal.focus && pal.focus.stroke) || "#28435E";
  const accentStroke = (pal.semantics && pal.semantics.process && pal.semantics.process.stroke) || mainStroke;
  const suggestions = [];

  for (const n of nodes) {
    if (!n || n.kind === "op" || n.kind === "tokens") continue;
    const hasVisualAlready = Boolean(n.glyph || n.image || (n.hasExplicitIcon));
    const sceneHit = VISUAL_SCENE_RE.test(`${n.label || ""} ${n.note || ""}`);
    const localGlyph = recommendLocalGlyph(n);

    if (n.illustrate || n.illustrationPrompt || n.glyph === "image-slot" || (sceneHit && !hasVisualAlready)) {
      const subject = (n.illustrationPrompt || `${n.label || "核心对象"}${n.note ? "：" + n.note : ""}`).replace(/\s+/g, " ").trim();
      const promptZh = `${subject}。学术论文架构图内嵌的小型扁平矢量风格示意插画，纯白背景（#FFFFFF），轮廓简洁清晰，仅使用深青/主色 ${accentStroke} 与强调色 ${mainStroke} 两个色系加中性灰，配色克制高级；画面中不要出现任何文字、字母、数字或标签（所有文字标注由外层架构图排版添加）；单主体居中构图，四周留少量白边。`;
      const promptEn = `A small, clean flat vector-style scientific illustration of: ${subject}. Plain solid white background (#FFFFFF), simple recognizable silhouette, minimal geometric detail, restrained two-color palette (${accentStroke} and ${mainStroke}) plus neutral grey. Absolutely NO text, letters, numbers, watermarks or labels inside the illustration (labels will be typeset separately). Centered composition with slight margin.`;
      suggestions.push({
        nodeId: n.id,
        nodeLabel: n.label || n.id,
        mode: "suggest-image-generation",
        priority: (n.illustrate || n.illustrationPrompt || n.glyph === "image-slot") ? "high" : "medium",
        title: `建议为生图位置「${n.label || n.id}」配一张示意插画`,
        reason: "该模块表达的是具体的视觉对象/场景/样本现象，用真实插画或小场景图比纯文字方框更直观（图胜于文）。",
        promptZh,
        promptEn,
        recommendedAspect: "1:1",
        recommendedPx: "512x512（印刷约 14~22mm 宽即可，无需过大）",
        styleGuardrails: "白底、少色、无文字数字、轮廓清楚；文字标签保留在外部节点 label/note 中，不进插画。",
        howToUse: `建议先用 "glyph": "image-slot" 在本图预留插画位置框（本地 PDF/SVG/PPTX 与飞书画板均同步保留该位置）；生图保存为本地 PNG 后，在 diagram.pptx 或飞书画板对应占位框处「插入图片」覆盖放置即可。`,
      });
    } else if (!n.glyph && localGlyph && localGlyph !== "image-slot" && GLYPH_KINDS.includes(localGlyph)) {
      // 对纯文字但可用几何示意讲清楚的节点，提示可用本地 glyph 直接画出小示意图
      suggestions.push({
        nodeId: n.id,
        nodeLabel: n.label || n.id,
        mode: "suggest-local-glyph",
        priority: "low",
        recommendedGlyph: localGlyph,
        title: `「${n.label || n.id}」可补一个矢量小示意图（${localGlyph}）`,
        reason: "该节点的机制/趋势/结构可以用几何小图表达，比纯文字框更有图形信息量（本地矢量绘制，无需外部生图）。",
        howToUse: `在该节点的 IR JSON 中加 "glyph": "${localGlyph}" 后重新构建，本地 SVG/PNG、LaTeX 矢量 PDF、PPTX 和飞书原生节点均会自动绘制。`,
      });
    }
  }

  return {
    total: suggestions.length,
    imageGenCount: suggestions.filter((s) => s.mode === "suggest-image-generation").length,
    localGlyphCount: suggestions.filter((s) => s.mode === "suggest-local-glyph").length,
    paletteAccent: mainStroke,
    suggestions,
  };
}

export function formatIllustrationSuggestionsMarkdown(report) {
  const lines = [
    "# 视觉表达与生图建议清单（Illustration Advisor）",
    "",
    "> 原则：能用图表述的就用图（「丰富」指图形内容与层次，不是文字段落堆砌）。",
    "> 建议生图位置附带可直接复制给生图工具的 Prompt；图中用 `glyph: \"image-slot\"` 占位预留位置，生成 PNG 后在 PPT 或飞书画板的占位框处直接插入图片。",
    "> 所有插画均要求「白底、配色呼应本图色板、图内不含文字数字」，文字标签始终由架构图本身绘制，保持可编辑。",
    "",
    `共 ${report.total} 条建议：建议生图 ${report.imageGenCount} 处，建议本地矢量小图（glyph）${report.localGlyphCount} 处。`,
    "",
  ];
  report.suggestions.forEach((s, i) => {
    lines.push(`## ${i + 1}. [${s.priority.toUpperCase()}] ${s.title}`);
    lines.push(`- 节点 ID：\`${s.nodeId}\` ｜ 方式：${s.mode === "suggest-image-generation" ? "建议生图 / 真实样本插图" : "本地矢量小图 glyph"}`);
    lines.push(`- 理由：${s.reason}`);
    if (s.promptZh) {
      lines.push(`- 生图 Prompt（中文）：${s.promptZh}`);
      lines.push(`- 生图 Prompt（英文）：${s.promptEn}`);
      lines.push(`- 建议尺寸与比例：${s.recommendedAspect}，${s.recommendedPx}`);
      lines.push(`- 风格约束：${s.styleGuardrails}`);
    }
    if (s.recommendedGlyph) lines.push(`- 推荐本地图形语义词元：\`"${s.recommendedGlyph}"\``);
    lines.push(`- 使用方式：${s.howToUse}`);
    lines.push("");
  });
  if (!report.suggestions.length) {
    lines.push("当前 IR 的各节点已有公式、算子、张量块或图元表达，暂无额外生图建议。");
  }
  return lines.join("\n");
}
