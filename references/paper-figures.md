# 学术论文架构图与配图完全指南（`style: "paper"`，v2.7）

本指南是 `feishu-board-studio` 画**学术论文 Figure 1 / 方法架构图 / 模型解剖图 / 基线对比图 / 技术路线图**的权威规范。规则不是“凭感觉好看”，而是综合提炼自：

- **FigGenie**（MIT）：3,528 篇 ICLR/ICML/NeurIPS/CVPR/ACL/AAAI 2023–2026 Figure 1、3,274 张设计首图、2,470 张矢量 SVG 实测统计，以及 16,105 张系统顶会插图中的 20 种架构模板；
- **PaperBanana / PaperVizAgent**（Google Cloud AI Research & 北大，arXiv:2601.23265，Apache-2.0）：四维评价（Faithfulness / Conciseness / Readability / Aesthetics）、两级决策与 Critic 迭代闭环；
- **Google NeurIPS 2025 Diagram Style Guide**："Soft Tech & Scientific Pastels"、圆角给流程/直角给数据、无衬线标签 vs 衬线斜体数学变量、数据流与梯度流分线型；
- **TikZ / LaTeX 印刷物理**：按会场 pt 版心宽度作图、标签字号 ≥6pt、原生 `$...$` 数学排版。

（第三方规则与阈值出处及许可证全文见仓库根目录 `THIRD_PARTY_NOTICES.md`。）

---

## 0. 一张论文图的完整交付与四条产线

执行 `node scripts/build-diagram.mjs ir.json --out-dir out`（`style: "paper"` 自动启用）后，一次构建产出：

| 文件 | 内容 | 什么时候用 |
|---|---|---|
| `diagram.svg` / `diagram.png` | **飞书画板原生可编辑** SVG 与高清 PNG（LaTeX 公式已渲染为矢量轮廓） | 画进飞书画板讨论、组会汇报、直接预览结构 |
| `figure.tex` | **干净可 `\input{}` 的 TikZ 片段**（`\begin{tikzpicture}...\end{tikzpicture}`，原生 `$...$` 公式） | 放进 LaTeX 论文，与正文同字体、公式可搜索可改 |
| `figure.pdf` | **真实 LaTeX 引擎编译出的单页无白边矢量 PDF**（本机有 `pdflatex`/`xelatex` 时自动生成） | 直接 `\includegraphics{figure.pdf}` 进 Overleaf / LaTeX（精确会场 pt 宽度，字号 6~9pt，零超框） |
| `figure-preview.png` | `figure.pdf` 经 Ghostscript 渲染的预览（构建加 `--preview-png`） | 检查真实 LaTeX 排版效果（而非只看 SVG） |
| `diagram.pptx` | **原生可编辑 PowerPoint**（原生形状 + 原生文字 + 原生连接线箭头） | 组会答辩、开题 PPT、手改微调（**默认不覆盖已存在文件**，保护手改） |
| `paper-critique.json` | Paper Critic 两级评分、印刷尺寸预测、改进建议、8 条目检清单 | Agent 自迭代改图 + 作者核对 |
| `layout.json` / `qa-report.json` | 布局坐标与四重门禁报告、忠实性台账 | 换会场一键重导出、排查问题 |

> **一句话工作流**：先用 IR 把方法结构与数据流讲准 → 构建出画板图四重门禁全绿 → **必须亲自 `ViewImage` 目检 `diagram.png` 与（若生成）`figure-preview.png`** → 用 `paper-critique.json` 的 `suggestions` 做一轮精修 → 进 LaTeX 用 `figure.pdf` 或 `\input{figure.tex}`，答辩手改用 `diagram.pptx`。

---

## 1. 先判断图种：顶会 Figure 1 的 8 大类型（`paperKind`）

FigGenie 对 3,274 张设计首图的聚类：**58% 的好图同时属于 1~2 种类型**。在 IR 里写主类型 `paperKind`（影响 Critic 的节点预算、宽高比期望与建议），先判断主类型再选骨架：

