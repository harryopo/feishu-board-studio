# IR Schema — 声明式图结构规范（v2 自动布局流水线输入）

模型只写这份 JSON，不写任何坐标。完整可跑样例在 `evals/samples/`（含通用架构/流程/时序、5 套风格与 8 个 `paper` 论文 IR，均实测四重门禁全绿）。

## 顶层字段

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `kind` | `"architecture" \| "flowchart" \| "sequence"` | 是 | 图种。缺省 `architecture` |
| `style` | `"pure-arch" \| "editorial" \| "claude" \| "blueprint" \| "sketch" \| "notion" \| "paper"` | 否 | 视觉风格，默认 `pure-arch`。`editorial` 与无容器 `paper` 未指定 `direction` 时默认左→右 `RIGHT` |
| `title` | string | 建议 | 顶部主标题（36px bold），客观命名，**禁口号/金句** |
| `subtitle` | string | 否 | 一行客观副标题（16px 灰），如「多端接入 → 规划推理 → 工具执行」 |
| `palette` | `"tech-blue" \| "warm-amber" \| "graphite"` | 否 | 色板，默认 `tech-blue`（科技蓝） |
| `engine` | `"auto" \| "tala-grid" \| "tala" \| "elk" \| "spine"` | 否 | 默认 `auto` 自动选引擎；指定 `tala` 强制自由拓扑布局；设 `layout: "spine"` 时自动用主干总线布局 |
| `layout` | `"spine" \| "unet" \| "dual-column" \| "contrast" \| "grid"` | 否 | 指定布局骨架。`"spine"` 主干总线（横/纵按 `direction`）；`unet` U 型对称编解码；`dual-column`（或 `"seq2seq"`）双柱编码-解码；`contrast`（或 `"lanes"`）镜像对比泳道；`grid` 等宽卡片网格。后四种为学术论文高频骨架，也可用于通用图 |
| `spine` | string[] | 配 `layout` | 主链顺序数组，元素可混写节点 id 或容器 id（容器内并列节点作为该站内部子模块）。留空时若有容器自动按 `containers` 顺序作为主链 |
| `direction` | `"DOWN" \| "RIGHT"` | 否 | 主阅读方向，默认 `DOWN`（主要用于 `elk` 与自由拓扑） |
| `gapLayer` | number | 否 | 层间基础间距（默认 72，流程图 76）。标签拥挤时增大到 88~104 |
| `gapNode` | number | 否 | 同层节点水平间距（默认 48） |
| `containers` | Container[] | 视构图 | 分层架构的分区（**数组顺序就是层带自上而下顺序**） |
| `nodes` | Node[] | 是 | 节点数组（时序图中数组顺序 = 参与者从左到右顺序） |
| `edges` | Edge[] | 是 | 连线（时序图中**数组顺序就是消息发生的时间顺序**） |
| `loops` | Loop[] | 否 | 仅 `sequence`：循环帧声明 |
| `evidencePolicy` | `"strict" \| "report"` | 否（v2.7） | 论文图元素级证据溯源策略。`"strict"` 下任何节点/边缺少 `evidence` 触发 Paper Critic Tier 1 硬否决；`"report"`（默认）只统计覆盖率与来源并给改进建议。吸收 Agent2Figure（AAAI 2027）证据契约 |
| `typographyPreset` | `"classic" \| "academic" \| "compact" \| "presentation"` | 否（v2.8） | 飞书原生排版预设（只调 `font_weight` / `italic` / `font_size` / 对齐 / 主题色；飞书不支持 `font-family` 与文本混排）。构建时也可传 `--typography-preset` 覆盖 |

## Node 字段

