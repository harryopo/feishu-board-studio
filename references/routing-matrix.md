# 路由与风格层级清单（feishu-board-studio v2.15.5）

这份清单规定 **先确认什么、再选什么、选了什么就一定能导出什么**。目标：杜绝“开盲盒抽卡”——不允许在没确认架构划分与风格族的情况下直接出图，也不允许承诺该风格族根本不存在的交付物。

## 0. 三步决策顺序（必须按顺序来）

1. **Step 1 · 架构划分形式与结构大纲**（与视觉无关，先定骨架）
2. **Step 2 · 风格族**（决定视觉语言，同时决定“哪些交付物存在”）
3. **Step 3 · 导出端**（只能从该风格族允许的清单里选，不选全家桶）

> 投放场景（论文/PPT/飞书/博客）与风格族强相关：**“论文 / 技术报告插图”只走论文族 F1**；想要论文交付物时不允许选 F2 风格（除非用户明确接受只有 PNG/SVG/飞书，没有 PDF/TikZ/PPTX）。

---

## 1. Step 1 · 架构划分形式（必问，先于风格）

| 划分方式 | 回答的核心问题 | IR 落地方式 | 适合 |
|---|---|---|---|
| 分层架构 | 系统分几层？（表现 / 业务 / 数据；或前端 / 后端 / 数据） | `containers` = 层，`nodes` 归层，主链自上而下 | 产品/平台总体架构、技术报告 |
| 前后端架构 | 谁消费、谁提供、数据放哪？ | `containers` = 前端 / 后端 / 数据（可选第三方） | Web/服务类产品 |
| Agent 核心架构 | Agent 主循环是什么？外围能力有哪些？ | 中心节点=主循环，外圈=工具/记忆/模型/安全 | LLM/Agent 产品（如 TDSF） |
| 进程 / 部署架构 | 有哪些进程、主机、信任边界？ | `containers` = 进程/机器，边表达 IPC/网络调用 | 桌面端 + Sidecar + 远端（如 TDSF 的本地优先与安全边界） |
| 数据流 / 管线 | 数据从输入到输出经过哪些阶段？ | `containers` = 阶段，边=数据产物（带 label） | 数据管线、模型流水线 |
| 自定义 | 用户自己定义层带 | 用户给出容器+成员 | 其他 |

**结构大纲确认单（先给用户文字版，确认后才写 IR）**

```
1) 架构划分方式：<分层 / 前后端 / Agent 核心 / 进程部署 / 数据流 / 自定义>
2) 层 / 站（容器）：
   c1 <层名>
     - <节点 id>：<label>（<note≤14字>）
     - ...
   c2 <层名> ...
3) 主链与反馈边（建议 ≤12 条）：
   A → B → C；C ⇢ A（反馈，aux）；...
4) 视觉焦点：<唯一核心模块>
5) 每层容器成员数：<如 4/3/3>，是否要求容器等大？
```

**规则**：层内节点建议 2~4 个、全图 8~12 个；跨层反馈边尽量 ≤2 条；层内优先用有向边定顺序；不允许“没问怎么分层就直接套模板”。用户说“按你推荐”时给出推荐划分 + 理由后直接确认。

---

## 2. Step 2 · 风格族（视觉语言 + 能力边界）

### F1 · 论文 / 出版族 —— `style: "paper"`

- **可用 `paperTheme`（19 种 + 任意主色）**
  - 学术浅色：`neurips`、`office`、`state`、`verdict`、`grayscale`、`nature`、`science`、`jama`、`okabe-ito`
  - 单色明度梯度：`mono-blue`、`mono-teal`、`mono-violet`；或 `themeColor: "#RRGGBB"` 自定义单色梯度
  - 语义双色（去 AI 味）：`ink-carmine`（墨黑胭脂）、`midnight-copper`（午夜蓝铜）、`forest-ochre`、`slate-ultramarine`、`earth-wine`、`charcoal-vermilion`
  - Nature 示意：`nature-schematic`（细描边 + 低饱和淡彩带）
