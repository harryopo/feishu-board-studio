// render-paper.mjs — 学术论文范式（paper）渲染器
// 规范来源：Google Research NeurIPS 2025 Diagram Style Guide + PaperBanana 附录 F + Top-Conf Figure 1 (2,298~3,528 张) 统计惯例
// 特征：
//  - 两套子主题：neurips（Soft Tech & Pastels 低饱和淡彩 + 暖珊瑚仅给核心贡献）/ grayscale（黑白打印安全：灰度 + 单学术蓝强调）
//  - 前向主流用深灰/黑细实线（非工程蓝线）；残差/跳跃/辅助流用细虚线；⊕ 圆形算子节点（rect rx=w/2 真圆，画板兼容）
//  - ×N 层叠底纸与角标（重复模块只画一份加角标，不叠六份）；左上角一次性图例 Legend（避让连线）
import { estWidth, escapeXml, arrowHead, segHitsRect } from "../geometry.mjs";
import { resolveIcon, iconTag } from "../icons.mjs";
import { edgeVisual } from "./specs.mjs";

const TINTS = [
  { key: "blue", fill: "#E6F1FD", stroke: "#5B8DEF" },     // 浅蓝：计算/处理
  { key: "cream", fill: "#FBF4E4", stroke: "#C7A157" },    // 奶油：数据/输入
  { key: "mint", fill: "#E4F5EC", stroke: "#3F9E74" },     // 薄荷：输出/结果
  { key: "lavender", fill: "#F0ECFA", stroke: "#8E76CC" }, // 淡紫：变换/结构层
  { key: "neutral", fill: "#F3F5F7", stroke: "#8A97A6" },  // 岩灰：基础/其它
];

function cardStyle(n, layout, theme, indexInLayout) {
  if (theme === "grayscale") {
    const focal = n.focus || n._effectiveFocus;
    if (focal) return { fill: "#E8F0FE", stroke: "#2563EB", sw: 1.9, iconColor: "#2563EB", labelColor: "#1E3A8A", noteColor: "#1E40AF" };
    if (n.kind === "start" || n.kind === "end" || n.kind === "pill") return { fill: "#F8FAFC", stroke: "#64748B", sw: 1.3, iconColor: "#475569", labelColor: "#1E293B", noteColor: "#475569" };
    return { fill: "#F4F5F7", stroke: "#64748B", sw: 1.3, iconColor: "#475569", labelColor: "#1E293B", noteColor: "#475569" };
  }
  // neurips pastel
  if (n.focus) return { fill: "#FEF3E2", stroke: "#C2610C", sw: 2, iconColor: "#C2610C", labelColor: "#7C2D12", noteColor: "#9A3412" };
  let t;
  if (n.kind === "start" || n.kind === "pill") t = TINTS[1];       // 输入奶油
  else if (n.kind === "end") t = TINTS[2];                          // 输出薄荷
  else if (n.colorRole && TINTS.find((x) => x.key === n.colorRole)) t = TINTS.find((x) => x.key === n.colorRole);
  else if (n.container) {
    const c = layout.containers.find((z) => z.id === n.container);
    const ci = c ? c.colorIndex % 4 : 0;
    t = [TINTS[0], TINTS[3], TINTS[1], TINTS[2]][ci]; // 浅蓝 / 淡紫 / 奶油 / 薄荷
  } else t = TINTS[indexInLayout % 3 === 2 ? 3 : 0]; // 默认浅蓝，少量交替淡紫
  return { fill: t.fill, stroke: t.stroke, sw: 1.4, iconColor: "#3D526B", labelColor: "#1E293B", noteColor: "#475569" };
}

function edgeVis(e, layout, paperTheme) {
  if (e.style === "aux") return { stroke: "#64748B", width: 1.5, dash: "5 4", labelColor: "#475569", arrowLen: 10, halfW: 4.6 };
  if (e.style === "link") return { stroke: "#2563EB", width: 1.9, dash: "", labelColor: "#1D4ED8", arrowLen: 11, halfW: 5 };
  return { stroke: paperTheme === "grayscale" ? "#1F2937" : "#334155", width: 1.7, dash: "", labelColor: "#334155", arrowLen: 11, halfW: 5 };
}

