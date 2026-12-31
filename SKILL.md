---
name: feishu-board-studio
description: >
  飞书画板与架构图终极工坊。触发词：画架构图、画流程图、画时序图、架构图、流程图、时序图、纯架构图、
  画板、飞书画板、飞书架构图、信息图、海报图、知识卡片图、把架构画到飞书、画到飞书、白板图、微服务拓扑图、
  杂志风架构图、编辑级架构图、手绘架构图、手绘流程图、蓝图风架构图、Notion 风架构图、Claude 暖色架构图、换个风格、
  论文架构图、论文方法图、顶会方法图、论文配图、模型结构图、模型解剖图、Figure 1、NeurIPS/ICLR/CVPR/ICML/ACL 配图、U-Net 结构图、
  Transformer 编码器解码器图、消融对比图、Baseline vs Ours 对比图、技术路线图、研究框架图、开题报告技术路线图、LaTeX 架构图、
  TikZ 配图、可编辑论文 PPT 配图、矢量论文 PDF 图。
  IR 声明式输入 + 自动布局（TALA 网格锁定/自由 TALA/ELK 多策略寻优/时序确定性布局/横纵主干总线/U 型对称/双柱/镜像对比泳道/网格），模型不再手算坐标；
  四重硬门禁（几何与像素级遮挡门禁、静态语义校验、官方 whiteboard-cli 兼容检查、渲染 PNG）+ 自动重试；
  paper 范式内置 Paper Critic 两级评审与多候选择优、元素级证据溯源（explicit/derived/missing）、多轮改图回归门禁（防遗忘/防质量漂移/历史最优回退）、SciFig-Eval 确定性感知审计、LaTeX/MathJax 矢量公式（无缺字问题）、出版级 TikZ/LaTeX PDF 与原生可编辑 PPTX 导出。
  v2.8 从 layout 直接编译飞书 OpenAPI 原生可编辑节点（composite_shape/text_shape/connector 端点附着绑定 + 原生三角箭头 + captions + 独立 svg 图标），4 套飞书原生排版预设（仅字重/斜体/字号/对齐/主题色，不臆造 font-family），并提供 lark-cli 认证检测、dry-run 覆盖探测、幂等写入、+export raw 读回复核的完整 CLI 闭环。
  纯架构图风默认（淡彩分区+数字徽章+IconPark 图标覆盖，零解释文字），另含 6 套风格范式与论文专用范式。覆盖 lark-cli 认证、写入飞书画板原生节点。
agent_created: true
version: 2.8.0
metadata:
  requires:
    bins: ["node"]
---

# 飞书画板工坊 feishu-board-studio

把一段逻辑/一个架构变成一张「先讲清楚、再好看」的架构图、流程图、时序图，并可直接写入飞书画板成为原生可编辑节点。

**核心原则：模型只写结构 IR（节点、容器、连线），绝不手算 SVG 坐标。** 坐标、正交走线、图标嵌入、几何避障与质量门禁全部由程序保证。

## 画图技能族分工（与全局其它画图 skill 的边界）

本 skill 是**画进飞书画板 / 架构、流程、时序图 / 论文架构图与模型方法图配图（含 LaTeX/TikZ PDF 与可编辑 PPTX 导出）**的首选入口。外部路由约定保持一致：要"美"（编辑级品牌海报 HTML）走 `diagram-design`，要"改"（可拖拽 `.drawio` 源文件）走 `diagram-skill`；纯长篇 LaTeX 论文文档排版/算法伪代码环境走 `harryopo-office`；用户要画进飞书画板、要纯架构风三图，或要画顶会论文方法图 / 模型结构图 / 对比图 / 技术路线图，都用本 skill（论文配图直接走 `style: "paper"` 范式）。

## 总流程（七步，按序执行）

### Phase 0 · 环境自检（只查真正需要的）

