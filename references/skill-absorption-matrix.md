# 外部绘图 Skill 吸纳矩阵（v2.15.0，2027-01-01 调研轮）

> 来源：本机项目文档《学术论文绘图skill横评-2027-01-01.md》《绘图skill试跑-第二轮-2027-01-01.md》《调研报告-Visio开源方案-2026年末复盘-2026-12-31.md》（保留在开发工作区，不随 skill 发布）。
> 原则：只吸纳**可测、可复现、不引入不可用依赖**的能力；每项落地都带自动化测试；做不到的如实写「未吸纳 + 原因」，不写成已完成。
> 本表随版本更新；行末「测试」列均为 `node tests/<file>.mjs` 可独立运行、exit 0 且打印 `ALL PASS` 的脚本。

## 总览

| # | 外部 skill（星数） | 能力定位 | 状态 | 本 skill 落地物 | 测试 |
|---|---|---|---|---|---|
| 1 | archify（tt-a1i，116,204 星） | JSON IR → 交互式自包含 HTML | **已吸纳** | `scripts/export-html.mjs`（`--html`） | `tests/test-v215-html-export.mjs` |
| 2 | diagram-design（cathrynlavery，84,963 星） | editorial 设计系统（纸白/墨黑/陶土橙 + self_check） | **已有 + 本轮对齐** | `editorial` 风格（v2.9 起）+ HTML light 主题直接采用其 token | `tests/test-styles.mjs`、`tests/test-v215-html-export.mjs` |
| 3 | svg-diagram（bybit-exchange，713 星） | 手写 SVG house style + svg-lint | **能力已被覆盖** | `validate-diagram.mjs` + `verify-geometry.mjs`（四重门禁里的静态语义与几何门禁） | `tests/test-quality-gates.mjs` |
| 4 | schematic-figure（lgwrightlab，262 星） | Nature 风科研示意图（细描边、淡彩分区带、7pt、mm 版心） | **已吸纳** | `paperTheme:"nature-schematic"` + `venue: nature-single/nature-136/nature-double` + `academicPreset:"nature-schematic"` | `tests/test-v215-nature-preset.mjs` |
| 5 | codex-visio-paper-figure-skill（pengjunchi0，1,478 星） | Visio COM → 原生可编辑 `.vsdx` | **已吸纳** | `scripts/export-vsdx.mjs` + `export-vsdx.ps1`（`--vsdx` / `--editable`） | `tests/test-v215-vsdx.mjs` |
| 6 | thesis-figure-skill（0xE1337，173 星） | LaTeX/TikZ 学术矢量图 + 几何门禁 | **能力已被覆盖**（其 pymupdf 门禁本环境装不上） | `export-tikz.mjs`（xelatex 真编译、`\wd` 实测宽度、overfull / fit 检查）+ `figure.tex` 可 `\input{}` | `tests/test-paper.mjs` |
| 7 | drawio-skill（Agents365-ai，11,553 星） | IR → 可编辑 `.drawio` | **已吸纳** | `scripts/export-drawio.mjs`（`--drawio` / `--editable`） | `tests/test-v215-drawio.mjs` |
| 8 | Cocoon architecture-diagram-generator（7,812 星） | 暗色主题 HTML + 导出工具栏 | **部分吸纳** | `export-html.mjs --theme dark`（slate-950 外壳、等宽字体栈、导出 SVG/PNG、打印隐藏控制条） | `tests/test-v215-html-export.mjs`（dark 分支） |
| 9 | Archscribe（lazypay，406 星） | 手绘暗色动效（Excalidraw 源 + 动画 GIF/MP4） | **未吸纳（依赖不可用）** | — | — |
| 10 | live-panel-skill（901 星）/ lanshu-animated（1,090 星） | JSON → 动态架构图视频/网页 | **未吸纳（方向不同）** | — | — |
| 11 | paper-framework-figure-studio-pro（2,442 星） | ChatGPT 网页端 image-gen 工作流 | **不适用（非本地产线）** | — | — |
| 12 | scipilot-figure-skill（3,268 星） | 科研数据可视化顾问（matplotlib 等） | **不适用（数据图非架构图）** | — | — |

## 逐项说明

### 1. archify（116,204 星）→ `scripts/export-html.mjs`（已吸纳）
- **落地**：单文件自包含 HTML（零外链 CDN / 零外链字体，仅 SVG xmlns 外链）；内联 `diagram.svg`（缺 `width/height` 时按 `viewBox` 注入固有尺寸，修掉「绝对定位下盒尺寸塌成 0」的坑）；滚轮以光标为中心缩放（0.1–8x）、pointer 拖拽平移、双击/按钮复位；导出 SVG（Blob 下载）、导出 2x PNG（canvas 按主题填底色）、打印隐藏控制条；纯函数 `buildHtml(layout, svgText, opts)` 可单测。
- **CLI**：`node scripts/export-html.mjs <layout.json> --out <diagram.html> [--svg <diagram.svg>] [--theme light|dark] [--title "..."]`；build 侧 `--html [--html-theme light|dark]` 一次产出 `diagram.html`。
- **实测**：lanes-h 终版 HTML 19,695 字节，6 项控件齐全，forbiddenHits=0；Chromium 1280×900@2x 截图无横向溢出（svgClient 1144×692）。
- **未吸纳**：Archify 式多页导航 / 节点跳转 / URL hash 状态同步（超出最小完整范围）。