function safeLeftX(n, desiredX, text, fontSize) {
  const tw = estWidth(text, fontSize);
  let x = Math.round(desiredX);
  x = Math.max(n.x + 8, Math.min(x, Math.floor(n.x + n.w - tw - 20)));
  return x;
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

export function renderPaperIR(rawLayout) {
  // paper 默认学术克制：焦点卡数量程序上限为 2（显式 focus 优先，超出降级）
  const focusIds = new Set(rawLayout.nodes.filter((n) => n.focus).slice(0, 2).map((n) => n.id));
  const layout = { ...rawLayout, nodes: rawLayout.nodes.map((n) => ({ ...n, focus: focusIds.has(n.id) })) };

  const W = layout.width, H = layout.height;
  const theme = layout.paperTheme || "neurips";
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">`);
  out.push(`  <rect width="${W}" height="${H}" fill="#FFFFFF"/>`);

  // 论文图默认无巨大图内标题（图题由 LaTeX caption 承载）；若显式给 title 则用学术小标题 24px
  if (layout.title) out.push(`  <text x="56" y="44" font-size="24" font-weight="700" fill="#0F172A">${escapeXml(layout.title)}</text>`);

  const legendLines = [];
  if (layout.legend && layout.legend.length) {
    const ys = [
      ...layout.nodes.map((n) => n.y),
      ...layout.containers.map((c) => c.y),
      ...layout.edges.flatMap((e) => e.points.map((pt) => pt[1])),
      ...(layout.busBars || []).flatMap((b) => b.points.map((pt) => pt[1])),
      ...layout.edges.filter((e) => e.labelBox).map((e) => e.labelBox.y),
    ];
    const minAllY = ys.length ? Math.min(...ys) : 160;
    let lx = 56;
    const ly = Math.max(layout.title ? 88 : 68, Math.round(minAllY - 44));
    for (const item of layout.legend) {
      const label = String(item.label || "");
      const tw = estWidth(label, 14);
      if (item.dashed) {
        legendLines.push(`  <polyline data-legend-swatch="1" points="${lx},${ly - 5} ${lx + 26},${ly - 5}" fill="none" stroke="${item.color || "#64748B"}" stroke-width="1.8" stroke-dasharray="5 4"/>`);
      } else {
        legendLines.push(`  <rect data-legend-swatch="1" x="${lx}" y="${ly - 15}" width="24" height="16" rx="4" fill="${item.color || "#E6F1FD"}" stroke="${item.stroke || "#5B8DEF"}" stroke-width="1.3"/>`);
      }
      legendLines.push(`  <text x="${lx + 32}" y="${ly}" font-size="14" fill="#334155">${escapeXml(label)}</text>`);
      lx += Math.round(32 + tw + 36);
    }
  }

  // 2. 逻辑阶段容器（Google 规范：虚线圆角框 = 逻辑阶段/作用域，fill 极淡或透明）
  for (const c of layout.containers) {
    const accentStroke = theme === "grayscale" ? "#94A3B8" : ["#7FA8F5", "#B39DDB", "#C7A157", "#5BB892"][c.colorIndex % 4];
    const labelCol = theme === "grayscale" ? "#475569" : ["#2F5EA8", "#6D4FB0", "#8A6420", "#2B7A57"][c.colorIndex % 4];
    out.push(`  <rect data-zone="${escapeXml(c.id)}" x="${c.x}" y="${c.y}" width="${c.w}" height="${c.h}" rx="10" fill="#FFFFFF" stroke="${accentStroke}" stroke-width="1.2" stroke-dasharray="6 4"/>`);
    // 顶部内侧安全位置标签（避开连线扫描）
    const tw = estWidth(c.label, 15) + 16;
    let tx = c.x + 14;
    let found = false;
    for (let x = c.x + 12; x <= c.x + c.w - tw - 10; x += 12) {
      const box = { x, y: c.y + 10, w: tw, h: 24 };
      let hit = false;
      for (const e of layout.edges) {
        for (let i = 0; i < e.points.length - 1; i += 1) {
          if (segHitsRect(e.points[i], e.points[i + 1], box, 0)) { hit = true; break; }
        }
      }
      if (!hit) { tx = x; found = true; break; }
    }
    if (found) {
      out.push(`  <text x="${tx}" y="${c.y + 28}" font-size="15" font-weight="700" fill="${labelCol}">${escapeXml(c.label)}</text>`);
    } else {
      // 底部图注式阶段名（顶会 pipeline 惯例：阶段名放面板底部像图注）
      out.push(`  <text x="${c.x + 16}" y="${c.y + c.h - 12}" font-size="15" font-weight="700" fill="${labelCol}">${escapeXml(c.label)}</text>`);
    }
  }

  // 3. 公共母线（学术细线，无箭头）
  if (layout.busBars) {
    for (const b of layout.busBars) {
      out.push(`  <polyline data-bus-bar="1" points="${b.points.map((p) => `${Math.round(p[0])},${Math.round(p[1])}`).join(" ")}" fill="none" stroke="#475569" stroke-width="1.8" stroke-linecap="round"/>`);
    }
  }

  // 4. 连线（画在卡片与堆叠底纸之下）
  for (const e of layout.edges) {
    const vis = edgeVis(e, layout, theme);
    let pts = e.points.map((p) => [p[0], p[1]]);
    if (pts.length < 2) continue;
    if (e.isBranch) {
      const body = cleanPoly(pts);
      out.push(`  <polyline data-bus-branch="${escapeXml(e.id)}" data-from="${escapeXml(e.from)}" points="${body.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${vis.stroke}" stroke-width="${vis.width}"${vis.dash ? ` stroke-dasharray="${vis.dash}"` : ""}/>`);
      continue;
    }
    const prev = pts[pts.length - 2];
    const ah = arrowHead(pts[pts.length - 1], prev, vis.arrowLen, vis.halfW);
    if (!ah) continue;
    const body = cleanPoly(pts.slice(0, -1).concat([ah.lineEnd]));
    out.push(`  <polyline data-connector="${escapeXml(e.id)}" data-from="${e.isTrunk ? "bus" : escapeXml(e.from)}" data-to="${escapeXml(e.to)}"${e.fromBus ? ' data-from-bus="1"' : ""} points="${body.map((p) => p.join(",")).join(" ")}" fill="none" stroke="${vis.stroke}" stroke-width="${vis.width}"${vis.dash ? ` stroke-dasharray="${vis.dash}"` : ""}/>`);
    out.push(`  <polygon data-arrow-for="${escapeXml(e.id)}" points="${ah.pointsStr}" fill="${vis.stroke}"/>`);
  }

  // 5. 节点卡片（含 ×N 层叠底纸、op 圆形算子）
  const iconCache = new Map();
  const getIcon = (key, color) => {
    const k = `${key}|${color}`;
    if (!iconCache.has(k)) iconCache.set(k, resolveIcon(key, { color }));
    return iconCache.get(k);
  };

  layout.nodes.forEach((n, idx) => {
    const cs = cardStyle(n, layout, theme, idx);
    if (n.kind === "op") {
      // 圆形算子（rect rx=w/2 真圆，画板与门禁原生识别为节点；data-kind="op" 豁免图标门禁）
      out.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" data-kind="op" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${Math.round(n.w / 2)}" fill="#FFFFFF" stroke="#334155" stroke-width="1.6"/>`);
      return;
    }
    // ×N 堆叠：主卡下叠 2 层错位底纸（无 data 属性，位于主卡下层）
    if (n.stackLabel) {
      // 用 L 形侧边 polyline 表示“一叠纸”厚度（不用 rect，避免画板 nodeOverlap）
      for (const d of [6, 12]) {
        const pts = `${n.x + 6},${n.y + n.h + d} ${n.x + n.w + d},${n.y + n.h + d} ${n.x + n.w + d},${n.y + 6}`;
        out.push(`  <polyline data-stack-line="1" points="${pts}" fill="none" stroke="${cs.stroke}" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/>`);
      }
    }
    if (n.kind === "start" || n.kind === "end" || n.kind === "pill") {
      out.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="${Math.round(n.h / 2)}" fill="${cs.fill}" stroke="${cs.stroke}" stroke-width="${cs.sw}"/>`);
    } else {
      out.push(`  <rect data-node="${escapeXml(n.id)}" data-box="${escapeXml(n.id)}" x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="8" fill="${cs.fill}" stroke="${cs.stroke}" stroke-width="${cs.sw}"/>`);
    }
  });

  // 6. 图标、文字与 ×N 角标（文字最上层）
  layout.nodes.forEach((n, idx) => {
    const cs = cardStyle(n, layout, theme, idx);
    if (n.kind === "op") {
      const sym = n.symbol || n.label || "+";
      const fs = sym.length > 1 ? 17 : 22;
      const tx = safeLeftX(n, n.x + n.w / 2 - estWidth(sym, fs) / 2, sym, fs);
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${Math.round(n.y + n.h / 2 + fs * 0.34)}" font-size="${fs}" font-weight="700" fill="${cs.labelColor}">${escapeXml(sym)}</text>`);
      return;
    }
    if (n.kind === "start" || n.kind === "end" || n.kind === "pill") {
      const icon = getIcon(n.icon || "document", cs.iconColor);
      const tw = estWidth(n.label, 16);
      const x0 = Math.round(n.x + (n.w - (24 + 10 + tw)) / 2);
      out.push("  " + iconTag(icon, x0, n.y + Math.round((n.h - 24) / 2), 24, `data-icon-for="${n.id}"`));
      const tx = safeLeftX(n, x0 + 34, n.label, 16);
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + Math.round(n.h / 2 + 5)}" font-size="16" font-weight="600" fill="${cs.labelColor}">${escapeXml(n.label)}</text>`);
      return;
    }
    // 紧凑学术卡：左置 22px 单色图标 + 名称 16px 600 + 维度/参数小注 14px
    const icon = getIcon(n.icon || "box", cs.iconColor);
    out.push("  " + iconTag(icon, n.x + 14, n.y + Math.round((n.h - 22) / 2), 22, `data-icon-for="${n.id}"`));
    const tx = n.x + 44;
    if (n.note) {
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 29}" font-size="16" font-weight="600" fill="${cs.labelColor}">${escapeXml(n.label)}</text>`);
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 53}" font-size="14" fill="${cs.noteColor}">${escapeXml(n.note)}</text>`);
    } else {
      out.push(`  <text data-for="${escapeXml(n.id)}" x="${tx}" y="${n.y + 37}" font-size="16" font-weight="600" fill="${cs.labelColor}">${escapeXml(n.label)}</text>`);
    }
    if (n.stackLabel) {
      out.push(`  <text x="${n.x + n.w - 44}" y="${n.y + 20}" font-size="14" font-weight="700" fill="${cs.noteColor}">${escapeXml(n.stackLabel)}</text>`);
    }
  });

  // 7. 边标签（维度标注 / 操作说明）
  for (const e of layout.edges) {
    if (!e.label || !e.labelBox) continue;
    const b = e.labelBox;
    const tw = estWidth(e.label, 14);
    const x = Math.round(b.x + (b.w - tw) / 2);
    const y = Math.round(b.y + 18);
    const vis = edgeVis(e, layout, theme);
    out.push(`  <text data-edge-label="${escapeXml(e.id)}" x="${x}" y="${y}" font-size="14" font-weight="500" fill="${vis.labelColor}">${escapeXml(e.label)}</text>`);
  }

  out.push(...legendLines);
  out.push(`</svg>`);
  return out.join("\n") + "\n";
}