1. **本地出图（默认）**：
   ```bash
   node -v                       # 建议 ≥20
   # 首次使用在本 skill 目录安装布局依赖（elkjs）：
   cd <本skill目录> && npm install --no-audit --no-fund
   ```
   - 首次 `npm install` 会安装 `elkjs`（布局）、`mathjax-full`（离线 LaTeX 公式矢量轮廓排版）、`pptxgenjs`（原生可编辑 PPTX 导出）。无 `mathjax-full` 时公式自动降级为安全 Unicode 文本（不崩溃）。
   - 本机若装有 D2（环境变量 `D2_BIN` 或 PATH 中的 `d2`）自动启用 **TALA 引擎**（分层网格锁定 + 自由布局）；未装 D2 时自动回退 **ELK（elkjs）** 后端，无需任何额外二进制。
   - 论文出版导出：`figure.tex` **任何时候都生成**；本机若有 `pdflatex` / `xelatex`（如 TinyTeX、TeX Live、MiKTeX）会**自动编译出精确会场宽度的 `figure.pdf`**（中文自动用 `xelatex` + `xeCJK`），有 Ghostscript/`rungs` 且加 `--preview-png` 时还会输出 PDF 预览图。无 LaTeX 时只跳过 PDF，其余产物照常交付。
   - 门禁中的「像素级文字遮挡检查」在本机有 Chromium / Playwright 时自动启用；无浏览器环境自动降级为纯几何静态检查，并在报告 `domMode` 中如实标注（不谎报）。
2. **需要写入飞书才检查 lark-cli**（只在本地预览/画图给 PNG 时**不需要 lark-cli**）：
   ```bash
   lark-cli --version            # ≥1.0.90
   lark-cli auth status          # user 状态 ready 或 needs_refresh
   ```
   未认证 → 按 [`references/env-and-auth.md`](references/env-and-auth.md) 安装与两步设备流认证（链接+二维码一起给用户）。画板读写必须 `--as user`。Windows 坑：参数含 `&` 时用 node 直跑入口，不走 cmd。

### Phase 1 · 内容提炼与撰写 IR

#### 分支 A：用户要「论文图 / 学术方法图 / 技术路线图」（`style: "paper"` 专用快速通道）

**当用户提到论文、顶会、Figure 1、方法图、模型结构图、Baseline 对比、消融、开题技术路线图或 LaTeX/PDF/PPT 论文配图时：**
1. **必读 [`references/paper-figures.md`](references/paper-figures.md)**（8 大图种统计路由、会场 pt 尺寸表、图元与 `$...$` 公式规则、5 大骨架完整 IR 模板、Paper Critic 自迭代协议与 LaTeX/PPT 用法）。
2. 先确定 **`paperKind`**（顶会首图 8 类统计选型）与 **`venue` / `column`**：
   - `stage-pipeline`（26%，有序阶段交接）→ `layout: "spine"` + `direction: "RIGHT"`，2~5 个带标题 `containers` 作阶段，交接物写边 `label`；
   - `model-anatomy`（27%，模型内部结构、冻结/训练、新模块）→ `spine` 横向（端到端/多分支融合）、`layout: "unet"`（U-Net 对称编解码）、或 `layout: "dual-column"`（Transformer 双柱自下而上 K/V 跨柱）；
   - `side-by-side-contrast`（22%，方案/消融对比）→ `layout: "contrast"` + `lanes`（或每泳道一个 `containers`）+ `paperTheme: "verdict"`，`containers[].tag` 写 `"(a)"` / `"(b)"`，**prior 在前 ours 在后**；
   - `scope-overview`（5%）/ `contribution-mosaic`（4%）→ `layout: "grid"` + `gridCols`（等大卡片网格）；
   - 技术路线图/研究框架 → `layout: "spine"` + `direction: "DOWN"` + `paperTheme: "grayscale"`（黑白打印安全）。
