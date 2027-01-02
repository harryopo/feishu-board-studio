# Changelog

## 2.18.4 (2027-01-02)

### Restore 24-diagram gallery tables with larger images

- Restored the full per-image comparison gallery in root README.md / README.en.md: 12 Feishu/screen diagrams + 12 paper/report diagrams.
- Replaced the small 190px preview tables with two-column HTML gallery tables: each preview renders at 100% of its half-width cell (roughly twice the old width), clickable to the full-size PNG.
- Simplified each caption to a bold title and one short line (style/color + use case); kept source, palette, font, and reproduction details in the Strands Showcase guide.
- Documentation-only change; no rendering or layout code changed.

## 2.18.3 (2027-01-02)

### Human-readable README and core construction method

- Added a plain-language "核心构建方法 / How it works" section: describe structure (JSON) → automatic layout → render → pre-delivery checks → export; plus the corresponding script entry points and the self-generated pipeline diagram.
- Rewrote the Chinese README to speak to human readers first: replaced `F1/F2`, "IR 驱动", "四重硬门禁护航" and other internal phrasing in the lead with task language; simplified layout selection into "what you want to draw → recommended choice → deliverables".
- Synced README.en.md to the same structure; updated banner version to v2.18.3.
- Documentation-only change; no rendering or layout code changed.

## 2.18.2 (2027-01-02)

### README positioning and simplification

- Repositioned the project in README.md / README.en.md as an architecture & flowchart drawing skill with native editable Feishu whiteboard export, replacing the technical "declarative IR + four hard gates" headline.
- Rewrote both READMEs to be scannable: concise overview, six-style gallery, single Strands 24-diagram overview linking to the full showcase guide, quick start, Feishu publish steps, paper-figure examples, layout/style/export table, short quality-check note, and compact docs index. Removed redundant long tables, full JSON sample, CLI flag dump, directory tree, and duplicated capability lists.
- Updated `docs/banner.svg` masthead text to the new positioning; updated package description.
- Documentation-only change; no rendering or layout code changed.

## 2.18.1 (2027-01-02)

### Editorial README masthead redesign

- Replaced the old dark-blue gradient `docs/banner.svg` (v2.8) with a warm-paper editorial masthead: `#F7F4EF` paper ground, ink `#1D2128`, terracotta `#BF4520` accent hairlines, sans-serif typography only, and a quiet four-layer architecture vignette. Removed gradient glows, rainbow chips and pill soup.
- Reworked README.md / README.en.md top blocks: removed seven multicolor shields badges; replaced with one restrained metadata line (version / license / Node / layouts / styles / 24 showcases), compact single-line navigation, and one-line positioning statement.
- Updated metadata to v2.18.1; no layout/rendering code changed.
## 2.18.0 (2027-01-01)

### Strands Agents SDK 24-diagram layout / palette / font showcase

- New `docs/showcase/strands-agent/`: 24 architecture diagrams built from the same Strands Agents SDK domain (open-source AWS Agent SDK; non-official visualization based on official GitHub/docs):
  - F2 screen / Feishu family (12): six layered style variants (`editorial`, `pure-arch` tech-blue, `blueprint`, `notion`, `claude`, `sketch`), free topology, flowchart (StopReason loop), sequence (one tool call), `bipanel` (Harness vs Harness SDK), `teaser` (4-stage pipeline), `stacked` (4-layer vertical).
  - F1 paper family (12): `spine` × 3 (`ink-carmine` wine red + academic font; `mono-blue` tech blue + Lexend; `grayscale` + Times), `lanes-h` × 2 (`science` + campus; `ink-carmine` + Times), `serpentine` (`forest-ochre` + Roboto Serif), `unet` (`midnight-copper` + sans), `dual-column` (`ink-carmine` + academic), `contrast` (`verdict` + campus), `grid` (`neurips` + sans), paper layered (`ink-carmine` + Roboto Serif), paper free topology (`mono-blue` + Lexend).
- Every diagram builds through the four hard gates with 0 errors / 0 warnings; source IRs in `docs/showcase/strands-agent/ir/`, manifest in `manifest.json`, 1800px optimized PNGs in `images/`, overview grid in `overview-grid.png`.
- Root `README.md` embeds the full 24-row Markdown showcase tables (F2 + F1) and selection cheat-sheet; `README.en.md` links the showcase; `docs/showcase/strands-agent/README.md` contains the complete guide (route → layout → color → font → reproduction commands) and official Strands references.
- Version 2.18.0.
## 2.17.5 (2027-01-01)

### Self-contained export tests + repository AI development norms

- `tests/fixtures/v215-lanes-h.mjs`: in-repo fixture (layoutIR + renderIR on the RAS lanes-h IR) shared by drawio / vsdx / html export tests, replacing three hardcoded local workspace absolute paths. All three tests remain green (drawio 6/6, html 9/9, vsdx 6/6).
- Added `AGENTS.md` (repo map, coding rules, test gates, versioning checklist, git rules, memory rules) and `CLAUDE.md` entry pointer.
- `.gitignore`: added `_dbg-*.mjs` local debug scripts.
- Version 2.17.5.
## 2.17.4 (2027-01-01)

### Latest TDSF 01 (base layered TALA grid) promoted as F2 main recommendation

User review: "这个最好，然后更新skill吧" on the fixed `01-f2-layered` (editorial + 4 container bands + balanced slim layer arrows + circular badges 1~4, no duplicated numbering).

- `SKILL.md` Phase 0.5A2: F2 / Feishu / layered & process architecture now recommends **base layered (TALA grid + `style:"editorial"` + `layerArrows:true` + auto circular badges)** first; `stacked` stays for vertical knowledge infographics / report pages, `bipanel` for two-domain contrast, `teaser` for horizontal stage/PPT hero.
- `references/layout-catalog.md`: base layered row marked F2 主推荐 (v2.17.4); stacked row downgraded to 竖版首选/次选; main recommendation paragraph updated.
- Version 2.17.4 across package.json, SKILL.md, README badges, CHANGELOG.
## 2.17.3 (2027-01-01)

### Balanced F2 layer arrows + duplicate container numbering fix

User feedback: "箭头的宽度又有点太窄了，就是箭头尾巴又有点太窄了，你要把握住平衡... 序号一，一二二都会重复，这个圆圈一和序号一都重复了".

- F2 layer arrow rebalanced: total height 40px, head height 11px (28%), head width ≤30px, shaft width 40% of head (~12px), tail 29px. (v2.17.2 was 26 head / 6 shaft — tail too narrow; v2.17.1 was 50/18 head-heavy.)
- Duplicate numbering fix in TDSF 01 IR: container labels `"1 桌面端..."` → `"桌面端..."` so editorial circular badges (1,2,3,4) are the only numbering. Added renderer guard in `renderZoneLabels`: if label starts with a manual numeric prefix (`1 ` / `01 ` / `一、` etc.), auto-suppress the circular badge; `ir-schema.md` documents the rule.
- Rebuilt TDSF 01; refreshed `对比-A-F2基础四版.png` and `总览-14版式.png`; `test-v216-layer-arrows` 5/5 PASS; version 2.17.3.
## 2.17.2 (2027-01-01)

### F2 layer arrow shape: narrower head, longer tail

User feedback on the v2.17.1 01 arrow: "箭头的头太宽，然后箭头尾巴太短".

- F2 layer arrows reshaped from 50×18 (head-heavy) to a slender long-shaft arrow: height 42px, head height 9px (22%), head width ≤26px, shaft width 24% of head (~6px), tail ≈33px. Paper arrows remain unchanged (104×40 block).
- Rebuilt TDSF 01; updated `tests/test-v216-layer-arrows.mjs` F2 bounds (headW 16~26, h 32~42, tail ≥24); 5/5 PASS.
- Version 2.17.2 across package.json, SKILL.md, README badges, CHANGELOG.
## 2.17.1 (2027-01-01)

### Slimmer F2 layer arrows + `stacked` promoted as main option

User review of the TDSF 14-layout run: "01 的箭头还是太粗了，你自己审核一下；07 的效果反而很好，我推荐为主选项；论文的没啥毛病".

- **Layer arrows audit (F2 only)**: `computeLayerArrows` previously generated 104×40 px block arrows for all styles. Paper arrows kept unchanged (user approved), but F2 styles now render slimmer: head width ≤50px (min 24), height ≤18px, shaft width 0.24×head width; editorial arrow tokens lightened to fill `#E9EDF3` / stroke `#6E7B90` / sw 1.0. Rebuilt TDSF 01 layered image; still 0 error / 0 warning.
- **`stacked` is now the recommended F2 default**: `SKILL.md` Phase 0.5A2 now recommends `stacked` first for F2/Feishu/general explanation; `references/layout-catalog.md` marks `stacked` as 主推荐（v2.17.1 实测首选）.
- **Test**: `tests/test-v216-layer-arrows.mjs` updated to assert the new F2 bounds while keeping paper bounds; 5/5 PASS.
- Docs/version: SKILL.md 2.17.1, package.json, README badges, CHANGELOG updated.
## 2.17.0 (2027-01-01)

### Layout paradigms: real layout compositions (`bipanel` / `teaser` / `stacked`), not palette swaps

User feedback: "‘风格’不是颜色/字体；要的是不同版式排版的风格", with three liked reference diagrams to reverse-engineer (multi-Agent product vs DSH-projects two-panel comparison, GigaBrain-0.8-WAM horizontal teaser, "AI 的 12 个核心概念" vertical nested infographic). Also arrows were considered too thick from the previous layer-arrow pass.

- **New nested-block layout engine `scripts/lib/layout-blocks.mjs`** with three `layout` modes:
  - `bipanel`: left/right unequal comparison panels, roots auto-equalized to the same outer height, `canvasWidth` + `weight` distribute extra width; nested row/stack containers for equal card rows, pill stacks, full-width conclusion card, dashed emphasis zone.
  - `teaser`: horizontal 16:9 stage pipeline, roots top-aligned with content-driven unequal widths, recursive nested groups, optional central emphasis stage; rows/stack inside stages.
  - `stacked`: vertical numbered nested infographic, equal-width roots stacked vertically, `number` (`01`) + `aside` right subtitle, row cards / stretched full-width bars.
- **IR extensions** (`normalizeIR` + `ir-schema.md`): container `parent` / `children` / `dir` / `weight` / `width` / `height` / `pad` / `gap` / `header` / `fill` / `stroke` / `dashed` / `number` / `aside` / `stretch` / `badge:false`; node `icon:"none"`, `fill` / `stroke` / `radius`, explicit `width` / `height`; top-level `canvasWidth`. Container `header` explicit 0 is respected (no forced 48px floor).
- **Renderer updates (`render-themed.mjs`)**: nested block containers draw two polylines — `data-zone-bg` (fill only, `stroke="none"`) + `data-zone-frame` (stroke only, `fill="none"`) — so whiteboard-cli does not report nested `node-overlap` AND Chromium `elementsFromPoint` does not misclassify fill areas as lines; `verify-geometry.mjs` lets `data-zone-bg` pass as background but still blocks real frame strokes and connectors. Zone labels support `number` prefix and `aside` right-aligned subtitle; node `fill` / `stroke` / `radius` / `icon:"none"` supported.
- **Docs**: new [`references/layout-paradigms.md`](references/layout-paradigms.md) — analysis of the three reference images (layout / typography / style / effect → reverse-engineered IR method), layout selection table, IR field reference, renderer pitfalls and boundaries. `SKILL.md` adds mandatory Phase 0.5A2 (layout skeleton question before color/font) and a layout-paradigm section; `ir-schema.md` updated; README badges bumped.
- **Demos** (all 0 errors, 0 warnings, 0 crossings, 0 bends): `blocks-test.json` → `out-blocks-test` (stacked 1848×1872), `blocks-teaser.json` → `out-blocks-teaser` (teaser 3728×1488), `blocks-bipanel.json` → `out-blocks-bipanel` (bipanel 4224×1912).
- **Test**: new `tests/test-v217-layout-paradigms.mjs` (6/6 PASS: nested field passthrough, stacked/teaser/bipanel geometry, render output, orphan-node error), added to `test:fast`, `test:all`, `test:v217`.
- Note: the three modes are wired into the F2 themed renderer; `paper` (F1) continues to use its academic skeletons. Not committed / pushed.
## 2.16.0 (2027-01-01)