| `paperKind` | 主类型占比（any 占比） | 读者任务与一眼识别线索 | 推荐 `layout` 与参数 | 常用图元 |
|---|---|---|---|---|
| `model-anatomy` | **27%**（41%） | 看清模型由什么组成、新模块插在哪、谁冻结谁训练；编码器/解码器/MLP/Head/Loss 命名，常带公式（78%）、圆圈算子（63%）、token 条（50%）、**66% 无图标** | `spine` + `direction:"RIGHT"`（端到端/多分支融合）；`dual-column`（Transformer 双柱）；`unet`（U 型编解码）；双层 `containers` 阶段框 | `tensor`、`trapezoid`、`tokens`、`op`（⊕/⊗）、`state`（雪花/火焰）、`math`/`$...$` |
| `stage-pipeline` | **26%**（44%） | 跟着有序阶段走（2~5 个带标题阶段、交接物命名如 dataset / checkpoint / pseudo-labels、62% 从左到右、常带编号） | `layout:"spine"`, `direction:"RIGHT"`, `spine:[容器id或节点id...]`；交接物写边 `label` | 阶段 `containers`（加 `tag:"1"` 或编号进 `label`）、`pill` 输入输出 |
| `side-by-side-contrast` | **22%**（30%） | 用**同一视觉语法**对比替代方案：镜像泳道 / `(a)(b)(c)` 面板、共享输入重复出现在各泳道头部、**prior 在前 ours 在后（76%）**、行尾 ✓/✗ 裁决 | `layout:"contrast"` + `lanes`（或每泳道一个 `containers`），`paperTheme:"verdict"` | `containers[].tag`（`"(a)"`）、`verdict:"good"/"bad"`、`focus` 只给差异模块 |
| `concept-schematic` | **10%**（21%） | 把抽象概念讲清楚（流形、嵌入空间、推导链、形式化对象），**少方块**（中位仅 4 个标注框）、公式多（64%）、白底为主（75%） | 不强制 `spine`，`layout` 省略（ELK 寻优）或 `grid`；`paperTheme:"grayscale"` 或 `"neurips"` | `op` 圆变量、`math` 公式、自由注记、细连接线 |
| `scope-overview` | **5%**（10%） | 地图式总览（benchmark 覆盖域、数据集类别、taxonomy），等大卡片网格、分类色 | `layout:"grid"` + `gridCols: 3/4`（按 `containers` 分组） | 等大卡片、`note` 放真实数值（样本数/域数） |
| `contribution-mosaic` | **4%**（5%） | 贡献拼盘（每项贡献一个 tile：模型 / 数据 / 结果数字 / 小样例，57% ≥4 面板，几乎无跨块流程箭头） | `layout:"grid"` + `gridCols: 3`，`paperKind:"contribution-mosaic"` | 等大卡片、`focus` 最多 1~2 个亮点 |
| `worked-walkthrough` | **3%**（16%） | 看一个具体例子每步变成什么样（同一对象重画 3 次以上、真实或 toy 数值、步骤编号） | `layout:"spine"`, `direction:"RIGHT"`，给每步一个简短标签 | `tokens`（状态序列）、方框 `note` 放真实片段、步骤数字写进 `label` 前缀如 `"1. Extract"` |
| `actor-interaction` | **3%**（7%） | 谁和谁交互（Agent、User、Environment、Tool），**83% 多图标**，角色色区域、循环消息箭头 | `layout:"spine"`（带反馈边自动走下方车道）或省略 `layout` 用 ELK，`paperTheme:"neurips"` | **这里显式写 `icon`**（robot/user/tool/database/message），角色 `containers` |

---

## 2. 印刷物理硬规则（Must 级，不可违背）

### 2.1 会场版心宽度（`venue` + `column`）

| `venue` | 模板 | 全宽 `column:"double"`（默认） | 单栏 `column:"single"`（仅双栏会议有意义） |
|---|---|---:|---:|
| `neurips` | 单栏 | **396 pt** | —（按 396） |
| `iclr` | 单栏 | **396 pt** | —（按 396） |
| `icml` | 双栏 | **486 pt** | **234 pt** |
| `cvpr` | 双栏 | **495 pt** | **237 pt** |
| `acl` | 双栏 | **454 pt** | **219 pt** |
| `aaai` | 双栏 | **504 pt** | **239 pt** |

- **89% 的好图铺满版心宽度**（全宽占比中位 1.01，宽度带 0.85~1.08 倍）；“比单栏宽、又比全宽窄一截”是最弱的尺寸形态。纵向单栈解剖图（如 Transformer 单柱堆叠）适合 `column:"single"`；横向多阶段图用全宽。
- **字号地板 6pt**（FigGenie 铁律：好图实测最小字 4.5pt 是差信号、不可模仿，72% 的记录把“字太小”列为缺点）。本 Skill 的 TikZ/PDF 导出器默认模块标签 **7.5pt 起自适应**（放不下时在 ≥6pt 内寻优），注释/边标签 **≥6pt**，绝不缩到 6pt 以下。
- **高度与宽高比**：好图高度中位 **198pt**（p25 164 / p75 240 / p95 317）；宽高比中位 **2.24**（p25 1.8 / p75 2.7）。线宽中位 **0.47pt**（我们导出主箭头 0.52pt、描边 0.5~0.55pt，与实测一致）。
- 画布高度遵循内容（FigGenie 原则：要密度就加内容，不要缩字号）。画板内字号硬约束 ≥14px 只作用于飞书画板；导出的 `figure.tex`/`figure.pdf` 会按**分段单调坐标重映射**重排间距并采用真实 pt 字号，使 396pt 版心下的 PDF 高度落在约 130~330pt 甜区，同时数学上保持正交、容器包含与不交叉拓扑。

### 2.2 飞书画板字形白名单与 LaTeX 公式（v2.6 实测）

我们实测了飞书 `whiteboard-cli` 字体渲染，发现 **`₀₁₂ₙₜᵢ` 等 Unicode 下标、`⊗`、`∇` 会渲染成豆腐块 `□`**，`↔` 会变成突兀的蓝色 emoji！为此：

- **硬门禁 `unsupported-glyph`**：`<text>` 里出现上述字符直接报错，并给出修复建议。
- **画板纯文本安全符号**：`⊕ ⊙ × ÷ → ← ↑ ↓ ⇒ ⇐`、希腊字母（`α β γ θ λ μ π σ φ` 等）、`∑ ∏ ∫ ∞ ≈ ≠ ≤ ≥ ± √ ∂`、`✓ ✗ ★ ☆ ① ② ③`、`…`。
- **正确写公式姿势（推荐）**：在 `label` / `note` / 边 `label` 中直接写 `$...$` 行内 LaTeX 数学，或用节点 `math` 字段写纯公式：
  - `label: "Input $x_t$"` → 画板里 `"Input"` 为黑体无衬线，`x_t` 自动是 **Computer Modern 衬线斜体 + 真下标**；`figure.tex` 里直接输出原生 `Input $x_t$`。
  - `math: "\\mathcal{L}_{\\mathrm{CE}}(\\theta)"` → 卡片第二行独立公式，画板里是矢量路径轮廓，TikZ 里直接 `$\\mathcal{L}_{\\mathrm{CE}}(\\theta)$`。
  - `op` 节点写 `symbol: "⊗"` 或 `symbol: "\\otimes"` → 圆内自动画真正的 $\otimes$ 矢量符号（不会变 `□`）。
