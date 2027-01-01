// layer-arrows.mjs — 层级间大/粗/宽流向箭头（混合连线模式用）
// 由 layout-diagram.mjs 根据 containers 之间的 gap 计算 layout.layerArrows，
// 各渲染器（paper / editorial / claude / blueprint / sketch / notion / pure-arch）统一画成扁平块状箭头。
import { escapeXml } from "./geometry.mjs";

export function layerArrowPoints(a) {
  const { x, y, h, shaftW, headW, headH } = a;
  const halfS = shaftW / 2;
  const halfH = headW / 2;
  const shaftBottom = y + h - headH;
  if (a.dir === "up") {
    // 箭头朝上：尖端在 y，底部在 y+h
    return [
      [x - halfH, y + headH], [x, y], [x + halfH, y + headH],
      [x + halfS, y + headH], [x + halfS, y + h], [x - halfS, y + h], [x - halfS, y + headH],
    ];
  }
  // 默认向下：尖端在 y+h
  return [
    [x - halfS, y], [x + halfS, y],
    [x + halfS, shaftBottom], [x + halfH, shaftBottom],
    [x, y + h], [x - halfH, shaftBottom], [x - halfS, shaftBottom],
  ];
}

export function layerArrowSvg(a, { fill, stroke, sw = 1.4 } = {}) {
  const pts = layerArrowPoints(a).map(([px, py]) => `${Math.round(px)},${Math.round(py)}`).join(" ");
  return `<polygon data-layer-arrow="${escapeXml(a.id || "la")}" data-from-zone="${escapeXml(a.from || "")}" data-to-zone="${escapeXml(a.to || "")}" points="${pts}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"/>`;
}