### Mixed connector mode: big layer arrows + a few key fine edges (`layerArrows`) + mandatory Phase 0.5C survey

User feedback on the TDSF 3-process comparison: "not every module needs an arrow; one big/thick/wide arrow per layer boundary is often clearer — ask the user first". Also wants actual LaTeX/paper variants explored rather than only palette swaps.

- **Phase 0.5C added to `SKILL.md`** (mandatory, before writing IR): ask connector-density mode — 层级大箭头 / 混合（大箭头 + 2~3 条关键细边）/ 逐模块细箭头 / 不画箭头. Hard rule: 当边数 > 8 或边数 > 节点数时必须主动问，默认不再把每个模块都用细箭头连起来。
- **IR `layerArrows: true | [{from,to,dir?}]`** (documented in `references/ir-schema.md`):
  - `normalizeIR` passes it through; `layout-diagram.mjs` computes `layout.layerArrows` inside each gap between adjacent containers (height 68px capped, shaft 104px, head 216px on default 96px gap).
  - New shared lib `scripts/lib/layer-arrows.mjs` draws flat block arrows for **paper / editorial / claude / blueprint / sketch / notion / pure-arch** SVG+PNG.
  - `export-tikz.mjs` maps layer arrows in pt-space: reserves ≥24pt mapped height for every arrowed container gap so paper PDF arrows stay chunky instead of being flattened by mapY compression (verified: 523×378.23pt, labelPt 9.5, Paper Critic 87.6).
  - Verified on TDSF 3-process architecture: 4 containers + 12 nodes + only 3 feedback fine edges (`执行申请 / 观察回传 / 审计回溯`) + 3 big down arrows: TALA grid, 0 crossings, 2 bends, all gates 0 error for paper + 6 F2 styles.
- **Paper matrix run**: 5 academic presets × 3 themes (ink-carmine / midnight-copper / nature-schematic), all compiled to `figure.pdf` + `figure.tex` + `figure-300dpi.png`, all 15 unique (nature-schematic preset row uses bundled Lexend when an explicit theme overrides its native theme to avoid duplicating neurips-sans).
- New test `tests/test-v216-layer-arrows.mjs` (normalizeIR passthrough, layout arrow geometry inside gaps, editorial/pure-arch/paper render 3 `data-layer-arrow` polygons); added to `test:fast`, `test:all`, `test:v216`.

## 2.15.6 (2027-01-01)

### Paper multi-zone outer frame alignment pitfall documented + verified on TDSF 3-process × 7-style run

- Real defect found when comparing all 7 styles: `paper` computes each card width from its own text length (176~232px), so with 4 `containers` + `tala-grid` the four `data-zone` frames had unequal widths (856 / 768 / 860 / 776) and staggered left edges. Fix = give every node an explicit uniform `"width": 256` in the IR before layout; verified all 4 zones become `x=56 / w=984 / right=1040` and canvas width 1168, matching the six F2 styles. Paper labelPt rose 8.5 → 9.5 on word-a4-narrow (523×362.85pt), Paper Critic 82.
- Contact-sheet rule: never fit each panel by height; resize all panels to the same pixel width (700px) so outer frames align visually.
- Added as the sixth iron rule in `SKILL.md` Phase 1 Branch A; docs-only, tests unaffected.

## 2.15.5 (2027-01-01)

### Architecture-first survey + routing matrix: choose the architecture-level schema before any style/export

User feedback on the TDSF trial: the diagram was readable but the hierarchy was unclear, lines zig-zag, borders/markers misaligned; root cause: no up-front discussion of **which architecture-axis** to use (layered / front-back / agent-centric / process-deployment / data-flow), and "论文/技术报告" was allowed to pick the `editorial` style even though that style has no PDF/TikZ/PPTX pipeline. They asked for an explicit routing + style-tier list: what the user chooses must determine exactly what can be exported.

- **New [`references/routing-matrix.md`](references/routing-matrix.md)** (CN): the full routing catalog —
  - Step 1 architecture-axis table (分层 / 前后端 / Agent 核心 / 进程部署 / 数据流 / 自定义) + a **结构大纲确认单** template that must be shown and confirmed before writing an IR; structural limits (8–12 nodes, 2–4 per container, ≤2 feedback edges, prefer adjacent-layer edges).
  - Step 2 style families: **F1 论文族 (`style: paper`)** with all 19 paper themes / 5 academic presets / 11 venues / custom fonts; **F2 屏幕·飞书族** (pure-arch, editorial, claude, blueprint, sketch, notion) with per-style icon slot, glyph support (only editorial, v2.15.4), fixed tokens and explicit boundaries (no PDF/TikZ/300dpi/PPTX/venue/math/Critic).
  - Step 3 export capability matrix (each deliverable × F1 × F2 × how to enable): SVG/PNG, Feishu native board, figure.tex/figure.pdf/figure-300dpi.png, diagram.pptx, drawio/vsdx/html, paper-critique, illustration-suggestions, venue, IconPark, glyph, math.
  - Combination quick-reference: paper + Feishu = F1 same layout (verified); paper requirement + editorial style = conflict (F2 cannot export PDF/PPTX) → force F1; PPTX request → force F1.
  - TDSF 4 candidate architecture outlines (Agent-centric / process-deployment / layered / data-flow) for the next redraw.
- **`SKILL.md` Phase 0.5 rewritten** into Step 0.5A (architecture-axis question + outline confirmation — mandatory before writing the IR), Step 0.5B (style family filtered by placement; F1 vs F2 capability boundary), then export target + icon/illustration questions; Phase 1 Branch B now says "按已确认大纲…" instead of "先内部提炼（不问用户）".
- No script changes; docs-only. Version 2.15.5; tests unaffected.

## 2.15.4 (2027-01-01)

### Editorial style now renders local `glyph` in its top-right visual slot

- **Gap found by the TDSF architecture trial (editorial style + IconPark + glyph + image-slot)**: `render-themed.mjs` only drew `iconTag(...)` for editorial cards, so `glyph` (including the `image-slot` illustration placeholder) was ignored and fell back to a generic box icon.
- **Fix (`scripts/lib/styles/render-themed.mjs`)**: editorial cards with `n.glyph` now render `renderGlyphSvg(n.glyph, n.x + n.w - 44, n.y + 12, 28, 28, nc.iconColor, { nodeId, glyphData })` (carries `data-icon-for` for the geometry gate), otherwise keep the original 24px top-right IconPark icon. No change to other styles or default rendering.
- Verified on `TDSF架构图-杂志编辑风`: 3 glyphs (`image-slot` on 终端工作台, `network-tree` on 工具与上下文编排, `distribution` on 状态域收敛纠错) + 7 IconPark icons; `tala-grid`, 0 crossings, 13 bends (max 3), gates 0/0, Feishu readback 52 nodes / 11 connectors all attached / 28 editable texts.

## 2.15.3 (2027-01-01)

### Mandatory pre-drawing requirement survey (Phase 0.5) + delivery discipline

User feedback after a trial build: "怎么要导出这么多版本，你应该调研用户选型，选择什么配色，什么字体，什么风格，走论文风格还是什么风格，导出可编辑的是ppt还是飞书……不用导出什么页边距的word示意，这些都是测试用的……你也没导出飞书的版本……有没有建议用户或者询问呢？" and then "这些提问是skill的必备前置需求调研，你要完善进去，写入skill的步骤里".

- **New `Phase 0.5 · 需求调研问卷` (mandatory before writing a new IR)**: ask four questions in one go, each with 2–4 explained options and a default recommendation: (1) placement/venue (paper figure / slide deck / Feishu doc / blog-web); (2) style + palette + font bundle (pure-arch tech-blue, editorial, paper midnight-copper, paper ink-carmine XITS+宋体, claude, notion, blueprint, sketch, nature-schematic) and any explicit font preference; (3) editable target (PPT / Feishu native board / draw.io / Visio / none) — export only what was chosen, never the `--editable --html` bundle by default; (4) icons/illustration (IconPark icons ≤2 on paper, local glyphs, AI illustration via prompts-first, or plain text cards) — never silently default to text-only. Record the answers as a design brief and map them to IR fields (`style`, `paperTheme`, `fontFamily`, `icon`, `glyph`, `cleanTextCards`, `--venue`, `--editable`).
- **Delivery discipline written into Phase 5**: only the chosen deliverables go to the user; process/test artifacts (`word-page-sim.png`, `pptx-com-preview.png`, `vsdx-preview.png`, `html-light/dark.png`, selection report, `ir.json`, `layout.json`, `diagram.openapi.json`) stay in the working directory.
- **Phase 5/6 Feishu rule**: if the user says "飞书画板 / 飞书可编辑", the skill must actually execute Phase 6 publish + Phase 7 readback and return the doc link; a local `diagram.openapi.json` alone does not count.
- **Phase 1 Branch B** no longer says "先内部提炼（不问用户）"; it now starts after Phase 0.5.

## 2.15.2 (2027-01-01)

### `lanes-h` with icons/glyphs actually works: `normalizeIR` now passes through `cleanTextCards` / `cardWidth` / `keepPill`

- **Bug (found by the ink-carmine Agent-architecture trial)**: the documented `cleanTextCards: false` switch of `lanes-h` never took effect, because `scripts/lib/ir.mjs normalizeIR` stripped it; the layout always deleted `glyph` / `icon` / `hasExplicitIcon` and rendered plain text cards. `cardWidth` and `keepPill` were likewise dropped.
- **Fix**: `normalizeIR` now emits `cleanTextCards` (default `true`, `false` preserved), `cardWidth` (finite number or null) and `keepPill`. With `"cleanTextCards": false` the paper renderer draws IconPark single-colour icons and `glyph` vector mini-schematics inside the same equal-width lanes-h cards; verified on `agent架构图-墨黑胭脂版` (2 IconPark icons `target`/`cycle` + 3 glyphs `network-attn`/`network-tree`/`bar-compare`, 5 plain cards): word-a4, labelPt 9.5 / min 8.5, Critic 98.8, 0 crossings, 5 bends, 8/8 edges, gates 0/0, PDF 415×252.88pt.
- **Test**: `tests/test-v213-lanes-h.mjs` gains case 6 (glyph + explicit icon retained with `cleanTextCards:false`), now 6/6 PASS.
- **IconPark icons now render in LaTeX/TikZ PDF (`scripts/lib/icon-tikz.mjs` + `scripts/export-tikz.mjs`)**: v2.15.2 parses IconPark outline `path d` (M/L/H/V/C/S/Q/T, relative variants; A arcs skipped safely, never fabricating curves) into TikZ `\draw` paths; `nodeContentMetrics` reserves the same 44px left visual area for explicit icons as for glyphs. On the ink-carmine Agent figure, `figure.pdf` now shows `target` (用户目标) and `cycle` (ReAct 主循环) beside the three glyphs: 415×252.88pt, labelPt 9.5 / min 8.5, fitViolations 0/19, Critic 98.8.
- **Test fixes**: `tests/test-paper.mjs` academic-preset assertion updated 4 → 5 (adds v2.15 `nature-schematic`); `npm run test:paper` 13/13 PASS, `npm run test:fast` ALL PASS across 13 suites.
- Also adds the `v2.15.1` vsdx typography fix from the same test series.