- **公式简洁纪律**：公式是标签不是装饰（FigGenie formulas.md）：图里写缩写符号（如 $\hat{J}$、$K,V$），完整期望展开留给正文；公式字号与周围标签一致，**绝不为塞进小框而缩小公式**（我们的导出器宁可保证框宽适配公式，也不压缩公式字号）。JSON 中反斜杠请写双反斜杠 `"\\frac{a}{b}"`（本 Skill 内置了容错修复，能自动挽回被 JS/JSON 转义吞成 TAB 的 `\t` 或丢反斜杠的 `mathcal{`）。
- **为什么公式在飞书里特别清晰**：MathJax 默认输出的 `<g stroke="currentColor" stroke-width="0">` 会被飞书渲染器忽略零线宽而加粗描边、填死 `θ` 内孔；我们在渲染前强制 `stroke="none"` 并将分数线 `<rect>` 转为 `<polygon>`（防止被当成重叠节点），实测画板 `0 error / 0 warning` 且字形锐利镂空。

---

## 3. 色彩与线型：五套学术色板 + 语义线型

`paperTheme` 可选五套（也可用别名 `paperPalette`）：

| `paperTheme` | 来源与风格 | 何时选 | 关键色值 |
|---|---|---|---|
| `neurips`（默认） | Soft Tech & Scientific Pastels 低饱和淡彩 + 暖杏焦点 | 通用 AI 方法图、多模块网络 | 蓝 `#E6F1FD`、奶油 `#FBF4E4`、薄荷 `#E4F5EC`、淡紫 `#F0ECFA`、岩灰 `#F3F5F7`、焦点 `#FEF3E2`/`#C2610C` |
| `office` | FigGenie AI 语料第一色板家族 `office-pastel`（39% 记录像 Office 色系；42% 好图在 PPT 里画） | 想要地道“顶会作者 PPT 手绘感”的流水线/模型图 | `#DEEBF7` / `#FFF2CC` / `#E2F0D9` / `#D9D2E9` / `#FBE5D6`，描边 `#5B9BD5` 等 |
| `state` | `frozen-trainable` 蓝训灰冻杏新 | **冻结 vs 训练 vs 新增模块**对比（如 LoRA、Adapter、VLM 微调） | 可训练蓝 `#DEEBF7`、冻结灰 `#E7E6E6`、新模块杏 `#FBE5D6`；**同时画雪花/火焰图标**（语料中蓝/灰含义分裂，必须给图形 key） |
| `verdict` | `verdict-contrast` 灰 prior、蓝 ours、红✗绿✓ | 基线对比、消融对比（`layout:"contrast"`） | prior `#F2F2F2`、ours `#DEEBF7`/`#4472C4`、错误红 `#B91C1C` ✗、正确绿 `#15803D` ✓ |
| `grayscale` | 黑白打印安全灰度 + 单学术蓝焦点 | 理论论文、基金本子、黑白打印技术路线图 | 灰底 `#F4F5F7`、焦点 `#E8F0FE`/`#2563EB` |

节点可用 `colorRole` 指定语义色：`"blue"` / `"cream"` / `"mint"` / `"lavender"` / `"neutral"`（别名 `purple`→lavender、`green`→mint、`yellow`→cream、`gray`→neutral、`peach`→neutral 等）。

**线型语义（`edges[].style`）**：
- `"main"`（默认）：深灰细实线（`#334155`，1.7px）→ **前向主数据流**；
- `"aux"`（或 `"skip"` / `dashed: true`）：灰细虚线（`5 4` 间隔）→ **残差 skip / 可选分支 / 辅助流**；
- `"grad"`（或 `"gradient"` / `"loss"`）：赭色细点线（`#B45309`，`2.5 3`）→ **梯度反传 / 监督损失流**（避免 NeurIPS 指南点名的“数据流与梯度流同线型”歧义）；
- `"link"`：学术蓝实线（`#2563EB`）→ **需强调的连接 / 模态链路**。

**图例纪律（FigGenie 数据：41% 的好图被批的第一缺点是“颜色/线型没解释”）**：
- **Auto-Legend**：`paper` 下若没写 `legend`，系统自动根据是否用了 `focus`、`state`（冻结/训练）、`aux`、`grad` 生成 ≤4 项精炼图例并放在图上方（布局自动预留位置，按当前色板精确取色）。
- 若显式写 `legend`，支持三种样例形式：
  - 色块样例：`{ "label": "本文方法", "role": "focus" }` 或 `{ "label": "编码器", "color": "#E6F1FD", "stroke": "#5B8DEF" }`（`role` 可选 `"focus"` / `"main"` / `"aux"` / `"grad"`，自动跟随色板色）；
  - 线样图例：`{ "label": "Skip", "dashed": true, "color": "#64748B" }` 或 `{ "label": "主数据流", "lineStyle": "solid", "swatch": "line", "color": "#334155" }`（写 `dashed` 或 `lineStyle` 或 `swatch:"line"` 任一即为线样，不会画成方块）；
  - 图标图例：`{ "label": "Frozen", "icon": "snowflake", "stroke": "#475569" }`、`{ "label": "Trainable", "icon": "fire", "stroke": "#C2610C" }`。
