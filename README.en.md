<div align="center">
  <img src="./docs/banner.svg" alt="feishu-board-studio — architecture and flowchart skill with editable Feishu whiteboard export" width="100%" />

  <p>
    <sub><a href="./README.md">简体中文</a> · <strong>English</strong></sub>
  </p>

  <p>
    <strong>Draw architecture and flow diagrams, then edit them in Feishu Whiteboard</strong><br/>
    <sub>Render locally to PNG / SVG; export native editable Feishu nodes, PPTX, draw.io, Visio, or paper-ready LaTeX PDF</sub>
  </p>

  <p>
    <sub><a href="./CHANGELOG.md">v2.18.2</a> · <a href="./LICENSE">MIT License</a> · Node ≥ 20</sub>
  </p>

  <p>
    <sub><a href="#see-it-in-action">See it</a> · <a href="#quick-start">Quick Start</a> · <a href="#write-to-feishu-whiteboard">Feishu</a> · <a href="#paper-figures">Paper</a> · <a href="#layouts-styles--exports">Layouts</a> · <a href="./SKILL.md">SKILL.md</a></sub>
  </p>
</div>

---

## What is it

**feishu-board-studio** is an Agent Skill for drawing **architecture, flowchart, and sequence diagrams**, with **native editable Feishu Whiteboard export**.

- **Describe structure, let code lay it out.** Declare nodes, groups, and edges in an IR file; the tool computes coordinates, orthogonal routes, spacing, and alignment.
- **Render locally first.** Get PNG / SVG directly; paper figures also export 300 DPI PNG, LaTeX vector PDF, TikZ source, and editable PPTX.
- **Export to Feishu when needed.** The same layout compiles into native editable Feishu whiteboard objects: cards, text, and connectors stay editable and follow cards when dragged. draw.io, Visio, and interactive HTML exports are also available.
- **Layouts are not just recolors.** 7 visual styles and 14 layout paths cover layered architecture, free topology, flowcharts, sequence diagrams, side-by-side panels, horizontal stage pipelines, vertical stacked panels, and paper archetypes.

---

## See it in action

### Six general visual styles

<table>
  <tr>
    <th width="33%"><code>pure-arch</code><br/>Pure Architecture (Default)</th>
    <th width="33%"><code>editorial</code><br/>Editorial Magazine</th>
    <th width="33%"><code>claude</code><br/>Warm Cream Illustration</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/agent-arch.png" alt="pure-arch style" /></td>
    <td><img src="./docs/examples/style-editorial.png" alt="editorial style" /></td>
    <td><img src="./docs/examples/style-claude.png" alt="claude style" /></td>
  </tr>
  <tr>
    <td>Pastel layer bands, numbered badges, and left-accent icon cards for formal reviews.</td>
    <td>Paper white, ink, and terracotta with restrained focal accents for docs and reports.</td>
    <td>Warm cream ground and soft color bands for explanations and product overviews.</td>
  </tr>
  <tr>
    <th><code>blueprint</code><br/>Engineering Blueprint</th>
    <th><code>sketch</code><br/>Hand-drawn Sketch</th>
    <th><code>notion</code><br/>Minimal Docs</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/style-blueprint.png" alt="blueprint style" /></td>
    <td><img src="./docs/examples/style-sketch.png" alt="sketch style" /></td>
    <td><img src="./docs/examples/style-notion.png" alt="notion style" /></td>
  </tr>
  <tr>
    <td>Deep-sea blueprint ground with cyan hairlines for cloud-native and infrastructure diagrams.</td>
    <td>Deterministic pencil wobble with crisp text for drafts and brainstorming.</td>
    <td>Pastel icon holders and dashed groups for wikis and knowledge bases.</td>
  </tr>
</table>

### 24 views of the same architecture

The same **Strands Agents SDK architecture** rendered across 14 layout paths, the F2 screen/Feishu family, the F1 paper family, and multiple palettes and fonts. Every diagram passed the pre-delivery checks.

![Strands Agents SDK 24-layout overview](./docs/showcase/strands-agent/overview-grid.png)

- **For Feishu, web, or presentation screens** → F2 screen family: PNG / SVG / native Feishu whiteboard, plus optional draw.io / Visio / HTML.
- **For paper PDF, TikZ, 300 DPI, or PPTX** → F1 paper family (`style: "paper"`); the same layout can also be published to Feishu.
- **Color and font**: F2 uses complete visual styles; F1 offers `ink-carmine` (academic wine red), `mono-blue`, `grayscale`, `science`, and more, with `academic` / `times` / `campus` / `sans` / `lexend` / `roboto-serif` font presets.

Full 24-diagram table, selection guide, source IRs, and reproduction commands: **[Strands Showcase](./docs/showcase/strands-agent/README.md)**.

---

## Quick start

Local rendering needs only **Node.js ≥ 20** — no Feishu account required.

```bash
git clone https://github.com/harryopo/feishu-board-studio.git
cd feishu-board-studio
npm install

# Render a built-in sample
node scripts/build-diagram.mjs evals/samples/agent-arch.ir.json --out-dir ./out/arch
```

Each output folder contains `diagram.png`, `diagram.svg`, `layout.json`, and `qa-report.json`. `style: "paper"` additionally emits `figure.tex`, `figure.pdf`, `figure-300dpi.png`, and `diagram.pptx`. More samples live in `evals/samples/`; the IR schema is documented in **[IR Schema](./references/ir-schema.md)** (Chinese).

