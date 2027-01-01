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
| `engine` | `"auto" \| "tala-grid" \| "tala" \| "elk" \| "spine"` | 否 | 默认 `auto` 自动择优。非 `paper` 下首轮严格尊重显式指定的引擎（如 `"tala"`、`"elk"`），重试轮再扩展间距或回退 `auto`；设 `layout: "spine"` 时自动用主干总线布局 |
| `layout` | `"spine" \| "lanes-h" \| "serpentine" \| "unet" \| "dual-column" \| "contrast" \| "grid" \| "bipanel" \| "teaser" \| "stacked"` | 否 | 指定布局骨架。`"spine"` 主干总线（横/纵按 `direction`）；`lanes-h`（v2.13）横向等大分区（`spine` 写容器 id，各容器框严格等宽等高、卡片同宽同高）；`unet` U 型对称编解码；`dual-column`（或 `"seq2seq"`）双柱编码-解码；`contrast`（或 `"lanes"`）镜像对比泳道；`grid` 等宽卡片网格；`serpentine`（v2.11）为蛇形 S 形多行折行主干，专为 Word 等受限版心把长链折成 2~3 行、折返同列纯垂直转向。**（v2.17）`bipanel` 左右不等宽对比双栏、`teaser` 16:9 横版阶段管线、`stacked` 纵向编号嵌套信息图**，由嵌套区块版式引擎 `layout-blocks.mjs` 排版（见 `references/layout-paradigms.md` 与 Container 字段）。后几种为学术/版式高频骨架 |
| `canvasWidth` | number | 否（v2.17） | 仅 `bipanel`/`teaser` 消费：目标总宽；大于根容器自然总宽时，按根容器 `weight` 分配剩余宽度；小于自然宽时不生效 |
| `compact` | boolean | 否（v2.14） | 仅 `layout:"spine"` + `direction:"RIGHT"` 消费，**opt-in 默认关闭**。`true` 时：卡片改纯文字（去 glyph/图标）、各卡按全局 `K` 等比例定宽（`compactCardSizes`，不再被带角标的那张卡拖小全图字号）、走廊最短 40px、外边距 24px、容器包边 48px、扇出母线钳在走廊内。Word 版心实测上限：415pt→7.0pt、454pt→7.75pt、523pt→9.0pt |
| `spine` | string[] | 配 `layout` | 主链顺序数组，元素可混写节点 id 或容器 id（容器内并列节点作为该站内部子模块）。留空时若有容器自动按 `containers` 顺序作为主链 |
| `direction` | `"DOWN" \| "RIGHT"` | 否 | 主阅读方向，默认 `DOWN`（主要用于 `elk` 与自由拓扑） |
| `gapLayer` | number | 否 | 层间基础间距（默认 72，流程图 76）。标签拥挤时增大到 88~104 |
| `gapNode` | number | 否 | 同层节点水平间距（默认 48） |
| `layerArrows` | `true \| Array<{from,to,dir?}>` | 否（v2.16） | **混合连线模式**：在相邻容器（或指定 from/to 容器对）之间的空隙自动画一枚大/粗/宽流向箭头（默认向下，`dir:"up"` 可反向），用于只表达层级流向、替代逐模块细箭头。`true` 按容器 y 顺序自动配对；也可显式列出 `[{"from":"c1","to":"c2"}]`。渲染端支持 paper / editorial / claude / blueprint / sketch / notion / pure-arch 的 SVG、PNG 与 paper TikZ/PDF；paper 导出会自动为每对箭头保留 ≥24pt 映射高度避免箭头被压扁。与少量关键细边（如只保留 `edges` 3 条反馈边）组合即「混合连线」 |
| `containers` | Container[] | 视构图 | 分层架构的分区（**数组顺序就是层带自上而下顺序**） |
| `nodes` | Node[] | 是 | 节点数组（时序图中数组顺序 = 参与者从左到右顺序） |
| `edges` | Edge[] | 是 | 连线（时序图中**数组顺序就是消息发生的时间顺序**） |
| `loops` | Loop[] | 否 | 仅 `sequence`：循环帧声明 |
| `evidencePolicy` | `"strict" \| "report"` | 否（v2.7） | 论文图元素级证据溯源策略。`"strict"` 下任何节点/边缺少 `evidence` 触发 Paper Critic Tier 1 硬否决；`"report"`（默认）只统计覆盖率与来源并给改进建议。吸收 Agent2Figure（AAAI 2027）证据契约 |
| `typographyPreset` | `"classic" \| "academic" \| "compact" \| "presentation"` | 否（v2.8） | 飞书原生排版预设（仅输出 `font_weight` / `font_size` / `italic` 原生字段；飞书不支持 `font-family` 与文本混排，字号下限 14px）。作用于原生编译 `diagram.openapi.json`，构建时也可传 `--typography-preset` 覆盖 IR 值 |