3. **写论文 IR 的五条铁律**：
   - **模型解剖默认不写图标**（顶会 `model-anatomy` 66% 无图标，纯文字模块更地道）；只有 `actor-interaction`（角色交互）或用户明确要求时才写 `icon`。
   - **公式一律写 `$...$` 或 `math` 字段**：`label: "Input $x_t$"`、`note` 或边 `label` 里写 `$K, V$`、节点 `math: "\\mathcal{L}_{\\mathrm{CE}}"`、`op` 圆算子 `symbol: "⊗"`。程序会用 MathJax 渲染成 Computer Modern 衬线斜体矢量轮廓（画板渲染无字形缺失），TikZ 导出时变回原生 `$...$`。**禁止在普通文字里写 Unicode 下标（`x₁`）或裸 `⊗`/`∇`**（触发 `unsupported-glyph` 门禁，画板字体缺失该字形）。
   - **善用学术图元**：`kind:"tensor"`（2.5D 特征图块，配 `dims:"64×64×64"` 尺寸）、`kind:"trapezoid"`（编码器 `taper:"right"` / 解码器 `taper:"left"`）、`kind:"tokens"`（`tokens:["$x_1$","$x_2$","…","$x_n$"]` 等宽 token 格条，超 9 项自动折叠省略号）、`kind:"op"`（⊕/⊗ 圆算子）、`repeat` 或 `stack`（数字自动 `×N` 层叠）、`state:"frozen"/"trainable"`（矢量雪花/火焰）、`verdict:"good"/"bad"`（矢量 ✓/✗）、`focus:true`（核心创新暖色，全图程序上限 2 个）。
   - **线型含义分明**：`main` 深灰实线前向流、`aux` 灰虚线残差/skip、`grad` 赭色点线梯度/损失监督（避免数据流与梯度流同线型）；不同线型含义用 `legend`（或自动图例）解释清楚。
   - **忠实性默认开启**：`paper` 下 `allowAutoEdges` 默认 `false`（没声明的相邻站不自动补连线）、`allowTransitiveReduction` 默认 `false`（不擅自删边），保证 100% 忠于作者的方法逻辑。
   - **证据溯源（v2.7）**：从论文正文/方法段落提炼 IR 时，给关键节点与边补 `evidence:"explicit"|"derived"` 和 `source:"§3.1 / Eq.(4)"`；`evidencePolicy:"strict"` 下任何未溯源元素触发 Tier 1 硬否决，抑制无出处的模块臆造与错误连接（参考 Agent2Figure 证据契约）。

最小论文 IR 示例（横向方法图）：

```json
{
  "style": "paper", "paperTheme": "state", "layout": "spine", "direction": "RIGHT",
  "paperKind": "model-anatomy", "venue": "neurips",
  "nodes": [
    { "id": "x", "kind": "tokens", "tokens": ["$x_1$", "$x_2$", "…", "$x_T$"], "colorRole": "cream" },
    { "id": "enc", "kind": "trapezoid", "label": "ViT Encoder", "state": "frozen" },
    { "id": "proj", "label": "Projector", "math": "\\hat{H} = W H", "focus": true },
    { "id": "llm", "label": "LLM Backbone", "repeat": 32, "colorRole": "blue" }
  ],
  "spine": ["x", "enc", "proj", "llm"],
  "edges": [
    { "from": "x", "to": "enc" },
    { "from": "enc", "to": "proj", "label": "$H_v$" },
    { "from": "proj", "to": "llm", "label": "visual tokens" }
  ]
}
```

**v2.7 多轮改图防漂移 / 防遗忘**：用户在同一输出目录上迭代改图时，写一份结构化 `requirements.json`（`must-keep` / `must-remove` / `constraint` + `preserveBaseline` + `driftThreshold`），构建传 `--requirements requirements.json`（或 `--preserve-baseline`）。回归门禁会核对基线节点/边是否丢失、Critic 分数是否滑坡、约束是否满足；任一失败则**回退历史最优**、原 `diagram.svg` / `figure.pdf` 不被覆盖，并写 `revision-regression.json` 与 `edit_log.json`。每轮诊断与补丁以类型化记录累积，不把越来越长的自然语言堆进 prompt（吸收 PaperBanana-Interact / CRAFTER）。`paper-critique.json` 同步给出 `evidenceAudit` 与 `perceptualAudit`（SciFig-Eval 确定性感知指标）。

#### 分支 B：通用架构图 / 流程图 / 时序图（非论文场景）

先内部提炼（不问用户）：一句话主题 → 层带/参与者 → 节点（名称 + 可选一行小注 ≤14 字）→ 主链路与回流/分支。删掉不改变读者判断的细节；节点超过 14 个时优先合并同义节点，不堆注脚墙。

写 4 行设计简报：① 图种（分层架构 / 流程图 / 时序图 / 自由拓扑）与引擎选择；② 唯一视觉焦点（`focus: true` 或判断菱形）；③ 主阅读方向；④ 色板（默认科技蓝 `tech-blue`）。