## 2.15.1 (2027-01-01)

### vsdx card typography adapts to the target text-block width (found by the real Agent-architecture build)

- **Bug**: `scripts/export-vsdx.ps1` hard-coded card text at 10pt and container titles at 11pt. On a `word-a4` (415pt) figure, two-line cards (heading + note) wrapped to three lines and overflowed the card box in `vsdx-preview.png` (Visio is the editable source, but it must still look clean). 
- **Fix**: card font size now scales with the target width (`clamp(6.0, 10.0, WidthPt * 7.5 / 415)` → 7.5pt at 415pt, 9.0pt at 523pt) and container titles follow as `min(11, cardPt + 2)`; card text-box margins reduced to 0.035in / 0.02in. Rebuilt the Agent-architecture test figure: `vsdx-preview.png` no longer overflows; `npm run test:v215` still 49/49 PASS (vsdx 6/6).
- Verified with a fresh generic AI Agent architecture IR (`v2.15-实测-agent架构图/ir-agent-arch.json`): 3 equal stage containers (感知与记忆 / 推理与规划 / 行动与治理), 8 nodes, 8 edges, word-a4 `lanes-h`, Critic 98.8, labelPt 9.0 / min 8.0, 0 crossings, 5 bends (max 3), geometry/legacy/whiteboard 0/0, PDF 415×245.35pt (14.64×8.66cm), `--editable --html` all ok (pptx/openapi/drawio/vsdx/html).

## 2.15.0 (2027-01-01)

### Final layout back to `lanes-h` with a crowding guard, "editable" as a delivery contract (pptx / openapi / drawio / vsdx), interactive self-contained HTML, Nature mm venues, and 9 external skills absorbed

User feedback on v2.14: "这个不要哈，这个太挤了" (the one-row compact Word-A4 variant at 7.0pt is too cramped), "然后是不是吸纳了上述的所有我给你的你调研的skill？我要做到最好的" (absorb everything from the surveyed skills). This release withdraws the cramped one-row default, hardens the recommender, and adds four editable / publication deliverables.

- **Layout recommender crowding guard (`scripts/recommend-layout.mjs`)**: every candidate ranking now carries `labelPt`, `corridorSlack` (pt left in the corridors after scaling), `minGapPx` / `minGapPt`, `density`, `crowded`, `crowdReasons`. A candidate is `crowded` when `labelPt < 8.2pt` OR `minGapPt < 6pt` OR `corridorSlack / textWidth < 4%`. Crowded candidates can never be selected; the structural lock still applies but only inside the non-crowded pool; when every candidate is crowded the best of the crowded pool is returned with an explicit "use a wider venue" note and `allCrowded: true`. Measured: the Linux RAS 8-node IR (3 containers 3/2/3) recommends `lanes-h` on `word-a4` / `word-a4-25` / `word-a4-narrow`; the v2.14 single-container one-row prototype (6.75pt on word-a4, 7.75pt on a4-25) is now judged crowded and re-routed to `spine-down` (9.5pt); a 4-station linear chain still gets `spine-row` (9.5pt), so the guard does not over-fire on small content.
- **Final Word-A4 artifact = `lanes-h` (`scripts/lib/layout-lanes-h.mjs` constants unchanged)**: stageGap 88, intraGap 56, box 276×428, card 216×72. Probing wider gaps proved it hurts (100/64 drops to 8.50pt, below the documented 8.75 floor), so the geometry was kept as-is. Real build on `ir-H-lanes-equal.json` with `--venue word-a4 --force-pptx --preview-png --editable --html`: `ok=true`, engine `lanes-h`, attemptsUsed 4, geometry/legacy/whiteboard all 0 error 0 warning, crossings 0, totalBends 5 / maxBends 3, paddingViolations 0, edgesInIR 8 = connectorsDrawn 8 (auto 0, transitive reduction 0), Critic 96.8, labelPt 8.75 / minFontPt 7.75, figure 415pt × 231.31pt (14.64 × 8.16 cm), 1 PDF page, overfull 0, fitViolations 0 of 19 checks, zero `*.generated.pptx` in the out dir.
- **"Editable" delivery contract (`--editable` = `--drawio` + `--vsdx`, wired in `scripts/build-diagram.mjs`)**: one build emits `diagram.pptx` (native PowerPoint shapes + Cambria Math), `diagram.openapi.json` (native Feishu board nodes), `diagram.drawio` (`scripts/export-drawio.mjs`: mxfile XML, bound `source`/`target`, waypoints, `validateDrawioXml` with danglingSources 0; lanes-h: 12,886 B, 30 vertex cells, 10 edge cells, 25 waypoints), `diagram.vsdx` (`scripts/export-vsdx.mjs` + `export-vsdx.ps1`: PowerShell + Visio COM native `Shape` elements, no raster; 20,086 B zip, 28 native shapes in page1.xml, `vsdx-preview.png`). Failures are recorded in `qa-report.json.editableExports` and never overturn the already-gated publication artifacts. Known limits stated honestly: vsdx preview is ~96 dpi (Visio `Page.Export` default), 1D polylines are geometrically placed rather than glued to Visio connection points, and the vsdx page is 415 × 266 pt vs the PDF's 415 × 231 pt (canvas-ratio convention).
- **Self-contained interactive HTML (`scripts/export-html.mjs`, Archify / Cocoon line)**: `buildHtml(layout, svgText, opts)` / CLI `export-html.mjs <layout.json> --out diagram.html [--svg diagram.svg] [--theme light|dark] [--title ...] [--version 2.15.0]`; single file with the SVG inlined, zero external links (no CDN, no `@import url`, no external fonts), cursor-centred wheel zoom 0.1–8×, pointer drag pan, reset, export SVG, export 2× PNG, print hides the toolbar. Light = paper `#F5F5F5` / ink `#2D3142` / terracotta `#BF4520`; dark = slate-950 `#0B1220` + `#E2E8F0` + `#22D3EE` with a JetBrains Mono stack. Fixed a real bug: a source SVG that only carried `viewBox` (no `width`/`height`) collapsed to a 0-sized box inside the absolutely-positioned layer and rendered blank; the builder now injects intrinsic width/height from the viewBox and a regression assertion locks it. Dark mode currently styles the shell only — the inline SVG keeps its own paper palette (full dark inversion is next).
- **Nature venues and theme (`scripts/lib/paper-critic.mjs`, `scripts/lib/styles/render-paper.mjs`, `scripts/lib/ir.mjs`, `scripts/lib/paper-builder.mjs`)**: new venues `nature-single` (89 mm → 252.3pt), `nature-136` (136 mm → 385.5pt), `nature-double` (183 mm → 518.7pt); target label size for `nature-*` is 7.0pt (`minLabelPtForVenue()`, other venues stay 8.2pt) and `paper-builder.mjs` now includes `nature*` venues in its estimated-label pass; new `paperTheme: "nature-schematic"` (alias 自然示意风; thin strokes 0.9, edge width 1.0, low-saturation tint zone bands, no shadows or gradients, single terracotta focus) with `ACADEMIC_PRESETS["nature-schematic"]`; `resolvePaperTheme()` returns null for unknown names instead of silently falling back. Measured on `nature-136`: 385.5pt = 136.0 mm × 214.37pt, labelPt 7.5 / min 6.5, Critic 96.8, 0/0 gates, overfull 0. All nine pre-existing venue width keys are unchanged. Known limit: `nature-single` 89 mm cannot hold this 8-node IR (lays out at 260.04pt against a 252.3pt target, labelPt 6) — use `nature-136` or ≤5 nodes on the narrow venue.
- **Absorption matrix (`references/skill-absorption-matrix.md`)**: 12 surveyed skills (archify, Cocoon, schematic-figure, diagram-design, svg-diagram, codex-visio, thesis-figure, drawio-skill, archscribe, …) each with absorbed / already-covered / not-absorbed-and-why, the concrete capability landed, its test file and measured numbers.
- **Docs**: `SKILL.md` frontmatter version 2.15.0 + v2.15 description段, venue table (nature rows, one-row demoted to a crowding-guarded option), Phase 3 flags, `nature-schematic` preset row, Phase 5 delivery contract table (pptx / openapi / drawio / vsdx / html), 6 new "已知坑" rows, and a link to the absorption matrix in the skill-boundary section; `references/ir-schema.md` gains the nature venues, `nature-schematic` theme and the recommender crowding fields (plus a repaired spliced paragraph and a restored Data-model header).
- **Tests**: new `tests/test-v215-recommender.mjs` (9), `test-v215-drawio.mjs` (6), `test-v215-vsdx.mjs` (6), `test-v215-feishu-lanes-h.mjs` (10), `test-v215-html-export.mjs` (9), `test-v215-nature-preset.mjs` (9); `tests/test-v214-layout-advice.mjs` expectations updated to the crowding rules. `npm run test:v215` = 49/49 PASS, wired into `test:fast` and `test:all`; `npm run test:v215` exit 0 on the final scripts.

## 2.14.0 (2027-01-01)

### Final version: one-row horizontal spine that reaches the physical font ceiling, content-driven layout recommender, and native Feishu corner marks

User feedback on v2.13: "还是之前的那样一条的好看，要根据内容灵活选用" (the single horizontal row from the earlier `theme-wine` prototype reads better for this architecture; the layout should be chosen per content) plus "完善飞书部分" (close the remaining gaps in the native Feishu output). This release does three things: makes the one-row `spine` genuinely readable in Word, adds a layout recommender, and fills the Feishu native corner-mark gap.

- **Proportional compact card sizing (`scripts/lib/styles/specs.mjs`, `compactCardSizes(nodes)`)**: the previous compact pass sized each card independently, so one card with a corner badge (`sigb`, reqW/w ≈ 0.44 vs 0.34–0.36 for the rest) dragged the whole figure's font size down. Now every card width is `n.w_i = K · reqW_ref_i` with a single global `K` (1.13 real-Noto headroom + both-side padX + badge), where `reqW_ref` uses the same metric as the TikZ exporter's `nodeContentMetrics`. `compactCardSize` (single-node) is kept as a compatible entry point.
- **`spine` + `direction: "RIGHT"` compact mode (opt-in `"compact": true` in IR, `scripts/lib/layout-spine-h.mjs`)**: strips glyphs/icons for clean text cards, tightens gutters (min corridor 40px), outer margins (left 24px) and container padding (top 48px, which also clears the 48px threshold of the padding gate → `paddingViolations: 0`), and clamps the fan-out bus X inside the corridor. Default (`compact` absent) behaviour is unchanged.
- **Explicit IR `width`/`height` honoured (`scripts/lib/ir.mjs`)**: `normalizeIR` no longer discards a user-supplied card `width`/`height` (still snapped to a multiple of 4).
- **Measured result on the Linux RAS 8-node IR (one row, 0 crossings, 1 bend, 8/8 edges 1:1, 0 auto edges, geometry/legacy/whiteboard 0 error 0 warning, pdf + pptx ok)**:
  `word-a4` (415pt) → **7.0pt** labels (Critic 89.4); `word-a4-25` (454pt) → **7.75pt** (94.3); `word-a4-narrow` (523pt) → **9.0pt** (97.3). Baseline (v2.13 non-compact) was 6pt with label/edge collisions.