## Node 字段

| 字段 | 说明 |
|---|---|
| `id` | 唯一字符串 id（推荐短英文如 `gw`, `p1`） |
| `label` | 节点主标题（17px bold），建议 ≤10 个汉字宽 |
| `note` | 可选一行小注（14px 灰），**视觉宽度 ≤14 个汉字**（英文按 0.65 字折算）。超宽会被 IR 预检拒绝 |
| `icon` | IconPark 英文关键词或中文语义（程序内置同义词表自动纠偏；找不到自动用 35 手绘图标兜底）。常用映射见下。**`"none"`（v2.17）**：不画图标，用于嵌套版式里的胶囊/纯文字卡（`kind:"pill"` 无图标时文字居中） |
| `kind` | `card`（默认架构卡）/ `process` / `start` 或 `end`（起止药丸）/ `pill` / `decision`（菱形）；以及 `paper` 范式专属学术图元：`op`（圆算子，配 `symbol`）、`tensor`（2.5D 特征图块，配 `dims`）、`trapezoid`（梯形模块，配 `taper`）、`tokens`（token 方格条，配 `tokens` 数组）。非 `paper` 风格请用前五类常规节点造型 |
| `symbol` | `kind:"op"` 圆算子符号（默认 `+`；支持 `+ ⊕ ⊙ × C`，其它如 `"⊗"`、`"\\otimes"` 自动走 MathJax 矢量轮廓避免缺字） |
| `dims` / `taper` / `tokens` | `tensor` 尺寸标注（如 `"64×64×64"`，缺省用 `note`）/ `trapezoid` 收窄方向（`"right"` 左宽右窄编码，`"left"` 解码扩张）/ `tokens` 方格文本数组（支持 `"$w_1$"` LaTeX 数学；>9 项自动中间省略号折叠） |
| `state` / `verdict` / `badge` / `math` | `state:"frozen"/"trainable"`（雪花/火焰矢量角标）/ `verdict:"good"/"bad"/"star"`（✓/✗/★）/ `badge` 自定义短文本角标（如 `"LoRA"`）/ `math` 独立 LaTeX 公式字符串（如 `"\\frac{a}{b}"`，卡片第二行渲染）。右上角角标一角一标，优先级 `verdict > state > badge > stack` |
| `repeat` / `stack` | 重复层叠：`repeat: 6` 或 `stack: 6`（数字自动写成 `"×6"`）→ 卡片层叠轮廓线 + `×N` 标记 |
| `glyph`（v2.10） | 矢量小示意图（画在卡片左侧文字区旁，本地 SVG/PNG、LaTeX PDF、PPTX、飞书原生全支持）：`"matrix-heat"`（注意力/矩阵）、`"signal-wave"`（信号/脉冲）、`"trend-up"` / `"trend-down"`、`"bar-compare"`、`"network-attn"`、`"network-chain"`、`"network-tree"`、`"distribution"`、`"image-slot"`（生图占位相框） |
| `formula`（v2.10） | 要「画出动词」的公式字符串（如 `"Out = Softmax(MatMul(Q, K))"`、`"Score = Norm(Concat(CE, MCE))"`）。自动 AST 解析把 Concat/Softmax/Linear/MatMul/Pool/Norm/Add(+)/Mul(×) 等展开成算子节点与圆算子连入主链，参数写进算子小注（如 `CE, MCE`）；无动词的简单等式自动转为卡片 `math` 矢量公式显示 |
| `colorRole`（v2.10 语义色） | 显式指定语义颜色角色：`"focus"`（焦点/核心贡献）、`"fault"`（故障/异常）、`"recovery"`（恢复/保护/隔离动作）、`"loss"`（损失/监督）、`"baseline"`（基线/原有）、`"input"`（输入）、`"process"`（常规处理）。未写时语义色板按名称/注释自动推断；图例自动解释各颜色含义 |
| `container` | 所属 `containers[].id`（可选；无容器则参与自由拓扑布局） |
| `focus` | `true` 加粗主色描边突出（全图建议 1 个焦点，克制原则） |
| `width` / `height` | 可选覆写卡片像素尺寸（一般不用，程序按文字长度自动预算并取 4 倍数；v2.14 起 `normalizeIR` 会保留显式值，仅规整到 4 的倍数，不再被丢弃）。v2.17 嵌套版式里用显式宽高保证行内卡片等大 |
| `fill` / `stroke` / `radius`（v2.17） | 覆盖单个节点的底色/描边颜色（十六进制或 `"none"`）/圆角；在 F2 主题渲染（editorial 等）与嵌套版式中生效，用于胶囊语义填色、重点卡强调 |
| `evidence` / `source`（v2.7） | 证据档位 `"explicit"`（原文明确写出）/ `"derived"`（由原文推导）/ `"missing"`（无出处），以及出处字符串如 `"§3.2 Eq.(4)"`。只作元数据参与 `evidenceAudit` 与 `strict` 门禁，不改变画面 |

