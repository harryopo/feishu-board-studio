# Third-Party Notices

`feishu-board-studio` includes methodology, measured layout bands, palette statistics and evaluation rubric adaptations
inspired by or distilled from the following open-source projects. No source code is copied verbatim from them except
where explicitly noted; statistical bands, color palettes and evaluation dimensions are adapted with attribution.

## 1. FigGenie-paper-diagram-skill (MIT License)

- Project: https://github.com/Sleepy-Avacado/FigGenie-paper-diagram-skill
- Used for: the 8 AI Figure 1 kinds and frequencies, venue text/column widths in pt, label size floors (6 pt),
  node budgets per kind (`node_budget`), `ai.bare` / loud-ink anti-pattern thresholds, AI palette families
  (`office-pastel`, `frozen-trainable`, `verdict-contrast`), line/shape/state encoding conventions, self-review checklist
  and PPTX hand-edit protection principle (`*.generated.pptx` fallback and slide-size / native-shape mapping ideas).
- License: MIT

```
MIT License

Copyright (c) 2026 Sleepy Avacado

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## 2. PaperVizAgent / PaperBanana (Apache License 2.0)

- Project: https://github.com/google-research/papervizagent (paper: Zhu et al., *PaperBanana: Automating Academic
  Illustration for AI Scientists*, arXiv:2601.23265, Peking University & Google Cloud AI Research).
- Used for: the four evaluation dimensions (Faithfulness, Conciseness, Readability, Aesthetics), the two-tier decision
  concept (Faithfulness + Readability as Tier-1 vetoes, Conciseness + Aesthetics as Tier-2 ranking), Critic-Refiner
  iterative refinement workflow concept, and the NeurIPS 2025 "Soft Tech & Scientific Pastels" style guide principles
  (rounded modules vs square tensors, sans-serif labels vs serif italic math variables, dashed auxiliary vs solid data flow).
- License: Apache License, Version 2.0 (http://www.apache.org/licenses/LICENSE-2.0)

## 3. v2.7 research references (methodology only, no code copied)

- **Agent2Figure** (Fang, Liu & Shou, *Evidence-Grounded Scientific Figure Generation via Geometry Compilation to
  Editable Vectors*, arXiv:2612.02439, AAAI 2027): the `explicit` / `derived` / `missing` evidence-tier taxonomy and
  the principle that every non-decorative element should be grounded in source text.
- **PaperBanana-Interact** (Wu et al., *Scientific Diagram Refinement with Multi-Turn Human Feedback*,
  arXiv:2608.30241): the quality-drift / forgetting failure modes motivating regression checks and history-best rollback.
- **CRAFTER / CRAFTEDITOR** (Zhao et al., arXiv:2605.30611): typed edit records and structured figure specifications
  instead of accumulating natural-language prompts.
- **SciFig / SciFig-Eval** (Huang et al., *Towards Automating Editable Figure Generation for Scientific Papers*,
  arXiv:2601.04390): deterministic perceptual heuristic axes (canvas utilization, whitespace balance, Tufte ink
  economy, alignment uniformity, overlap freedom, WCAG contrast, typography consistency).

## 4. Feishu OpenAPI / lark-cli reference (documentation only, no code copied)

- **Feishu Board OpenAPI data structure** (`open.feishu.cn/document/docs/board-v1/data-structure`) and official
  `lark-whiteboard` skill shipped inside `lark-cli` (`lark-cli skills read lark-whiteboard`): used as the authoritative
  specification for `composite_shape` / `text_shape` / `connector` / `svg` native node fields, `attached_object`,
  `arrow_style` enums, `Text` native typography fields, `--overwrite --dry-run` confirmation workflow, and raw readback
  requirements. No source code from the CLI or skill is copied into this repository.

## 5. Academic color palettes & color-vision accessibility references (palette hex facts & published guidelines only, no source code copied)

- **`ggsci`** (Nan Xiao et al., R package, GPL-3.0 code license): https://github.com/nanxstats/ggsci and https://nanx.me/ggsci/ — used as a factual reference for published scientific journal hex color values (NPG / *Nature Reviews Cancer* palette for our `nature` theme, AAAS / *Science* subset for `science`, JAMA palette for `jama`). Hex color values are factual data; all tint blending (`mixHex`), monochrome HSL ramp generation (`generateMonochromePalette`) and mapping code in `render-paper.mjs` are our own original implementation and no GPL R code is included or linked.
- **Okabe & Ito (2008) Color Universal Design (CUD)** and **Wong, B. (2011)** *Points of view: Color blindness*, **Nature Methods** 8, 441 (`https://www.nature.com/articles/nmeth.1618`, values from `https://jfly.uni-koeln.de/color/`): source of the color-vision-deficiency-safe hex values behind our `okabe-ito` theme.
- **Machado, Oliveira & Fernandes (2009)** CVD simulation model & journal palette accessibility checks summarized by SciFig (`https://scifig.org/zh/figure-color-palettes/journal-styles`): informed safer-subset selection in `science` and the colorblind-safety rationale documented for `jama`.
- **Crameri, Shephard & Heron (2020)** *The misuse of colour in science communication*, Nature Communications 11, 5444 (`https://www.nature.com/articles/s41467-020-19160-7`) and **Crameri (2024)** *Choosing Suitable Color Palettes for Accessible and Accurate Science Figures*, Current Protocols 4, e1126: methodology principles for perceptual order, avoiding rainbow/red-green hues, grayscale readability and redundant non-color encoding documented in `references/color-and-font-guide.md`.

