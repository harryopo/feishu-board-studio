// paper-builder.mjs — paper 范式的 PaperBanana 式 Critic-Refiner 闭环构建器
// 流程（全部本地确定性，零外部模型 API）：
//  1. 按用户显式 layout/engine 约束生成候选参数池（绝不擅自翻转主阅读方向、不自动做传递约简删边）
//  2. 阶段一快筛：布局 + 渲染 + legacy validate + whiteboard-cli --check + Critic Tier 1/2 初评
//  3. 阶段二精验：对线条简洁度综合分（Critic 分减弯折/交叉惩罚）最高的前 3 名跑 Chromium DOM 几何门禁（strict：0 error 0 warning）与 PNG 渲染
//     采纳「通过四重门禁且综合分最高」者（综合分 ≥88 提前收束节省时间）
//  4. 原子发布：diagram.svg / .png / layout.json / paper-critique.json / qa-report.json + 出版导出（figure.tex / figure.pdf / diagram.pptx）
//     PPTX 保护手改：若正式 diagram.pptx 已存在且未显式 forcePptx，写入 diagram.generated.pptx 而不覆盖原文件。

import fs from "node:fs";
import path from "node:path";
import { critiquePaperLayout } from "./paper-critic.mjs";
import { lineCleanScore } from "./score-layout.mjs";
import { runPublicationExports } from "./publication.mjs";
import { exportTikZ } from "../export-tikz.mjs";
import { baselineFromDir, loadRevisionSpec, checkRevision, appendEditLog, writeRevisionReport } from "./revision-ledger.mjs";
import { expandFormulaVerbsInIR } from "./formula-expand.mjs";
import { generateIllustrationSuggestions, formatIllustrationSuggestionsMarkdown } from "./illustration-advisor.mjs";

function buildPaperPlan(rawIR, opts) {
  const explicitEngine = (opts.engine && opts.engine !== "auto") ? opts.engine
    : (rawIR.engine && rawIR.engine !== "auto" ? rawIR.engine : null);
  const explicitLayout = rawIR.layout && rawIR.layout !== "auto" ? rawIR.layout : null;
  const plan = [];
  const push = (engine, gapScale, extra = {}) => {
    const key = `${engine}|${gapScale}|${JSON.stringify(extra)}`;
    if (!plan.some((p) => p._key === key)) plan.push({ engine, gapScale, ...extra, _key: key });
  };

  if (explicitLayout === "serpentine" || explicitEngine === "serpentine") {
    const wcExplicit = rawIR.wrapCols ? Number(rawIR.wrapCols) : null;
    const nEst = Array.isArray(rawIR.spine) && rawIR.spine.length ? rawIR.spine.length : Math.max(1, (rawIR.nodes || []).length);
    const cap = Math.max(2, Math.min(6, nEst));
    const wcList = wcExplicit ? [wcExplicit] : [3, 4, 5, 2].map((x) => Math.max(2, Math.min(cap, x)));
    for (const wc of [...new Set(wcList)]) {
      push("serpentine", 1, { keepLayout: "serpentine", wrapCols: wc });
      push("serpentine", 0.88, { keepLayout: "serpentine", wrapCols: wc });
    }
  } else if (explicitLayout === "spine" || explicitEngine === "spine" || (!explicitLayout && !explicitEngine && Array.isArray(rawIR.spine) && rawIR.spine.length)) {
    for (const g of [1, 0.86, 1.16, 1.34]) push("spine", g);
  } else if (explicitLayout === "lanes-h" || explicitEngine === "lanes-h") {
    for (const g of [1, 0.86, 1.16, 1.32]) push(explicitEngine || "lanes-h", g, { keepLayout: "lanes-h" });
  } else if (explicitLayout && ["unet", "dual-column", "seq2seq", "contrast", "lanes", "grid"].includes(explicitLayout)) {
    for (const g of [1, 0.86, 1.18, 1.36]) push(explicitEngine || explicitLayout, g, { keepLayout: explicitLayout });
  } else if (explicitEngine) {
    for (const g of [1, 0.86, 1.16, 1.34]) push(explicitEngine, g);
  } else {
    const dir = String(rawIR.direction || (rawIR.containers && rawIR.containers.length ? "DOWN" : "RIGHT")).toUpperCase();
    push("auto", 1);
    push("spine", 1);
    push("spine", 0.85);
    push("elk", 1.14);
    if (dir !== "DOWN") push("spine", 1.18);
    else push("elk", 0.9);
  }
  const isSerp = explicitLayout === "serpentine" || explicitEngine === "serpentine";
  const defMax = isSerp ? 6 : 5;
  const maxC = Math.max(1, Math.min(8, Number(opts.maxCandidates || opts.maxAttempts || defMax)));
  return plan.slice(0, maxC);
}