### 推荐 IconPark 语义关键词（已写入自动纠偏表）

`user`（用户）、`computer`（前端/Web）、`iphone`（移动端）、`message`（消息/IM/答案）、`api`（接口）、`exchange`（网关/路由/队列）、`shield`（安全/鉴权）、`brain`（思考/推理/LLM 规划）、`cpu`（模型算力/LLM）、`layers`（上下文/分层）、`tool` / `toolkit`（工具）、`terminal`（沙箱/执行）、`search`（检索/RAG）、`disk`（数据库/记忆/存储，**别写 database**）、`lightning`（缓存）、`robot`（Agent 核心）、`setting`（配置/注册中心）、`check`（完成）、`help`（判断菱形）。

## Container 字段

基础字段：`id`（唯一）、`label`（分区名）、`colorIndex`（颜色索引）、`tag`（可选前缀标记，如 `"(a)"`、`"1"`，渲染为 `"(a) Baseline"`，常用于对比面板字母编号）、`panel`（`true` 时用方角实线面板框）、`fill`（底色覆盖）、`stroke`（描边覆盖）、`badge`（是否画圆形索引徽章，默认 true）。

嵌套区块字段（v2.17，`layout: "bipanel" | "teaser" | "stacked"` 时由 `layout-blocks.mjs` 消费）：