## 6. PaperDraw (code/methodology Apache License 2.0; bundled fonts SIL Open Font License 1.1)

- Project: https://github.com/xzx34/PaperDraw (studied locally from a depth-1 clone).
- Used for (design principles & style specifications):
  - Duotone/limited-hue color discipline ("one primary or a pair of colors plus black/white/gray neutrals; deep saturated accent on small focal areas only"), avoidance of AI-default purple+cyan+orange and default blue, and semantic rule "one hue per meaning, the same in every figure of a paper" (`kinds/first-figure/colours.md`, `scripts/figkit.py`). Color hex values in our 6 duotone palettes are original implementations inspired by its starting pair descriptions (ink/warm grey/carmine, midnight blue/copper, forest green/ochre, etc.).
  - Anti-AI-taste checklist principles (no middle-dot `·` text separators, no generic oversized cartoon icons, no gradient-heavy fills, concise panel titles) (`STANDARDS.md`, `ORGANIZER.md`, `roles/proofreader.md`).
  - Graphic-over-text philosophy ("Rich means graphic content and little blank space; it never means dense text"), schematic mini-diagrams alongside operator flows, and illustration prompt guardrails (pure white background, minimal palette, **no text or numbers inside illustrations**, words kept as editable live text) (`roles/artist.md`, `kinds/explanatory/guide.md`, `scripts/illustrate.py`).
  - Bundled font files (verbatim binaries, unmodified): `assets/fonts/paperdraw/Lexend-Regular.ttf`, `Lexend-SemiBold.ttf`, `Lexend-Bold.ttf`, and `RobotoSerif-Regular.ttf`, `RobotoSerif-Italic.ttf`, `RobotoSerif-SemiBold.ttf`, `RobotoSerif-Bold.ttf`, `RobotoSerif-BoldItalic.ttf`, with their full license texts `Lexend-OFL.txt` and `RobotoSerif-OFL.txt` in the same directory.
- Code license for PaperDraw repository and scripts: **Apache License 2.0** (Copyright PaperDraw contributors; full Apache-2.0 text at https://www.apache.org/licenses/LICENSE-2.0). No Python runtime scripts are included in this skill; all layout, formula AST expansion, glyph, and color logic in `scripts/` is our own JavaScript/Node.js implementation.
- Font licenses: Lexend — Copyright 2019 The Lexend Project Authors (https://github.com/googlefonts/lexend); Roboto Serif — Copyright 2021 The Roboto Serif Project Authors. Both distributed under **SIL Open Font License 1.1** (https://openfontlicense.org/), which permits bundling and redistribution with the license file (included as `*-OFL.txt`).
- Not included: PaperDraw's reference pool figure `kinds/first-figure/pool/trustgen-f1.png` (CC BY 4.0, TrustGen project, arXiv:2502.14296) was viewed for study only and is **not** redistributed in this repository. PaperDraw's PyMuPDF (AGPL) dependency is **not** used.

## 7. Runtime npm dependencies

- `elkjs` (`^0.10.2`, EPL-2.0 / Apache-2.0 dual licensed — ELK layout engine)
- `mathjax-full` (`^3.2.2`, Apache-2.0 — offline TeX-to-SVG math typesetting)
- `pptxgenjs` (`^4.0.1`, MIT — native PowerPoint generation)
- `@icon-park/svg` (`^1.4.2`, Apache-2.0 — icons; required local dependency with 35 built-in fallback icons in `assets/icons/`)
- `playwright-core` (`^1.62.1`, Apache-2.0 — drives locally installed Chromium / Chrome for DOM `getBBox()` and pixel-occlusion checks; `playwright-core` does not auto-download browsers on install, existing local Chromium/Edge/Chrome or Playwright cache is discovered automatically)

## 8. External CLIs auto-discovered (not bundled)

- Feishu official `lark-cli` (`@larksuite/cli`, global npm CLI; installed on demand via `scripts/feishu-setup.mjs --install-lark-cli` — prerequisite for cloud whiteboard OAuth and read/write)
- D2 + TALA layout engine (optional binary discovered via `D2_BIN`, PATH, or platform user tools directory)
- Feishu `@larksuite/whiteboard-cli` (`^0.2.13`, official compatibility check `--check` and PNG preview rendering)
- LaTeX engines (`pdflatex` / `xelatex`, e.g. TinyTeX / TeX Live, discovered via `TEXLIVE_BIN` / `PATH` / standard user locations) and Ghostscript (`rungs` / `gs`) when present on the machine.