- **学术版式套餐 `academicPreset`**：`neurips-sans`、`academic-serif`、`campus-tnr-hei`、`classic-times`、`nature-schematic`
- **字体 `fontFamily`**：`academic`（XITS + 宋体）、`times`、`campus`、`sans`，或 `{ latin, cjk, math }` 自定义
- **版心 `venue`（物理尺寸控制只属于 F1）**：`neurips`、`iclr`、`icml`、`cvpr`、`acl`、`aaai`、`word-a4`(415pt/14.64cm)、`word-a4-25`(454pt)、`word-a4-narrow`(523pt)、`nature-single`(89mm)、`nature-double`(183mm)、`nature-136`(136mm)
- **特色能力**：Paper Critic 多候选择优、`paper-critique.json`、自动语义图例、MathJax/TikZ 公式、badge / verdict / state 角标、tensor / tokens / trapezoid / op 学术图元、`illustration-suggestions.md` 自动生图顾问、真实 `figure.pdf` 与 300DPI。
- **注意**：`paper` 默认不画图标（保持学术克制）；要 IconPark 必须在节点显式写 `icon`，`paper` 建议 ≤2 个。

### F2 · 屏幕 / 飞书族 —— 非 paper 的 6 种 `style`

| style | 视觉基因 | 图标位 | glyph 小图 | 备注 |
|---|---|---|---|---|
| `pure-arch`（默认） | 白底 + 淡彩分区 + 数字徽章胶囊 + 左色条图标卡 | 左 36px | 不支持 | 纯架构文档/评审；`palette`: `tech-blue`/`warm-amber`/`graphite` |
| `editorial` | 纸白 `#F5F5F5` + 墨 `#2D3142` + 陶土橙 `#BF4520` 焦橘（≤2 焦点）；文字主导卡 | 右上角 24px | **支持（v2.15.4）** | 杂志编辑风；固定 token、无字体自定义 |
| `claude` | 暖纸 `#F8F6F3` + 4 色 pastel；图标居上、文字居中 | 顶部居中 32px | 不支持 | 讲解/亲和型方案 |
| `blueprint` | 深蓝图纸底 + 青蓝细线方角卡 + 四角工程括号 + 琥珀焦点 | 左 | 不支持 | 云原生/基础设施/终端工具感 |
| `sketch` | 暖纸 + 程序化双道手绘抖线 + 陶土焦点 | 左 | 不支持 | 讨论稿/头脑风暴 |
| `notion` | 纯白/浅灰卡 + 虚线分组 + 左侧 pastel 圆角底托图标 + 细蓝箭头 | 左底托 | 不支持 | 文档/Wiki 嵌入 |

**F2 的共同边界**：无 Paper Critic、无 `figure.tex/pdf/300dpi`、无 `diagram.pptx`、无学术图例、不解析 `$...$` 数学公式、`venue` 物理版心不生效、不自动产出 `illustration-suggestions.md`；字体固定无衬线/风格 token。**`lanes-h` 布局只在 F1 验收；F2 请用 `engine:auto`（TALA grid / ELK）等稳定路径。**

---

## 3. Step 3 · 导出端能力矩阵（选择 → 产物）

图例：✓ = 支持；✗ = 不支持（不要承诺）；— = 仅特定条件。