然后写出 `ir.json`（**字段完整规范与示例见 [`references/ir-schema.md`](references/ir-schema.md)**）。最小骨架：

```json
{
  "kind": "architecture",
  "title": "系统架构标题",
  "subtitle": "一句话客观结构说明（不写口号/金句）",
  "palette": "tech-blue",
  "containers": [{ "id": "layer1", "label": "接入层" }],
  "nodes": [
    { "id": "u", "label": "Web 端", "note": "用户入口", "icon": "computer", "container": "layer1" }
  ],
  "edges": [{ "from": "u", "to": "gw", "label": "请求" }]
}
```

**图种与引擎对应（默认 `engine: "auto"` 自动选）：**

| `kind` | 触发场景 | 自动布局策略 |
|---|---|---|
| `architecture`（带 `containers`） | 分层架构、系统架构、平台架构 | **TALA 网格锁定**（层带按 `containers` 顺序竖排、同层一字排开，TALA 负责正交避障走线）；无 D2 自动用 ELK 寻优 |
| `architecture`（无容器） / `engine: "tala"` | 微服务依赖图、hub-spoke 网络拓扑、自由关系图 | TALA 自由布局与 ELK 多策略寻优**评分择优**（交叉/折点/穿线最少者胜） |
| `flowchart` | 流程图、判断分支、含循环流程 | TALA / ELK 自动择优；`kind: start/end` 药丸、`kind: decision` 菱形四顶点自动正交接线 |
| `sequence` | 时序图、交互消息顺序 | **确定性时序布局器**：等距生命线、自动激活条、自消息折角、`loops` 循环帧自动包络避字 |

**线条秩序特殊模式：`layout: "spine"`（主干总线布局）**
当用户反馈「线条太乱、交叉换道、想要更规范舒服/一气呵成」，或结构本身就是「**清晰线性主链 + 某站内部并行分支（扇出/汇流）+ 侧挂支撑模块 + 回流反馈**」时，在 IR 顶层加 `"layout": "spine"` 与 `"spine": [...]`：
- `"spine"` 数组按主链从上到下的顺序列出节点 id 或容器 id（例如 `["ir", "plan", "engines", "render", "gate"]`，其中 `engines` 是内含多个并列引擎卡的 `container.id`）。
- 纵向（`direction: "DOWN"`）不在 `spine` 里的节点作为**右侧侧挂节点**短直连、回流走左侧车道；横向（`direction: "RIGHT"`）未列入 `spine` 的侧挂节点自动放到连接目标下方短垂线汇入（不打散主轴相邻站），向前跨站跳跃走上方旁路车道、向后反馈走下方车道。
- 程序保证主轴中心偏移 `maxDeviation = 0`、扇出/汇流走**零重叠母线**（箭头只在进卡处）。规范参数见 [`references/ir-schema.md`](references/ir-schema.md)。

### Phase 2 · 风格与色板

**IR 流水线支持 7 套内置视觉风格（`ir.json` 顶层加 `"style"` 字段即可，布局与四重门禁完全复用）**：