- 若同时用了 `aux` 与 `grad` 两种虚线，图例要分别解释（Critic 会检查并提醒）。

---

## 4. 节点图元与属性全表

| 图元 `kind` / 属性 | 画法与画板兼容实现 | 尺寸与文字规则 |
|---|---|---|
| 普通模块（省略 `kind` 或 `"card"`） | 圆角矩形 `rx=8`。**默认纯排版无图标**（anatomy 66% 无图标，更像顶会论文）；只有显式写 `"icon": "cpu"` 才画左侧单色 IconPark 图标 | 第一行 16px 600 标题（支持 `$...$`），第二行 `note`（14px）或 `math`（LaTeX 矢量公式，高度按公式实测自适应） |
| `start` / `end` / `pill` | 全圆角胶囊（rx = h/2）：输入奶油色、输出薄荷色（grayscale 统一灰白） | 适合输入、输出、阶段胶囊 |
| `op` | 正圆（`rect rx=w/2` 画板识别为节点），白底深灰边，豁免图标门禁 | `symbol` 默认 `+`；安全符号 `+ ⊕ ⊙ ×` 直接画字，`⊗` / `\otimes` 等走 MathJax 矢量轮廓；圆圈变量也可写 `symbol:"z"` |
| `tensor` | **2.5D 特征图块**：正面直角 `<rect data-box>` + 顶面与右侧面同色明度 `<polygon>`（7px 立体厚度，箭头落在立体块外轮廓上），`stack`/`repeat` 加底部层叠线 | `label`（如 `"ConvBlock 1"`）+ `dims`（如 `"64×64×64"`，未写 `dims` 用 `note`） |
| `trapezoid` | 梯形模块（`anatomy` 33% 使用）：`<polygon data-shape="trapezoid">` 正交外接盒做门禁碰撞盒、梯形 4 角做多边形内文字检查 | `taper: "right"`（默认，左宽右窄 = **编码器/降维**）或 `"left"`（左窄右宽 = **解码器/升维**，也接受 `"widen"` / `"narrow"`） |
| `tokens` | token/向量/补丁方格条（`anatomy` 50% 使用）：单外框 `<rect>` + 等宽分隔线 + 格内居中文字（零矩形重叠） | `tokens: ["p1","p2","…","pN"]` 或 `["$w_1$","$w_2$","$w_T$"]`；**超过 9 项自动折叠为前 4 + `"…"` + 后 4**；所有格严格等宽 |

**右上角角标（一角一标不叠字，按优先级显示其一）**：`verdict`（`"good"` 绿✓ / `"bad"` 红✗ / `"star"` ★，纯矢量折线） > `state`（`"frozen"` 雪花 / `"trainable"` 火焰矢量图标） > `badge`（自定义短文本如 `"LoRA"`、`"New"`） > `stack`/`repeat`（`×N` 重复计数；`stack: 32` 或 `repeat: 32` 自动写成 `"×32"`）。`stackLabel`/`stack` 在卡片底部或右侧还会画错位层叠线表现“一叠”。

**焦点配额**：`paper` 范式自动把 `focus: true` 限制为**最多 2 个**（超出的静默降级为普通色），因为“浅色底中唯一一处强强调”才是顶会强调惯例（47% 好图）。

---

## 5. 五大布局骨架与最小可复制 IR

### 5.1 横向/纵向主干总线 `layout: "spine"`（流水线 `stage-pipeline`、端到端 `model-anatomy`、技术路线图）

- `spine: [...]` 显式指定主链顺序（元素可为节点 id 或容器 id；容器内多个成员在同一站竖向排布，站中心对齐同一根水平中轴 `spineY`，`maxDeviation = 0`）。
- **连线分类自动布线**：
  - 相邻站 1 对 1：同高水平直连，否则走廊正交折线；多对 1：垂直汇流母线（支线无箭头接母线，主线带箭头进卡，标签只挂主线不重复）；1 对多：垂直分配母线扇出。
  - 向前跨站跳跃（残差 skip）→ **上方旁路车道**；向后反馈 → **下方反馈车道**（步距 40px，多车道标签永不穿字）。
  - **未写进 `spine` 的侧挂节点**：自动放在其连接目标的**下方留白区**用短垂线汇入/引出，**不会插进主轴两站之间把主链挤上旁路**。
- **科研忠实性契约**：`paper` 默认 `allowAutoEdges = false`（相邻站没写边绝不自动补边）、`allowTransitiveReduction = false`（绝不自作主张删掉“冗余”直连边——论文里的残差边往往就是核心贡献！）。所有业务连线必须来自 IR 的 `edges`（`qa-report.json` 的 `fidelityLedger` 报告 `autoEdgesAdded: 0`）。

