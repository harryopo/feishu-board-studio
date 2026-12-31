# Changelog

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