| 字段 | 说明 |
|---|---|
| `parent` | 父容器 id；不写/不存在即为顶层根容器。`bipanel`/`teaser` 根容器横排，`stacked` 根容器纵向等宽排列 |
| `children` | 子项有序数组（子容器 id 或节点 id）；不写时按 `parent` 关系与节点 `container` 出现顺序收集 |
| `dir` | `"stack"`（默认，纵向）或 `"row"`（横排居中；子项不拉伸，等宽需显式相同 `width`） |
| `width` / `height` | 显式尺寸下限（自然内容更大时取大者）；`bipanel` 根容器高度由引擎自动对齐为两栏最大高度 |
| `weight` | 仅 `bipanel`/`teaser` 顶层根容器：分配 `canvasWidth` 剩余宽度的权重 |
| `pad` / `gap` / `header` | 内边距 / 子项间距 / 标题行高度（显式 `0` 即 0；有标题默认 54，透明分组可设 0~14） |
| `fill` / `stroke` / `dashed` / `radius` | 覆盖容器底色/描边/虚线外框/圆角；`"none"` 透明；`dashed: true` 画虚线重点区。`radius` 作用于普通单层分区 `<rect data-zone>`；嵌套区块用直角 polyline 外框（规避 whiteboard-cli 嵌套 rect 误报） |
| `number` / `aside` | 标题前缀编号（如 `"01"`，渲染为 `01 Agent 智能体`，同时抑制自动圆形徽章避免重复）/ 标题行右对齐副标题（如 `"围绕目标决策与行动"`）。普通 F2 容器默认带圆形数字徽章（按容器顺序 1/2/3…），此时 `label` **不要再手写 `1 ` / `2 ` 序号**（renderer 也已自动检测手写序号并隐藏徽章）；或显式 `badge:false` |
| `stretch` | 仅 `stack`：默认 `true` 子容器/节点撑满内宽；`false` 按自然宽居中 |

> 版式选型、三张参考图逐图反推、字段示例与渲染踩坑见 [`layout-paradigms.md`](./layout-paradigms.md)。嵌套容器在 SVG 中用 `data-zone-bg`（填充 polyline，`stroke="none"`）+ `data-zone-frame`（描边 polyline，`fill="none"`）两条绘制，以同时通过 whiteboard-cli 与 Chromium DOM 门禁。
>
> `bipanel`/`teaser`/`stacked` 当前运行在 F2 主题渲染路径（`render-themed.mjs`）；`paper`（F1）请继续用 `spine`/`lanes-h`/`unet`/`dual-column`/`contrast`/`grid` 学术骨架。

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
| `paperTheme` | `"neurips" \| "office" \| "state" \| "verdict" \| "grayscale" \| "nature" \| "science" \| "jama" \| "okabe-ito" \| "mono-blue" \| "mono-teal" \| "mono-violet" \| "ink-carmine" \| "midnight-copper" \| "forest-ochre" \| "slate-ultramarine" \| "earth-wine" \| "charcoal-vermilion" \| "nature-schematic"` | 学术色板（v2.10 共 18 套 + `themeColor`/`paperTheme: "#HEX"` 任意主色梯度；后 6 套为去 AI 味语义双色板，颜色按语义角色自动分配并生成含义图例；支持中英文别名）。**`nature-schematic`（v2.15，别名「自然示意风」）**：细描边（thinStroke 0.9 / edgeWidth 1.0 / zoneStrokeWidth 0.9）+ 低饱和淡彩分区带 + 无阴影无渐变 + 陶土红单焦点，配 `fontFamily: "sans"` 与 `venue: "nature-*"` 使用；非法主题名由 `resolvePaperTheme()` 返回 null 而非静默回退 |
| `paperKind` | 8 类 Figure 1 类型之一（`stage-pipeline` / `model-anatomy` / `side-by-side-contrast` / `worked-walkthrough` / `concept-schematic` / `scope-overview` / `actor-interaction` / `contribution-mosaic`） | 告诉 Paper Critic 该图的类型预算与宽高比期望 |
| `venue` / `column` / `widthPt` | `venue`: `neurips`(默认)/`iclr`/`cvpr`/`icml`/`acl`/`aaai`；`column`: `"double"`(默认)/`"single"`；`widthPt` 手动覆写目标 pt 宽 | 决定 `figure.tex` 与 `figure.pdf` 的精确版心宽度（如 NeurIPS 396pt、CVPR 全宽 495pt / 单栏 237pt） |
| `targetRatio` | number（如 `2.3`） | 可选指定目标宽高比供 Critic 寻优 |
| `legend` | 数组 | 项支持色块 `{label,color,stroke}`、`role`（`"focus"/"main"/"aux"/"grad"` 自动取色板色）、线样 `{label, dashed:true}` 或 `{lineStyle:"solid", swatch:"line"}`、图标 `{label, icon:"snowflake", stroke}`。**未提供时 `paper` 自动生成 ≤4 项 Auto-Legend**；显式写 `[]` 可关闭 |
| `allowAutoEdges` / `allowTransitiveReduction` | boolean（默认均 `false` 于 `paper`） | 科研忠实性契约：`paper` 与 `spine` 永不自动补未声明相邻站连线、永不传递约简删边。`allowTransitiveReduction` 在**非 `paper` 且非 `spine`** 下：未声明时保持向后兼容（`auto` 重试第 3/4 轮候选可精简冗余直达边并记 `fidelityLedger`），**显式写 `false` 时所有重试轮严格禁止删边**，显式 `true` 允许。`allowAutoEdges` 为兼容保留字段，布局器当前不自动补未声明边 |
| `uLeft` / `uRight` / `uBottleneck` / `uLabels` | 数组 / id | `layout:"unet"` 参数：左臂从上到下、右臂从上到下（同层镜像水平对齐）、底部瓶颈 id、左右区域标题 |
| `columns` / `flow` | `{left:[], right:[]}`；`flow`: `"up"`(默认)/`"down"` | `layout:"dual-column"` 参数：按数据流顺序书写（`up` 首元素在最底）；`colLabels` 或 `uLabels` 可作无容器列标题 |
| `lanes` | string[][] | `layout:"contrast"` 参数：每条数组是一条泳道从左到右的节点 id |
| `gridCols` | number | `layout:"grid"` 参数：列数（默认自适应 ≤3~4） |
| `wrapCols`（v2.11） | number（2~6） | 配 `layout:"serpentine"` 指定每行主链站数；不填则生成 3/4/5/2 列多候选由 Paper Critic 结合**实测 LaTeX 物理字号**自动择优（Word 版心默认倾向 3 列左右、字号 ≥9pt 的候选） |
| `venue`（Word 扩展 v2.11） | `"word"` / `"word-a4"` / `"word-a4-25"` / `"word-a4-narrow"` | 分别对应版心宽 415pt(14.64cm) / 415pt / 454pt(16cm，左右 2.5cm 边距) / 523pt(18.46cm，窄页边距 1.27cm)；Word 下默认目标标注字号 9.5pt，物理宽高比期望带 1.35~2.2 |
| `venue`（Nature 扩展 v2.15） | `"nature-single"` / `"nature-136"` / `"nature-double"` | 版心宽 252.3pt(89mm) / 385.5pt(136mm，常用演示档) / 518.7pt(183mm)；`nature-*` 的目标标注字号达标线 7.0pt（其余版心 8.2pt，见 `paper-critic.mjs` 的 `minLabelPtForVenue()`）。**89mm 单栏装不下 8 节点**（实测排成 260pt 超 7.7pt、字号掉到 6pt），窄版心只放 ≤5 节点短链或改 `nature-136` |

