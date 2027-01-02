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
    <sub><a href="./CHANGELOG.md">v2.18.4</a> · <a href="./LICENSE">MIT License</a> · Node ≥ 20</sub>
  </p>

  <p>
    <sub><a href="#how-it-works">How it works</a> · <a href="#see-it-in-action">See it</a> · <a href="#quick-start">Quick Start</a> · <a href="#write-to-feishu-whiteboard">Feishu</a> · <a href="#paper-figures">Paper</a> · <a href="#layouts-styles--exports">Layouts</a> · <a href="./SKILL.md">SKILL.md</a></sub>
  </p>
</div>

---

## What is it

**feishu-board-studio** is a drawing tool for AI assistants that also works as a standalone command-line tool. It focuses on three kinds of diagrams:

- **System architecture**: layered architecture, process / deployment boundaries, microservice topology, technical roadmaps
- **Flowcharts and sequence diagrams**: branches, loops, and multi-actor interactions
- **Academic paper figures**: model structure, method overview, comparison lanes, and technical roadmaps

You describe the structure and relationships. The tool handles layout, connectors, collision avoidance, and visual styling. The result can be local images or native editable Feishu Whiteboard objects you can drag and edit later.

---

## How it works

**Describe the structure; never hand-place coordinates.** From an idea to a deliverable diagram in five steps:

1. **Describe the structure**: write a simple JSON file with nodes, groups, and edges, for example "User → API → Order Service → Database". No coordinates required.
2. **Automatic layout**: the tool picks a layout suitable for the content — layered architecture, free topology, flowchart, sequence, horizontal stages, vertical stacking, U-shaped, dual-column, comparison lanes, and more — then computes node positions and orthogonal routes while avoiding crossings, overlaps, and text collisions.
3. **Render the diagram**: choose a visual style and get an SVG plus a high-resolution PNG. Paper mode adds LaTeX / TikZ output: vector PDF, 300 DPI PNG, and editable PPTX.
4. **Check before delivery**: automatic checks catch overlaps, connectors crossing nodes, text overflow, Feishu Whiteboard compatibility, and rendered visibility; failures trigger spacing adjustments or another layout attempt.
5. **Export for the destination**: publish native editable Feishu Whiteboard nodes (cards, text, and connectors stay editable), export PPTX / draw.io / Visio for further editing, or export interactive HTML for the web.

The main code path is: `scripts/build-diagram.mjs` (entry point) → `layout-diagram.mjs` (layout) → `render-ir.mjs` (rendering) → `verify-geometry.mjs` / `validate-diagram.mjs` (checks) → `feishu-publish.mjs` and `export-*.mjs` (exports).

The diagram below was **drawn by feishu-board-studio itself**:

<div align="center">
  <img src="./docs/examples/how-it-works-en.png" alt="How feishu-board-studio works (self-generated diagram)" width="88%" />
  <br />
  <sub>The model only wrote nodes and edges; coordinates, routing, and layout were computed by the tool.</sub>
</div>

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

The same **Strands Agents SDK architecture** rendered across 14 layout paths, different visual styles, palettes, and fonts — 24 diagrams, all passing the pre-delivery checks.

![Strands Agents SDK 24-layout overview](./docs/showcase/strands-agent/overview-grid.png)

- **Everyday diagrams for Feishu, web, or presentations**: PNG, SVG, native Feishu Whiteboard, plus optional draw.io, Visio, or interactive HTML.
- **Papers and technical reports**: `style: "paper"` emits `figure.pdf`, `figure.tex`, `figure-300dpi.png`, and `diagram.pptx`; the same layout can also be published to Feishu.
- **Color and font**: general styles switch as a complete visual language; paper mode offers `ink-carmine` (academic wine red), `mono-blue`, `grayscale`, `science`, and more, with `academic`, `times`, `campus`, `sans`, `lexend`, and `roboto-serif` presets.

### Feishu / screen family (12)