| `style` | 风格名称与来源基因 | 视觉与骨架特征（非换色调） | 最适合 |
|---|---|---|---|
| `pure-arch`（默认） | **纯架构图风**（本 skill 招牌，参考 PLM/Java 分层等） | 白底 + 淡彩分区容器 + 数字徽章胶囊 + 左色条图标卡 + 蓝实线/灰虚线。色板 `palette`：`tech-blue`/`warm-amber`/`graphite` | 正式架构文档、技术评审（架构图就是架构） |
| `editorial` | **编辑级杂志风**（吸收 8.5 万星 `diagram-design` 官方 token） | 雾白纸 `#F5F5F5`、墨 `#2D3142`、蓝石灰细线箭头、**焦橘 `#BF4520` 全图仅 1~2 个焦点**；文字主导卡 + 右上角单色小图标；支持 `edge.style: "link"`（外部 HTTP 蓝 `#2E5AA8`）；未指定时默认左→右方向 | 技术博客主图、产品架构叙事、对外分享 |
| `claude` | **暖纸人文插图风**（Anthropic Claude 博客插图） | 暖奶油底 `#F8F6F3`，4 色 pastel 语义分层（柔蓝/薄荷绿/暖米黄/雾灰），深灰描边，**图标居上 + 文字居中竖版卡**，容器细虚线分组 | AI/Agent 架构讲解、亲和型方案汇报 |
| `blueprint` | **工程蓝图风** | 深海蓝图纸底、青蓝细线方角卡、四角内侧工程括号标、图纸四角 L 外框标；青蓝主连线 + 琥珀焦点（无 `<pattern>`，画板兼容） | 基础设施/云原生/K8s/部署拓扑、工程蓝图感展示 |
| `sketch` | **手绘铅笔草图风** | 暖纸底，**程序化双道手绘抖线边框**（替代画板禁用的 filter，文字 100% 锐利不抖），墨色手绘线条 + 陶土焦点 | 方案讨论稿、头脑风暴、文章手绘配图 |
| `notion` | **Notion 极简文档风** | 纯白底、浅灰卡、虚线分组框、**全图统一细蓝箭头**；左侧 **pastel 圆角方块图标底托 + 单色小图标** | 嵌入文档/Wiki/Notion 风格页面、SaaS 方案介绍 |
| `paper` | **学术论文范式 v2**（NeurIPS 2025 官方指南 + PaperBanana 两级评审 + FigGenie 3,528 篇顶会语料） | 5 套色板 `paperTheme`（`neurips`/`office`/`state`/`verdict`/`grayscale`）；学术图元 `tensor`/`trapezoid`/`tokens`/`op` + 雪花火焰/勾叉 + `$...$` 矢量数学公式；5 种布局骨架（横/纵 `spine`、`unet`、`dual-column`、`contrast`、`grid`）+ Paper Critic 多候选择优；**额外自动导出 `figure.tex`、LaTeX 原生编译 `figure.pdf`、原生可编辑 `diagram.pptx` 与 `paper-critique.json`** | 顶会 Figure 1、模型结构解剖图、基线对比图、开题技术路线图、LaTeX/TikZ 投稿配图 |

用户没指定风格时**默认 `pure-arch`**；用户说「换个风格」「来杂志风/手绘风/蓝图风/Notion 风/Claude 暖色风」时直接改 IR 的 `style` 字段重新构建即可，无需改结构（也可顺手微调 `title`/`subtitle` 语气以贴合场景）。

**权威范式规范**：7 套范式的精确 Token 表、造型尺寸、连线参数、程序强制纪律（如 `editorial` **Focus Budget 程序强制全图最多 2 个焦橘焦点**；`paper` 焦点上限 2 个且学术图元丰富）与最小可复制 IR 骨架 → [`references/style-paradigms.md`](references/style-paradigms.md)（其中 `paper` 完整规范与骨架模板见更详尽的 [`references/paper-figures.md`](references/paper-figures.md)）。纯架构风铁律（禁金句/示例/适用场景/优势局限、禁 `<filter>`）对**全部 IR 风格**生效（已由门禁强制拦截）。
- 卡片结构：IconPark 真图标（**100% 覆盖，程序内嵌，禁 `[Icon]` 占位**）+ 名称 + 可选一行小注（≤14 字）；分区容器带圆形数字徽章与左色条。
- **纯架构风铁律（门禁强制拦截）**：禁金句收尾、示例演示区、适用场景卡、优势 vs 局限、关系总结文字块；禁 `<filter>`（含 `feDropShadow`）/`pattern`/`clipPath`/`mask`/`radialGradient`/`font-family`；文字 ≥14px；只允许实线主流程 + 虚线辅助回流两种线义。规范细节 → [`references/style-architecture.md`](references/style-architecture.md)。
- **海报风 / 商务风 / 科研论文风**（非纯架构风需求才走）：沿用 `assets/templates/` 中的 `poster.svg` 等模板与 [`references/style-poster.md`](references/style-poster.md) / [`references/style-business.md`](references/style-business.md) / [`references/style-paper.md`](references/style-paper.md)，仍须过 Phase 4 门禁。其中 `templates/flowchart.svg`、`sequence.svg` 是已验收的效果参考样张，纯架构三图请优先走 IR 流水线。