| 字段 | 说明 |
|---|---|
| `id` | 唯一字符串 id（推荐短英文如 `gw`, `p1`） |
| `label` | 节点主标题（17px bold），建议 ≤10 个汉字宽 |
| `note` | 可选一行小注（14px 灰），**视觉宽度 ≤14 个汉字**（英文按 0.65 字折算）。超宽会被 IR 预检拒绝 |
| `icon` | IconPark 英文关键词或中文语义（程序内置同义词表自动纠偏；找不到自动用 35 手绘图标兜底）。常用映射见下 |
| `kind` | `card`（默认架构卡）/ `process` / `start` 或 `end`（起止药丸）/ `pill` / `decision`（菱形）/ `op`（圆算子，配 `symbol`）/ `tensor`（2.5D 特征图块，配 `dims`）/ `trapezoid`（梯形模块，配 `taper`）/ `tokens`（token 方格条，配 `tokens` 数组） |
| `symbol` | `kind:"op"` 圆算子符号（默认 `+`；支持 `+ ⊕ ⊙ × C`，其它如 `"⊗"`、`"\\otimes"` 自动走 MathJax 矢量轮廓避免豆腐字） |
| `dims` / `taper` / `tokens` | `tensor` 尺寸标注（如 `"64×64×64"`，缺省用 `note`）/ `trapezoid` 收窄方向（`"right"` 左宽右窄编码，`"left"` 解码扩张）/ `tokens` 方格文本数组（支持 `"$w_1$"` LaTeX 数学；>9 项自动中间省略号折叠） |
| `state` / `verdict` / `badge` / `math` | `state:"frozen"/"trainable"`（雪花/火焰矢量角标）/ `verdict:"good"/"bad"/"star"`（✓/✗/★）/ `badge` 自定义短文本角标（如 `"LoRA"`）/ `math` 独立 LaTeX 公式字符串（如 `"\\frac{a}{b}"`，卡片第二行渲染）。右上角角标一角一标，优先级 `verdict > state > badge > stack` |
| `repeat` / `stack` | 重复层叠：`repeat: 6` 或 `stack: 6`（数字自动写成 `"×6"`）→ 卡片层叠轮廓线 + `×N` 标记 |
| `container` | 所属 `containers[].id`（可选；无容器则参与自由拓扑布局） |
| `focus` | `true` 加粗主色描边突出（全图建议 1 个焦点，克制原则） |
| `width` / `height` | 可选覆写卡片像素尺寸（一般不用，程序按文字长度自动预算并取 4 倍数） |
| `evidence` / `source`（v2.7） | 证据档位 `"explicit"`（原文明确写出）/ `"derived"`（由原文推导）/ `"missing"`（无出处），以及出处字符串如 `"§3.2 Eq.(4)"`。只作元数据参与 `evidenceAudit` 与 `strict` 门禁，不改变画面 |

### 推荐 IconPark 语义关键词（已写入自动纠偏表）

`user`（用户）、`computer`（前端/Web）、`iphone`（移动端）、`message`（消息/IM/答案）、`api`（接口）、`exchange`（网关/路由/队列）、`shield`（安全/鉴权）、`brain`（思考/推理/LLM 规划）、`cpu`（模型算力/LLM）、`layers`（上下文/分层）、`tool` / `toolkit`（工具）、`terminal`（沙箱/执行）、`search`（检索/RAG）、`disk`（数据库/记忆/存储，**别写 database**）、`lightning`（缓存）、`robot`（Agent 核心）、`setting`（配置/注册中心）、`check`（完成）、`help`（判断菱形）。

## Container 字段

`id`（唯一）、`label`（分区名）、`colorIndex`（颜色索引）、`tag`（可选前缀标记，如 `"(a)"`、`"1"`，渲染为 `"(a) Baseline"`，常用于对比面板字母编号）、`panel`（`true` 时用方角实线面板框）。

## Edge 字段

| 字段 | 说明 |
|---|---|
| `from` / `to` | 两端节点 `id`（时序图 `from === to` 自动画 U 型自消息） |
| `label` | 可选连线标签（≤6 字最佳；`paper` 下支持 `"$K, V$"` 行内公式，按真实公式宽度算包络） |
| `style` | `"main"`（默认，主流程实线）/ `"aux"`（虚线：回流、返回、异步、skip、辅助依赖，`"skip"` 同义）/ `"link"`（外部 HTTP/API 或学术蓝高亮线）/ `"grad"`（`paper` 范式梯度/监督损失赭色点线） |
| `evidence` / `source`（v2.7） | 与 Node 同义：连线是否由论文原文明示或推导，出处如 `"§3.1 Data flow"` |

## Loop 字段（仅 sequence）

`{ "label": "loop [条件]", "from": <消息下标0起 或 消息id>, "to": <消息下标 或 消息id> }`。程序自动算循环帧外框（闭合 polyline）与左上角蓝色标签块（polygon），并保证首条消息标签与帧标签块错开 ≥20px、loop 顶框与前一条 loop 外消息净距 ≥36px。支持嵌套循环。

## `paper` 专属顶层字段（`style: "paper"` 时生效）

| 字段 | 类型 / 取值 | 说明 |
|---|---|---|
| `paperTheme` | `"neurips" \| "office" \| "state" \| "verdict" \| "grayscale"` | 学术色板（别名 `paperPalette` 及 `"office-pastel"`/`"frozen-trainable"`/`"verdict-contrast"` 均支持） |
| `paperKind` | 8 类 Figure 1 类型之一（`stage-pipeline` / `model-anatomy` / `side-by-side-contrast` / `worked-walkthrough` / `concept-schematic` / `scope-overview` / `actor-interaction` / `contribution-mosaic`） | 告诉 Paper Critic 该图的类型预算与宽高比期望 |
| `venue` / `column` / `widthPt` | `venue`: `neurips`(默认)/`iclr`/`cvpr`/`icml`/`acl`/`aaai`；`column`: `"double"`(默认)/`"single"`；`widthPt` 手动覆写目标 pt 宽 | 决定 `figure.tex` 与 `figure.pdf` 的精确版心宽度（如 NeurIPS 396pt、CVPR 全宽 495pt / 单栏 237pt） |
| `targetRatio` | number（如 `2.3`） | 可选指定目标宽高比供 Critic 寻优 |
| `legend` | 数组 | 项支持色块 `{label,color,stroke}`、`role`（`"focus"/"main"/"aux"/"grad"` 自动取色板色）、线样 `{label, dashed:true}` 或 `{lineStyle:"solid", swatch:"line"}`、图标 `{label, icon:"snowflake", stroke}`。**未提供时 `paper` 自动生成 ≤4 项 Auto-Legend**；显式写 `[]` 可关闭 |
| `allowAutoEdges` / `allowTransitiveReduction` | boolean（默认均 `false`） | 科研忠实性契约：不自动补未声明相邻站连线、不自动传递约简删边（`fidelityLedger` 记账） |
| `uLeft` / `uRight` / `uBottleneck` / `uLabels` | 数组 / id | `layout:"unet"` 参数：左臂从上到下、右臂从上到下（同层镜像水平对齐）、底部瓶颈 id、左右区域标题 |
| `columns` / `flow` | `{left:[], right:[]}`；`flow`: `"up"`(默认)/`"down"` | `layout:"dual-column"` 参数：按数据流顺序书写（`up` 首元素在最底）；`colLabels` 或 `uLabels` 可作无容器列标题 |
| `lanes` | string[][] | `layout:"contrast"` 参数：每条数组是一条泳道从左到右的节点 id |
| `gridCols` | number | `layout:"grid"` 参数：列数（默认自适应 ≤3~4） |