> **`paper` 公式与字形铁律**：普通 `<text>` 禁写 Unicode 下标（`₀₁₂ₙₜᵢ`）、`⊗`、`∇`（触发 `unsupported-glyph` 门禁）；一律写 `"$x_1$"`、`symbol:"⊗"` 或 `math` 字段，自动用 MathJax 渲染成 Computer Modern 衬线斜体矢量轮廓（画板清晰，TikZ 中原生 `$...$`）。完整规范与骨架模板见 [`paper-figures.md`](./paper-figures.md)。
>
> **v2.10 公式零源码契约**：`label` / `note` / 边 `label` / `tokens` 里写 `$...$` 是合法的数学输入，但最终图面必须是渲染后的矢量公式或原生上下标，**不得把 `$...$` 源码原样画出**（`latex-source-leak` 门禁）；`snake_case` 这类含下划线的普通单词不得被误判为公式源码（v2.14 修复）。

## Data model（IR 顶层字段）

模型只写这份 JSON，不写任何坐标。完整可跑样例在 `evals/samples/`（含通用架构/流程/时序、5 套风格与 8 个 `paper` 论文 IR，均实测四重门禁全绿）。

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

## 布局选型器（v2.15 加入拥挤度硬约束，`scripts/recommend-layout.mjs`）