<table>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/01-layered-editorial.png"><img src="./docs/showcase/strands-agent/images/01-layered-editorial.png" width="100%" alt="#01 · Layered · Editorial"></a><br/>
  <strong>#01 · Layered · Editorial</strong><br/>
  <sub>Paper white + terracotta · Feishu / reports first choice</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/02-layered-pure-arch-tech-blue.png"><img src="./docs/showcase/strands-agent/images/02-layered-pure-arch-tech-blue.png" width="100%" alt="#02 · Layered · Pure-Arch Tech Blue"></a><br/>
  <strong>#02 · Layered · Pure-Arch Tech Blue</strong><br/>
  <sub>White pastel + tech blue · Reviews / engineering</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/03-layered-blueprint.png"><img src="./docs/showcase/strands-agent/images/03-layered-blueprint.png" width="100%" alt="#03 · Layered · Blueprint"></a><br/>
  <strong>#03 · Layered · Blueprint</strong><br/>
  <sub>Deep-sea blueprint + cyan hairlines · Cloud-native</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/04-layered-notion.png"><img src="./docs/showcase/strands-agent/images/04-layered-notion.png" width="100%" alt="#04 · Layered · Notion Minimal"></a><br/>
  <strong>#04 · Layered · Notion Minimal</strong><br/>
  <sub>White & light gray + blue arrows · Wiki / docs</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/05-layered-claude.png"><img src="./docs/showcase/strands-agent/images/05-layered-claude.png" width="100%" alt="#05 · Layered · Claude Warm Paper"></a><br/>
  <strong>#05 · Layered · Claude Warm Paper</strong><br/>
  <sub>Warm cream + soft bands · Lessons / product decks</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/06-layered-sketch.png"><img src="./docs/showcase/strands-agent/images/06-layered-sketch.png" width="100%" alt="#06 · Layered · Sketch"></a><br/>
  <strong>#06 · Layered · Sketch</strong><br/>
  <sub>Warm paper + pencil wobble · Drafts / brainstorming</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/07-free-topology-editorial.png"><img src="./docs/showcase/strands-agent/images/07-free-topology-editorial.png" width="100%" alt="#07 · Free Topology · Editorial"></a><br/>
  <strong>#07 · Free Topology · Editorial</strong><br/>
  <sub>Mist white + tangerine accent · Relationship maps</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/08-flowchart-pure-arch-tech-blue.png"><img src="./docs/showcase/strands-agent/images/08-flowchart-pure-arch-tech-blue.png" width="100%" alt="#08 · Flowchart · Pure-Arch Tech Blue"></a><br/>
  <strong>#08 · Flowchart · Pure-Arch Tech Blue</strong><br/>
  <sub>Tech blue pastels · Agent Loop branches & cycles</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/09-sequence-blueprint.png"><img src="./docs/showcase/strands-agent/images/09-sequence-blueprint.png" width="100%" alt="#09 · Sequence · Blueprint"></a><br/>
  <strong>#09 · Sequence · Blueprint</strong><br/>
  <sub>Blueprint grid + cyan lines · One tool call</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/10-bipanel-editorial.png"><img src="./docs/showcase/strands-agent/images/10-bipanel-editorial.png" width="100%" alt="#10 · Bi-panel · Editorial"></a><br/>
  <strong>#10 · Bi-panel · Editorial</strong><br/>
  <sub>Paper white + terracotta · Harness usage comparison</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/11-teaser-editorial.png"><img src="./docs/showcase/strands-agent/images/11-teaser-editorial.png" width="100%" alt="#11 · Teaser Pipeline · Editorial"></a><br/>
  <strong>#11 · Teaser Pipeline · Editorial</strong><br/>
  <sub>Paper white + soft blocks · PPT hero / stage overview</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/12-stacked-editorial.png"><img src="./docs/showcase/strands-agent/images/12-stacked-editorial.png" width="100%" alt="#12 · Stacked · Editorial"></a><br/>
  <strong>#12 · Stacked · Editorial</strong><br/>
  <sub>Four soft layers + blue core · Vertical infographic</sub>