> **`paper` 公式与字形铁律**：普通 `<text>` 禁写 Unicode 下标（`₀₁₂ₙₜᵢ`）、`⊗`、`∇`（触发 `unsupported-glyph` 门禁）；一律写 `"$x_1$"`、`symbol:"⊗"` 或 `math` 字段，自动用 MathJax 渲染成 Computer Modern 衬线斜体矢量轮廓（画板清晰，TikZ 中原生 `$...$`）。完整规范与骨架模板见 [`paper-figures.md`](./paper-figures.md)。

## 多轮改图需求台账（`requirements.json`，v2.7）

同一 `outDir` 上迭代改图时，将用户每轮诉求固化为可验证断言，避免遗忘与质量漂移：

```json
{
  "preserveBaseline": true,
  "driftThreshold": 3,
  "requirements": [
    { "id": "keep-encoder", "kind": "must-keep", "nodeIds": ["enc"] },
    { "id": "drop-legacy", "kind": "must-remove", "labelIncludes": ["Old Branch"] },
    { "id": "publication", "kind": "constraint", "maxCrossings": 4, "minCriticScore": 85, "minEvidenceCoverage": 1, "venue": "neurips" }
  ],
  "revisionLogPath": "./edit-log.json"
}
```

- `must-keep` / `must-remove` 支持 `nodeIds`、`edgeIds`、`labelIncludes`（子串匹配）三选一。
- `constraint` 支持 `maxCrossings`、`maxNodes`、`minCriticScore`、`maxPrintHeightPt`、`venue`、`column`、`minEvidenceCoverage`、`forbidEvidenceMissing`、`requireLabels`、`forbidLabels`。
- 构建：`node scripts/build-diagram.mjs ir.json --out-dir out --requirements requirements.json`（或只传 `--preserve-baseline` 启用基线全量保留 + 漂移检测）。
- 失败时触发**历史最优回退**：原 `diagram.svg` / `figure.pdf` 不被覆盖，写出 `revision-regression.json` 与 `qa-failure.json`；成功时追加类型化 `edit_log.json` 并在 `paper-critique.json` 写 `revision`。

## 三类图 IR 写作建议（避开返工）

1. **分层架构**：每个节点归属一个 `container`；`containers` 顺序严格按业务阅读方向排（用户 → 接入 → 核心 → 执行 → 数据底座）；主链路用 `main` 实线自上而下，反馈回路用 `style: "aux"` 虚线（TALA 自动走外侧通道）。同层卡片之间无真实流向关系时**不要**硬画连线（硬画同层非相邻边会绕大圈）。
2. **流程图**：`kind: "flowchart"`；开始/结束写 `kind: "start"` / `"end"`；判断节点写 `kind: "decision"`（菱形内自动配问号图标，label 写「任务完成？」等短问句）；回环边 `style: "aux"` 带短 label（「否」或「否 · 继续循环」）。
3. **时序图**：`kind: "sequence"`；节点只写 `id, label, icon`（不要放 `containers`）；`edges` 按时间顺序排列；返回/异步消息写 `style: "aux"` 灰色虚线，调用消息默认 `main` 实线。消息标签建议 ≤12 个汉字宽，程序会自动加宽生命线间距避免标签互相碰撞。

## 常见 IR 错误与预检信息

- `节点 xx 小注过宽（超过约 14 个汉字宽）` → 缩短 `note` 文案，不要缩字号。
- `边 eXX from/to 不存在` → 检查 id 拼写，连线引用的必须是在 `nodes` 中声明过的 `id`。
- 构建重试 4 轮仍失败（`qa-report.json` 报标签无合法空位或交叉多） → 减少跨多层的长连线、去掉非必要交叉边、或显式增大 `gapLayer`（如 96~112）后重跑。