不确定该用哪种 `layout` 时不要凭感觉，先跑纯 JS 选型（不起 xelatex、不联网）：

```bash
node scripts/recommend-layout.mjs ./ir.json --venue word-a4 --target-pt 8 --md
# 也支持 --json；代码里 import { recommendLayout } from "./scripts/recommend-layout.mjs"
```

- 候选：`spine-row`（`spine`+`RIGHT`+`compact`）、`lanes-h`、`spine-down`、`serpentine(wrapCols=3)`；每个候选实跑 `layoutIR` + `exportTikZ` 取实测 `labelPt`、交叉/弯折/重叠与拥挤度。
- **拥挤度（v2.15 新增，每个候选 ranking 都带）**：`labelPt`、`corridorSlack`（缩放后走廊总余量 pt）、`minGapPx`/`minGapPt`、`density`、`crowded`、`crowdReasons`。判拥挤（任一命中）：`labelPt < 8.2pt`、`minGapPt < 6pt`、`corridorSlack / 版心宽 < 4%`。**拥挤候选不得入选**；全部候选都拥挤时才在拥挤池里择优并写明「建议换更宽版心」。结构锁（如三容器等大框 → `lanes-h`）仍在但只在非拥挤池内生效。
- 评分：`labelPt×10 + 结构适配 − crossings×120 − bends×8 − maxBends×10 − overlaps×10000`，非拥挤优先于得分为主序。
- 返回 `recommended.irPatch`（直接合并回 IR 即可）、`minRowWidthPt`（保持一条横排达标所需最小版心宽）与 `suggestedVenueForOneRow`、`allCrowded`。
- **v2.15 实测参考**：Linux RAS 8 节点（3 容器 3/2/3）在 `word-a4` / `word-a4-25` / `word-a4-narrow` 均推荐 **`lanes-h`**（选择器口径 labelPt 9.0 / 9.5 / 9.5，真实构建 8.75pt / Critic 96.8）；`serpentine` 三版心均 6.0pt 判拥挤；v2.14 单容器一条横排原型在 word-a4（6.75pt）与 a4-25（7.75pt）都被判拥挤，改推 `spine-down`（9.5pt）；4 站小线性链仍推 `spine-row`（9.5pt，未误伤）。

## 三类图 IR 写作建议（避开返工）

1. **分层架构**：每个节点归属一个 `container`；`containers` 顺序严格按业务阅读方向排（用户 → 接入 → 核心 → 执行 → 数据底座）；主链路用 `main` 实线自上而下，反馈回路用 `style: "aux"` 虚线（TALA 自动走外侧通道）。同层卡片之间无真实流向关系时**不要**硬画连线（硬画同层非相邻边会绕大圈）。
2. **流程图**：`kind: "flowchart"`；开始/结束写 `kind: "start"` / `"end"`；判断节点写 `kind: "decision"`（菱形内自动配问号图标，label 写「任务完成？」等短问句）；回环边 `style: "aux"` 带短 label（「否」或「否 · 继续循环」）。
3. **时序图**：`kind: "sequence"`；节点只写 `id, label, icon`（不要放 `containers`）；`edges` 按时间顺序排列；返回/异步消息写 `style: "aux"` 灰色虚线，调用消息默认 `main` 实线。消息标签建议 ≤12 个汉字宽，程序会自动加宽生命线间距避免标签互相碰撞。

## 常见 IR 错误与预检信息

- `节点 xx 小注过宽（超过约 14 个汉字宽）` → 缩短 `note` 文案，不要缩字号。
- `边 eXX from/to 不存在` → 检查 id 拼写，连线引用的必须是在 `nodes` 中声明过的 `id`。
- 构建重试 4 轮仍失败（`qa-report.json` 报标签无合法空位或交叉多） → 减少跨多层的长连线、去掉非必要交叉边、或显式增大 `gapLayer`（如 96~112）后重跑。