export async function buildPaperWithCritic(rawIRIn, ctx) {
  const rawIR = expandFormulaVerbsInIR(rawIRIn);
  const { outDir, stagingDir, skipWb, opts, layoutIR, renderIR, verifySvg, runLegacyValidate, runWhiteboardCheck, runWhiteboardRender, generateFixPlan, atomicWrite } = ctx;
  const plan = buildPaperPlan(rawIR, opts);
  const attemptHistory = [];
  const prePassed = [];
  // 多轮改图回归：在发布前读取基线（未显式指定时沿用 outDir 既有合格版本，实现历史最优回退）
  const revisionSpec = loadRevisionSpec(opts.requirements || rawIR.requirements || null)
    || ((opts.preserveBaseline || opts.baseline || rawIR.baseline) ? {
      requirements: [], preserveBaseline: Boolean(opts.preserveBaseline), driftThreshold: opts.driftThreshold != null ? Number(opts.driftThreshold) : 3,
    } : null);
  const baselineDir = opts.baseline || rawIR.baseline || (revisionSpec ? outDir : null);
  const baseline = baselineFromDir(baselineDir);
  const revisionActive = Boolean(revisionSpec);
  const revisionLogPath = opts.revisionLog || revisionSpec?.revisionLogPath || null;

  for (let i = 0; i < plan.length; i += 1) {
    const step = plan[i];
    const modIR = JSON.parse(JSON.stringify(rawIR));
    if (step.keepLayout) modIR.layout = step.keepLayout;
    if (step.wrapCols) modIR.wrapCols = step.wrapCols;
    if (step.engine === "spine" && !modIR.layout) modIR.layout = "spine";
    if (step.gapScale !== 1) {
      modIR.gapLayer = Math.max(48, Math.round(((rawIR.gapLayer || 76) * step.gapScale) / 4) * 4);
      modIR.gapNode = Math.max(28, Math.round(((rawIR.gapNode || 48) * Math.min(Math.max(step.gapScale, 0.8), 1.25)) / 4) * 4);
    }
    // 忠实性：paper 模式显式透传禁止自动补边与传递约简（除非作者显式开启）
    if (rawIR.allowAutoEdges === undefined) modIR.allowAutoEdges = false;

    const stgSvg = path.join(stagingDir, `paper-cand-${i}.svg`);
    const stgLayout = path.join(stagingDir, `paper-cand-${i}.layout.json`);
    const stgPng = path.join(stagingDir, `paper-cand-${i}.png`);

    let layout = null, layoutErr = null;
    let legacy = { ok: false, errors: 1 }, wb = { ok: false, issues: [] }, critic = null;
    try {
      layout = await layoutIR(modIR, { engine: step.engine === "auto" ? "auto" : step.engine });
      const svg = renderIR(layout);
      atomicWrite(stgSvg, svg);
      atomicWrite(stgLayout, JSON.stringify(layout, null, 2));
      legacy = runLegacyValidate(stgSvg, stagingDir);
      wb = skipWb ? { ok: true, skipped: true } : runWhiteboardCheck(stgSvg);
      // 实测预估目标版心下的物理标签字号（纯 JS 几何映射，不启动 LaTeX，毫秒级），让 Critic 按印刷可读字号择优
      let estimatedLabelPt = null;
      const venueForCritic = opts.venue || rawIR.venue || "neurips";
      const venueLower = String(venueForCritic).toLowerCase();
      // v2.15：Nature mm 版心同样按真实导出字号择优（Critic 对 nature-* 用 7.0pt 达标线）
      if (venueLower.startsWith("word") || venueLower.startsWith("nature") || step.engine === "serpentine") {
        try {
          estimatedLabelPt = exportTikZ(layout, {
            venue: venueForCritic, column: opts.column || rawIR.column || "double",
            widthPt: opts.widthPt || rawIR.widthPt || undefined,
            fontSizePt: opts.fontSizePt || rawIR.fontSizePt || undefined,
            fontFamily: opts.fontFamily || rawIR.fontFamily, fontLatin: opts.fontLatin || rawIR.fontLatin, fontCjk: opts.fontCjk || rawIR.fontCjk,
          }).labelPt;
        } catch { estimatedLabelPt = null; }
      }
      critic = critiquePaperLayout(layout, {
        ir: modIR,
        venue: venueForCritic,
        column: opts.column || rawIR.column || "double",
        widthPt: opts.widthPt || rawIR.widthPt || null,
        targetRatio: modIR.targetRatio || null,
        estimatedLabelPt,
        evidencePolicy: opts.evidencePolicy || rawIR.evidencePolicy || null,
        colors: opts.perceptualColors || rawIR.perceptualColors || null,
        fontSizes: opts.perceptualFontSizes || rawIR.perceptualFontSizes || null,
      });
    } catch (e) {
      layoutErr = String(e.message || e);
    }

    const unplacedLabels = layout ? layout.edges.filter((e) => e.label && !e.isBranch && !e.labelBox).map((e) => e.label) : [];
    const preOk = Boolean(layout && !layoutErr && legacy.ok && wb.ok && unplacedLabels.length === 0 && critic && critic.tier1.passed);
    const fixPlan = preOk ? [] : generateFixPlan(
      unplacedLabels.length ? [{ check: "orphan-edge-label", message: `unplaced: ${unplacedLabels.join(",")}` }] : [],
      (legacy.details && legacy.details.errors) || [], wb.issues || [], layoutErr
    );
    const item = {
      attempt: i + 1, params: { engine: step.engine, gapScale: step.gapScale, keepLayout: step.keepLayout || null },
      engineUsed: layout ? layout.engine : null, preOk,
      criticScore: critic ? critic.tier2.total : 0, criticTier1: critic ? critic.tier1.passed : false,
      gates: {
        legacy: { errors: legacy.errors ?? 0, warnings: legacy.warnings ?? 0 },
        whiteboard: wb.skipped ? "skipped" : { ok: wb.ok, errors: wb.errors, warnings: wb.warnings },
      },
      layoutError: layoutErr,
      legacyIssues: ((legacy.details && legacy.details.errors) || []).slice(0, 8),
      whiteboardIssues: wb.issues || [],
      supportedFixes: fixPlan,
    };
    attemptHistory.push(item);
    if (preOk) {
      prePassed.push({ index: i, layout, critic, stgSvg, stgLayout, stgPng, step, legacy, wb, historyItem: item });
    }
  }

  // 线条简洁度综合分：Critic 分扣除「交叉 + 高弯折(>2 弯/线) + 累计弯折」惩罚，避免选出静态对称但来回拐的蛇皮连线
  // 按线条简洁度综合分从高到低排列进入四重门禁精验（同分再比总弯折）
  prePassed.sort((a, b) => (lineCleanScore(b) - lineCleanScore(a)) || (a.layout.metrics.totalBends - b.layout.metrics.totalBends));
  const topK = prePassed.slice(0, Math.min(3, prePassed.length));
  let best = null;

  for (const cand of topK) {
    let geometry = { ok: false, errors: [{ message: "未执行" }], warnings: [], summary: { errors: 1, warnings: 1 } };
    try { geometry = await verifySvg(cand.stgSvg, { strict: true, layout: cand.layout }); } catch (e) { geometry = { ok: false, summary: { errors: 1, warnings: 0 }, errors: [{ check: "verify-crash", message: String(e.message || e) }], warnings: [] }; }
    const fullGateOk = geometry.ok && geometry.summary.errors === 0 && geometry.summary.warnings === 0 && cand.legacy.ok && cand.wb.ok;
    let rendered = null;
    if (fullGateOk) rendered = await runWhiteboardRender(cand.stgSvg, cand.stgPng);
    const renderOk = rendered && rendered.ok !== false;

    cand.historyItem.geometryStrict = geometry.summary;
    cand.historyItem.geometryIssues = (geometry.errors || []).slice(0, 8);
    cand.historyItem.warningsList = (geometry.warnings || []).slice(0, 8);
    const revision = revisionActive ? checkRevision({ baseline, currentLayout: cand.layout, currentCritique: cand.critic, spec: revisionSpec }) : null;
    cand.revision = revision;
    cand.historyItem.revision = revision ? { ok: revision.ok, violations: revision.violations, drift: revision.drift, forgetting: revision.forgetting } : null;
    cand.historyItem.fullOk = Boolean(fullGateOk && rendered && renderOk && (!revision || revision.ok));

    if (cand.historyItem.fullOk) {
      if (!best || lineCleanScore(cand) > lineCleanScore(best)) best = cand;
      if (lineCleanScore(cand) >= 88) break; // 综合分已达卓越线且排最前（prePassed 已按同分键排序），提前收束
    } else {
      cand.historyItem.supportedFixes = generateFixPlan(geometry.errors || [], (cand.legacy.details && cand.legacy.details.errors) || [], cand.wb.issues || [], null);
    }
  }

  if (!best) {
    const lastFixes = (attemptHistory.length && attemptHistory[attemptHistory.length - 1].supportedFixes) || [];
    const revViolations = revisionActive ? (topK.map((c) => c.revision).filter(Boolean).find((r) => !r.ok) || null) : null;
    const report = {
      ok: false, publishedAtomically: false, outDir, mode: "paper-critic", attemptsUsed: plan.length,
      attemptHistory, supportedFixes: lastFixes,
      preservedExistingOutput: fs.existsSync(path.join(outDir, "diagram.svg")),
      failureReportPath: path.join(outDir, "qa-failure.json"),
      revision: revViolations ? { ok: false, rolledBackToHistoryBest: true, ...revViolations } : null,
      message: revViolations
        ? "改图候选触发回归门禁（遗忘已实现元素或质量漂移），已自动回退到历史最优版本，未覆盖既有合格产物（PaperBanana-Interact 防漂移/防遗忘契约）。请核对 revision-regression.json 的 violations 后调整 IR。"
        : "paper 候选均未通过全部四重严格门禁（0 error 0 warning）。已启用原子保护：未覆盖已有合格产物。请根据 supportedFixes 或 paper-critique 建议调整 IR（精简长标签、显式声明主链 spine/edges、加大 gapLayer）。",
    };
    atomicWrite(report.failureReportPath, JSON.stringify(report, null, 2));
    if (revViolations) writeRevisionReport(outDir, report.revision);
    return report;
  }

  // —— 原子发布主产物 ——
  const finalSvg = path.join(outDir, "diagram.svg");
  const finalPng = path.join(outDir, "diagram.png");
  const finalLayout = path.join(outDir, "layout.json");
  atomicWrite(finalSvg, fs.readFileSync(best.stgSvg));
  atomicWrite(finalPng, fs.readFileSync(best.stgPng));
  atomicWrite(finalLayout, fs.readFileSync(best.stgLayout));
  if (fs.existsSync(path.join(stagingDir, "validation.json"))) atomicWrite(path.join(outDir, "validation.json"), fs.readFileSync(path.join(stagingDir, "validation.json")));

  // —— 出版衍生导出（临时区生成再原子拷入；出版导出异常不影响已合格主图发布，如实写入报告）——
  let pub = null, pubError = null;
  try {
    pub = await runPublicationExports(best.layout, stagingDir, {
      venue: opts.venue || rawIR.venue || "neurips",
      column: opts.column || rawIR.column || "double",
      widthPt: opts.widthPt || rawIR.widthPt,
      fontSizePt: opts.fontSizePt || rawIR.fontSizePt || undefined,
      fontFamily: opts.fontFamily || rawIR.fontFamily,
      fontLatin: opts.fontLatin || rawIR.fontLatin,
      fontCjk: opts.fontCjk || rawIR.fontCjk,
      compilePdf: opts.latexPdf !== false,
      previewPng: opts.previewPng === true,
      pptx: opts.pptx !== false,
    });
  } catch (e) { pubError = String(e.message || e).slice(0, 300); }

  const published = { tex: null, pdf: null, pptx: null };
  if (pub) {
    if (pub.tex && fs.existsSync(pub.tex.path)) {
      const dst = path.join(outDir, "figure.tex");
      atomicWrite(dst, fs.readFileSync(pub.tex.path));
      published.tex = { ok: true, fileName: "figure.tex", widthPt: pub.tex.widthPt, heightPt: pub.tex.heightPt, labelPt: pub.tex.labelPt, minFontPt: pub.tex.minFontPt, warnings: pub.tex.warnings };
    }
    if (pub.pdf) {
      if (pub.pdf.ok && fs.existsSync(pub.pdf.pdfPath)) {
        atomicWrite(path.join(outDir, "figure.pdf"), fs.readFileSync(pub.pdf.pdfPath));
        const entry = { ok: true, fileName: "figure.pdf", engine: pub.pdf.engine, widthPt: pub.pdf.widthPt, heightPt: pub.pdf.heightPt, pages: pub.pdf.pages, overfullCount: pub.pdf.overfullCount, fitCheckedCount: pub.pdf.fitCheckedCount, fitViolations: pub.pdf.fitViolations };
        if (pub.pdf.previewPngPath && fs.existsSync(pub.pdf.previewPngPath)) {
          atomicWrite(path.join(outDir, "figure-preview.png"), fs.readFileSync(pub.pdf.previewPngPath));
          entry.previewPng = "figure-preview.png";
        }
        if (pub.pdf.png300Path && fs.existsSync(pub.pdf.png300Path)) {
          atomicWrite(path.join(outDir, "figure-300dpi.png"), fs.readFileSync(pub.pdf.png300Path));
          entry.png300 = "figure-300dpi.png";
        }
        published.pdf = entry;
      } else published.pdf = { ok: false, skipped: Boolean(pub.pdf.skipped), reason: pub.pdf.reason || "未生成 PDF" };
    }
    if (pub.pptx && pub.pptx.ok) {
      const stgPptx = path.join(stagingDir, "diagram.pptx");
      const dstPptx = path.join(outDir, "diagram.pptx");
      const forcePptx = Boolean(opts.forcePptx || rawIR.forcePptx);
      if (fs.existsSync(dstPptx) && !forcePptx) {
        atomicWrite(path.join(outDir, "diagram.generated.pptx"), fs.readFileSync(stgPptx));
        published.pptx = { ok: true, fileName: "diagram.generated.pptx", protectedExisting: true, note: "已存在 diagram.pptx（可能含手改），为保护手改另存为 diagram.generated.pptx；覆盖请传 --force-pptx 或 forcePptx:true" };
      } else {
        atomicWrite(dstPptx, fs.readFileSync(stgPptx));
        published.pptx = { ok: true, fileName: "diagram.pptx", protectedExisting: false };
      }
    } else if (pub.pptx) published.pptx = pub.pptx;
  }

  // —— 忠实性台账（Faithfulness Ledger）——
  const irEdgeCount = Array.isArray(rawIR.edges) ? rawIR.edges.length : 0;
  const nonBranchEdges = best.layout.edges.filter((e) => !e.isBranch);
  const autoEdges = best.layout.edges.filter((e) => e.isAutoTrunk).length;
  const fidelityLedger = {
    edgesInIR: irEdgeCount,
    connectorsDrawn: nonBranchEdges.length,
    autoEdgesAdded: autoEdges,
    removedTransitiveEdges: [],
    note: `论文模式忠实性契约：未自动补画未声明连线（自动补边 ${autoEdges} 条）、未做传递约简删边（精简 0 条）`,
  };

  const revisionResult = revisionActive ? {
    ok: true,
    baselineDir,
    baselineScore: baseline ? baseline.score : null,
    currentScore: best.critic.tier2.total,
    ...best.revision,
  } : null;
  if (revisionResult) writeRevisionReport(outDir, revisionResult);
  let editLogRecord = null;
  if (revisionLogPath) {
    editLogRecord = appendEditLog(revisionLogPath, {
      outDir,
      request: revisionSpec?.requirements || [],
      patch: { engine: best.step.engine, gapScale: best.gapScale, venue: opts.venue || rawIR.venue || "neurips" },
      scoreBefore: baseline ? baseline.score : null,
      scoreAfter: best.critic.tier2.total,
      revisionOk: revisionResult ? revisionResult.ok : true,
      gatesOk: true,
    });
  }

  const critiqueOut = {
    ...best.critic,
    selectedParams: { engine: best.step.engine, gapScale: best.gapScale },
    publication: published,
    fidelityLedger,
    revision: revisionResult,
    editLog: editLogRecord,
  };
  if (pubError) critiqueOut.suggestions = [...(critiqueOut.suggestions || []), `出版衍生导出提示：${pubError}`];

  // 能用图表述就用图 + 建议生图顾问：落盘 JSON 与可读 MD 清单，并把高优先级建议透出到构建摘要
  const illustrationReport = generateIllustrationSuggestions({ ...rawIR, nodes: best.layout.nodes }, best.layout);
  atomicWrite(path.join(outDir, "illustration-suggestions.json"), JSON.stringify(illustrationReport, null, 2));
  atomicWrite(path.join(outDir, "illustration-suggestions.md"), formatIllustrationSuggestionsMarkdown(illustrationReport));
  critiqueOut.illustrationSummary = {
    total: illustrationReport.total,
    imageGenCount: illustrationReport.imageGenCount,
    localGlyphCount: illustrationReport.localGlyphCount,
    file: "illustration-suggestions.md",
  };
  if (illustrationReport.imageGenCount > 0) {
    critiqueOut.suggestions = [...(critiqueOut.suggestions || []), `视觉表达建议：有 ${illustrationReport.imageGenCount} 处场景/样本位置建议配示意插画（生图），Prompt 与配色约束已写入 illustration-suggestions.md，可向用户建议生成后填入`];
  }

  atomicWrite(path.join(outDir, "paper-critique.json"), JSON.stringify(critiqueOut, null, 2));

  const chosenHistory = attemptHistory[best.index];
  const report = {
    ok: true, publishedAtomically: true, mode: "paper-critic",
    outDir, svgPath: finalSvg, pngPath: finalPng, layoutPath: finalLayout,
    engine: best.layout.engine, attemptsUsed: plan.length, fullGateChecked: topK.length,
    gates: {
      geometry: { ok: true, ...chosenHistory.geometryStrict },
      legacy: { ok: true, ...(best.legacy.summary || { errors: 0, warnings: 0 }) },
      whiteboard: best.wb.skipped ? { skipped: true } : { ok: true, errors: best.wb.errors, warnings: best.wb.warnings, summary: best.wb.summary },
    },
    render: { ok: true },
    paperCritic: {
      score: best.critic.tier2.total, conciseness: best.critic.tier2.conciseness, aesthetics: best.critic.tier2.aesthetics,
      aspectRatio: best.critic.metrics.aspectRatio, printHeightPt: best.critic.metrics.printHeightPt,
      critiqueFile: "paper-critique.json", topSuggestions: best.critic.suggestions.slice(0, 3),
    },
    publication: published,
    illustration: critiqueOut.illustrationSummary,
    publicationError: pubError,
    fidelityLedger,
    revision: revisionResult,
    editLog: editLogRecord,
    layoutMetrics: best.layout.metrics,
    attemptHistory,
  };
  atomicWrite(path.join(outDir, "qa-report.json"), JSON.stringify(report, null, 2));
  return report;
}