| 交付物 / 能力 | 生成文件 | F1 论文族 (`style:paper`) | F2 屏幕/飞书族（6 styles） | 开启方式 / 备注 |
|---|---|---|---|---|
| 预览 SVG | `diagram.svg` | ✓ | ✓ | 默认 |
| 预览 PNG | `diagram.png` | ✓ | ✓ | 默认；F2 报告用高清位图就是它（大小由画布决定） |
| 飞书原生可编辑画板 | 文档链接 + `diagram.openapi.json` + `feishu-readback.json` + `feishu-board-final.jpg` | ✓ | ✓ | `build` 默认出 openapi（`--no-openapi` 关闭）→ `feishu-publish --publish layout.json --out-dir out --create-doc-title ... --yes --preview`；**必须真写 + 读回 + 给链接**；飞书字体固定 Noto Sans SC |
| LaTeX TikZ 片段 | `figure.tex` | ✓ | ✗ | F1 默认 |
| 矢量 PDF | `figure.pdf`（xelatex/pdflatex 真编译，超框实测） | ✓ | ✗ | F1 默认（无 LaTeX 时只出 tex/PNG） |
| 300 DPI 出版位图 | `figure-300dpi.png` | ✓ | ✗ | F1 默认 |
| LaTeX 预览图 | `figure-preview.png` | ✓ | ✗ | F1；`--preview-png` |
| 可编辑 PPTX | `diagram.pptx`（原生形状 + Cambria Math） | ✓ | ✗ | F1 默认（`--no-pptx` 关闭，`--force-pptx` 覆盖手改保护） |
| draw.io 可编辑 | `diagram.drawio` | ✓ | ✓* | `--drawio` 或 `--editable`（通用 layout 导出器） |
| Visio 可编辑 | `diagram.vsdx` + `vsdx-preview.png` | ✓ | ✓* | `--vsdx` 或 `--editable`（需本机 Visio + PowerShell；96dpi 预览） |
| 自包含交互 HTML | `diagram.html` | ✓ | ✓* | `--html`（或 `--html --html-theme dark`）；light/dark 仅外壳主题 |
| Paper Critic + 多候选 | `paper-critique.json` | ✓ | ✗ | F1 自动 |
| 生图建议 | `illustration-suggestions.md` | ✓ | ✗ 自动（可手工调用，需按风格校色） | F1 自动；F2 不是标准产物 |
| 版心（venue/pt/Word 14.64cm） | — | ✓ | ✗ | 仅 F1 消费 `venue` |
| IconPark 图标 | — | ✓（需显式 `icon`） | ✓（各风格专属图标位） | IR `icon`；paper 默认无图标 |
| 本地 glyph 小图 | — | ✓ | 仅 `editorial` ✓（其余 5 个 ✗） | IR `glyph`；其余 F2 风格请改用 `icon` |
| 公式 `$...$` / `math` | — | ✓ | ✗ | F2 当普通文字显示，请写可读纯文本 |
| 审计/门禁 | `qa-report.json`、`validation.json` | ✓ | ✓ | 四重门禁两类产线都跑 |

`✓*` = 走通用 layout 导出脚本（`emitEditableExports` 对两类产线一致调用）；v2.15 的完整自动化验收以 F1 为主，F2 导出后仍须过门禁。

---

## 4. 组合决策速查（用户说 → 走哪条）

| 用户说 / 选择 | 路由结论 | 可导出清单 |
|---|---|---|
| 论文 / 技术报告 / 投稿 / LaTeX | **强制 F1**；问 `venue` + `paperTheme` + `academicPreset`/字体 | `figure.pdf`、`figure.tex`、`figure-300dpi.png`、`diagram.pptx`（可选 `--no-pptx`）、`diagram.svg/png`；可选飞书、drawio/vsdx/html |
| 论文 + 还要飞书可编辑 | **F1 同布局** → 再 publish 飞书 | 上述全部 + 飞书链接；不要改走 F2 |
| 答辩 / 汇报要 PPT 可编辑 | **强制 F1**（PPTX 只有论文族能出） | `diagram.pptx` + 预览图；若想要非学术风，告知受限（可接受 paper 版式或放弃 PPTX） |
| 飞书原生画板（仅此） | F1 或 F2 任一；要“论文感/墨黑胭脂”选 F1，要“屏幕编辑感”选 F2 | 飞书链接 + `diagram.svg/png`；F2 仅 PNG/SVG + 飞书（没有 PDF/TikZ/PPTX） |
| 飞书 + 杂志编辑风 `editorial` | **F2 editorial** | 飞书链接 + `diagram.png/svg`；**不能**承诺 PDF/TikZ/PPTX/300dpi；要 PDF 请改 F1 |
| 博客 / 网页展示 | F2 任选（或 F1） | `diagram.html`（`--html`）+ SVG/PNG；可选飞书 |
| 要 draw.io / Visio / HTML | 任意风格 | + `--drawio` / `--vsdx` / `--html` |
| 要 IconPark + glyph + 生图 | glyph 只能 F1 或 `editorial`；生图先给 Prompt 确认 | F1：自动生图建议 + image-slot；editorial：可放 image-slot，但建议需手工生成 |
| 要视觉风格混搭（飞书用 editorial、论文用 paper） | **两条独立构建**，各自按本族能力清单交付 | 不允许一条版本声称两族能力 |