### Phase 3 · 一键构建与自动门禁修复

产物目录规范：`./diagrams/YYYY-MM-DDTHHMMSS/`。

```bash
node <本skill目录>/scripts/build-diagram.mjs ./ir.json \
  --out-dir ./diagrams/$(date +%Y-%m-%dT%H%M%S)
```

一条命令自动完成：**图标批量解析与清洗 → 自动布局与多策略择优 → 范式 SVG 渲染 → 四重硬门禁校验 → 不过自动换引擎/加间距/传递约简重试（默认最多 4 轮）→ 原子发布**。

- **`paper` 范式专属 Paper Critic 闭环**：自动在同一骨架下生成多组间距候选（不擅自翻转主方向），先快筛（`legacy` + `whiteboard-cli` + Critic Tier1）→ 按 Critic 分取前 3 名跑严格四重门禁（0 error 0 warning）→ 选全过且分最高者原子发布。支持 `--venue neurips|iclr|cvpr|icml|acl|aaai`、`--column double|single`、`--no-latex-pdf`、`--no-pptx`、`--force-pptx`、`--preview-png` 参数。
  - **Paper Critic-Refiner 自迭代（论文图必做）**：构建成功后读 `paper-critique.json` 的 `suggestions`（如前 3 条）与 `concisenessRedFlags`，**亲自 `ViewImage` 目检 `diagram.png`（并看 `figure-preview.png` 若生成）**，对照 `visualReviewChecklist` 8 条清单复核；不满意就按建议改 IR 重跑（原子保护保证改坏了也不会弄丢上一张合格图）。
  - **PPTX 手改保护**：`paper` 产物目录里若已有 `diagram.pptx`，重跑不会覆盖它，而是另存为 `diagram.generated.pptx`；确认覆盖加 `--force-pptx`。
  - **换投稿会场不重画白版**：用 `node scripts/export-publication.mjs <layout.json> --out-dir <新目录> --venue cvpr --column single` 直接从 `layout.json` 重新导出 `figure.tex` / `figure.pdf`（按目标会场宽度与 6pt 字重排并再次真实 LaTeX 编译）。

产物（**原子发布，吸收 Archify 契约**）：正式目录只有 `diagram.svg`（画板兼容 SVG 源）、`diagram.png`（预览图）、`layout.json`（布局坐标）、`qa-report.json`（门禁结果与重试轨迹）、`validation.json` 在**全部通过后才原子替换**；构建过程先写 `.staging/` 临时目录。

- **成功判定**：退出码 `0` 且返回/新生成 `qa-report.json` 的 `ok === true`（`publishedAtomically: true`）才算本次合格。
- **失败判定（重要契约）**：若返回非零退出码（`ok: false`），**目录里原有的 `diagram.svg` / `diagram.png` / `qa-report.json` 是上一次合格的旧图、未被覆盖！** 本次失败原因与修复单在 **`qa-failure.json`**（含 `supportedFixes` 与每轮 `geometryIssues`/`whiteboardIssues`/`evidence`）和返回对象的 `supportedFixes` 里——**不要误读旧的 `qa-report.json` 以为本次通过了**。按 `supportedFixes` 给出的 IR 修改建议（如增大 `gapLayer`、改 `layout: "spine"`、缩短标签）改 IR 后重跑，不手改 SVG 坐标硬凑。
- **传递约简保真台账**：自动重试若使用了传递约简（剔除可由 `A→B→C` 替代的冗余直达 `A→C` 以减少跨层冗线，可达性不变），会把精简掉的边列在 `qa-report.json` 的 `fidelityLedger.removedTransitiveEdges`。**若该数组非空，在 Phase 5 预览确认时明确告知用户精简了哪几条冗余直达边，由用户确认是否保留**。

### Phase 4 · 门禁清单与强制视觉目检

门禁完整规则 → [`references/quality-gates.md`](references/quality-gates.md)。`build-diagram.mjs` 已自动串跑以下四关（手动单独验图可用 `node scripts/verify-geometry.mjs diagram.svg --layout layout.json`）：

