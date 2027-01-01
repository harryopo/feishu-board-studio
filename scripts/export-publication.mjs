#!/usr/bin/env node
// export-publication.mjs — 从已有 layout.json 独立导出/重导出出版资产（换会场宽度无需重画白版图）
// 用法：
//   node scripts/export-publication.mjs <layout.json> [--out-dir <dir>] [--venue cvpr] [--column single|double] [--width-pt 495]
//                                        [--no-pdf] [--no-pptx] [--force-pptx] [--preview-png]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runPublicationExports } from "./lib/publication.mjs";
import { firstJsonPositional } from "./lib/cli-util.mjs";

const args = process.argv.slice(2);
const input = firstJsonPositional(args);
if (!input || args.includes("--help")) {
  console.log("Usage: node export-publication.mjs <layout.json> [--out-dir dir] [--venue neurips] [--column double|single] [--width-pt N] [--font-family academic|times|sans] [--no-pdf] [--no-pptx] [--force-pptx] [--preview-png]");
  process.exit(input ? 0 : 2);
}
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const layoutPath = path.resolve(input);
const layout = JSON.parse(fs.readFileSync(layoutPath, "utf8"));
const outDir = path.resolve(opt("--out-dir", path.dirname(layoutPath)));
fs.mkdirSync(outDir, { recursive: true });
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-pub-export-"));

try {
  const pub = await runPublicationExports(layout, tmpDir, {
    venue: opt("--venue", "neurips"),
    column: opt("--column", "double"),
    widthPt: opt("--width-pt", null) ? Number(opt("--width-pt", null)) : undefined,
    fontSizePt: Number(opt("--font-pt", 7.5)),
    fontFamily: opt("--font-family", undefined),
    fontLatin: opt("--font-latin", undefined),
    fontCjk: opt("--font-cjk", undefined),
    compilePdf: !args.includes("--no-pdf"),
    pptx: !args.includes("--no-pptx"),
    previewPng: args.includes("--preview-png"),
  });
  const summary = {};
  if (pub.tex) {
    const dst = path.join(outDir, "figure.tex");
    fs.copyFileSync(pub.tex.path, dst);
    summary.tex = { ok: true, path: dst, widthPt: pub.tex.widthPt, heightPt: pub.tex.heightPt, labelPt: pub.tex.labelPt, minFontPt: pub.tex.minFontPt, warnings: pub.tex.warnings };
  }
  if (pub.pdf) {
    if (pub.pdf.ok) {
      const dst = path.join(outDir, "figure.pdf");
      fs.copyFileSync(pub.pdf.pdfPath, dst);
      summary.pdf = { ok: true, path: dst, pages: pub.pdf.pages, overfullCount: pub.pdf.overfullCount, fitViolations: pub.pdf.fitViolations };
      if (pub.pdf.previewPngPath && fs.existsSync(pub.pdf.previewPngPath)) {
        const pDst = path.join(outDir, "figure-preview.png");
        fs.copyFileSync(pub.pdf.previewPngPath, pDst);
        summary.pdf.previewPng = pDst;
      }
      if (pub.pdf.png300Path && fs.existsSync(pub.pdf.png300Path)) {
        const p300 = path.join(outDir, "figure-300dpi.png");
        fs.copyFileSync(pub.pdf.png300Path, p300);
        summary.pdf.png300 = p300;
      }
    } else summary.pdf = { ok: false, reason: pub.pdf.reason };
  }
  if (pub.pptx) {
    const dst = path.join(outDir, "diagram.pptx");
    if (!pub.pptx.ok) summary.pptx = pub.pptx;
    else if (fs.existsSync(dst) && !args.includes("--force-pptx")) {
      const alt = path.join(outDir, "diagram.generated.pptx");
      fs.copyFileSync(path.join(tmpDir, "diagram.pptx"), alt);
      summary.pptx = { path: alt, protectedExisting: true, note: "已存在 diagram.pptx 未覆盖；加 --force-pptx 可覆盖" };
    } else {
      fs.copyFileSync(path.join(tmpDir, "diagram.pptx"), dst);
      summary.pptx = { path: dst, protectedExisting: false };
    }
  }
  console.log(JSON.stringify({ ok: true, outDir, ...summary }, null, 2));
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
}