### 2. diagram-design（84,963 星）→ 已有 `editorial` 风格（本轮对齐）
- `editorial` 范式自 v2.9 起已在 `render-themed.mjs` 中实现（雾白纸 `#F5F5F5`、墨 `#2D3142`、蓝石灰细线、焦橘 `#BF4520` 全图 ≤2 焦点、文字主导卡 + 右上角单色图标、`edge.style:"link"`），Focus Budget 由程序强制；其 self_check 对应的几何/对比度/溢出检查由本 skill 四重门禁承担（更严）。
- 本轮把同一套 token（纸白/墨黑/陶土橙）落进 `export-html.mjs --theme light` 的页面外壳，视觉与 editorial 图一致。
- **未吸纳**：其 54 种图型清单（本 skill 用 IR + 7 风格 + 论文图元替代，不逐图型枚举）。

### 3. svg-diagram（713 星）→ 已被 `validate-diagram` / `verify-geometry` 覆盖
- 它的 `svg-lint` 只做静态 SVG 规范检查；本 skill 的静态语义校验（`validate-diagram.mjs`）+ 几何与像素遮挡门禁（`verify-geometry.mjs`，含 DOM `getBBox()`/`elementsFromPoint` 与布局秩序门禁）+ 官方 whiteboard-cli 兼容检查 + 渲染 PNG 目检构成的四重门禁范围更大。
- 未新增代码；矩阵留痕。

### 4. schematic-figure（262 星）→ Nature 预设（已吸纳）
- **版心**：`nature-single` 89mm = 252.3pt、`nature-136` 136mm = 385.5pt、`nature-double` 183mm = 518.7pt（`paper-critic.mjs` 的 `mmToPt` + `VENUE_WIDTHS`；`MIN_LABEL_PT` 对 nature-* 用 7.0pt 达标线，其余版心仍 8.2pt）。
- **主题**：`paperTheme:"nature-schematic"`（中文别名「自然示意风」，`render-paper.mjs` 注册，`ir.mjs` 的 `VALID_PAPER_THEMES`/`PAPER_THEME_ALIASES` 同步）——细描边（thinStroke 0.9 / edgeWidth 1.0 / zoneStroke 0.9）、低饱和淡彩分区带 tints、无阴影无渐变、陶土红焦点；`academicPreset:"nature-schematic"`（配 `fontFamily:"sans"`）。
- **实测**（`ir-H-lanes-equal`，`--venue nature-136`，xelatex 真编译）：tex/PDF 385.5pt = 136.0mm、高 214.37pt、单页、overfull 0、19 项 fit 检查 0 违规、labelPt 7.5 / min 6.5、Critic 96.8、8/8 边忠实。既有 9 个 venue 宽度键未变。
- **未吸纳/待做**：`nature-single` 89mm 装 8 节点会溢出（实测排成 260.04pt、6pt 字，超 7.7pt）——窄版心只适合 ≤5 节点短链或改用 `nature-136`；`paper-builder` 已把 `nature*` venue 纳入真实导出字号估算（本轮接线）。

### 5. codex-visio-paper-figure-skill（1,478 星）→ `.vsdx` 原生可编辑（已吸纳）
- **落地**：`scripts/export-vsdx.ps1`（PowerShell + Visio COM 16.0：`DrawRectangle`/`DrawPolyline` 原生 Shape、虚线容器、圆角卡片、独立文本与角标、箭头、按 layout 折点走线、页面尺寸 = 出版 widthPt）+ `scripts/export-vsdx.mjs`（Node 壳：临时 UTF-8 JSON 传参避开中文命令行编码、透传 JSON 摘要）。
- **CLI**：`node scripts/export-vsdx.mjs <layout.json> --out <diagram.vsdx> [--png <preview.png>] [--width-pt 415] [--force]`；build 侧 `--vsdx` / `--editable` 自动产出 `diagram.vsdx` + `vsdx-preview.png`。
- **实测**：lanes-h 终版 vsdx 20,086 字节、zip 12 条目、`visio/pages/page1.xml` 原生 `<Shape>` 28 个、`visio/media/` 位图 0 个，文本含 ECC SECDED / 故障风险评分 / Kernel Panic / 低危 / 中危 / 高危 / 校验 / 事件 / 巡检反馈；`vsdx-preview.png` 57,893 字节（Visio `Page.Export` 默认约 96dpi，预览清晰度低于 figure-300dpi 属 Visio 行为）。
- **已知瑕疵**：卡内 label+小注两行略挤；中危/高危角标贴卡片右边界；连线是 1D polyline 贴合几何而非 Visio 原生连接点 glue；页面高按画布比例（415×266pt）比 PDF 画框（415×231pt）略高。