1. **几何与像素遮挡门禁 `verify-geometry.mjs`**：节点重叠（含菱形）、连线穿非端点节点、穿源/目标身体、非正交斜段、缺 polygon 箭头、图标 100% 覆盖、画布 40px 边距、容器内边距、文字骑跨分区容器边线、边标签贴框或孤儿化；**布局秩序门禁**：角点端口（<12px）、箭头前末段过短（<20px）、贴边平行摩擦、线段重叠（>4px）、母线支线脱母、箭头被衬底遮挡；平行线净距过近 warning；以及 WCAG 对比度；有 Chromium 时追加 `getBBox()` 实测溢出 + `elementsFromPoint` 像素遮挡检测。
2. **静态语义校验 `validate-diagram.mjs`**（0 error 0 warning）。
3. **画板官方兼容检查 `whiteboard-cli --check`**（`textOverflow` / `nodeOverlap` / `textOcclusion` 三项全 0，0 error 0 warning；脚本内部直接调 node 入口规避 Windows 含空格路径拆词）。
4. **渲染出 `diagram.png` 并模型亲自目检（不可省！）**：机器全绿不等于好看。必须打开 `diagram.png` 目检：主链路是否一眼读通？有没有箭头方向别扭、标签归属含混、焦点被抢？目检不满意 → **改 IR 重跑 Phase 3**（只调 IR 结构/文案/容器归属/焦点标记，不改坐标）。

单跑回归测试（验证门禁本身有效）：`cd <本skill目录> && npm test`（4 类图端到端四重门禁 + 7 个破坏红测）；全套测试为 `npm run test:all`（含 `test:styles`、`test:spine`、`test:methodology`、`test:paper`、`test:v27` 与 `test:feishu-native` 共 7 套测试，覆盖论文骨架门禁、LaTeX 编译超框检查、Critic 单调性、缺字门禁、证据溯源、多轮回归、飞书原生 OpenAPI 节点绑定与 CLI 安全契约）。

### Phase 5 · 第一阶段交付（预览确认）

向用户展示：`diagram.png`（本地预览）+ 一句话「选了什么构图与布局后端 + 为什么」+ 最多 3 项「待确认」。**此时停止，不写飞书。** 用户改 → 改 IR 局部重跑预览；用户确认 → Phase 6。（用户明确说「直接写入 / 不用确认」可跳过。）

### Phase 6 · 写入飞书（原生可编辑优先）

**v2.8 主路径：原生 OpenAPI 节点，不再把 SVG 当视觉快照导入。** `build-diagram.mjs` 已自动产出 `diagram.openapi.json`（`composite_shape` 原生形状 + `text_shape` 原生文本 + `connector` 原生三角箭头且 `start/end.attached_object` 端点绑定到卡片，移动卡片时连线自动跟随 + 独立可选中 `svg` 图标节点）。飞书不支持 `font-family` 与文本混排；用 `--typography-preset classic|academic|compact|presentation` 选 4 套**原生排版预设**（仅字重 `font_weight`、斜体 `italic`、字号 `font_size`、对齐、主题色）。

```bash
# 1. 检查认证与工具（画板写入必须 user 身份；user 过期时按提示走两步设备流授权）
node scripts/feishu-publish.mjs --check

# 2. 生成原生节点 + dry-run 探测（不写入）
node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out \
  --svg ./out/diagram.svg --whiteboard-token wbcnXXX --typography-preset academic

# 3. 用户确认后再写入（--overwrite 整板重建必须 --yes，且先完成第 2 步影响告知）
node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out \
  --svg ./out/diagram.svg --whiteboard-token wbcnXXX --overwrite --yes --preview
```

- 未给 whiteboard token 时可用 `--doc-url <URL>` 自动寻找已有画板，或 `--create-doc-title` 追加空白画板（需显式授权）。
- 幂等 token 同一次逻辑更新复用同一个，重试不换新；`--idempotent-token` 可显式指定。
- 对照通道：`node scripts/feishu-publish.mjs --from-svg-openapi ./out/diagram.svg --out-dir ./out` 调 `whiteboard-cli -f svg -t openapi -F data` 产出纯 `{nodes:[]}`（SVG 快照语义有损，仅作兜底）。
- 用户点名要 mermaid / plantuml 时才用 `--input_format mermaid|plantuml`（画板默认样式，不走纯架构风）。