```json
{
  "style": "paper", "paperTheme": "neurips", "layout": "spine", "direction": "RIGHT",
  "paperKind": "stage-pipeline", "venue": "neurips",
  "containers": [
    { "id": "s1", "label": "Data Synthesis", "tag": "1" },
    { "id": "s2", "label": "Verification", "tag": "2" },
    { "id": "s3", "label": "Training", "tag": "3" }
  ],
  "nodes": [
    { "id": "gen", "label": "Generator", "container": "s1" },
    { "id": "flt", "label": "Verifier", "container": "s2" },
    { "id": "trn", "label": "Policy LLM", "container": "s3", "focus": true, "stack": "4" }
  ],
  "spine": ["s1", "s2", "s3"],
  "edges": [
    { "from": "gen", "to": "flt", "label": "candidates" },
    { "from": "flt", "to": "trn", "label": "verified" },
    { "from": "trn", "to": "flt", "label": "hard cases", "style": "aux" }
  ]
}
```

### 5.2 U 型编解码骨架 `layout: "unet"`（U-Net、分割、扩散去噪骨干、特征金字塔）

- `uLeft`：左臂节点 id，**从上到下**（浅层大分辨率在上，深层在下）；`uRight`：右臂节点 id，**从上到下书写**（`uRight[0]` 自动与 `uLeft[0]` 同一水平线镜像对齐）。
- `uBottleneck`：底部瓶颈节点 id（放在两臂下方中央，与左臂末层 `L` 形汇入、右臂末层 `L` 形引出，对称各 1 弯）。
- 同层横向 skip（如 `e3 → d3`）自动画成**纯水平直线**；跨层 skip 走中央走廊独立垂直车道。
- 与 `uLeft[0]` 相连但未列入臂的外部输入节点自动放左臂顶左侧；与 `uRight[0]` 相连的外部输出节点自动放右臂顶右侧（同高水平进出）。
- `uLabels: ["Encoder", "Decoder"]` 自定义左右臂上方区域标注（默认 `"Encoder"` / `"Decoder"`；若节点已放进容器则不重复写区域字）。

```json
{
  "style": "paper", "layout": "unet", "uLeft": ["e1", "e2"], "uRight": ["d1", "d2"], "uBottleneck": "b",
  "uLabels": ["Encoder", "Decoder"], "venue": "cvpr",
  "nodes": [
    { "id": "e1", "kind": "tensor", "label": "Enc 1", "dims": "64×64×64" },
    { "id": "e2", "kind": "tensor", "label": "Enc 2", "dims": "32×32×128" },
    { "id": "b", "label": "Latent", "math": "z" },
    { "id": "d2", "kind": "tensor", "label": "Dec 2", "dims": "32×32×128" },
    { "id": "d1", "kind": "tensor", "label": "Dec 1", "dims": "64×64×64" }
  ],
  "edges": [
    { "from": "e1", "to": "e2" }, { "from": "e2", "to": "b" }, { "from": "b", "to": "d2" }, { "from": "d2", "to": "d1" },
    { "from": "e2", "to": "d2", "style": "aux", "label": "concat" }, { "from": "e1", "to": "d1", "style": "aux" }
  ]
}
```

### 5.3 双柱编码-解码 `layout: "dual-column"`（Transformer 编解码、双塔检索、教师-学生对比）

- `columns: { left: [...], right: [...] }` 按**数据流顺序**填写节点 id：`flow: "up"`（默认）数组第 0 个放最下方（自下而上阅读，经典 Transformer）；`flow: "down"` 第 0 个放最上方。
- 未显式给 `columns` 时，按前两个 `containers` 的成员顺序分列；两列行中心共享同一栅格水平对齐。
- **连线规则**：同列相邻层垂直直连（不穿中间节点）；同列跨层残差走**该列容器外侧**（左柱走 Encoder 虚线框左外侧，右柱走 Decoder 框右外侧，互不交叉）；左→右跨柱同源 ≥2 条边（如 K/V 送入多层交叉注意力）自动用**容器间走廊的垂直分配母线 + 水平带箭头支线**（保留原边 id 与标签，K/V 标签直接写 `"$K, V$"`）；右→左跨柱走底部反馈通道。
- 列标题：未给容器时取 `colLabels` / `uLabels`（默认 `"Encoder"` / `"Decoder"`）。

### 5.4 镜像泳道对比 `layout: "contrast"`（Baseline vs Ours、消融、方案对比）

- `lanes: [["b1","b2","b3"], ["o1","o2","o3"]]` 每条数组是一条泳道从左到右的节点 id；也可省略 `lanes` 直接给 `containers`（每个容器成员按 IR `nodes` 顺序作为一列）。
- **所有泳道共享完全相同的列 x 栅格与面板外框宽度**（列严格对齐，读者一眼看到第几列变了）。
- 面板标题与字母：给 `containers` 写 `tag: "(a)"`、`label: "Baseline"` 与 `tag: "(b)"`、`label: "Ours"`（`paper` 下容器若设 `panel: true` 画实线方角面板框，默认泳道已自动用方角面板样式）。**prior 放第一泳道，ours 放最后一泳道**（语料 76% 惯例）。
- 泳道内相邻列纯水平直连；跨列跳跃走该泳道下方的独立水平通道槽位（按跳跃数撑开泳道间距，不叠线）；跨泳道关系线走右侧外走廊。
- 行尾裁决：在结果节点上加 `verdict: "good"`（绿 ✓）或 `"bad"`（红 ✗）；核心差异模块加 `focus: true`，`paperTheme: "verdict"` 自动给 prior 灰、ours 蓝。

### 5.5 等宽卡片网格 `layout: "grid"`（贡献马赛克、范围总览、矩阵变体）

