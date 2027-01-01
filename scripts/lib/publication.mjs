// publication.mjs — 出版级衍生资产编排（在临时区生成，随主图四重门禁全过后原子发布）
// 产物：
//  - figure.tex：可直接 \input{} 的干净 TikZ 片段（组内颜色隔离，原生 $...$ 数学，按会场 pt 版心）
//  - figure.pdf：本机有 pdflatex/xelatex 时，经 TeX \wd 实测宽度定点反馈迭代（≤3 轮收敛）生成的 0 超框、单页无白边矢量 PDF
//  - figure-preview.png：本机有 Ghostscript/rungs 时由 figure.pdf 渲染的真实 LaTeX 预览图（供目检）
//  - diagram.pptx：原生可编辑 PowerPoint 形状
import fs from "node:fs";
import path from "node:path";
import { exportTikZ, compileTikzToPdf, renderPdfPreviewPng } from "../export-tikz.mjs";
import { exportPptx } from "../export-pptx.mjs";

export async function runPublicationExports(layout, stagingDir, opts = {}) {
  fs.mkdirSync(stagingDir, { recursive: true });
  const rawVenue = (opts.venue || layout.venue || "neurips").toLowerCase();
  const venue = rawVenue === "word" ? "word-a4" : rawVenue;
  const column = opts.column || "double";
  const widthPt = opts.widthPt ? Number(opts.widthPt) : undefined;
  const doPptx = opts.pptx !== false;
  const compilePdf = opts.compilePdf !== false;
  const result = { tex: null, pdf: null, pptx: null };

  // 1) TikZ + TeX 实测宽度定点迭代（独立 PDF 默认使用 academic 学术衬线字体：XITS + XITS Math + 宋体）
  const fontFamily = opts.fontFamily || layout.fontFamily || "academic";
  const fontLatin = opts.fontLatin || layout.fontLatin || undefined;
  const fontCjk = opts.fontCjk || layout.fontCjk || undefined;
  const minNodeWidthPt = {};
  let fixedFontPt = undefined;
  let lastTex = null, lastComp = null;
  const maxPasses = compilePdf ? 3 : 1;

  for (let pass = 0; pass < maxPasses; pass += 1) {
    const r = exportTikZ(layout, { venue, column, widthPt, fontSizePt: opts.fontSizePt || (venue.startsWith("word") ? 9.5 : 7.5), fixedFontPt, minNodeWidthPt });
    lastTex = r;
    if (compilePdf) {
      const comp = compileTikzToPdf(r.tex, path.join(stagingDir, "figure.pdf"), { fitChecks: r.fitChecks, previewPng: opts.previewPng === true, fontFamily, fontLatin, fontCjk });
      lastComp = comp;
      if (!comp.ok || !comp.fitViolations || comp.fitViolations.length === 0) break;
      if (!fixedFontPt) fixedFontPt = r.labelPt;
      // 依据 TeX 实测超框宽度计算每个节点所需的最小框宽下界（单调递增，有限步内收敛）
      for (const v of comp.fitViolations) {
        const nid = String(v.nodeId).replace(/\[\d+\]$/, "");
        // 精确牛顿步：wPt 随 minNodeWidthPt 单调不减，补足实测短差 + 8pt 安全余量（fitViolations 字段名为 maxPt）
        const maxW = v.maxPt != null ? v.maxPt : v.maxWidthPt;
        const curBox = v.currentBoxWidthPt || maxW;
        const shortfall = Number.isFinite(v.actualPt - maxW) ? Math.max(0, v.actualPt - maxW) : 10;
        const need = (Number.isFinite(curBox) ? curBox : maxW) + shortfall + 8;
        minNodeWidthPt[nid] = Math.max(Number.isFinite(minNodeWidthPt[nid]) ? minNodeWidthPt[nid] : 0, need);
      }
    }
  }
  // 若首轮 fitViolations 已全部收敛，输出最终字号/框宽迭代后的出版件（确保 figure.pdf 对应收敛后的框宽）
  if (lastComp && lastComp.ok && lastComp.fitViolations && lastComp.fitViolations.length > 0) {
    lastTex = exportTikZ(layout, { venue, column, widthPt, fontSizePt: opts.fontSizePt || 7.5, fixedFontPt, minNodeWidthPt });
    lastComp = compileTikzToPdf(lastTex.tex, path.join(stagingDir, "figure.pdf"), { fitChecks: lastTex.fitChecks, previewPng: opts.previewPng === true, fontFamily, fontLatin, fontCjk });
  }
  if (lastComp && lastComp.ok && lastComp.pdfPath) {
    const png300 = renderPdfPreviewPng(lastComp.pdfPath, path.join(stagingDir, "figure-300dpi.png"), 300);
    if (png300) lastComp.png300Path = png300;
  }

  const texPath = path.join(stagingDir, "figure.tex");
  fs.writeFileSync(texPath, lastTex.tex, "utf8");
  result.tex = {
    ok: true, fileName: "figure.tex", path: texPath,
    widthPt: lastTex.widthPt, heightPt: lastTex.heightPt,
    labelPt: lastTex.labelPt, notePt: lastTex.notePt, minFontPt: lastTex.minFontPt,
    requestedWidthPt: lastTex.requestedWidthPt, warnings: lastTex.warnings,
  };
  if (lastComp) {
    result.pdf = { ...lastComp, fileName: lastComp.ok ? "figure.pdf" : null };
  }

  // 2) 原生可编辑 PPTX（写临时区，发布阶段由 build-diagram 做手改保护）
  if (doPptx) {
    try {
      result.pptx = await exportPptx(layout, { outPath: path.join(stagingDir, "diagram.pptx"), force: true });
      result.pptx.fileName = "diagram.pptx";
      delete result.pptx.path;
    } catch (e) {
      result.pptx = { ok: false, error: String(e.message || e).slice(0, 240) };
    }
  }
  return result;
}