</td>
</tr>
</table>

### Paper / report family (12)

<table>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/13-spine-ink-carmine.png"><img src="./docs/showcase/strands-agent/images/13-spine-ink-carmine.png" width="100%" alt="#13 · Spine · Paper Ink-Carmine"></a><br/>
  <strong>#13 · Spine · Paper Ink-Carmine</strong><br/>
  <sub>Academic wine red + warm gray · XITS + SimSun · paper lead</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/14-spine-mono-blue.png"><img src="./docs/showcase/strands-agent/images/14-spine-mono-blue.png" width="100%" alt="#14 · Spine · Paper Tech Blue"></a><br/>
  <strong>#14 · Spine · Paper Tech Blue</strong><br/>
  <sub>Tech-blue monochrome · Lexend + YaHei · tech reports</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/15-lanes-h-science.png"><img src="./docs/showcase/strands-agent/images/15-lanes-h-science.png" width="100%" alt="#15 · Lanes-H · Paper Science"></a><br/>
  <strong>#15 · Lanes-H · Paper Science</strong><br/>
  <sub>Indigo / teal / red · Times + YaHei · four equal stages</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/16-lanes-h-ink-carmine.png"><img src="./docs/showcase/strands-agent/images/16-lanes-h-ink-carmine.png" width="100%" alt="#16 · Lanes-H · Paper Ink-Carmine"></a><br/>
  <strong>#16 · Lanes-H · Paper Ink-Carmine</strong><br/>
  <sub>Wine red + warm gray · Times + SimSun · three equal stages</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/17-serpentine-forest-ochre.png"><img src="./docs/showcase/strands-agent/images/17-serpentine-forest-ochre.png" width="100%" alt="#17 · Serpentine · Paper Forest-Ochre"></a><br/>
  <strong>#17 · Serpentine · Paper Forest-Ochre</strong><br/>
  <sub>Forest green + ochre · Roboto Serif + SimSun · A4 chain</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/18-unet-midnight-copper.png"><img src="./docs/showcase/strands-agent/images/18-unet-midnight-copper.png" width="100%" alt="#18 · U-Net · Paper Midnight-Copper"></a><br/>
  <strong>#18 · U-Net · Paper Midnight-Copper</strong><br/>
  <sub>Midnight blue + copper · Arial + YaHei · U-shaped method</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/19-dual-column-ink-carmine.png"><img src="./docs/showcase/strands-agent/images/19-dual-column-ink-carmine.png" width="100%" alt="#19 · Dual-Column · Paper Ink-Carmine"></a><br/>
  <strong>#19 · Dual-Column · Paper Ink-Carmine</strong><br/>
  <sub>Wine red + warm gray · XITS + SimSun · encoder / decoder</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/20-contrast-verdict.png"><img src="./docs/showcase/strands-agent/images/20-contrast-verdict.png" width="100%" alt="#20 · Contrast · Paper Verdict"></a><br/>
  <strong>#20 · Contrast · Paper Verdict</strong><br/>
  <sub>Prior gray vs ours blue · Times + YaHei · comparison</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/21-grid-neurips.png"><img src="./docs/showcase/strands-agent/images/21-grid-neurips.png" width="100%" alt="#21 · Grid · Paper NeurIPS"></a><br/>
  <strong>#21 · Grid · Paper NeurIPS</strong><br/>
  <sub>Venue pastels + amber accent · Arial + YaHei · module overview</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/22-spine-grayscale.png"><img src="./docs/showcase/strands-agent/images/22-spine-grayscale.png" width="100%" alt="#22 · Spine · Paper Grayscale"></a><br/>
  <strong>#22 · Spine · Paper Grayscale</strong><br/>
  <sub>Neutral grays + deep ink · Times + SimSun · print-safe</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/23-layered-paper-ink-carmine.png"><img src="./docs/showcase/strands-agent/images/23-layered-paper-ink-carmine.png" width="100%" alt="#23 · Layered (Paper) · Ink-Carmine"></a><br/>
  <strong>#23 · Layered (Paper) · Ink-Carmine</strong><br/>
  <sub>Academic wine red + warm gray · Roboto Serif + SimSun</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/24-free-topology-paper-mono-blue.png"><img src="./docs/showcase/strands-agent/images/24-free-topology-paper-mono-blue.png" width="100%" alt="#24 · Free Topology (Paper) · Tech Blue"></a><br/>
  <strong>#24 · Free Topology (Paper) · Tech Blue</strong><br/>
  <sub>Tech-blue monochrome · Lexend + YaHei · paper topology</sub>