- `gridCols` 指定列数（默认自适应 3 列左右）；同一网格内所有节点卡片自动放大对齐到统一的槽位宽高（FigGenie `equal-size cards` 同语法规则）。
- 按 `containers` 分组纵向排列（每组带方角面板标题）；少量相邻横向/纵向边直接正交直连，标签自动避线。
- 网格/马赛克类图的箭头本来就该少（FigGenie `scope-overview` 箭头中位数仅 2 个）：**不要给马赛克硬拉满交叉连线**。

---

## 6. Paper Critic 两级评审与多候选自动寻优

### 6.1 评分框架（`paper-critique.json`）

严格对应 PaperBananaBench 的**两级决策**（不是四维简单平均）：

- **Tier 1（底线门槛）**：
  - 外部四重硬门禁全绿：自研静态几何 + Chromium 像素遮挡/DOM 实测（**strict：0 error 0 warning**）+ `validate-diagram.mjs`（0/0）+ 飞书官方 `whiteboard-cli --check`（`textOverflow`/`nodeOverlap`/`textOcclusion` 全 0）；数学矢量组也纳入了容器归属、文字碰撞、边标签距离检查。
  - Critic Tier 1 内部结构红线：连线交叉 < 4（“意面线”红线）、节点零重叠、连线不穿非端点模块。
  - **证据溯源红线（v2.7，Agent2Figure）**：`evidencePolicy:"strict"` 下每个节点与每条连线都必须有 `evidence:"explicit"|"derived"` 与 `source`，否则记 `evidence-missing` 否决。防的是「模块瞎编、连线反了」这类几何检查抓不到的内容错误。
- **Tier 2（排名打分，满分 100）**：
  - **简洁性 Conciseness（35 分）**：文字词数克制（英文词数 + 中文折半；>12 词扣分，>15 词记入 `concisenessRedFlags` 严重长句红旗）、标签平均宽度不臃肿、模块数符合对应 `paperKind` 的 `node_budget`（FigGenie q3/p90）、非“裸骨架”（FigGenie `ai.bare`：≤5 个模块且文本项过少时建议补真实维度/样本/公式，而非无脑吹“越简单越好”）。
  - **美观度 Aesthetics（65 分）**：
    - 走线质量 24 分（平均弯折、≥4 弯折的复杂线、非直线回绕长度、交叉每条重扣 7 分）；
    - 比例与印刷尺寸 16 分（对照图种/引擎宽高比期望带、`venue` 版心下折算高度是否落在好图 110~330pt 甜区）；
    - 对齐与平衡 12 分（行列共享对齐比例、质心偏移、避免“大框里漂小内容”的低填充率）；
    - 语义编码与强调 13 分（焦点配额 1~2 个、形状种类克制防 shape zoo、线型/状态编码有图例或直接标签解释、公式规范）。

### 6.2 构建器如何自动选最好的图

`build-diagram.mjs` 对 `style: "paper"` 走专用 `paper-builder` 闭环（其它风格走原有稳定构建路径）：

1. **候选计划**：尊重作者显式指定的 `layout` 与主阅读方向（绝不擅自 `directionFlip`），只在同骨架内探索 `gapLayer`/`gapNode` 间距档位（如 `×1`、`×0.86`、`×1.16`、`×1.34`；未指定骨架时同时比较 `auto`（TALA/ELK）、`spine` 主干与 `elk`）。
2. **阶段一快筛**：对每个候选跑布局、渲染、`legacy validate`、`whiteboard-cli --check` 与 Critic 初评；漏标签、穿节点或门禁不过的直接淘汰（不浪费精验时间）。
3. **阶段二精验**：按 Critic 分从高到低取前 3 名跑完整 Chromium DOM 严格门禁 + 画板 PNG 渲染；有 ≥88 分的全过候选即提前收束，否则选全过候选中分最高者。
4. **原子发布**：全部通过后一次性原子替换 `diagram.svg/.png`、`layout.json`、出版导出文件、`paper-critique.json`、`qa-report.json`。**全部失败时不覆盖目录里原有的合格好图与旧 `qa-report.json`**，只写 `qa-failure.json`（附 `supportedFixes` 和每次尝试的几何问题）。

### 6.3 Agent 的 Critic-Refiner 自迭代 SOP（必须执行）

PaperBanana 消融实验表明 Critic 迭代带来显著提升（Overall 51.8→60.2）。我们的 Agent 拿到结果后按以下闭环执行，**不要只跑一遍就交差**：

1. 读 `qa-report.json`（确认 `ok === true`、门禁 0/0、`fidelityLedger` 没有意外补边/删边）。
2. 读 `paper-critique.json`：看 `tier2.total`、`suggestions`（前 3 条优先改）、`concisenessRedFlags` 与 `publication`（`pdf.fitViolations` 应为空，`tex.minFontPt` 应 ≥6）。
3. **亲自 `ViewImage` 目检** `diagram.png`（有 LaTeX 环境且加了 `--preview-png` 时同时看 `figure-preview.png`），对照文件内 `visualReviewChecklist` 8 条逐项过一遍：
   - 5 秒内能否找到唯一最醒目的核心创新点？
   - 图例、虚线、雪花/火焰、⊕/⊗ 的含义是否都在图内解释清楚（不靠猜）？
   - 箭头方向是否忠于方法（没有被误读成反向流）？需要的关系是否都显式画了箭头？
   - 对比图是否同语法、列对齐、prior 在前 ours 在后？