**Install as an Agent Skill**: clone this repository into your Agent skills directory (for example `~/.agents/skills/feishu-board-studio`) and run `npm install` there. Agents follow **[SKILL.md](./SKILL.md)** for requirement checks, rendering, validation, and export.

---

## Write to Feishu Whiteboard

Publishing requires Feishu's official `lark-cli` and **user identity authorization**.

```bash
node scripts/feishu-setup.mjs --doctor
node scripts/feishu-setup.mjs --install-lark-cli
node scripts/feishu-setup.mjs --login
node scripts/feishu-setup.mjs --complete-login

# Local compile + dry-run first; add --yes to actually create the doc and write
node scripts/feishu-publish.mjs --publish ./out/arch/layout.json --out-dir ./out/arch \
  --create-doc-title "Order Platform Architecture" --yes --preview
```

Cards, text, and card-to-card connectors are **native editable Feishu whiteboard objects**. The script verifies by readback and writes `feishu-readback.json`. See **[Env & Auth](./references/env-and-auth.md)** and **[Write & Verify](./references/write-and-verify.md)** for setup, overwrite, and verification rules.

---

## Paper figures

`style: "paper"` targets papers and technical reports: Paper Critic candidate selection, element-level evidence grounding, vector math, academic page widths, real LaTeX-compiled `figure.pdf`, `figure.tex`, 300 DPI PNG, and native editable PPTX.

<table>
  <tr>
    <th width="50%">MLLM anatomy (<code>state</code> palette, frozen marks, stacked layers)</th>
    <th width="50%">U-Net encoder-decoder (<code>layout: "unet"</code>, tensor blocks + skips)</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-mllm.png" alt="MLLM anatomy paper figure" /></td>
    <td><img src="./docs/examples/paper-unet.png" alt="U-Net paper figure" /></td>
  </tr>
  <tr>
    <th>Transformer dual-column (<code>layout: "dual-column"</code>, encoder / decoder + cross links)</th>
    <th>Baseline contrast lanes (<code>layout: "contrast"</code>, mirrored columns + verdict marks)</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-transformer.png" alt="Transformer dual-column paper figure" /></td>
    <td><img src="./docs/examples/paper-contrast.png" alt="Baseline vs Ours contrast paper figure" /></td>
  </tr>
</table>

Full archetypes, venue widths, palettes, and font guidance: **[Paper Figures Guide](./references/paper-figures.md)** (Chinese).

---

## Layouts, styles & exports

| You need | Choose | Deliverables |
|---|---|---|
| Feishu / wiki / presentation diagrams | F2 screen family: default `editorial`, plus `pure-arch`, `blueprint`, `notion`, `claude`, `sketch` | PNG / SVG / native Feishu whiteboard; optional draw.io / Visio / interactive HTML |
| Papers / technical reports | F1 paper family: `style: "paper"` | `figure.pdf`, `figure.tex`, `figure-300dpi.png`, `diagram.pptx`; the same layout can also publish to Feishu |
| A different layout skeleton | 14 layout paths: layered, free topology, flowchart, sequence, `spine`, `lanes-h`, `serpentine`, `unet`, `dual-column`, `contrast`, `grid`, `bipanel`, `teaser`, `stacked` | See **[Layout Catalog](./references/layout-catalog.md)** |
| Style and capability boundaries | 7 visual styles and routing / export capability matrix | See **[Style Paradigms](./references/style-paradigms.md)** and **[Routing Matrix](./references/routing-matrix.md)** |

---

## Quality checks

Every diagram goes through four pre-delivery checks: geometry and pixel occlusion, static semantic validation, Feishu whiteboard compatibility, and rendered visual inspection. Failures trigger automatic retries or re-layout. Run `npm run test:fast` for quick verification, or `npm run test:all` for the full suite.

---

## Docs

| Document | Description |
|---|---|
| [SKILL.md](./SKILL.md) | Agent entry point, requirement checks, and workflow (Chinese) |
| [Strands Showcase](./docs/showcase/strands-agent/README.md) | 24 diagrams, layout / color / font selection guide, source IRs |
| [Layout Catalog](./references/layout-catalog.md) | 14 layout paths and Feishu export constraints |
| [Routing Matrix](./references/routing-matrix.md) | Architecture split, style family, and export boundaries |
| [Paper Figures Guide](./references/paper-figures.md) | Paper archetypes, venue sizes, math, LaTeX / PPTX export |
| [IR Schema](./references/ir-schema.md) | Nodes, containers, edges, and layout fields |
| [Write & Verify](./references/write-and-verify.md) | Feishu writing, idempotency, and overwrite rules |
| [CHANGELOG](./CHANGELOG.md) | Release history |

---

## Credits & License

- Code is released under the **[MIT License](./LICENSE)**.
- The `editorial` style draws color and focal-restraint inspiration from [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT); academic figure rules draw from [FigGenie-paper-diagram-skill](https://github.com/Sleepy-Avacado/FigGenie-paper-diagram-skill) (MIT) and [PaperVizAgent](https://github.com/google-research/papervizagent) (Apache-2.0). See [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md) for details.
- Built with D2 / TALA (optional), elkjs, MathJax, PptxGenJS, IconPark, and Feishu's `@larksuite/whiteboard-cli`.