</td>
</tr>
</table>

Click any image for the full-size version. Complete palette, font, selection notes, and reproduction commands: **[Strands Showcase](./docs/showcase/strands-agent/README.md)**.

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

Each output folder contains `diagram.png`, `diagram.svg`, `layout.json`, and `qa-report.json`. `style: "paper"` additionally emits `figure.tex`, `figure.pdf`, `figure-300dpi.png`, and `diagram.pptx`. More samples live in `evals/samples/`; the JSON structure is documented in **[IR Schema](./references/ir-schema.md)** (Chinese).

To use it inside an AI assistant, clone this repository into the assistant's skills directory (for example `~/.agents/skills/feishu-board-studio`) and run `npm install`. Then ask "draw an architecture diagram of ... in Feishu" and the assistant will follow **[SKILL.md](./SKILL.md)**.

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

Cards, text, and card-to-card connectors are **native editable Feishu Whiteboard objects**. The script verifies by readback and writes `feishu-readback.json`. See **[Env & Auth](./references/env-and-auth.md)** and **[Write & Verify](./references/write-and-verify.md)** for setup, overwrite, and verification rules.

---

## Paper figures

`style: "paper"` targets papers and technical reports: Paper Critic candidate selection, element-level evidence grounding, vector math, academic page widths, and real LaTeX-compiled `figure.pdf`, `figure.tex`, 300 DPI PNG, and native editable PPTX.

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

| What you want to draw | Recommended choice | Deliverables |
|---|---|---|
| Everyday diagrams for Feishu, wikis, and reports | General styles: default `editorial`, plus `pure-arch`, `blueprint`, `notion`, `claude`, `sketch` | PNG / SVG / native Feishu Whiteboard; optional draw.io / Visio / HTML |
| Layered architecture, process or deployment boundaries | Base layered layout; add wide layer arrows when layer relationships need emphasis | Same as above |
| Flowcharts, sequence diagrams, comparisons, horizontal stages, vertical infographics | Matching layouts: `flowchart`, `sequence`, `bipanel`, `teaser`, `stacked` | Same as above |
| Papers and technical reports | `style: "paper"` with `spine`, `lanes-h`, `unet`, `dual-column`, `contrast`, `grid`, etc. | `figure.pdf`, `figure.tex`, `figure-300dpi.png`, `diagram.pptx`; the same layout can also publish to Feishu |

All 14 layout paths and their conditions: **[Layout Catalog](./references/layout-catalog.md)**; style and export boundaries: **[Routing Matrix](./references/routing-matrix.md)** and **[Style Paradigms](./references/style-paradigms.md)**.

---

## Quality checks

Every diagram goes through four pre-delivery checks: geometry and pixel occlusion, static semantic validation, Feishu Whiteboard compatibility, and rendered visual inspection. Failures trigger automatic retries or re-layout. Run `npm run test:fast` for quick verification, or `npm run test:all` for the full suite.

---

## Docs

| Document | Description |
|---|---|
| [SKILL.md](./SKILL.md) | Agent entry point, requirement checks, and workflow (Chinese) |
| [Strands Showcase](./docs/showcase/strands-agent/README.md) | 24 diagrams, layout / color / font selection guide, source files |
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