4. 按建议修改 IR（如：标签超宽就改短名词或放进 `$...$`、图例缺 `grad` 就补 `{ "label": "Gradient", "role": "grad" }`、横向过宽就拆两行或把侧挂放下方）→ **重跑构建**。因为原子保护，新图只有比旧图更合规才会覆盖旧图。
5. 读 `evidenceAudit`（`explicit/derived/missing` 计数、`coverage`、`uniqueSources`）与 `perceptualAudit`（SciFig-Eval 确定性启发式：画布利用率、留白均衡、数据墨水比、对齐一致性、无重叠、色相克制、可选实测字号一致性 / WCAG 对比度由几何门禁负责；`overall` 仅作诊断，不参与 100 分排名）。

### 6.4 元素级证据溯源（v2.7，吸收 Agent2Figure AAAI 2027）

写论文 IR 时给每个模块和每条连线标注出处，投稿前开 `evidencePolicy:"strict"` 做全量防幻觉检查：

```json
{
  "style": "paper", "evidencePolicy": "strict",
  "nodes": [
    { "id": "enc", "label": "ViT Encoder", "state": "frozen", "evidence": "explicit", "source": "§3.1, frozen CLIP ViT-L/14" },
    { "id": "proj", "label": "Projector", "focus": true, "evidence": "derived", "source": "§3.2 Eq.(2) MLP projection" }
  ],
  "edges": [
    { "from": "enc", "to": "proj", "label": "$H_v$", "evidence": "explicit", "source": "§3.2" }
  ]
}
```

- `explicit`：原文明确写出的模块/数据流；`derived`：由原文公式或方法描述直接推导；`missing` / 未标注：无出处，strict 模式硬否决。
- `evidence`/`source` 只作为元数据进入 `evidenceAudit`，不改变画面；Tier 2 总分与 100 分制保持不变。

### 6.5 多轮改图防漂移 / 防遗忘（v2.7，吸收 PaperBanana-Interact / CRAFTER）

论文配图几乎必然经历多轮修改。基线上一版 `layout.json` + `paper-critique.json`，每轮把诉求写成结构化 `requirements.json`（完整字段见 [`ir-schema.md`](./ir-schema.md)）：

```bash
node scripts/build-diagram.mjs ir.json --out-dir ./out/fig1 --requirements requirements.json
# 或只启用基线全量保留 + 质量漂移检测（阈值默认 3 分）
node scripts/build-diagram.mjs ir.json --out-dir ./out/fig1 --preserve-baseline
```

- **遗忘检测**：基线节点/边集合与 `must-keep` 断言逐一核对；丢失则判失败。
- **漂移检测**：Critic 分数相对基线下降超过 `driftThreshold` 即判失败。
- **约束检测**：`maxCrossings`、`maxNodes`、`minCriticScore`、`minEvidenceCoverage`、`venue` 等。
- **历史最优回退**：任一回归失败则不覆盖既有 `diagram.svg` / `figure.pdf`，写 `revision-regression.json` 与 `qa-failure.json`；成功时追加 `edit_log.json` 类型化编辑记录。

---

## 7. 出版导出使用与常见问题

### 7.1 LaTeX 中使用 `figure.tex` 或 `figure.pdf`

- **直接插 PDF（最省事、保证零重排错位）**：`figure.pdf` 已经是按精确 pt 尺寸裁好单页的无白边矢量 PDF（数学字体已内嵌），直接：
  ```latex
  \begin{figure*}[t]
    \centering
    \includegraphics[width=\textwidth]{figure.pdf} % 已是精确 \textwidth 宽度，width= 可写可不写
    \caption{Overview of our method. ...}
  \end{figure*}
  ```
- **`\input{figure.tex}`（改字、换符号最方便）**：在导言区确保：
  ```latex
  \usepackage{tikz}
  \usepackage{amsmath,amssymb}
  % 若图中有中文，请用 xelatex 编译并在导言区加 \usepackage{ctex}（或 xeCJK）
  ```
  正文里 `\input{figure.tex}` 即可。片段内部用 `\begingroup ... \endgroup` 包裹颜色定义，**不会污染主文档颜色与宏命名空间**。若想让图中文字使用论文正文字体（Times/衬线等），默认片段就不强制改 `\familydefault`（跟随论文文档字体），公式始终为原生 LaTeX 数学。

### 7.2 换投稿会场一键重导出（不用重画白版图）

从 NeurIPS（396pt）改投 CVPR（495pt）或压成单栏图，直接对已有 `layout.json` 重导出：

```bash
# 改投 CVPR 全宽
node scripts/export-publication.mjs <输出目录>/layout.json --out-dir <新目录> --venue cvpr --column double

# CVPR 单栏宽（237pt）
node scripts/export-publication.mjs <输出目录>/layout.json --out-dir <新目录> --venue cvpr --column single
```

### 7.3 PowerPoint 手改与防覆盖契约