### 6. thesis-figure-skill（173 星）→ 已被 TikZ/LaTeX 产线覆盖
- 它的 pymupdf 几何门禁在本机装不上（pip 无包）；本 skill 的 `export-tikz.mjs` 用 xelatex 真编译 + TeX `\wd` 实测宽度 + overfull / fit 检查 + Critic，等价甚至更严；`figure.tex` 可直接 `\input{}` 进论文。未新增代码。

### 7. drawio-skill（11,553 星）→ `.drawio` 可编辑（已吸纳）
- **落地**：`scripts/export-drawio.mjs`（原生 mxfile XML：容器 `container=1` 圆角虚线框、卡片等大圆角矩形、独立小注/角标 cell、边 `edge=1` + `source`/`target` 绑定 + `<Array as="points">` 折点 + `edgeStyle=orthogonalEdgeStyle` + `endArrow=blockThin`，aux/grad 虚线，母线独立 edge；导出 `buildDrawioModel` 与纯 JS 自检 `validateDrawioXml`）。
- **CLI**：`node scripts/export-drawio.mjs <layout.json> --out <diagram.drawio> [--no-containers] [--pretty]`；build 侧 `--drawio` / `--editable` 自动产出 `diagram.drawio`。
- **实测**：lanes-h 终版 12,886 字节；顶点 cell 30（8 卡 + 3 容器 + 标题 + 7 小注 + 3 角标 + 4 图例色块 + 4 图例文字）、edge cell 10（8 业务边 + 2 母线）、boundEdges 8、danglingSources 0、waypoint 25 与 layout 一致、三容器 276×428 等大。
- **未吸纳**：无本地 draw.io viewer，未出 `drawio-preview.png` 截图（结构自检兜底，不硬凑）。

### 8. Cocoon（7,812 星）→ 暗色 HTML（部分吸纳）
- **落地**：`export-html.mjs --theme dark`：页面外壳 slate-950 `#0B1220`、浅字 `#E2E8F0`、强调 `#22D3EE`、等宽字体栈（JetBrains Mono / ui-monospace，不引外部 URL）、同款导出工具栏与打印隐藏。
- **未吸纳**：内联 SVG 本身不做全图暗色反相/语义重映射（图保留自身纸张底色与配色）——需要在渲染层出 dark 版 SVG，列入下一迭代。

### 9–12. 未吸纳项与原因
- **Archscribe（406 星）**：依赖 Pillow / svg.path / playwright，本机 pip 不可达，且属手绘动效（GIF/MP4）方向，与「出版级静态图 + 可编辑源文件」定位不同。
- **live-panel-skill（901 星）/ lanshu-animated（1,090 星）**：JSON → 动态架构图视频/网页，属动效方向；本 skill 以静态出版与原生可编辑为主，不引入视频编码链。
- **paper-framework-figure-studio-pro（2,442 星）**：只面向 ChatGPT 网页端 image-gen 工作流，产物是候选参考图，本环境不具备运行条件。
- **scipilot-figure-skill（3,268 星）**：科研数据可视化顾问（matplotlib/seaborn/plotly 数据图），非架构/示意图类。
- **本轮未做的轻量加分项**：HTML 里的 hover 高亮 / 虚线流动动画（用户未要求，未做）。

## 可编辑交付契约（v2.15 起）

用户说「要可编辑 / 要改 / 能编辑」时，一次交付四件可编辑产物（`--editable` 一条命令全出，任一项失败不影响已通过门禁的出版产物，失败原因写进 `qa-report.json` 的 `editableExports`）：

| 产物 | 编辑端 | 生成方式 |
|---|---|---|
| `diagram.pptx` | PowerPoint / WPS（原生形状 + Cambria Math 公式） | paper 产线默认（`--force-pptx` 覆盖已有手改件） |
| `diagram.openapi.json` | 飞书画板（原生可编辑节点，含 badge / captions / turning_points） | 默认产出（`--no-openapi` 关闭） |
| `diagram.drawio` | draw.io / diagrams.net | `--drawio` 或 `--editable` |
| `diagram.vsdx` | Microsoft Visio（COM，原生 Shape） | `--vsdx` 或 `--editable`（需本机 Visio + PowerShell） |

另：`--html [--html-theme light|dark]` 产出单文件交互 HTML（浏览器直接演示、可再导出 SVG/PNG）。