### Phase 7 · 导出复核（读回核对原生可编辑性）

`--publish ... --yes` 默认自动执行 `+export --output-type raw --output feishu-readback.raw.json` 读回核对，写 `feishu-readback.json`（节点数、端点绑定数、三角箭头数、关键文案）；`--preview` 额外导出 `feishu-board-final.jpg`。也可单独调用：

```bash
node scripts/feishu-publish.mjs --export raw --whiteboard-token wbcnXXX --out-dir ./out
node scripts/feishu-publish.mjs --query svg --whiteboard-token wbcnXXX --out-dir ./out
```

核对飞书重排后的文字/连线/边界（注意 preview 缓存：覆盖更新后换文件名重新导出）。最终回复：飞书链接 + 本地预览 + 「仍可调整结构/文案/配色」。

## 特殊模式

- **仓库架构图**（「把这个项目架构画出来」）：先读 [`references/repo-mode.md`](references/repo-mode.md) 梳理仓库模块与依赖，整理成 IR 的 `containers`（分层/子系统）与 `nodes`/`edges`，再走标准 IR 流水线。
- **离线/CI 无浏览器校验**：`node scripts/verify-geometry.mjs diagram.svg --layout layout.json --no-dom` 跑纯静态几何检查（CI 上同时加 `--skip-whiteboard-cli` 可单独跑 `npm run test:fast` 跳过需联网的官方 CLI 检查）。

## 不触发（反例）

- 与出图无关的请求：写文档、改代码、纯概念问答 → 直接处理，不进七步流程。
- 用户只是问「这个 skill 怎么用 / 能画什么」 → 直接解释，不启动流程。
- 用户只想在 draw.io 里拖拽改图（明确要 `.drawio`） → 转 `diagram-skill`；要海报级品牌视觉 HTML → 转 `diagram-design`。

## 已知坑速查（实测沉淀）

| 坑 | 解法 |
|---|---|
| Windows 路径含空格时 `npx` shell 拼接拆词报错 | 用 `process.execPath` 直接调包入口 JS（`build-diagram.mjs` 已内置，手写脚本时照此办理） |
| D2 跨容器连线裸写子节点名会生成同名顶层幽灵节点 | 引用容器内节点必须写全路径 `容器.子节点`（IR 流水线自动做别名映射，手写 D2 时注意） |
| TALA 对 `shape: diamond` 与矩形连线端点规则不同 | IR 里判断节点写 `kind: "decision"`，D2 生成器自动带 `shape: diamond` |
| 文字骑跨容器边框被画板判 `text-overflow` | 标签必须离容器四边 ≥8px；新门禁 `dom-text-zone-border` 已拦截，改 `gapLayer` 或删无关标签 |
| 图标关键词陷阱：`database` 命中告警/电池、`question` 命中文件、`lock` 命中闹钟 | 流水线 `lib/icons.mjs` 已内置同义词纠偏表（`database→disk` 等），手写时查此表 |
| 同一文件多条 Edit 并行调用会互相覆盖（最后写入者胜出） | 编辑同一文件必须串行逐条执行 |
| 画板不支持 filter/pattern/clipPath/mask | 一律不用；立体感靠描边、左色条、色块分层 |
| 画板 `<text>` 不支持 Unicode 下标（`x₁`）与 `⊗`/`∇`（渲染成 `□`） | `unsupported-glyph` 门禁强制拦截；改用 `paper` 范式写 `"$x_1$"`、`symbol:"⊗"` 或 `math:"\\otimes"`（自动 MathJax 矢量轮廓） |
| MathJax 默认 `stroke-width="0"` 在画板被忽略，导致 `θ` 内孔被描边填死 | `math-tex.mjs` 已强制 `stroke="none"` 并将 `<rect>` 分数线转 `<polygon>`，手写数学组时不要带回 `stroke` 属性 |
| 论文图 LaTeX 里框够大但文字被超宽模块撑开 | `figure.pdf` 构建用 TeX `\wd` 精确测宽牛顿迭代保证文字不溢出；若版心宽物理放不下，按提示拆两行流水线或选 `--venue cvpr` / `--column single` |
