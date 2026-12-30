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

## 5. Runtime npm dependencies

- `elkjs` (`^0.10.2`, EPL-2.0 / Apache-2.0 dual licensed — ELK layout engine)
- `mathjax-full` (`^3.2.2`, Apache-2.0 — offline TeX-to-SVG math typesetting)
- `pptxgenjs` (`^4.0.1`, MIT — native PowerPoint generation)
- `@icon-park/svg` (Apache-2.0 — icons)

## 6. Local tools auto-discovered (not bundled)

- D2 + TALA layout engine (portable binary discovery via `D2_BIN`)
- Feishu `@larksuite/whiteboard-cli` (npm cache lookup for `--check` and PNG rendering)
- LaTeX engines (`pdflatex` / `xelatex`, e.g. TinyTeX / TeX Live) and Ghostscript (`rungs` / `gs`) when present on the machine.