---

## 5. 布局骨架 × 风格族建议

| 骨架 | 适用内容 | F1 paper | F2 屏幕族 |
|---|---|---|---|
| 分层带（3~4 个 `containers` 竖排） | 产品分层、进程边界 | `spine: DOWN`（容器作站）或 `grid` 等 | `engine: auto`（TALA 网格 / ELK，`direction: DOWN`）；**不要用 `lanes-h`** |
| 横向等大框（3 个阶段容器并列） | 1/2/3 三阶段且要方框等大 | `layout: lanes-h`（已验证） | 未验收，不推荐 |
| 一条横排（spine RIGHT） | 少节点线性链/版心够宽 | ✓（`compact:true` 仅窄版心，注意字号） | 不建议（busBars 不在 themed 渲染器） |
| 蛇形 / U 型 / 双柱 / 对比泳道 / 网格 | 论文专属图型 | ✓ | 仅通用 flow（TALA/ELK） |
| 嵌套区块双栏/阶段管线/纵向信息图（v2.17） | 对比叙事 / 横向阶段总览 / 竖版知识图 | ✗（未接 paper） | `bipanel` / `teaser` / `stacked`（F2 主题渲染已验收，飞书 openapi 本地编译通过） |
| 反馈/回边 | 少量（≤2 条）走外侧 C 环/上方走廊 | ✓ | TALA/ELK 自动；避免多条跨层回边穿过层带 |

> 完整版式总目录与飞书导出约束见 [`layout-catalog.md`](layout-catalog.md)。

---

## 6. 本次 TDSF 的教训（v2.15.5 写入的规则）

1. **没先定“按什么架构划分”**：把 UI、Rust 本地治理、Agent 运行时、模型/环境混在 3 条带里，导致层级语义不清、跨层边多、来回折线。→ 以后 Step 1 必须先让用户在「分层 / 前后端 / Agent 核心 / 进程部署 / 数据流」中选一种并确认大纲。
2. **投放与风格族冲突没被拦截**：用户选「论文/技术报告插图」却选了 `editorial`（F2），于是没有 PDF/TikZ/PPTX/venue —— 这是风格族本身的边界，不是产线 bug。→ Step 2 按投放强制过滤：论文只能 F1。
3. **飞书与论文不是互斥**：F1 `paper` 的 layout 同样可以 publish 成飞书原生画板（已实测）；选择飞书并不会让论文能力消失，前提是走 F1。反之 F2 + 飞书确实拿不到 PDF/PPTX。
4. **线条/对齐问题**：editorial + TALA grid 对少跨层边最稳；反馈边多、跨层边多时优先重构层级归属或改 F1 的 `spine`/`lanes-h` 母线布局，不硬塞回边。

---

## 7. 附：TDSF 可选架构划分草案（下次绘制前让用户选）

- **方案 A · 以 Agent 为核心（放射）**：中心 `ReAct 主循环（Strands）`；外围 `任务规划`、`工具与上下文编排`、`状态域收敛纠错`、`记忆`、`执行治理 / 审批`、`云端大模型`、`Linux 目标主机`、`离线降级`。
- **方案 B · 进程 / 部署边界（讲“本地优先 + 安全”最清楚）**：
  - 桌面端（Tauri 2 WebView）：终端工作台、审计与置信度面板
  - 本机 Rust 主进程：PTY / SSH 会话、执行治理（高危分权审批）、审计与出网控制、本地 IPC（敏感信息不出进程、不开端口）
  - Python Sidecar（Strands）：单主 ReAct 循环、工具编排、状态域收敛纠错
  - 外部：云端大模型 API（受控出网）、Linux 目标主机 / 沙箱、离线降级
- **方案 C · 分层（前后端 + 数据/模型）**：交互层 → 应用服务层（Rust 核心 + Agent Sidecar）→ 模型与数据层（LLM、规则、日志/审计、知识）→ 基础设施层（目标主机、沙箱、网络）。
- **方案 D · 数据流管线**：用户输入/终端事件 → 上下文装配 → ReAct 推理 → 工具执行/审批 → 结果校验 → 审计/记忆回写。
