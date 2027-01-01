<div align="center">
  <img src="./docs/banner.svg" alt="feishu-board-studio banner" width="100%" />

  <p><strong>Declarative-IR auto-layout with four hard quality gates: native editable Feishu whiteboard diagrams, plus camera-ready paper figures exported to LaTeX-compiled vector PDF, TikZ, and editable PPTX.</strong></p>

  <p>
    <a href="./README.md">简体中文</a> · <strong>English</strong>
  </p>

  <p>
    <img src="https://img.shields.io/badge/version-2.18.0-3B82F6" alt="version 2.18.0" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22C55E" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D20-339933" alt="Node >= 20" />
    <img src="https://img.shields.io/badge/paradigms-7%20styles-8B5CF6" alt="7 style paradigms" />
    <img src="https://img.shields.io/badge/paper-LaTeX%20PDF%20%7C%20TikZ%20%7C%20PPTX-E11D48" alt="Paper LaTeX PDF, TikZ, PPTX" />
    <a href="./tests/test-quality-gates.mjs"><img src="https://img.shields.io/badge/tests-passing-22C55E" alt="tests passing" /></a>
    <a href="https://github.com/harryopo/feishu-board-studio"><img src="https://img.shields.io/github/stars/harryopo/feishu-board-studio?style=flat&logo=github" alt="GitHub stars" /></a>
  </p>

  <p>
    <a href="#quick-start-in-one-minute">Quick Start</a> ·
    <a href="#seven-style-paradigms-gallery">Style Gallery</a> ·
    <a href="#academic--paper-figure-paradigm-paper">Paper Figures</a> ·
    <a href="#how-it-works">How It Works</a> ·
    <a href="#write-to-feishu-whiteboard">Feishu Whiteboard</a> ·
    <a href="./references/style-paradigms.md">Paradigm Spec</a> ·
    <a href="./SKILL.md">SKILL.md</a>
  </p>
</div>

---

## Why feishu-board-studio

When LLMs draw architecture diagrams, the most common failure is not content — it is **mental coordinate arithmetic**: S-shaped tangled connectors, labels overlapping arrows, feedback loops cutting through cards, and layouts that break the moment you add one node.

**feishu-board-studio** replaces guesswork with deterministic engineering:

- **The model writes structure (IR JSON); code computes every coordinate.** Declare nodes, containers, and edges — orthogonal routing, arrowheads, collision avoidance, and alignment are handled by real layout engines.
- **7 genuine Style Paradigms (not just color themes).** Each paradigm has its own card anatomy, icon placement, connector grammar, color roles, and programmatic rules (for example, `editorial` caps accent focal nodes at 2; `paper` defaults to clean typographic academic blocks with vector LaTeX math).
- **Native editable Feishu nodes (v2.9).** The builder compiles `diagram.openapi.json` directly from `layout.json`: `composite_shape` cards with embedded primary titles, separate `text_shape` notes/labels, native `connector`s with `triangle_arrow`, relative `turning_points` geometry, `captions` and border-aware `attached_object` binding (connectors follow cards when dragged), and standalone `svg` icons plus vector MathJax `svg` for `math` fields and special operators (`\otimes`). The official **`lark-cli` is the prerequisite connection layer**, with `feishu-setup.mjs` for one-command doctor checks, installation and QR-code OAuth onboarding, and `feishu-publish.mjs` for auth checks, dry-run probes, idempotent writes and `+export raw` readback verification.
- **Publication-grade academic figure pipeline (v2.7 upgrade).** The `paper` paradigm distills **PaperBanana** (two-tier evaluation & critic loop), **FigGenie** (measured rules from 3,528 top-venue Figure 1s), **Agent2Figure** (element-level evidence grounding), **PaperBanana-Interact / CRAFTER** (multi-turn drift & forgetting guards), **SciFig-Eval** (deterministic perceptual heuristics), and **TikZ** print physics — **Paper Critic multi-candidate selection + 5 archetype layouts + strict evidence audit + revision regression with history-best rollback + offline MathJax vector math (zero tofu glyphs on Feishu) + real LaTeX-compiled `figure.pdf` + `\input`-ready `figure.tex` + native editable `diagram.pptx`**, fully local with zero external LLM API calls.
- **Editable delivery contract + interactive HTML + Nature venues (v2.15).** `--editable` emits `diagram.pptx` (native PowerPoint shapes + Cambria Math), `diagram.openapi.json` (native Feishu board nodes), `diagram.drawio` (draw.io source) and `diagram.vsdx` (native Visio shapes + preview PNG) in one build; `--html` emits an Archify-style single-file interactive HTML (cursor-centred zoom, drag pan, reset, export SVG / 2× PNG, print, light and dark chrome, zero external links, works offline); new `nature-single` / `nature-136` / `nature-double` mm venues and the `nature-schematic` thin-stroke tint theme; the layout recommender now refuses crowded candidates (`labelPt < 8.2pt` or corridors too tight). See [`references/skill-absorption-matrix.md`](./references/skill-absorption-matrix.md) for which surveyed skills were absorbed.
- **Four hard quality gates + automatic retry loop.** Every output must pass geometry & pixel-occlusion gates, static semantic validation, the official `whiteboard-cli --check`, and PNG visual inspection. Failures trigger automatic engine/spacing retries (up to 4 rounds).
- **~6-second rendering with 100% IconPark icon coverage.** Programmatically embedded [IconPark](https://iconpark.oceanengine.com/) icons (same library as Feishu whiteboard), semantic synonym correction, and 35 hand-crafted fallback icons. Zero `[Icon]` placeholders.
- **Works as a standalone CLI and as an Agent Skill.** Generate PNG/SVG locally with **no Feishu account required**; with `lark-cli` it writes directly into a Feishu whiteboard as **native, editable shapes and connectors**.

---

## How It Works

The diagram below was **generated by feishu-board-studio itself** — the model only wrote nodes and edges, with zero hand-tuned coordinates:

<div align="center">
  <img src="./docs/examples/how-it-works-en.png" alt="How feishu-board-studio works (self-generated diagram)" width="88%" />
  <br />
  <sub>Rendered with the Spine-Bus layout (zero spine deviation, symmetric bus bars, zero overlapping lines). Reproduce: <code>node scripts/build-diagram.mjs docs/examples/how-it-works-en.ir.json --out-dir ./out/how</code></sub>
</div>

Core pipeline: **IR validation & dimension budgeting → Multi-engine layout (TALA grid-pinned / free TALA / multi-strategy ELK / deterministic sequence) → 7-paradigm rendering → Four hard gates → Automatic retry → SVG / PNG / Native Feishu Whiteboard**.

---

## Seven Style Paradigms Gallery

Change a single field — `"style"` — at the top of the IR, and the same structure renders in a completely different visual language. The six general paradigms pass four-gate acceptance (the seventh, `paper`, is dedicated to academic figures below) and all pass four-gate acceptance across architecture, flowchart, and sequence diagrams. Full token tables and constraints: **[Style Paradigms Spec](./references/style-paradigms.md)** (Chinese).

<table>
  <tr>
    <th width="33%"><code>pure-arch</code><br/>Pure Architecture (Default)</th>
    <th width="33%"><code>editorial</code><br/>Editorial Magazine</th>
    <th width="33%"><code>claude</code><br/>Warm Cream Illustration</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/agent-arch.png" alt="pure-arch paradigm" /></td>
    <td><img src="./docs/examples/style-editorial.png" alt="editorial paradigm" /></td>
    <td><img src="./docs/examples/style-claude.png" alt="claude paradigm" /></td>
  </tr>
  <tr>
    <td>Pastel layer bands, numbered badge capsules, 4px accent bars, and zero fluff text.</td>
    <td>Inspired by the 85k-star diagram-design tokens: smoke paper, blue-slate hairlines, burnt-tangerine accent capped at ≤2 focal nodes.</td>
    <td>Anthropic blog-inspired warm cream canvas, 4 pastel semantic layers, and vertical cards with top-centered icons.</td>
  </tr>
  <tr>
    <th><code>blueprint</code><br/>Engineering Blueprint</th>
    <th><code>sketch</code><br/>Hand-drawn Pencil Sketch</th>
    <th><code>notion</code><br/>Notion Minimal Docs</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/style-blueprint.png" alt="blueprint paradigm" /></td>
    <td><img src="./docs/examples/style-sketch.png" alt="sketch paradigm" /></td>
    <td><img src="./docs/examples/style-notion.png" alt="notion paradigm" /></td>
  </tr>
  <tr>
    <td>Deep-sea blueprint canvas, cyan sharp-cornered cards, and corner bracket marks (pattern-free, board-safe).</td>
    <td>Deterministic dual-pass pencil wobble polylines: shapes wobble, text stays 100% crisp. No SVG filters.</td>
    <td>Pastel squircle icon holders, dashed boundary groups, and a single clean blue arrow color.</td>
  </tr>
</table>

<details>
<summary><strong>More samples in the default pure-arch paradigm (Flowchart / Sequence / Microservices)</strong></summary>
<br/>
<table>
  <tr>
    <th width="50%">Flowchart (Decision diamond &amp; feedback loop)</th>
    <th width="50%">Sequence diagram (Deterministic layout &amp; loop frame)</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/react-flow.png" alt="ReAct flowchart" /></td>
    <td><img src="./docs/examples/react-seq.png" alt="ReAct sequence" /></td>
  </tr>
  <tr>
    <td colspan="2"><img src="./docs/examples/micro-topology.png" alt="Microservice topology" width="72%" /></td>
  </tr>
</table>
</details>

---

---

## Strands Agents SDK Showcase (24 Diagrams)

A complete gallery built from the same **Strands Agents SDK architecture** across **14 layout paths × F2 screen/Feishu styles × F1 paper themes and fonts** — 24 diagrams, all passing the four hard gates with 0 errors / 0 warnings. Full selection guide, source IRs and reproduction commands: **[Strands Showcase](./docs/showcase/strands-agent/README.md)**.

![Strands Agents SDK 24 layout overview](./docs/showcase/strands-agent/overview-grid.png)

- **F2 screen / Feishu family (12)**: six `editorial` / `pure-arch` / `blueprint` / `notion` / `claude` / `sketch` layered variants, plus free topology, flowchart, sequence, `bipanel`, `teaser`, and `stacked`.
- **F1 paper family (12)**: `spine` × 3 (wine-red `ink-carmine`, tech-blue `mono-blue`, `grayscale`), `lanes-h` × 2 (`science`, `ink-carmine`), `serpentine`, `unet`, `dual-column`, `contrast`, `grid`, plus paper-styled layered and free-topology views.
- **How to choose**: pick F2 for Feishu/web/PPT screenshots (SVG/PNG/Feishu, optional drawio/vsdx/HTML) or F1 for papers (TikZ/LaTeX PDF/300DPI/PPTX/physical venue). Then choose the layout skeleton, the color theme (`ink-carmine` academic wine red, `mono-blue` tech blue, `neurips`, `grayscale`, `verdict`, ...), and the F1 font preset (`academic`, `times`, `campus`, `sans`, `lexend`, `roboto-serif`).
## Academic / Paper Figure Paradigm (`paper`, v2.6 Major Upgrade)

The `paper` paradigm implements the **two-tier evaluation and critic loop** of PaperBanana, the **corpus-measured layout rules** of FigGenie (3,528 AI venue Figure 1s), the **NeurIPS 2025 Diagram Style Guide**, and **TikZ** print constraints as deterministic code. Specification: **[Paper Figures Guide](./references/paper-figures.md)** (Chinese) and [`THIRD_PARTY_NOTICES.md`](./THIRD_PARTY_NOTICES.md).

### Six Top-Venue Archetypes (all auto-generated from IR, 4-gate 0/0 verified)

<table>
  <tr>
    <th width="50%">MLLM Anatomy (`state` palette, frozen snowflake, `×32` stack, LaTeX math)</th>
    <th width="50%">U-Net Encoder-Decoder (`layout: "unet"`, 2.5D tensors &amp; horizontal skip)</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-mllm.png" alt="MLLM anatomy paper figure" /></td>
    <td><img src="./docs/examples/paper-unet.png" alt="U-Net architecture paper figure" /></td>
  </tr>
  <tr>
    <th>Transformer Dual-Column (`layout: "dual-column"`, bottom-up + outer residual bypasses + K/V cross-attention)</th>
    <th>Paired Contrast Lanes (`layout: "contrast"`, column-aligned `(a)/(b)` + verdict marks)</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-transformer.png" alt="Transformer encoder-decoder paper figure" /></td>
    <td><img src="./docs/examples/paper-contrast.png" alt="Baseline vs Ours contrast figure" /></td>
  </tr>
  <tr>
    <th>Tensor Residual Flow (2.5D `tensor` slabs + `⊕`/`⊗` operators + top bypass lanes)</th>
    <th>Contribution Mosaic (`layout: "grid"`, equal-size tiled panels) — plus vertical roadmaps</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-resnet.png" alt="ResNet tensor residual figure" /></td>
    <td><img src="./docs/examples/paper-mosaic.png" alt="Contribution mosaic grid figure" /></td>
  </tr>
</table>

<details>
<summary><strong>Classic method banner &amp; research roadmap (click to expand)</strong></summary>
<br/>
<table>
  <tr>
    <th width="62%">Method Banner (`paper-model`, `neurips`)</th>
    <th width="38%">Roadmap (`paper-roadmap`, `grayscale`)</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-model.png" alt="Classic method banner" /></td>
    <td><img src="./docs/examples/paper-roadmap.png" alt="Research roadmap" /></td>
  </tr>
</table>
</details>

### What makes the paper pipeline different

- **Paper Critic two-tier ranking (inspired by PaperBananaBench):** Tier-1 readability/fidelity vetoes (zero overlaps, crossings below spaghetti threshold, plus all four hard gates at **strict 0 error / 0 warning**); Tier-2 **Conciseness (35) + Aesthetics (65)** scoring using **FigGenie** measured bands (node budgets per kind, bare-skeleton check, aspect & print-height sweet spots, alignment, legend/code-key completeness). The builder tries spacing candidates within your chosen skeleton, runs fast pre-checks, then runs full DOM gates on the top 3 and atomically publishes the highest-scoring passing figure. It writes **`paper-critique.json`** with concrete fix suggestions and an 8-point visual review checklist so your agent can run a real Critic-Refiner loop.
- **Faithfulness by contract:** `paper` never auto-adds undeclared inter-station edges (`allowAutoEdges: false`) and never silently deletes edges via transitive reduction (`allowTransitiveReduction: false`) — residuals and skips you draw stay in the paper figure.
- **True LaTeX math inside Feishu, with a tofu-glyph gate:** offline **MathJax** typesets `$...$` inline math and `math` fields as serif-italic vector outlines (we fixed two real Feishu SVG-import quirks: ignored `stroke-width="0"` filling `θ` counters, and fraction bars read as overlapping `<rect>`s). A new `unsupported-glyph` gate hard-blocks Unicode subscripts (`x₁`) and bare `⊗` that Feishu renders as `□` — write `"$x_1$"` instead.
- **Real LaTeX-compiled `figure.pdf` + `\input`-ready `figure.tex`:** when `pdflatex`/`xelatex` is installed (TinyTeX, TeX Live, MiKTeX), `figure.pdf` is compiled natively. Piecewise-monotone coordinate warping maps corridor whitespace to exact venue text width (NeurIPS/ICLR 396pt, CVPR 495pt, single-column 237pt, etc.) without bending crossings or orthogonality, font sizes stay **≥6pt** (default 7.5pt), and **TeX's own `\wd` width measurement drives up to 3 Newton refinement passes until every label fits its box (0 Overfull)**. Chinese figures automatically compile with `xelatex` + `xeCJK`.
- **Native editable `diagram.pptx` with hand-edit protection:** native PowerPoint shapes (rounded rect, ellipse, trapezoid, cube, native arrow connectors) and rich text with Cambria Math math runs. Existing `diagram.pptx` files are **never overwritten by default** (saved to `diagram.generated.pptx` instead; pass `--force-pptx` to overwrite).
- **Element-level evidence grounding (v2.7, Agent2Figure):** annotate each node and edge with `evidence:"explicit"|"derived"|"missing"` and `source:"§3.2 Eq.(4)"`. Under `evidencePolicy:"strict"`, any ungrounded element triggers a Tier-1 `evidence-missing` veto; `evidenceAudit` reports coverage and unique sources to prevent hallucinated modules or reversed data flow.
- **Multi-turn drift & forgetting guards (v2.7, PaperBanana-Interact / CRAFTER):** persist each revision request as typed assertions in `requirements.json` (`must-keep`, `must-remove`, `constraint`, `preserveBaseline`, `driftThreshold`). Lost baseline elements or a Critic score drop beyond threshold trigger **history-best rollback** (existing `diagram.svg` / `figure.pdf` stay untouched); passing turns write `revision-regression.json` and an append-only `edit_log.json`.
- **SciFig-Eval deterministic perceptual audit (v2.7):** `perceptualAudit` reports 0–10 diagnostics for canvas utilization, whitespace balance, ink economy, alignment, overlap freedom, and hue restraint. WCAG contrast is delegated to the rendered geometry gate — never fabricated from estimates.

One command for the full publication bundle:

```bash
node scripts/build-diagram.mjs evals/samples/paper-unet.ir.json --out-dir ./out/paper-unet --venue neurips --preview-png
# Switch target venue (e.g., NeurIPS -> CVPR double or single column) without rebuilding the whiteboard layout:
node scripts/export-publication.mjs ./out/paper-unet/layout.json --out-dir ./out/paper-cvpr --venue cvpr --column double
```

## Quick Start in One Minute

> Requires only **Node.js ≥ 20** (22+ recommended). **No Feishu account and no D2 installation needed for local rendering.** (Install [D2](https://github.com/d2lang/d2) v0.12+ optionally to unlock TALA; without it, the built-in ELK engine handles layout automatically.)

```bash
# 1. Clone and install declared dependencies (@icon-park/svg, elkjs, mathjax-full, pptxgenjs, playwright-core)
git clone https://github.com/harryopo/feishu-board-studio.git
cd feishu-board-studio
npm install

# One-command environment doctor check (deps, lark-cli, user auth, tools, nextActions)
node scripts/feishu-setup.mjs --doctor

# For writing to Feishu, install the official lark-cli prerequisite and authorize user identity:
node scripts/feishu-setup.mjs --install-lark-cli   # skips if already installed; see "Write to Feishu Whiteboard"

# 2. Render built-in samples (run line by line; works in Bash, Zsh, and PowerShell)
node scripts/build-diagram.mjs evals/samples/agent-arch.ir.json --out-dir ./out/arch
node scripts/build-diagram.mjs evals/samples/style-editorial.ir.json --out-dir ./out/editorial
node scripts/build-diagram.mjs evals/samples/react-flow.ir.json --out-dir ./out/flow
node scripts/build-diagram.mjs evals/samples/react-seq.ir.json --out-dir ./out/seq
node scripts/build-diagram.mjs evals/samples/paper-unet.ir.json --out-dir ./out/paper-unet --venue neurips
```

Each output folder contains:
- `diagram.png` — High-resolution preview ready for docs and slides
- `diagram.svg` — Whiteboard-compatible vector source
- `qa-report.json` — Gate results and retry history (`ok: true` means all hard gates passed)
- `layout.json` — Computed geometry and engine metrics
- **Extra for `style: "paper"`:** `figure.tex` (`\input`-ready TikZ), `figure.pdf` (LaTeX-compiled exact-venue vector PDF when TeX is installed), `diagram.pptx` (editable native PowerPoint, hand-edit safe), and `paper-critique.json` (Critic score and suggestions)

---

## Author Your Own Diagram

Create `my.ir.json` (written by you or your agent — **zero coordinates required**):

```json
{
  "style": "editorial",
  "kind": "architecture",
  "title": "Order Platform Architecture",
  "subtitle": "Client access → Order services → Persistence & caching",
  "containers": [
    { "id": "web", "label": "ACCESS · Clients" },
    { "id": "core", "label": "CORE · Services" },
    { "id": "data", "label": "DATA · Storage" }
  ],
  "nodes": [
    { "id": "app", "label": "Web Client", "note": "Checkout entry point", "icon": "computer", "container": "web" },
    { "id": "api", "label": "Order API", "note": "Create and query orders", "icon": "api", "container": "web" },
    { "id": "svc", "label": "Order Service", "note": "Order state machine", "icon": "document", "container": "core", "focus": true },
    { "id": "pay", "label": "Payment Service", "note": "Payment provider adapter", "icon": "box", "container": "core" },
    { "id": "db", "label": "MySQL Cluster", "note": "Durable order storage", "icon": "disk", "container": "data" },
    { "id": "cache", "label": "Redis Cache", "note": "Hot order lookups", "icon": "lightning", "container": "data" }
  ],
  "edges": [
    { "from": "app", "to": "api", "style": "link" },
    { "from": "api", "to": "svc" },
    { "from": "svc", "to": "pay" },
    { "from": "svc", "to": "db" },
    { "from": "svc", "to": "cache" }
  ]
}
```

Run it:

```bash
node scripts/build-diagram.mjs my.ir.json --out-dir ./out/my
```

Switch paradigms by changing `"style"` to `"pure-arch"`, `"claude"`, `"blueprint"`, `"sketch"`, or `"notion"`. Full schema: **[IR Schema](./references/ir-schema.md)** (Chinese).

---

## Write to Feishu Whiteboard

The prerequisite connector for cloud whiteboards is Feishu's official [`lark-cli`](./references/env-and-auth.md) (`@larksuite/cli`), and all board operations must use the **`user` identity** (`bot` cannot write to personal whiteboards):

```bash
# 1. Doctor check and install lark-cli (skips if already installed)
node scripts/feishu-setup.mjs --doctor
node scripts/feishu-setup.mjs --install-lark-cli

# 2. Two-step OAuth device flow (never block the chat waiting for polling):
# Step 1: generate verificationUrl + QR code PNG (valid for ~10 minutes)
node scripts/feishu-setup.mjs --login
#    -> open the verificationUrl or scan lark-login-qr.png with Feishu and confirm authorization
# Step 2: after confirming authorization, complete the exchange and verify userReady=true
node scripts/feishu-setup.mjs --complete-login

# 3. Compile native nodes and publish (without --yes: local compile + dry-run only, zero cloud writes)
# Option A: create a brand-new Feishu doc with an embedded whiteboard (--yes creates and writes)
node scripts/feishu-publish.mjs --publish ./out/my/layout.json --out-dir ./out/my \
  --create-doc-title "Order Platform Architecture" --typography-preset classic
node scripts/feishu-publish.mjs --publish ./out/my/layout.json --out-dir ./out/my \
  --create-doc-title "Order Platform Architecture" --typography-preset classic --yes --preview

# Option B: write into an existing whiteboard (connectors follow dragged cards)
node scripts/feishu-publish.mjs --publish ./out/my/layout.json --out-dir ./out/my \
  --whiteboard-token wbcnXXX --overwrite --yes --preview
```

- Shapes, labels, and card-to-card connectors are **native whiteboard objects** (`composite_shape` / `text_shape` / `connector`) you can edit in place; icons and LaTeX math / special operators (`⊗`) are rendered as exact vector `svg` nodes.
- Publish `ok` is bound to `readbackVerify` checks (and `--preview` export when requested), with results saved to `feishu-readback.json`.
- Full setup, scopes, and overwrite safety: **[Write & Verify Guide](./references/write-and-verify.md)** and **[Env & Auth](./references/env-and-auth.md)**.
- **Zero secrets in this repo.** All credentials live in your own local `lark-cli` profile.

---

## Quality Gates & Tests (Red-Green Verified)

We combine the upstream best practice of **making aesthetics a CI hard-fail** with Feishu's official validation pipeline into four gates:

| Gate | What it checks | On failure |
|---|---|---|
| 1. Geometry & pixel occlusion | Overlaps, connector crossings, self-node piercing, diagonal segments, missing arrowheads, 100% icon coverage, zone-border straddling, orphaned labels; Chromium `getBBox()` + `elementsFromPoint` occlusion; WCAG contrast contract | Automatic retry |
| 2. Static semantic validation | `validate-diagram.mjs` text ownership, overflow formulas, forbidden SVG features | Automatic retry |
| 3. Official board compatibility | `whiteboard-cli --check` (`textOverflow` / `nodeOverlap` / `textOcclusion` all 0) | Automatic retry |
| 4. Render & visual check | Export `diagram.png`; in Agent mode the model must visually inspect it | Edit IR & rebuild |

```bash
npm run test:all      # Run all eight test suites
npm test              # Gate red-green suite: 4 E2E green cases + 7 mutation red cases
npm run test:styles   # Style suite: cross-kind + paper regression + focus budget (13/13, 0 error / 0 warning)
npm run test:paper    # Paper suite: 6 archetypes, real LaTeX 0-overflow check, Critic monotonicity, PPTX safety, venue re-export
npm run test:v27      # v2.7 suite: strict evidence red/green, forgetting/drift rollback, perceptual monotonicity
npm run test:feishu-native # v2.9 suite: native nodes, turning_points, vector math/icons, binding, readback & CLI safety
npm run test:portability # Portability: no hardcoded paths, deps declared, retry flags, %dp0% and workbuddy-free sandbox
npm run test:fast     # Fast mode (skips network-dependent whiteboard-cli)
```

See **[Quality Gates Spec](./references/quality-gates.md)** for details.

---

## Install as an Agent Skill

This repository follows the standard Agent Skills layout (root `SKILL.md`) and works in **WorkBuddy, Claude Code, Codex**, and other compatible Agent runtimes:

```bash
git clone https://github.com/harryopo/feishu-board-studio.git ~/.agents/skills/feishu-board-studio
cd ~/.agents/skills/feishu-board-studio && npm install
node scripts/feishu-setup.mjs --doctor
```

If `--doctor` reports `larkCli.installed: false` or `feishuAuth.userReady: false` and you want to publish to Feishu, run `node scripts/feishu-setup.mjs --install-lark-cli` and follow the two-step `--login` / `--complete-login` device flow. Agents following `SKILL.md` run this prerequisite onboarding automatically in Phase 0.

Ask your agent: *"Draw a microservices architecture diagram to my Feishu board"*, *"Make a hand-drawn sketch flowchart"*, or *"Keep the structure and switch to the editorial style"*.

---

## Documentation Index

| Document | Description |
|---|---|
| [SKILL.md](./SKILL.md) | Agent seven-phase workflow and routing rules |
| [Paper Figures Guide](./references/paper-figures.md) | **Start here for academic figures:** 8 archetypes, venue pt widths, math whitelist, 5 layout templates, Critic & LaTeX/PPTX guide (Chinese) |
| [Style Paradigms](./references/style-paradigms.md) | All 7 paradigm specs, minimal IR, and extension SOP (Chinese) |
| [Third-Party Notices](./THIRD_PARTY_NOTICES.md) | FigGenie (MIT) & PaperVizAgent (Apache-2.0) rule attributions |
| [IR Schema](./references/ir-schema.md) | Nodes, containers, edges, and loop-frame schema (Chinese) |
| [Quality Gates](./references/quality-gates.md) | Gate rules and engineering lessons (Chinese) |
| [Env & Auth](./references/env-and-auth.md) | `lark-cli` setup and device-flow authentication |
| [Write & Verify](./references/write-and-verify.md) | Writing to Feishu docs/boards and idempotency |
| [CHANGELOG](./CHANGELOG.md) | Release history |

<details>
<summary><strong>CLI flags &amp; repository structure (click to expand)</strong></summary>

### `build-diagram.mjs` flags

```text
node scripts/build-diagram.mjs <ir.json>
  [--out-dir <dir>]                 Output directory (default ./diagram-output)
  [--engine auto|tala-grid|tala|elk] Force a layout engine (retries respect your explicit choice)
  [--max-attempts <n>]              Max retry attempts (default 4)
  [--strict]                        Treat warnings as failures
  [--skip-whiteboard-cli]           Skip official board check (offline preview)
  [--venue neurips|iclr|cvpr|icml|acl|aaai]  paper target venue width for PDF/TikZ export
  [--column double|single]           paper double/full or single column (default double)
  [--no-latex-pdf] / [--no-pptx]      skip LaTeX PDF compilation or PPTX export
  [--force-pptx]                     allow overwriting existing diagram.pptx
  [--preview-png]                    also render PNG preview of the LaTeX-compiled PDF
```

### Repository layout

```text
feishu-board-studio/
├── SKILL.md                  # Agent Skill entry point
├── README.md / README.en.md  # Chinese & English documentation
├── scripts/
│   ├── build-diagram.mjs     # One-command build + retry pipeline
│   ├── layout-diagram.mjs    # Engine dispatcher (TALA grid / free TALA / ELK / sequence)
│   ├── render-ir.mjs         # pure-arch renderer and theme dispatcher
│   ├── verify-geometry.mjs   # Static geometry + Chromium pixel occlusion + WCAG gate
│   ├── validate-diagram.mjs  # Static semantic validator
│   ├── export-tikz.mjs       # TikZ export + LaTeX compile + TeX width feedback
│   ├── export-pptx.mjs       # Native editable PowerPoint export
│   ├── export-publication.mjs# Standalone venue re-export from layout.json
│   └── lib/                  # IR normalization, icons, MathJax engine, Paper Critic & renderers
├── references/               # Paradigm, IR, gate, style, and Feishu API specs
├── assets/                   # 35 hand-drawn fallback icons and poster/business templates
├── evals/samples/            # Verified reproducible IR samples (general + styles + 8 paper IRs)
├── docs/examples/            # Self-generated sample images
└── tests/                    # Red-green gate tests and style suite
```
</details>

---

## Credits & License

- Licensed under **[MIT](./LICENSE)**.
- **Design credits:** The `editorial` paradigm's semantic color tokens and single-accent restraint draw inspiration from Cathryn Lavery's [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design) (MIT), alongside design cues from Anthropic's technical illustrations and Notion's visual language.
- **Academic methodology credits:** `paper` figure kinds, venue widths, palette bands, and lint thresholds are adapted from [FigGenie-paper-diagram-skill](https://github.com/Sleepy-Avacado/FigGenie-paper-diagram-skill) (MIT). Two-tier evaluation, the Critic-Refiner workflow concept, and NeurIPS style guidance draw from [PaperVizAgent / PaperBanana](https://github.com/google-research/papervizagent) (Apache-2.0, arXiv:2601.23265). Full notices: [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md).
- **Built with:** [D2 / TALA](https://github.com/d2lang/d2) (MPL-2.0, optional CLI), [elkjs](https://github.com/kieler/elkjs) (EPL-2.0), [MathJax](https://www.mathjax.org/) (Apache-2.0), [PptxGenJS](https://gitbrent.github.io/PptxGenJS/) (MIT), [IconPark](https://iconpark.oceanengine.com/) (Apache-2.0), and Feishu's `@larksuite/whiteboard-cli`.