- **Physical ceiling documented, not hidden**: under `word-a4` the TikZ budget (`nodePxSum=1176`, `gapPxSum=240`, `minRun=20`, `fGapDesiredMin = min(reqF·0.95, max(0.08, 12/minRun))`, corridor feasibility `(targetW − nodePxSum·reqF)/gapPxSum ≥ fGapDesiredMin`) is satisfied at P=7.0 (0.306 ≥ 0.276) and fails at P=7.25 (0.263 < 0.284). Larger print therefore requires a wider text block (`word-a4-25` / `word-a4-narrow`) or dropping labels — not a code defect.
- **Layout recommender (`scripts/recommend-layout.mjs`, CLI + `recommendLayout(ir, opts)`)**: pure JS (no xelatex, no network) evaluates `spine-row(compact)` / `lanes-h` / `spine-down` / `serpentine(wrapCols=3)` on the actual layout + `exportTikZ` output and ranks by labelPt×10 + structural fit − crossings×120 − bends×8 − maxBends×10 − overlaps×10000, returning `recommended.irPatch`, `minRowWidthPt` and `suggestedVenueForOneRow`. Measured: wine RAS → `spine-row`, one row ≥7pt needs ≈417pt; equal-box 3-container case → `lanes-h`, 279pt.
- **Feishu native corner marks (`scripts/lib/feishu-native.mjs`)**: `badge` is now emitted as a native right-aligned bold `text_shape` (font_size 14, colour from the card's `noteColor`, 12px right inset), `verdict`/`state` as native `svg` nodes (no invented Feishu fields, not part of the editable text set); priority `verdict > state > badge > stackLabel`; `meta` gains `badgeNodes / verdictSvgs / stateSvgs / skippedCornerMarks`.
- **Fixed a real Feishu regression**: the zero-source-leak gate ran `hasLatexSourceLeak` over every plain IR text, so snake_case literals such as `mc_event` were misread as subscript source and the whole `diagram.openapi.json` build threw without writing the file. New `nativeTextHasLeak` only routes text containing `$`, backslash or braces through the full check. Verified: H1 hazard IR now emits 低危(a001:9)/中危(a001:11)/高危(a001:13) as text_shapes, and the wine RAS OpenAPI now persists with CE/UE, mc_event, trace, 巡检反馈 and Recovery Actions.
- **Docs**: `SKILL.md` restored to a single copy (it had been pasted three times, 549 lines with two stale 2.10.0 frontmatters and mid-sentence truncation) and updated with the one-row compact row in the venue table, the "按内容选型" rule + recommender usage, and the Feishu badge contract; `references/ir-schema.md` de-duplicated and extended with `lanes-h` and `compact`.
- **Tests**: new `tests/test-v214-spine-compact.mjs` (6 checks), `tests/test-v214-layout-advice.mjs` (4), `tests/test-v214-feishu-badge.mjs` (5); wired into `npm run test:v214`, `test:fast` and `test:all`.

## 2.13.0 (2026-12-31)

### Horizontal Equal-Box Stage Lanes (`layout: "lanes-h"`) for Clean Left-to-Right Word Diagrams

Addresses user feedback that vertical-stacked stage diagrams still looked cluttered because container boxes differed in width/alignment and connectors looped around the outermost left edge ("1、2、3 的方框要一样大，横着的最好就先横着的"):

- **New `scripts/lib/layout-lanes-h.mjs` (`engine: "lanes-h"`, IR `layout: "lanes-h"`, `direction: "RIGHT"`, `spine: ["c1","c2","c3"]`)**: lays out group-station containers side-by-side left to right with **strictly identical box width, height, top Y and inter-box gap**. All non-tensor cards share one uniform width and height and align to symmetric slot pitches inside each box (stations with fewer cards center symmetrically with identical intra-station pitch). Station members are ordered by intra-station topological flow (so `dram→ecc→edac` always stacks top-to-bottom and connects with 0-bend vertical straight arrows). Default `cleanTextCards` renders clean uniform text cards (keeps `badge` corner labels; set `cleanTextCards: false` to keep glyph icons) so icons never crowd long titles or badges and TikZ `reqW` stays compact enough for large physical font sizes.
- **Minimal orthogonal routing**: 1-to-N fan-out to the next stage draws a vertical distribution bus (`busBars`) centered in the corridor between outer boxes plus straight horizontal `fromBus` branches (preserving each original edge's `id`, `from`, `to`, `style`); ordinary cross-station and intra-station edges route through `chooseDirectOrtho` (minimum-bend scoring, `pathIsClean` + `hasBadIntersections` + `canPlaceLabelOnPts` label pre-check, container-title obstacle avoidance). Feedback edges prefer a single clean upper horizontal corridor + left outer lane into the target left port, with the feedback label centered above the long top horizontal trunk instead of dangling at the far-left canvas margin. All original IR edges are preserved 1:1 (`edgesInIR == connectorsDrawn`, `autoEdgesAdded: 0`).
- **Wiring & tests**: Added routing branch in `layout-diagram.mjs` (and `"lanes-h"` in `skipPortRefine`) and candidate plan in `paper-builder.mjs`. Added `tests/test-v213-lanes-h.mjs` (`npm run test:v213`, wired into `test:fast` and `test:all`), asserting exact box size/gap equality, topological station order, 0-bend vertical intra links, zero crossings, full label placement, 1:1 edge fidelity, and `widthPt == 415` / `labelPt >= 8.5` for `word-a4`. Word routing docs in `SKILL.md` and `references/paper-figures.md` updated with `lanes-h` as the preferred horizontal equal-box option.


## 2.12.0 (2026-12-31)

### Direct Minimum-Bend Orthogonal Router, Flow-Preserving Stage Order & Bend-Aware Candidate Selection

Motivated by user feedback on Word architecture diagrams whose connectors zig-zag back and forth ("来回拐、不够清晰直接"), especially in serpentine-wrapped diagrams with fan-out branches and feedback loops:

- **Direct minimum-bend orthogonal router (`scripts/lib/direct-ortho-router.mjs`)**: generates a complete pool of explicit 0-bend straight (in shared overlap projection band, avoiding tiny-jog 2-bend detours when centers differ by a few pixels), 1-bend L, 2-bend Z/U, and 3-bend outer-C / arch templates (all with exact normal port entry/exit), evaluates every candidate through official `pathIsClean` plus a new `hasBadIntersections` check (catching perpendicular crossings, non-bus T-junctions, and interior bend points landing on other connectors), and scores them by `bends*1200 + backLen*2.4 + len + labelPenalty` so fewest bends and monotonic flow always win (never first-fit). Label-aware selection uses the new `canPlaceLabelOnPts` in `label-place.mjs` (exact H1~H5 hard constraints: node 8px margin, inner-box clearance from all segments, distance to own connector <= 40px) to prefer fewest-bend routes that can actually hold their edge label rather than squeezing a 0-bend line into a narrow gap where labels later go missing. Falls back to high-bend-penalty A* only when templates cannot find a clean route. Fixed `ortho-astar.mjs` so caller-supplied `bendPenalty` is no longer overwritten by the internal ladder (ladder defaults raised to 120/95/75).
- **Flow-preserving stage order & clean subgroup routing in `layout-spine.mjs`**: group-station members are ordered by intra-station topological edges first and external-target barycenter second (e.g. a declared `ecc, dram, edac` with `dram→ecc→edac` automatically lays out left-to-right as `dram → ecc → edac` with 0-bend horizontal connectors). Adjacent-station edges are split into multi-source merge-bus subgroups (only when non-empty labels are not lost), single-source fan-out distribution-bus subgroups (each branch keeps its own label), and remaining 1-to-1 edges routed via `chooseDirectOrtho`. Bus bars sit in the external clearance band between containers (away from container titles); cross-layer bridge horizontals prefer the center of the inter-container gap; intra-station gaps widen automatically when an internal edge has a label so labels never fail `unplacedLabels`. Feedback, cross-station, side, and intra edges all go through verified routing instead of unverified hardcoded `laneX=52` pushes. Labels use `placePaperLabels` with `busBars` collision awareness.
- **Bend-aware candidate selection (`lineCleanScore` in `score-layout.mjs`)**: `paper-builder.mjs` now ranks pre-passed candidates, picks the winner, and applies early-stop using `Critic - (crossings*30 + max(0, maxBends-2)*12 + totalBends*1.5)` instead of raw Critic score, preventing a static-symmetric 11-bend layout from beating a 5-bend direct layout. Also removed the dead `shortCands` in `layout-serpentine.mjs` and routed its `routeSafe` through `chooseDirectOrtho`.
- **Docs & tests**: Corrected Word routing guidance in `SKILL.md` and `references/paper-figures.md` (container-based `spine` hybrid is the default for fan-out + feedback architectures such as RAS; serpentine is reserved for purely linear long chains). Added `tests/test-v212-clear-routing.mjs` (`npm run test:v212`, wired into `test:fast`).


## 2.11.0 (2026-12-31)

### Word Page Geometry, Serpentine Pipeline Wrapping, Orthogonal A* Routing & Print-Size-Aware Critic

Motivated by real-world insertion into Word electronic manuscripts with narrow page margins, where an ultra-wide single-row pipeline gets squashed into tiny unreadable text or overflows the text block:

- **Serpentine layout (`layout: "serpentine"` / `wrapCols`, `scripts/lib/layout-serpentine.mjs`)**: wraps long main spines into S-shaped rows (row 0 left-to-right, row 1 right-to-left, etc.) with turnaround stations strictly aligned in the same column (pure vertical connector between rows). Odd tail rows align to the right turnaround edge so turnaround corridors never diagonal across the figure. Side-branch nodes are packed into per-row inter-row bands avoiding the active turnaround column, with overflow placed in a dedicated bottom band. Automatic multi-column candidates are scored by Paper Critic.
- **Orthogonal grid A* router (`scripts/lib/ortho-astar.mjs`)**: deterministic A* on an 8px (fallback 6px) orthogonal grid treating all node bodies and existing connectors as obstacles. Anchors at the midpoints of the four card sides lead out normally so terminal straight segments exceed the 20px minimum; direction-state A* forbids immediate 180-degree reversals and penalizes bends. Every result must pass the official `pathIsClean` validator — never falls back to an unverified dirty candidate. Fixed a subtle grid-alignment bug where rounding endpoint lead coordinates to 8px grid points created tiny non-orthogonal segments. Integrated as safe fallback (when original candidate fails `pathIsClean`) into `layout-spine-h.mjs` side/feedback/intra edges, eliminating legacy connector-crossing self-pierce failures.
- **Word A4 venue presets (`paper-critic.mjs`, `export-tikz.mjs`, `publication.mjs`)**: `VENUE_WIDTHS` gains `word-a4` (415pt ≈ 14.64cm for default 3.18cm margins), `word-a4-25` (454pt ≈ 16cm for 2.5cm margins), and `word-a4-narrow` (523pt ≈ 18.46cm for 1.27cm margins), plus alias `"word"` → `word-a4`. Under Word venues the default target label size is 9.5pt (instead of conference 7.5pt) and target aspect band is 1.35–2.2 (informed by university thesis specs recommending e.g. 13.5×9cm illustrations).
- **Print-size-aware Critic (`estimatedLabelPt`)**: `paper-builder.mjs` computes the actual TikZ-exported physical label size via pure-geometry `exportTikZ` mapping (no LaTeX run needed) during candidate screening for Word/serpentine layouts; `paper-critic.mjs` penalizes candidates whose estimated printed label size falls below 8.2pt, so layouts that look fine in pixels but shrink to 6–7pt in Word lose to layouts with 8.5–9.5pt printed text. Word-specific aspect/print-height scoring and suggestions are provided.
- **TikZ glyph reservation accounting (`export-tikz.mjs`)**: `nodeContentMetrics` `reqW` now accounts for left glyph reservation width so cards with `glyph` do not squeeze text inside Word-narrow frames; `spine` intra-station horizontal neighbor edges use direct horizontal connections when unobstructed instead of looping over container titles (which previously hit `dom-line-over-text`). CLI `build-diagram.mjs` adds `--font-pt` and documents Word venues.
- **Tests & docs**: Added `tests/test-v211-word-layout.mjs` (`npm run test:v211`, wired into `test:fast`); documented Word layout routing in `SKILL.md` and added `references/paper-figures.md` section 10.

## 2.10.0 (2026-12-31)

### Semantic Duotone Palettes, Vector Glyph Schematics, Formula Operator Expansion & Zero-LaTeX-Source Contract

Inspired by a deep study of PaperDraw (`https://github.com/xzx34/PaperDraw`, Apache-2.0 / fonts SIL OFL 1.1; see `THIRD_PARTY_NOTICES.md`) and engineered into deterministic, zero-extra-token vector pipelines that PaperDraw's external multi-model HTML/matplotlib workflow does not provide natively:

- **De-AI-flavored semantic palettes (`scripts/lib/semantic-color.mjs`, `render-paper.mjs`, `ir.mjs`)**: Added 6 low-saturation duotone palettes (`ink-carmine`, `midnight-copper`, `forest-ochre`, `slate-ultramarine`, `earth-wine`, `charcoal-vermilion`) with bilingual aliases. Removed ordinal rainbow `multiHue` tint rotation from journal palettes (`nature`, `science`, `jama`, `okabe-ito`) so color never varies by arbitrary sibling index; colors now map to explicit **meaning roles** (`focus`, `fault`, `loss`, `recovery`, `baseline`, `input`, `process`), inferred from node semantics with action-priority rules (e.g., `SIGBUS 隔离` and `Page Offlining` map to recovery, `Kernel Panic` to fault, `Fault Classifier` to process) or explicitly set via node `colorRole`. Auto-legend (`buildSemanticLegendItems`) explains color meanings alongside line styles.
- **Vector micro-schematics (`glyph`, `scripts/lib/glyphs.mjs`)**: 10 pure-geometry schematic kinds (`matrix-heat`, `signal-wave`, `trend-up`, `trend-down`, `bar-compare`, `network-attn`, `network-chain`, `network-tree`, `distribution`, `image-slot`) render inside node cards across SVG/PNG, LaTeX TikZ PDF, native PPTX shapes, and Feishu native `svg` nodes. All inner `<rect>` elements are converted to `<polygon>` so micro-graphics never inflate the legacy `color-roles` fill-color budget; in Feishu native cards with a glyph, titles and notes are placed via precise top-level text/vector overlays (`x + 62`) instead of centered composite text so nothing overlaps the schematic.
- **Formula verb expansion (`formula` field, `scripts/lib/formula-expand.mjs`)**: A recursive-descent LaTeX/operator AST parser turns functions (`Concat`, `Softmax`, `Linear`, `MatMul`, `Pool`, `LayerNorm`, `Norm`, `Conv`, `Loss`, etc.), binary operators (`Add`/`+`, `Mul`/`×`, `Sub`/`-`, `Div`/`÷`), `\\frac{}` and `\\sqrt{}` into real graph nodes (operator cards or `kind:"op"` circles) wired into the main spine. Multi-letter abbreviations (e.g., `CE`, `MCE`) are never split into single letters. External incoming edges are redirected to the **topologically first upstream operator** (`entryOpId`) while internal subgraph edges are never redirected, preventing back-edges and disconnected chains. Non-expandable simple equations written in `formula` automatically become `math` vector formulas on the card.
- **Zero LaTeX source-code contract (`math-tex.mjs`, `feishu-native.mjs`, `export-pptx.mjs`)**:
  - Fixed nested-brace LaTeX stripping (`texToPlain` via balanced `readGroup` recursion) and expanded `latexToPptxMathRuns` symbol map (sqrt, hat, tilde, overline, Greek letters, operators, Cambria Math italic/sub/sup runs) so `\\frac{QK^T}{\\sqrt{d_k}}` or `d_{\\min}=3` never degrade into `fracQK^Tsqrtdk` or `d_min`.
  - Feishu native compilation now renders inline `$... in `label`, `note`, `tokens` cells, and edge captions — as well as standalone `math` even when `svgText` is omitted — into MathJax vector `svg` nodes alongside separate editable native text shapes (flat matrix-baked paths, zero nested transforms). Added `hasLatexSourceLeak` hard gate rejecting residual macros, `^` superscript source, and lowercase `x_1`/`d_min` source patterns.
- **Illustration advisor (Skill does not generate raster images itself)**: `scripts/lib/illustration-advisor.mjs` writes `illustration-suggestions.json` and `illustration-suggestions.md` on every `paper` build, proposing ready-to-use Chinese/English image-generation prompts (white background, palette-coordinated palette hints, **no text or numbers inside illustrations**) for concrete visual scenes (`illustrate: true`, `illustrationPrompt`, or scene keywords) and local `glyph` alternatives for abstract mechanisms, using `image-slot` placeholders for clean manual placement in PPT/Feishu.
- **Bundled open-source fonts & anti-AI-style critic**: Bundled Lexend and Roboto Serif TTFs (SIL OFL 1.1, `assets/fonts/paperdraw/`) loaded via fontspec by file path for LaTeX PDF (works without system font installation; `fontFamily: "lexend"` / `"roboto-serif"` presets) and used by TikZ/PPTX. Paper Critic (`paper-critic.mjs`) adds `aiStyleAudit` flagging AI-default clichés (middle-dot `·` text separators, oversized generic icon overload, long sentence titles after panel letters, excessive multi-hue fills).
- **Tests & versioning**: Added `tests/test-v210-features.mjs` (`npm run test:v210`, also wired into `test:fast`); updated `tests/test-feishu-native.mjs` inline-math and tokens assertions to the stronger zero-source + vector-formula contract. Verified on local builds and a live cloud Feishu whiteboard (write, raw readback, preview image inspection).

## 2.9.1 (2026-12-31)

### Expanded Academic Palettes, Monochromatic Theme Ramps & User-Freedom Typography

- **New academic color palettes and pure grayscale (`render-paper.mjs`, `ir.mjs`, `layout-diagram.mjs`)**:
  - Upgraded `grayscale` (alias `bw` / `黑白灰`) to strictly achromatic black/white/gray (neutral gray tints, dark ink `#181818` focus stroke, and `grad` supervision edges converted to dark-gray dotted lines in both edges and legend instead of ochre, achieving 100% color-free print).
  - Added journal-inspired palettes with exact hex sources documented (`references/color-and-font-guide.md` and `THIRD_PARTY_NOTICES.md`): `nature` (NPG / *Nature Reviews Cancer* hues with signature `#E64B35` cinnabar focus), `science` (AAAS / *Science* safer subset with `#EE0000` red focus), `jama` (JAMA palette, passing deuteranopia/protanopia/tritanopia checks), and `okabe-ito` (Okabe-Ito / Wong *Nature Methods* colorblind-safe palette). Added friendly aliases (`npg`, `aaas`, `colorblind`, Chinese aliases `黑白灰`, `自然`, `色盲友好`, etc.). Wired custom palettes through SVG, LaTeX TikZ, PPTX, and Feishu native compilation (`feishu-native.mjs`).
  - Added `multiHue` slot assignment for multi-hue palettes so sibling modules in reading order receive distinct coordinated tints rather than collapsing to a single default tint.
- **Monochromatic lightness/saturation gradients (`themeColor` or `paperTheme` as HEX)**:
  - Added `generateMonochromePalette(hex)` generating HSL-preserving 5-step tints (L 78.5%–95%), shade borders, low-saturation tone zone strokes, and a deep solid primary-color focus block with white text (`#FFFFFF` / `#E2E8F0`) for strong focal contrast (grayscale-print safe). Built-in presets: `mono-blue`, `mono-teal`, `mono-violet`.
  - Users can pass any custom theme color via IR `themeColor: "#RRGGBB"` or `paperTheme: "#RRGGBB"`, producing `customPalette` persisted into `layout.json` so later venue/width re-exports keep the exact colors. Non-color node fills ramp light-to-dark along the main reading direction; note text uses high-contrast `#273549` (>=5.8:1 on `mint` tint), and `ensureDarkFocusFill` adaptively darkens focus fills by WCAG relative luminance (>=6.2:1 with white text) so bright hues like cyan/yellow/green also pass WCAG gates.
- **User-decided typography with arbitrary font pairs & graceful fallback**:
  - `buildLatexFontLines` now accepts a custom font object (`fontFamily: { latin, cjk, math }`, aliases `en`/`zh`/`western`/`chinese`) as well as `fontLatin`/`fontCjk` options and CLI `--font-latin` / `--font-cjk` flags on `build-diagram.mjs` and `export-publication.mjs`. Every custom font is wrapped in `\IfFontExistsTF` with safe fallback so missing local fonts never abort compilation. Font config is persisted on `layout.json`.
- **Documentation & references**: Added `references/color-and-font-guide.md` (academic color principles, 12-palette catalog, monochromatic theming, font pairing and Overleaf cross-platform font practices, open-source tools including `ggsci`, Okabe-Ito/Wong, Scientific colour maps, ColorBrewer, `lcpmgh/colors`, and `SciencePlots` for companion data plots) and linked it from `SKILL.md` and `references/paper-figures.md`.

### Academic Preset Bundles, Font-Resolution Verification & Geometry/Error Message Polish

- **Four one-click academic preset bundles (`academicPreset` in IR or `--academic-preset` in CLI, mapped in `build-diagram.mjs`)**: Bundle `paperTheme` palette and `fontFamily` typography into four curated options (`neurips-sans` = Arial + Microsoft YaHei + serif math on low-saturation NeurIPS pastels; `campus-tnr-hei` = Microsoft YaHei CJK + Times New Roman Latin on office pastels; `academic-serif` = XITS + XITS Math + SimSun; `classic-times` = Times New Roman + SimSun). Explicit user `paperTheme`/`fontFamily` always overrides bundle defaults.
- **XeLaTeX sans-serif CJK fix & real font resolution reporting (`export-tikz.mjs`)**: Fixed `sans` preset under `xeCJK`/`fontspec` where legacy `helvet` did not apply and `\setCJKmainfont` alone fell back to serif CJK when `\familydefault` switched to `\sfdefault`; now uses `\setsansfont{Arial}` (with Helvetica/TeX Gyre Heros fallback) and `\setCJKsansfont{Microsoft YaHei}` (plus `\setCJKmainfont`). Added `campus` preset (Times New Roman + Microsoft YaHei) and `resolvedMainFont` reporting via TeX `\fontname\font` so tests verify the actual embedded font at compile time instead of only inspecting preamble strings. Live-compilation tests assert `sans` resolves to Arial, `campus` to Times New Roman.
- **Editorial non-focus decision diamond contrast (`render-themed.mjs`)**: Non-focus decision diamonds outside the 2-focus budget previously fell back to ultra-light card stroke `#D4D7DE`, nearly blending into the paper background; they now use a clear muted slate stroke (`spec.subtitleColor`) at ≥1.5px width without claiming focus color.
- **Actionable layout failure messages (`build-diagram.mjs`)**: `generateFixPlan` previously masked IR validation errors (e.g., overlong node `note` exceeding 14 CJK width) behind a generic "check id references" hint; it now includes the actual validation message so agents and users can fix the exact offending field immediately.

### Local-First Default Pipeline, Academic Serif Font Presets, LaTeX Diagnostics & Native PPT Formula Upgrades

- **Local-first default positioning (`SKILL.md`, `references/paper-figures.md`)**: The default workflow is now explicitly local-first — build once, pass all four quality gates, and deliver local PNG/SVG plus publication outputs (`figure.pdf`, `figure-300dpi.png`, `figure.tex`, `diagram.pptx`) without requiring Feishu login. Feishu conversion (Phases 6–7) runs only when the user explicitly requests an editable Feishu whiteboard, with `lark-cli` and user OAuth kept as the mandatory prerequisite for that path (`feishu-setup.mjs`).
- **Academic serif font presets & automatic engine selection (`scripts/export-tikz.mjs`, `scripts/lib/publication.mjs`, `scripts/lib/paper-builder.mjs`)**:
  - Fixed wiring where `runPublicationExports` never forwarded `fontFamily` to `compileTikzToPdf`, causing every standalone `figure.pdf` to fall into the Helvetica (`helvet`) branch even for `paper` figures.
  - Added `buildLatexFontLines(fontFamily, hasCJK)` with three presets: `academic` (default for standalone PDF: XITS Latin text + XITS Math via `unicode-math` + SimSun CJK serif, using `\IfFontExistsTF` with graceful cross-platform fallback to Times New Roman / TeX Gyre Termes and system CJK serif), `times` (Times New Roman + SimSun with Computer Modern math), and `sans` (Helvetica, unchanged legacy behavior). Presets requiring `fontspec`/`unicode-math` automatically use `xelatex`.
  - Font measurement (`\setbox0=\hbox...`) and node rendering share the exact same preamble font environment in the wrapper, so the TeX `\wd` width-iteration loop converges with 0 `fitViolations` under serif fonts (avoiding the sans-measure/serif-render mismatch). The `figure.tex` fragment itself remains free of hardcoded font macros so `\input{}` inherits the surrounding thesis template font.
  - Upgraded standalone PDF arrowheads to TikZ `arrows.meta` `Stealth` inside the compile wrapper only, keeping `figure.tex` safe to `\input{}` without requiring users to load extra TikZ libraries.
- **300 DPI publication PNG output**: Added `renderPdfPreviewPng(pdfPath, pngPath, dpi)` DPI parameter and wired generation plus atomic publication of `figure-300dpi.png` in `publication.mjs`, `paper-builder.mjs`, and `export-publication.mjs` for high-resolution Word thesis / slide insertion.
- **Structured LaTeX compile diagnostics (`parseLatexCompileLog`, `parseOverfullLog`)**: Parses `-file-line-error` and classic `!` / `l.N` log lines into structured `diagnostics` entries `{ line, message, sourceLine, hint }` with actionable repair hints, plus `overfullDetails` with exact line ranges; surfaced on compile failure and success results instead of opaque log fragments.
- **PowerPoint native math runs and title placement fixes (`scripts/export-pptx.mjs`)**:
  - Added `latexToPptxMathRuns` converting LaTeX expressions into native PowerPoint rich-text runs using `pptxgenjs` `subscript: true` / `superscript: true` (`baseline` attributes) and Cambria Math upright/italic rules, replacing regex-flattened Unicode pseudo-subscripts that left literal underscores for multi-letter subscripts (e.g., `d_{\min}`, `\lambda_{\mathrm{CE}}`) and dropped `\hat` accents.
  - Fixed document title placement in PPTX: a reserved top title band (`topBandPx`) is now added above `visualBounds` so the main title is never placed at negative `y` off-canvas.
- **Geometric and dark-theme native writeback fixes**: Liang-Barsky exact overlap length check (`segRectOverlapLen`) in `port-fix.mjs` to reject first/last segments that traverse node interiors (eliminating occluded feedback arrows); automatic `canvas_bg` background rectangle for dark-themed whiteboards (`bg` luminance < 0.35) so light titles remain visible on Feishu's white canvas; automatic staging inside `os.tmpdir()` for `lark-cli` `--file`/`--output` allowlist (`runWithLarkInput` / `runWithLarkOutput`); exact per-container header-band clearance protection in TikZ coordinate mapping.

## 2.9.0 (2026-12-31)

### lark-cli Prerequisite Onboarding, Clean-Machine Portability & Native Compiler Contract Fixes

- **lark-cli prerequisite setup & onboarding (`scripts/feishu-setup.mjs`, `SKILL.md` Phase 0, `references/env-and-auth.md`)**:
  - Added `feishu-setup.mjs` as the environment and Feishu connection entry point: `--doctor` checks Node, npm dependencies, `lark-cli` installation and user auth status, `whiteboard-cli`, D2 and LaTeX; `--install-deps` installs local npm packages; `--install-lark-cli` runs `npm install -g @larksuite/cli`.
  - Added two-step OAuth device flow helpers (`--login` / `--complete-login`) that return `verificationUrl`, generate a PNG QR code via `lark-cli auth qrcode`, and finish `--device-code` exchange only after user confirmation. Device codes are cached in a local temp file and are never logged in clear text inside published reports.
  - Fixed Windows `lark-cli.cmd` `%dp0%` expansion so `runLark` invokes the real `run.js` entry via `process.execPath` (avoiding `EINVAL` and shell splitting on `&`).
- **Clean-install portability & dependency declarations**:
  - Added `@icon-park/svg` and `playwright-core` to `package.json` dependencies and lockfile.
  - Removed hardcoded user-specific and private host directories (`.../.workbuddy/...`, personal `TinyTeX` paths) from `icons.mjs`, `layout-tala.mjs`, `math-tex.mjs`, `verify-geometry.mjs`, `export-pptx.mjs` and `export-tikz.mjs`; discovery now uses local `node_modules`, `os.homedir()`, environment variables and `PATH`.
  - `icons.mjs` now falls back cleanly to the 35 built-in SVG icons when IconPark is unavailable or a keyword misses; icon `<g>` compilation preserves original `fill`/`stroke` attributes (preventing solid-black linear icons) and uses `data-icon-base` so 28px fallback icons keep exact `viewBox="0 0 28 28"` scaling.
- **Native OpenAPI compiler overhaul (`scripts/lib/feishu-native.mjs`)** aligned with official `whiteboard-cli` conversion output:
  - Connectors emit `turning_points` (plural) computed relative to the connector bounding box `(x, y)` instead of `startPt`, fixing misplaced bends on left-upward detours. Legacy singular `turning_point` is never emitted.
  - Layered 4-pass node ordering (base containers/bus bars/lifelines → cards → flow connectors → overlay texts and vector SVGs), placing cards before connectors within the single batch so the backend binds connector endpoints to newly created cards; all nodes explicitly set `locked: false`.
  - Cards use `composite_shape` with primary title text (moves with card); notes, container titles, legend labels and loop tabs are separate `text_shape` nodes positioned in matching rendered locations without colliding with the main title.
  - `math` fields and non-safe operator symbols (`\otimes` etc.) compile into standalone `svg` nodes from their rendered MathJax outlines, flattened via matrix baking (`scripts/lib/svg-flatten.mjs`): every nested `<g transform>` (including `translate(...) scale(...)` inside fractions and `scale(1,-1)`) is baked into absolute pixel `<path>` coordinates under a non-negative `viewBox="0 0 w h"` with zero `transform` attributes. Card primary text stays free of raw LaTeX and duplicate symbols. Inline `$...$` text converts to safe plain text (`\hat{H}` → `H`).
  - `tokens` strips compile as an outer `composite_shape` anchor with `N-1` separator connectors and N centered per-cell `text_shape` labels; `paper` document titles/subtitles align left at `x=56` matching local SVG, while non-`paper` titles remain centered.
  - Endpoint binding (`attached_object`) is applied only when endpoints lie on the target card border tolerance; bus branches, sequence messages, lifelines and precise detour endpoints use exact absolute `position`. Sequence lifelines, loop frames and bus bars are preserved natively; non-`paper` card/zone/edge colors reuse the theme renderer's palette spec instead of white fallback.
- **CLI, IR and safety contract fixes (`feishu-cli.mjs`, `feishu-publish.mjs`, `ir.mjs`, `build-diagram.mjs`, `layout-diagram.mjs`, `cli-util.mjs`)**:
  - `readbackVerify` separates `boundEndpointCount` (endpoint-level) from `attachedConnectorCount` (fully-bound connectors), supports injected `rawData` for offline testing, and always writes `feishu-readback.json`.
  - `publishNativeToFeishu` binds top-level `ok` to write, readback and requested preview results; dry-run completion returns `{ ok: true, written: false, awaitingConfirmation: true }`. Cloud document/board creation (`--create-doc-title` or appending to a doc) runs **only** when `--yes` is set; otherwise returns `pendingCreate` without side effects. `resolveBoardToken` accepts general Feishu block tokens (not restricted to `wbcn` prefix, since embedded doc whiteboard tokens use the block's `block_token`), reads new whiteboard blocks from `data.document.new_blocks` (with `data.new_blocks` fallback), and only falls back to read-only `docs +fetch` instead of appending duplicate blank whiteboards.
  - `feishu-publish.mjs --check` no longer creates `diagram-output/` in cwd; `--openapi` automatically reads sibling `diagram.svg` for vector formula/icon extraction.
  - `engine` now defaults to `"auto"` consistently and non-paper retry plans respect an explicit `IR.engine` on the first attempt; `allowTransitiveReduction: false` strictly disables transitive reduction across all non-paper retries; IR `typographyPreset` is applied to native export; CLI positional JSON parsing ignores option values via `lib/cli-util.mjs`.
- **ELK layered spacing in compound containers (`scripts/lib/layout-elk.mjs`)**: under `elk.hierarchyHandling: "INCLUDE_CHILDREN"`, container sub-graphs did not declare `elk.layered.spacing.nodeNodeBetweenLayers`, causing cross-container layer gaps to fall back to ELK's 20px default and producing fixed 10px terminal connector segments (`short-terminal-segment`) that spacing retries could never resolve. Container and root `edgeNode`/`edgeNodeBetweenLayers` spacing are now explicitly set, and `gapScale` retries now take effect. Also applied `lib/cli-util.mjs` positional parsing to `verify-geometry.mjs` and `export-tikz.mjs` so leading `--layout`/`--json`/`--out` option values are never mistaken for input files.
- **Live Feishu cloud writeback verification and backend contract alignment (`scripts/lib/feishu-cli.mjs`, `scripts/lib/feishu-native.mjs`, verified end-to-end against real Feishu cloud with `lark-cli` 1.0.100)**:
  - Temporary handle protocol for batch node creation: submitted node ids use colon-suffixed official temp handles (`o001:n` / `a001:n` / `c001:n` / `d001:n`) and all `attached_object.id` plus `start_object`/`end_object` references are rewritten to those handles; Feishu ignores client ids on creation, allocates real node ids (e.g. `o1:xx`), and remaps same-batch connector references automatically. Non-colon semantic ids or cross-batch `append` with `attached_object` are rejected by the backend (`2890002 node_id does not exist`), so full native diagrams with bound connectors must be written in one batch. Original semantic ids are preserved in `meta.localIds` and business connector indices in `meta.flowConnectorIndices`.
  - Connector `style` omits `fill_color`/`fill_opacity`/`theme_fill_color_code` (border-only style object), fixing batch rejection `2890002 Invalid request parameter: -.` caused by fill properties on connectors.
  - `runLark` retries transient `2890007 This whiteboard is not ready yet` (post-write asynchronous index lag) with fixed-argument backoff delays of 1.5/2/3/4 seconds (up to 4 retries, disabled for `--dry-run`).
  - `lark-cli` local-file allowlist support: `--source @file` and `--output` arguments are restricted by `lark-cli` to `process.cwd()`, `os.tmpdir()`, and `~/files`. `isLarkPathAllowed` detects out-of-allowlist paths and transparently stages input files (copy into `os.tmpdir()/fbs-lark-staging`, cleanup after use) or output files (write to temp then copy back to target) for `probeOverwrite`, `writeWhiteboard`, `exportWhiteboard`, `queryWhiteboard`, and QR code generation, so `--out-dir` on any drive or folder works reliably.
  - Dark-canvas theme background: when `themedSpec.bg` has relative luminance < 0.35 (e.g. `blueprint` `#0B223D`), a full-canvas native `composite_shape` background (`canvas_bg`) is placed first in `layerBase` so light-colored titles, subtitles, and edge labels do not become invisible on the white default board canvas.
  - Endpoint-piercing geometry fix (`scripts/lib/port-fix.mjs`): `pathHitsNodes` replaces brittle fixed-ratio (0.3/0.55/0.8) first/last-segment sampling with exact Liang-Barsky segment-to-inset-rectangle overlap length (threshold 6px for source start segment and target end segment, plus diamond vertex proximity). This prevents single-segment vertical lines such as `[sourceTop, targetBottom]` from slipping through sampling gaps and crossing straight through two cards (which previously caused `dom-arrow-occluded` arrow invisibility on `spine` side-attached nodes).
  - TikZ/PDF container header band protection (`scripts/export-tikz.mjs`): piecewise Y compression previously protected only the total height of a non-node run, diluting the header band `[c.y, minChildTop]` when the container top shared a run with upstream corridors (squeezing the zone title into the first card). Each titled container's header band now explicitly guarantees at least `1.5*P + 8pt` mapped height via non-node segment factor compensation (card heights are not stretched), and `exportTikZ` returns `zoneHeaderClearances` for automated clearance checks. Regression tests verify `minClearancePt >= 2` across 3 venues and 3 font sizes.
  - Verified live scenarios: native `agent-arch` write into an embedded board (`nodeCount=58`, 12 connectors with 24 bound endpoints, 12 triangle arrows, clean preview), `--overwrite` rewrite into an existing board (`paper` formula diagram, exact node and binding readback, fraction formula and `tokens` cells rendered correctly in cloud preview), and one-step `--create-doc-title --yes` document plus board creation (document contains exactly 1 whiteboard block, readback and preview pass, completing in ~8-11s).

- **Tests & documentation**: expanded `tests/test-feishu-native.mjs` and added `tests/test-portability.mjs` (hardcoded-path scan, dependency declaration check, retry-plan contract, `%dp0%` resolution, isolated child-process sandbox blocking `.workbuddy` access, D2-free ELK compound-container regression). `npm run test:all` now runs 8 suites. Updated `SKILL.md`, `references/` and READMEs to match v2.9 contracts and document the `lark-cli` prerequisite workflow.

## 2.8.0 (2026-12-30)

### Native OpenAPI Nodes, CLI Writeback Loop & Typography Presets

- **Native OpenAPI node compiler (`scripts/lib/feishu-native.mjs`)**: compiles `layout.json` directly into `diagram.openapi.json` (emitted by default; `--no-openapi` to disable), replacing SVG snapshot import:
  - `composite_shape` with native editable `text`, `text_shape` labels and titles, and standalone selectable `svg` icon nodes (balanced `<g>` extraction).
  - `connector` with `right_angled_polyline`, `turning_point`, `end.arrow_style: "triangle_arrow"`, native `captions.data`, and `start/end.attached_object: {id, snap_to, position}` endpoint binding so connectors follow cards when moved.
  - Formulas emitted as font-safe plain text in native nodes; mathematical vector outlines remain available in SVG/TikZ/PDF exports.
- **Native typography presets** (`--typography-preset classic|academic|compact|presentation`): limited to Feishu-native `font_weight`, `italic`, `font_size`, alignment, and `text_color` (font family fixed to Noto Sans SC; text runs not supported); minimum font size 14px.
- **Feishu CLI writeback loop (`scripts/lib/feishu-cli.mjs`, `scripts/feishu-publish.mjs`)**: auth status check and two-step device-flow guidance, board token resolution (`--whiteboard-token` / `--doc-url` / `--create-doc-title`), `--overwrite --dry-run` probe, idempotent write guarded by `--yes` on overwrite, `+export --output-type raw` readback verification (`feishu-readback.json`), `preview` / `+query` export, and `whiteboard-cli -f svg -t openapi -F data` fallback. Windows invocations execute the resolved JS entry directly to avoid `.cmd` `EINVAL` and shell splitting; tokens are masked in logs.
- **Verification**: new test suite `tests/test-feishu-native.mjs` (9 tests); all 7 test suites pass. Live cloud write/readback was not executed because the local `lark-cli` user refresh token had expired.

## 2.7.0 (2026-12-30)

### Evidence Grounding, Revision Regression & Perceptual Audit

- **Element-level evidence grounding** (Agent2Figure, arXiv:2612.02439): `evidence` (`explicit|derived|missing`) and `source` on nodes and edges, plus `evidencePolicy: "strict"|"report"`. `evidenceAudit` reports coverage and sources from the current IR only; `strict` mode raises a Tier 1 `evidence-missing` veto for ungrounded elements.
- **Multi-turn revision guards** (PaperBanana-Interact arXiv:2608.30241, CRAFTER arXiv:2605.30611): new `lib/revision-ledger.mjs` with `must-keep` / `must-remove` / `constraint` assertions, `preserveBaseline` forgetting detection, and `driftThreshold` quality-drift checks (default 3 points). Failed regressions keep historical outputs untouched and write `revision-regression.json`; passing turns append to `edit_log.json`. New CLI flags: `--evidence-policy`, `--requirements`, `--baseline`, `--preserve-baseline`, `--revision-log`.
- **SciFig-Eval deterministic perceptual audit** (arXiv:2601.04390): `perceptualAudit` reports canvas utilization, whitespace balance, ink economy, alignment, overlap freedom, and color restraint; WCAG contrast remains delegated to the geometry gate. Diagnostic only, excluded from the 100-point score.
- **Tests**: new `tests/test-v27.mjs` (15 tests); all 6 test suites pass.

## 2.6.1 (2026-12-30)

### Packaging Fix

- Added `scripts/lib/publication.mjs` (missing from the `v2.6.0` Git index, causing `ERR_MODULE_NOT_FOUND` in clean clones). Added a release check verifying that all relative imports are git-tracked, plus a clean-clone build verification.

## 2.6.0 (2026-12-30)

### Academic Figure Pipeline (Paper Critic, LaTeX Math, Five Archetypes, PDF & PPTX Export)

Methodology and thresholds distilled from PaperBanana / PaperVizAgent (arXiv:2601.23265, Apache-2.0), FigGenie (MIT), and the Google NeurIPS 2025 Diagram Style Guide (see `THIRD_PARTY_NOTICES.md`).

- **Paper Critic two-tier review and multi-candidate selection (`lib/paper-critic.mjs`, `lib/paper-builder.mjs`)**: Tier 1 readability and fidelity vetoes; Tier 2 Conciseness (35) + Aesthetics (65) scoring using node budgets, `ai.bare` detection, routing length/bends, aspect and print-height bands, alignment, and legend completeness. Candidate spacing variants are evaluated within the chosen skeleton and published atomically with `paper-critique.json`.
- **Faithfulness contract**: `allowAutoEdges: false` and `allowTransitiveReduction: false` by default in `paper`, recorded in `fidelityLedger`.
- **Offline LaTeX vector math (`lib/math-tex.mjs`, local MathJax)**: inline `$...$` and `math` fields rendered as Computer Modern vector outlines (`stroke="none"`, fraction bars converted to `<polygon>`). `unsupported-glyph` gate rejects Unicode subscripts and symbols missing from the whiteboard font; `sanitizeTexInput` restores backslashes lost to JSON/JS escape sequences.
- **Academic primitives and five palettes (`render-paper.mjs`)**: `tensor`, `trapezoid`, `tokens`, `op`, `state` (`frozen`/`trainable`), `verdict`, `badge`, numeric `stack` (`×N`), and `grad` supervision lines. Palettes: `neurips`, `office`, `state`, `verdict`, `grayscale`, plus auto-legend and panel tags.
- **Layout engines**: `unet`, `dual-column`, `contrast`, and `grid` archetypes; horizontal Spine-Bus enhancements for label envelopes, residual lanes, and obstacle-avoiding path selection.
- **Publication exports (`export-tikz.mjs`, `export-pptx.mjs`, `lib/publication.mjs`, `scripts/export-publication.mjs`)**: `\input`-ready `figure.tex`; TeX-compiled `figure.pdf` with `\wd` width measurement and bounded Newton refinement (≤3 passes, 0 Overfull, 0 overflow, font size ≥6pt); native editable `diagram.pptx` with hand-edit protection; venue re-export without relayout.
- **Tests and docs**: added `tests/test-paper.mjs`, `npm run test:all`, `references/paper-figures.md`, and `THIRD_PARTY_NOTICES.md`.

## 2.5.0 (2026-12-30)

### 新增第 7 套风格范式：`paper`（学术论文方法图 & 技术路线图）与横向 Spine-Bus 布局

- **调研依据**：Google Research《NeurIPS 2025 Diagram Style Guide》（Soft Tech & Scientific Pastels）、PaperBanana 附录 F、Top-Conf Figure Gallery 统计（2,298 张顶会主图宽高比中位数 **2.35:1**、94% >1.5:1）、SciFig 模型图画法惯例，并对比调研 PaperBanana / AutoFigure / FigGenie / TikZ / draw.io 等学术绘图方案。
- **新增 `paper` 范式（`scripts/lib/styles/render-paper.mjs`）**：
  - 双主题 `paperTheme`：`neurips`（默认低饱和 pastel：奶油输入/浅蓝计算/薄荷输出/淡紫变换 + 暖珊瑚 `#C2610C` 仅标核心创新模块）与 `grayscale`（黑白打印安全灰度 + 单学术蓝 `#2563EB` 强调）。
  - 学术造型与线型：**前向主流用深灰细实线**（`#334155` 1.7px，非工程蓝）；**残差/跳跃/辅助流用细虚线**（`#64748B` `5 4`）；`kind: "op"` **⊕ 圆形算子节点**（`symbol` 自定义符号，豁免图标门禁）；`repeat`/`stack` **×N 层叠概括**（用 L 形 polyline 侧边轮廓表示层叠厚度，杜绝错位 `<rect>` 触发画板 `nodeOverlap`）；`legend` **左上角图例**按 `minAllY`（全图元素最小 y）自动定位在顶部安全空白带。
- **新增横向 Spine-Bus 布局（`scripts/lib/layout-spine-h.mjs`）**：`layout: "spine"` 且 `direction: "RIGHT"` 时启用——主轴各站中心严格对齐同一水平中轴 `spineY`（偏移=0）、相邻站扇出/汇流走**垂直母线零重叠**；**向前跨站跳跃（残差 skip）自动走上方水平旁路车道绕行**，向后反馈走下方车道。母线自动与容器虚线框保持净距。
- **图例避让增强**：有 `legend` 时布局顶部统一预留空间，`layout-spine.mjs` / `layout-diagram.mjs` 同步预留，确保图例与节点/残差车道零重叠。
- **门禁新增 `invalid-arrow`**：拦截箭头 polygon 缺失/`points` 无效或尺寸退化为 0 的情况。
- **测试与文档**：`paper` 最小 IR 片段与两张完整样例（顶会方法图 `paper-model` 宽高比 **2.32:1**、研究技术路线图 `paper-roadmap`）均实测四重门禁 **0 error 0 warning**；纳入 `npm run test:styles` 回归。`references/style-paradigms.md` 新增 2.7 节完整规格卡与最小可复制 IR，明确 `paper` 统一走 IR 流水线（旧 `style-paper.md` 仅作历史色彩参考）。

## 2.4.0 (2026-12-30)

### 吸收主流布局方法论调研升级：4 项布局秩序门禁 + 原子发布 + 证据化修复单 + 传递约简

- **调研来源**：Archify（`container_border_runs` / `route_rhythm` / `finalize` 原子交付 / `supportedFixes` 修复单）、diagram-design（禁角点、平行线净距 ≥12px、复杂度拆图预算）、drawio-skill（末段直段 ≥20px、传递约简降交叉、自动修复轮次）、ELK（默认 `edgeEdge`/`edgeNode` 净距 10px）、next-ai-draw-io（禁角点与绕行余量规则）。
- **新增 4 项布局门禁（`verify-geometry.mjs`）**：
  - `corner-port`：连线起点/箭头尖端距节点角点 <12px（禁插圆角拐角）；
  - `short-terminal-segment`：末段（最后折点至箭头尖端）直段 <20px（防箭头压弯折断裂）；
  - `container-border-run`：连线与非端点节点边框平行摩擦（净距 <8px 且平行长 >30px）；
  - `parallel-lines-too-close`：非母线平行线段净距 <10px 且重叠 >24px 报警告（对齐 ELK 默认 edgeEdge）。
  - 新门禁错误均附 `evidence: { actual, required, relation }` 实测值与要求值。
- **原子发布（Atomic Publish，`build-diagram.mjs`）**：所有构建与门禁改在 `.staging/` 临时目录执行，四重门禁与 PNG 渲染全部通过后才原子替换正式 `diagram.svg` / `diagram.png` / `layout.json` / `qa-report.json`。**失败绝不覆盖原有合格好图**（测试用 SHA256 逐字节核验通过），失败详情与修复单写入 `qa-failure.json`。
- **证据化修复单（`supportedFixes`）**：失败报告与返回对象按错误类型生成可执行的 IR 修改动作（含 `irPatch` 建议参数，如调整 `gapLayer` 或改 `layout: "spine"`）。
- **传递约简 + 保真台账**：`auto` 模式自动重试计划加入传递约简轮（剔除存在 ≥2 跳替代路径的冗余直达边，保持可达性不变，`spine` 模式不自动精简），精简掉的边写入 `qa-report.json` 的 `fidelityLedger.removedTransitiveEdges`。
- **测试**：新增 `tests/test-methodology.mjs`（`npm run test:methodology`：原子哈希保护测试 + 传递约简单测 + 4 新门禁红测）全过；原 `npm test`、`test:styles`、`test:spine` 全部零误伤通过。

## 2.3.0 (2026-12-30)

### 新增 Spine-Bus 主干总线布局模式与「线条秩序」门禁

- **新增 `scripts/lib/layout-spine.mjs`（`layout: "spine"` 布局模式）**：解决自由布局下「主链左右蛇形、汇流交叉换道、旁路混入主排、回环标签悬空」的线条混乱问题。IR 顶层声明 `"layout": "spine"` 与 `"spine": [...]`（元素可为节点 id 或容器 id）即可启用：
  - 主链所有站点中心严格对齐同一根垂直中轴线 `spineX`（`spineMeta.maxDeviation === 0`）；
  - 单源扇出与多源汇流使用对称母线（Bus Bar）：支线与公共母线分离绘制，**线段零重叠、只在 T 点相接**，箭头只出现在真正进卡的分支或主线上；
  - 不在主链中的支撑/旁路节点自动作为右侧侧挂节点，与目标同高、一条短水平线直连（左回流、右支撑）；
  - 回流/反馈线统一走左侧车道化细虚线通道（车道间距 28px），标签紧贴线旁。
- **门禁新增 3 项线条秩序硬检查（`verify-geometry.mjs`）**：
  - `overlapping-segments`：任意两条流向线/支线共线重叠 >4px（画板叠线）直接报错；
  - `bus-branch-off-bus`：母线分配支线起点、汇流支线终点必须精确落在公共母线线段上（误差 ≤2px）；
  - `dom-arrow-occluded`：Chromium `elementsFromPoint` 实测每个箭头多边形是否被后绘制的不透明块遮挡，箭头不可见即报错。标题胶囊位置选择同步加入避让连线与箭头扫描。
- **纯架构可读性提升**：副标题、边标签与标题胶囊文字色调整至 WCAG 达标深色（对比度 ≥4.5:1），保留色条与图形线的主题色。
- **测试与样张**：新增 `tests/test-spine.mjs`（`npm run test:spine`：中英文主轴图绿测试断言主轴偏移=0 + 3 个新门禁红测试全部精准拦截）；README 自举工作原理图（中英文）已改用 Spine-Bus 重绘。全套回归测试（`npm test`、`test:styles`）在新门禁下零误伤通过。

## 2.2.0 (2026-12-30)

### 范式固化与完善：正式《风格范式规范》+ 焦点配额纪律 + 跨图种全覆盖

- **新增权威规范文档 `references/style-paradigms.md`**：把 6 套风格正式定义为「风格范式（Style Paradigm）」（六要素设计契约：血统与语境、语义 Token 与对比度契约、节点造型、容器徽章、连线箭头、程序强制纪律与布局偏好），含选择路由表、精确到像素/hex 的规格卡、最小可复制 IR 骨架、共享底线契约与「新增第 7 套范式」SOP。`SKILL.md` 与 `README.md` 均挂载链接。
- **范式纪律代码化（Focus Budget）**：`editorial` 范式的「全图最多 1~2 个焦橘焦点」从提示词建议升级为程序强制执行——按显式 `focus:true` 优先、`decision` 其次排序取前 2 个赋焦橘，超出焦点自动降级为中性墨卡，连入焦点外的连线也不上焦橘色。新增对应断言测试。
- **对比度门禁修正与真实缺陷修复**：
  - 修复 `verify-geometry.mjs` 的 WCAG 背景色查找（此前只搜 `<rect>` 漏了 `<polygon>` 循环帧标签块，导致白字误判 1.0:1），改为严格按 DOM 绘制顺序取文字下层面积最小的填充形状（支持 rect/polygon/circle、剔除箭头）。
  - 门禁修正后精准抓出 `blueprint` 时序循环标签「亮青 `#4CC3F0` 底配白字仅 2.02:1 对比度」的真实缺陷，已改为亮青底配深海蓝黑字 `#0B223D`（对比度 ~8.4:1）。
- **跨图种覆盖完善**：`tests/test-styles.mjs` 扩展为 **11 项验收**（5 套新风格架构/流程 + 5 套新风格时序图 + 1 个焦点配额纪律断言），全部要求四重门禁 0 error 且 **0 warning（含 WCAG 对比度 0 警告）**，实测 ALL PASS。清理 `ir.mjs` 冗余表达式。

## 2.1.0 (2026-12-30)

### 新增：5 套特色视觉风格（吸收顶级架构 skill 设计基因）+ WCAG 对比度门禁

- **风格系统架构**：新增 `scripts/lib/styles/specs.mjs` 与 `scripts/lib/styles/render-themed.mjs`；IR 顶层新增 `style` 字段（默认 `pure-arch` 纯架构风不变，完全向后兼容），只需在 IR 加 `"style"` 即可切换风格，布局与自动门禁流水线完全复用。
- **五套新风格（造型/线型/色彩角色/图标摆位各异，非单纯换色调）**：
  - `editorial`：吸收 `cathrynlavery/diagram-design` 官方 style-guide 色板与对比度契约——雾白纸 `#F5F5F5`、墨 `#2D3142`、蓝石灰连线 `#4F5D75`、焦橘强调 `#BF4520` 仅用于焦点（1-accent 原则），文字主导卡片 + 右上角单色小图标，新增 `style: "link"` 外部 HTTP 蓝线（`#2E5AA8`），默认左→右阅读方向。
  - `claude`：Anthropic 博客插图风——暖奶油底 `#F8F6F3`，4 色 pastel 语义分层（柔蓝/薄荷绿/暖米黄/雾灰），深灰描边圆角，顶部居中图标 + 居中文字竖版卡。
  - `blueprint`：工程蓝图风——深海蓝图纸底 + 青蓝细线方角卡 + 四角内侧工程括号标 + 四角图纸外框 L 角标（无 `<pattern>` 兼容画板）。
  - `sketch`：手绘铅笔草图风——借鉴 diagram-design「只抖图形不抖文字」原则，用确定性 PRNG 双道手绘抖线 polyline 替代画板禁用的 `<filter>`，卡片与菱形均为铅笔回声笔触，文字 100% 锐利。
  - `notion`：Notion 文档极简风——白底浅灰卡、虚线分组、全图单一细蓝箭头，左侧 pastel 圆角底托（squircle）+ 单色小图标。
- **门禁增强**：`verify-geometry.mjs` 新增 WCAG 对比度契约检查（吸收上游 `verify-contrast.py` 理念，检查文字与所在底色对比度 <4.2:1 报警告，徽章数字豁免）；修复 `colorIndex` 存原始层序号由各风格自行取模。
- **测试与样例**：新增 `tests/test-styles.mjs`（5 套新风格四重门禁 + 0 对比度警告验收），`evals/samples/style-*.ir.json` 5 个样例，`docs/examples/style-*.png` 5 张效果图，README 风格画廊。

## 2.0.0 (2026-12-30)

### 核心架构升级：从「模型手算 SVG 坐标」到「声明式 IR + 自动布局 + 四重硬门禁」

- **新增声明式 IR 流水线**：模型只写节点/容器/连线的结构 JSON（`references/ir-schema.md`），程序统一完成尺寸预算、图标批量解析、自动布局、正交渲染与质量认证。
- **多后端自动布局引擎（`scripts/layout-diagram.mjs`）**：
  - **TALA 网格锁定后端（`tala-grid`）**：分层架构按容器顺序严格竖向排层、同层节点水平一字排开（用 Barycenter 重心排序减少交叉），坐标作为 `top/left` 锁定交给 TALA 做专业正交避障走线。分层架构首选。
  - **自由 TALA 后端（`tala`）**：支持 hub-spoke、微服务依赖等自由拓扑；自动为 `decision` 节点生成 `shape: diamond`；自动 ASCII 全限定名映射避免 D2 容器作用域生成幽灵节点；使用 `execFileSync` 分离 stderr 防止污染 JSON 输出。
  - **ELK 多策略寻优后端（`elk`）**：内置 `elkjs`，零外部二进制；自动在 7 组 `nodePlacement` / `cycleBreaking` / 间距参数组合中按几何代价函数（重叠、穿节点、交叉、折点、标签压卡）择优。
  - **时序图确定性布局器**：生命线自动按最大标签宽度等距拉开；消息顺序即时间轴；自消息自动折角；激活条区间自动合并；循环帧自动包络并保证标签块与消息、loop 外消息间距。
- **纯架构风渲染器（`scripts/render-ir.mjs`）**：程序化生成符合画板与 `validate-diagram.mjs` 规则的 SVG（polygon 方向自适应箭头、左色条、数字徽章、分区淡彩、图标 100% 内嵌）。色板支持 `tech-blue` / `warm-amber` / `graphite`。容器标签被连线穿过时自动换位。
- **批量图标解析器（`scripts/lib/icons.mjs`）**：内置同义词纠偏表（修复 `database` 误中电池/告警、`question` 误中文件、`lock` 误中闹钟等坑）、同进程缓存复用、清洗 `clip-path`/`filter`/`mask`、35 手绘库自动兜底。

### 硬质量门禁与测试

- **新增 `scripts/verify-geometry.mjs`**：静态几何层 + Chromium 实测层（`getBBox()` 精确测字宽、`elementsFromPoint` 栈顶遮挡检测 + 精确相交子段中点遮挡核验）。检查项覆盖图标 100% 覆盖、穿线、穿自身节点身体、正交性、箭头完整性、容器边线骑跨、孤儿标签/贴框标签等。
- **新增 `scripts/build-diagram.mjs`**：一键构建流水线，四重门禁不过自动切换引擎与间距重试（最多 4 轮），只有全部硬门禁通过才标记 `ok: true` 并导出 PNG。
- **新增 `tests/test-quality-gates.mjs`**：4 类真实场景端到端四重门禁测试 + 7 个定向破坏（mutation）红测试，断言门禁必须命中指定检查项，证明门禁本身有效。
- **新增文档**：`references/ir-schema.md`、`references/quality-gates.md`、`evals/samples/*.ir.json`、`docs/examples/*.png`（实测效果图）。
- 安装依赖：`npm install` 安装 `elkjs`（`package-lock.json` 锁定版本）。保留 v1 手写模板与脚本向后兼容。