- `diagram.pptx` 每个模块是原生形状（圆角矩形/胶囊/椭圆/梯形/cube），文字是独立原生文本框（数学段 Cambria Math 斜体），折线按段拆成原生 `line` 形状、最后一段带原生三角箭头。打开 PowerPoint「开始 → 排列 → 选择窗格」，对象按 `n:<id> ...`、`edge:<id>:seg...`、`zone:<id>` 命名，方便定位。
- **手改保护**：当输出目录已存在 `diagram.pptx` 时，重新构建**不会覆盖它**（你可能已经在 PPT 里手改过！），而是另存为 `diagram.generated.pptx` 并在报告中提示。确认要用新图覆盖时加 `--force-pptx`（或在代码中传 `forcePptx: true`）。
- 注意 PPTX 是面向演示与手改的原生形状导出，复杂 LaTeX 公式在 PPTX 里写成 Cambria Math 可读 Unicode 文本（如下标 `₁`、希腊字母 `θ`、算子 `⊗`）；**投稿排版请用 `figure.pdf` / `figure.tex`**。

### 7.4 依赖与环境自适应（全部本地离线，无需任何 API Key）

- **MathJax**（`mathjax-full`，随 `npm install` 安装）：本地离线把 TeX 渲染为矢量 `<path>`。若用户没装，自动降级为安全 Unicode 文本并在 stderr 提示一次。
- **TikZ 导出**：零外部依赖，任何时候都生成 `figure.tex`。
- **LaTeX 编译 PDF**：自动查找 PATH 与常见 TinyTeX/TeX Live 安装目录下的 `pdflatex`/`xelatex`（含中文自动选 `xelatex` + `xeCJK`）。找不到时跳过 PDF 编译（`publication.pdf.skipped: true`），`figure.tex` 与画板图照常交付，绝不因此让整个构建失败。
- **PDF 预览 PNG**：自动找 TeX Live `rungs` 或 Ghostscript `gswin64c`/`gs`，有则渲染。

---

## 8. 顶会配图反模式速查（写图时逐条避雷）

| 反模式 | 语料证据（FigGenie） | 正确做法 |
|---|---|---|
| **Loud ink**（大面积高饱和/深色块、渐变、粗黑框、红横幅） | 好图 **0%** vs 差图 **31%** | 大色块一律浅 pastel（明度 ≈0.9），强色只点在 1~2 个核心贡献块与小标记上 |
| **Clip-art 当内容**（大机器人/地球/剪贴画代替方法本身） | 好图 6% vs 差图 23% | 图标最多在标签尺寸旁辅助说明；把真实 token、维度、中间产物画出来（`tokens`/`tensor`/`note`） |
| **Bare skeleton 裸骨架**（三五个大框两个字，大留白） | 文本项 ≤20 的图在差图占 **32%**、好图仅 **9%** | 补真实输入输出名、张量维度 `dims`、边上传输物标签、关键模块 `math` 表达（PaperBanana 消融也证明简洁≠空洞） |
| **Small content in a big frame** | 好图 1% vs 差图 6% | 收紧走廊与容器内边距，别让节点在大虚线框里漂着（Paper Critic 自动检测 `fillRatio`） |
| **Wall of text 墙式文字**（塞 prompt 全文/多行段落/表格） | 聊天转录当全图：好图 2% vs 差图 11% | 只引用最关键的一两行并用 `…` 省略；框内只写关键词 |
| **编码不给 key**（颜色/虚线含义只在图注里） | **41% 好图被批**（好图最普遍缺陷第一名） | 自动图例 / 显式 `legend` / 首条边直接写 label；冻结训练色必须配雪花火焰 |
| **靠位置暗示关系**（A 放 B 旁边不画箭头，靠读者猜） | **31% 好图被批** | 读者需要知道的关系就画 `edges` 箭头，不依赖布局位置或同名 |
| **所有重复块画 N 份** | FigGenie shape-zoo 反模式 | 画一份加 `stack`/`repeat`（`×N` 层叠）或放进 `×N` 容器 |
| **Unicode 下标直接打进画板文字** | 飞书实测 `x₁` → `x□` 豆腐块（触发 `unsupported-glyph`） | 写 `"$x_1$"` 行内公式，自动矢量 LaTeX 渲染 |
| **红绿是唯一区分信号**（色盲不友好） | 对比图色觉陷阱 | 同时给 ✓/✗（`verdict`）、形状/文字标签或图例文字说明 |

---

## 9. 复现与样张索引

仓库内置以下可直接运行和参考的论文 IR（位于 `evals/samples/` 与 `docs/examples/paper-*.png`）：

- `paper-mllm.ir.json`：多模态大模型解剖（冻结 ViT 梯形 + 雪花、Projector 核心焦点 + 公式、LLM `×32` 层叠、文本 token 从下方汇入、CE Loss 监督梯度流）；
- `paper-unet.ir.json`：U 型对称编解码 + 2.5D 特征图块 + 同层水平 skip 虚线 + 瓶颈公式；
- `paper-transformer.ir.json`：双柱 Encoder/Decoder `×6` 容器、自下而上堆叠、`×N` 对齐、容器外侧残差旁路、K/V 跨柱注意力；
- `paper-contrast.ir.json`：`(a) Baseline` vs `(b) Ours` 严格列对齐镜像泳道 + 跨列跳跃 + ✗/✓ 裁决；
- `paper-resnet.ir.json`：2.5D 特征图尺寸演进 + `⊕` 与 `⊗` 圆算子 + 上方 identity/shortcut 旁路虚线 + 梯度损失；
- `paper-mosaic.ir.json`：贡献马赛克 / 能力覆盖网格；
- 兼容保留：`paper-model.ir.json`（v2.5 横向多模态融合）、`paper-roadmap.ir.json`（纵向开题技术路线图，灰度+学术蓝）。
