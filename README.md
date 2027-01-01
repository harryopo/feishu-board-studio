<div align="center">
  <img src="./docs/banner.svg" alt="feishu-board-studio banner" width="100%" />

  <p><strong>声明式 IR 驱动、自动布局与四重硬门禁护航：架构 / 流程 / 时序图一键写入飞书原生节点，顶会论文配图一键产出 LaTeX 矢量 PDF / TikZ / 可编辑 PPTX</strong></p>

  <p>
    <strong>简体中文</strong> · <a href="./README.en.md">English</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/version-2.17.5-3B82F6" alt="version 2.17.5" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22C55E" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D20-339933" alt="Node >= 20" />
    <img src="https://img.shields.io/badge/paradigms-7%20styles-8B5CF6" alt="7 style paradigms" />
    <img src="https://img.shields.io/badge/paper-LaTeX%20PDF%20%7C%20TikZ%20%7C%20PPTX-E11D48" alt="Paper LaTeX PDF, TikZ, PPTX" />
    <a href="./tests/test-quality-gates.mjs"><img src="https://img.shields.io/badge/tests-passing-22C55E" alt="tests passing" /></a>
    <a href="https://github.com/harryopo/feishu-board-studio"><img src="https://img.shields.io/github/stars/harryopo/feishu-board-studio?style=flat&logo=github" alt="GitHub stars" /></a>
  </p>

  <p>
    <a href="#一分钟快速上手">快速上手</a> ·
    <a href="#七套风格范式画廊">风格画廊</a> ·
    <a href="#学术--论文图范式paper">论文配图</a> ·
    <a href="#工作原理">工作原理</a> ·
    <a href="#写入飞书画板">写入飞书</a> ·
    <a href="./references/style-paradigms.md">范式规范</a> ·
    <a href="./SKILL.md">SKILL.md</a>
  </p>
</div>

---

## 它解决什么问题

让大模型画架构图，最常见的失败不是“画不出来”，而是**坐标靠模型心算**：线扭成 S 形、箭头压字、回环穿卡、改一处全线乱、每次生成风格还不一样。

**feishu-board-studio** 用工程化方式终结手算坐标：

- **模型只写结构（IR JSON），程序算所有坐标**：声明节点、分区和连线即可，正交走线、箭头方向、避让与对齐全部交给布局引擎。
- **7 套「风格范式」（Style Paradigms），不是换色调**：每套范式有独立的卡片造型、图标摆位、线型语言、色彩角色和程序强制纪律（例如 `editorial` 强制全图最多 2 个焦点，`paper` 默认纯排版学术块与 LaTeX 矢量公式）。
- **飞书原生可编辑节点（v2.9）**：从 `layout.json` 直接编译飞书 OpenAPI 原生节点 `diagram.openapi.json`（`composite_shape` 卡片内嵌主标题、独立 `text_shape` 小注/标题、`connector` 原生三角箭头与 `turning_points` 精确折点及卡片边框端点绑定（拖动卡片连线自动跟随）、独立 `svg` 图标与独立 LaTeX 公式/算子矢量轮廓），配套 4 套原生排版预设；以飞书官方 `lark-cli` 为前置连接通道，提供 `feishu-setup.mjs` 一键自检/安装/二维码授权引导与 `feishu-publish.mjs` 认证检测、dry-run 覆盖探测、幂等写入、`+export raw` 读回复核链路。
- **学术配图流水线（`paper` 范式）**：综合 PaperBanana（两级评审与 Critic 迭代）、FigGenie（顶会 Figure 1 统计骨架）、Agent2Figure（元素级证据溯源）、PaperBanana-Interact / CRAFTER（多轮改图回归约束）、SciFig-Eval（确定性视觉审计）与 TikZ 排版规范——提供 **Paper Critic 多候选择优、五大论文骨架、证据溯源 strict 门禁、回归门禁与历史最优回退、离线 LaTeX 矢量公式、LaTeX 编译 `figure.pdf`、`\input` 兼容 `figure.tex` 与原生可编辑 `diagram.pptx`**，全部本地离线运行，不依赖外部模型 API。
- **可编辑交付契约 + 交互 HTML + Nature 版心（v2.15）**：`--editable` 一次产出 `diagram.pptx`（PowerPoint 原生形状 + Cambria Math 公式）、`diagram.openapi.json`（飞书画板原生节点）、`diagram.drawio`（draw.io 可拖拽源文件）、`diagram.vsdx`（Visio 原生 Shape + 预览 PNG）；`--html` 产出 Archify 式单文件自包含交互 HTML（缩放/平移/复位/导出 SVG/2x PNG/打印，light 与 dark 两种外壳，零外链离线可开）；新增 `nature-single` / `nature-136` / `nature-double` mm 版心与 `nature-schematic` 细描边淡彩主题；布局选型器新增拥挤度硬约束（`labelPt<8.2pt` 或走廊过窄判拥挤，禁入选）。外部 skill 吸纳情况见 [`references/skill-absorption-matrix.md`](./references/skill-absorption-matrix.md)。
- **四重硬门禁 + 自动重试闭环**：任何一张图在交付前必须通过几何/像素遮挡检查、静态语义校验、官方画板兼容检查和渲染目检；不过关自动换引擎或加间距重排。
- **6 秒级出图，100% IconPark 真图标**：图标程序化内嵌（与飞书画板内置 IconPark 同源），带同义词纠偏与兜底，禁止 `[Icon]` 占位。
- **既是独立 CLI 工具，也是 Agent Skill**：无需飞书账号即可本地批量出 PNG/SVG；接入 `lark-cli` 后一键写入飞书，变成**可继续编辑的画板原生节点**。

---

## 工作原理

下图就是**用 feishu-board-studio 自己生成自己的**（模型只写了节点和连线，零手调坐标）：

<div align="center">
  <img src="./docs/examples/how-it-works.png" alt="feishu-board-studio 工作原理（由本工具自动生成）" width="88%" />
  <br />
  <sub>上图使用主干总线布局（Spine-Bus）：主轴零偏移、对称母线零叠线，由本工具自动生成并通过四重门禁（复现：<code>node scripts/build-diagram.mjs docs/examples/how-it-works.ir.json --out-dir ./out/how</code>）</sub>
</div>

核心流水线：**IR 校验与尺寸预算 → 多后端布局（TALA 网格锁定 / 自由 TALA / ELK 寻优 / 时序确定性布局）→ 七范式渲染 → 四重门禁 → 失败自动重试（最多 4 轮）→ SVG / PNG / 飞书画板**。

---

## 七套风格范式画廊

只需在 IR 顶层改一个字段 `"style"`，同样的结构即可切换整套视觉语言。前 6 套通用范式在架构、流程、时序三类图上都通过了门禁验收，第 7 套 `paper` 专注学术论文配图（见下一节）。精确参数与选型边界见权威文档 **[风格范式规范](./references/style-paradigms.md)**。

<table>
  <tr>
    <th width="33%"><code>pure-arch</code><br/>纯架构风（默认）</th>
    <th width="33%"><code>editorial</code><br/>编辑级杂志风</th>
    <th width="33%"><code>claude</code><br/>暖纸人文插图风</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/agent-arch.png" alt="pure-arch 纯架构风" /></td>
    <td><img src="./docs/examples/style-editorial.png" alt="editorial 编辑级杂志风" /></td>
    <td><img src="./docs/examples/style-claude.png" alt="claude 暖纸插图风" /></td>
  </tr>
  <tr>
    <td>白底淡彩层带 + 数字徽章胶囊 + 左色条图标卡，零解释文字。适合正式评审。</td>
    <td>吸收 8.5 万星 diagram-design 官方 Token：雾白纸 + 蓝石灰细线 + 焦橘单焦点（≤2 个程序强制）+ 右上单色小图标。</td>
    <td>Anthropic 博客插图基因：暖奶油底 + 4 色 pastel 语义分层 + 图标居上的竖版卡。</td>
  </tr>
  <tr>
    <th><code>blueprint</code><br/>工程蓝图风</th>
    <th><code>sketch</code><br/>手绘铅笔草图风</th>
    <th><code>notion</code><br/>Notion 极简文档风</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/style-blueprint.png" alt="blueprint 工程蓝图风" /></td>
    <td><img src="./docs/examples/style-sketch.png" alt="sketch 手绘草图风" /></td>
    <td><img src="./docs/examples/style-notion.png" alt="notion 极简文档风" /></td>
  </tr>
  <tr>
    <td>深海蓝图纸底 + 亮青方角细线 + 工程括号角标（画板兼容，无 pattern）。</td>
    <td>程序化双道铅笔抖线（只抖图形不抖文字），文字 100% 锐利，不用 filter。</td>
    <td>pastel 圆角图标底托 + 虚线分组 + 全图单一细蓝箭头，适合嵌入文档。</td>
  </tr>
</table>

<details>
<summary><strong>更多默认范式图种样张（流程图 / 时序图 / 微服务拓扑）</strong></summary>
<br/>
<table>
  <tr>
    <th width="50%">流程图（判断菱形 + 回环闭环）</th>
    <th width="50%">时序图（确定性布局 + 循环帧）</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/react-flow.png" alt="ReAct 流程图" /></td>
    <td><img src="./docs/examples/react-seq.png" alt="ReAct 时序图" /></td>
  </tr>
  <tr>
    <td colspan="2"><img src="./docs/examples/micro-topology.png" alt="微服务拓扑" width="72%" /></td>
  </tr>
</table>
</details>

---

## 学术 / 论文图范式（`paper`，v2.6 深度升级）

`paper` 范式实现了 **PaperBanana** 两级评价与 Critic 迭代闭环、**FigGenie** 从 3,528 篇顶会 Figure 1 统计的图种与版式规律、**NeurIPS 2025 Diagram Style Guide** 及 **TikZ** 印刷物理约束。规范详见 **[论文配图指南](./references/paper-figures.md)**。

### 六大顶会配图骨架（全部由本工具 IR 自动生成、四重门禁 0/0）

<table>
  <tr>
    <th width="50%">多模态模型解剖（`state` 色板 + 冻结雪花 / `×32` 层叠 + LaTeX 公式）</th>
    <th width="50%">U 型编解码（`layout: "unet"`，2.5D 张量块 + 水平 skip 虚线）</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-mllm.png" alt="MLLM 多模态模型解剖论文图" /></td>
    <td><img src="./docs/examples/paper-unet.png" alt="U-Net 对称编解码论文图" /></td>
  </tr>
  <tr>
    <th>Transformer 双柱（`layout: "dual-column"`，自下而上 + 外侧残差旁路 + K/V 跨柱）</th>
    <th>基线对比泳道（`layout: "contrast"`，`(a)/(b)` 严格列对齐 + 裁决勾叉）</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-transformer.png" alt="Transformer 编码器解码器双柱论文图" /></td>
    <td><img src="./docs/examples/paper-contrast.png" alt="Baseline vs Ours 镜像对比论文图" /></td>
  </tr>
  <tr>
    <th>特征图残差流（2.5D `tensor` + `⊕`/`⊗` 圆算子 + 上方旁路车道）</th>
    <th>贡献马赛克网格（`layout: "grid"`，等大卡片分组面板）· 另支持技术路线图</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-resnet.png" alt="ResNet 特征图残差算子论文图" /></td>
    <td><img src="./docs/examples/paper-mosaic.png" alt="贡献马赛克论文网格图" /></td>
  </tr>
</table>

<details>
<summary><strong>兼容保留：经典顶会融合方法横幅与技术路线图（点击展开）</strong></summary>
<br/>
<table>
  <tr>
    <th width="62%">顶会方法横幅（`paper-model`，`neurips` 色板）</th>
    <th width="38%">研究技术路线图（`paper-roadmap`，灰度学术蓝）</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-model.png" alt="经典方法横幅" /></td>
    <td><img src="./docs/examples/paper-roadmap.png" alt="研究技术路线图" /></td>
  </tr>
</table>
</details>

### 论文图独有能力一览

| 能力 | 实现方式与参考来源 |
|---|---|
| **Paper Critic 两级评审 + 多候选择优** | 吸收 **PaperBananaBench** 两级决策（可读/忠实 Tier 1 硬否决 + 简洁/美观 Tier 2 打分）与 **FigGenie** 实测阈值（`node_budget`、`ai.bare` 裸骨架、6pt 字重底线、宽高比/印刷高度甜区）：构建器自动在同一骨架内比较多个间距候选，快筛后对前 3 名跑严格四重门禁（0/0），发布最高分者并写 `paper-critique.json`（含具体改图建议与 8 条目检清单） |
| **五大顶会骨架引擎** | `spine`（横/纵主干总线）、`unet`（左右镜像同高 + 对称瓶颈 L 桥）、`dual-column`（自下而上双柱 + 容器外残差道 + K/V 母线）、`contrast`（跨泳道列对齐）、`grid`（等大卡片）——全部按顶会图种结构信号选型 |
| **LaTeX 矢量公式与缺字门禁** | 本地离线 **MathJax** 将 `$x_t$`、`\mathcal{L}`、`⊗` 渲染为 Computer Modern 衬线斜体矢量轮廓（处理画板忽略 `stroke-width="0"` 导致的字形内孔填充及分数线误检问题）；`unsupported-glyph` 门禁拦截画板缺字的 Unicode 下标 `x₁` 与裸 `⊗` |
| **真实 LaTeX 编译出版级 `figure.pdf` + 300 DPI 高清 PNG** | 自动探测本机 `xelatex`/`pdflatex`（如 TinyTeX / TeX Live），默认 **`academic` 学术衬线字体**（西文 **XITS** + 公式 **XITS Math** + 中文 **宋体**，跨平台 `\IfFontExistsTF` 自动回退，可 `--font-family times`（Times New Roman+宋体）或 `sans` 切换），用**分段单调坐标重映射 + TeX `\wd` 实测字宽牛顿迭代（≤3 轮）**保证精确会场 pt 版心、零超框、零 Overfull、字号 ≥6pt；额外输出 `figure-300dpi.png` 方便直接插 Word；编译失败返回结构化 `diagnostics`（出错行号+修复提示） |
| **TikZ 源码 `figure.tex` + 原生可编辑 `diagram.pptx`** | `figure.tex` 可直接 `\input{}`（颜色定义组内隔离、不写死字体自动跟随正文模板字体、原生 `$...$` 数学公式）；`diagram.pptx` 是 **PowerPoint 原生可编辑 PPT**（每个框/圆/梯形都是原生形状，公式用 **Cambria Math + 原生上下标**双击即可改，主标题位于预留标题带内），并**默认不覆盖已存在的 PPTX**（自动另存 `diagram.generated.pptx` 保护手改） |
| **科研忠实性契约** | `paper` 默认不自动补画未声明的连线（`allowAutoEdges: false`）、不自动传递约简删边（论文里的残差直达边往往是核心贡献！），`fidelityLedger` 明确记账 |
| **元素级证据溯源（v2.7，Agent2Figure）** | 每个节点与连线可标注 `evidence:"explicit"\|"derived"\|"missing"` 与 `source:"§3.2 Eq.(4)"`；`evidencePolicy:"strict"` 下任何未溯源元素触发 Tier 1 `evidence-missing` 否决，`evidenceAudit` 输出覆盖率与来源清单，抑制无出处的模块臆造与错误连接 |
| **多轮改图防漂移 / 防遗忘（v2.7，PaperBanana-Interact / CRAFTER）** | 用 `requirements.json` 固化 `must-keep` / `must-remove` / `constraint`、`preserveBaseline` 与 `driftThreshold`；基线元素丢失或 Critic 分滑坡即触发**历史最优回退**（原 SVG/PDF 不被覆盖），成功时写 `revision-regression.json` 与类型化 `edit_log.json` |
| **SciFig-Eval 确定性感知审计（v2.7）** | `perceptualAudit` 输出画布利用率、留白均衡、数据墨水比、对齐一致性、无重叠、色相克制等 0–10 客观诊断；WCAG 对比度由几何门禁负责，不伪造未测数值 |
| **飞书原生可编辑节点与排版预设（v2.9）** | 从 `layout.json` 直接编译 `diagram.openapi.json`：`composite_shape`（内嵌主标题）/`text_shape`（小注与分区标题）/`connector`（`triangle_arrow` + `turning_points` 精确折点 + 卡片边框容差内 `attached_object` 绑定 + `captions`）/矢量 `svg`（图标与独立公式）；4 套原生排版预设 `classic/academic/compact/presentation` 只用 `font_weight`/`font_size`/`italic`（飞书字体固定 Noto Sans SC，无 `font-family`） |
| **lark-cli 前置连接与发布闭环（v2.9）** | `scripts/feishu-setup.mjs` 提供新用户 `--doctor` 自检、`--install-deps`/`--install-lark-cli` 一键安装与 `--login`/`--complete-login` 两步设备流二维码登录；`scripts/feishu-publish.mjs` 串起 `user` 认证核对、一键新建带空白画板文档（`--yes` 确认才落地）、`--dry-run` 探测、幂等写入、`+export raw` 读回复核与 `preview` 预览导出；Windows 自动展开 `lark-cli.cmd` 的 `%dp0%` 并用 node 直跑入口 |

一条命令出全套论文产物（有 TinyTeX / TeX Live 时自动多出 `figure.pdf`）：

```bash
node scripts/build-diagram.mjs evals/samples/paper-unet.ir.json --out-dir ./out/paper-unet --venue neurips --preview-png
# 改投 CVPR 全宽 / 单栏时无需重画白版，一键从 layout.json 重导出 PDF 与 TikZ：
node scripts/export-publication.mjs ./out/paper-unet/layout.json --out-dir ./out/paper-cvpr --venue cvpr --column double
```

LaTeX 正文里直接用 `\includegraphics{figure.pdf}` 或 `\input{figure.tex}`；Overleaf 同样适用（中文图请用 XeLaTeX 编译并加载 `ctex`）。

## 一分钟快速上手（默认先本地直接出图，按需转飞书）

> 只需要 **Node.js ≥ 20**（推荐 22+）。**默认工作流是先在本地直接出图并交付**（高清 PNG/SVG，论文图附学术衬线 `figure.pdf`、300 DPI PNG、`figure.tex` 和原生可编辑 `diagram.pptx`），**不需要飞书账号、不需要连接 `lark-cli`、不需要装 D2**（可选装 D2 获得更强 TALA 布局，不装自动用内置 ELK 引擎）。
> 只有当你**明确要求「写进飞书 / 飞书可编辑画板」**时，才需要先完成下方 `lark-cli` 前置连接与授权，再转换为飞书原生可编辑节点写入。

```bash
# 1. 克隆并安装依赖（package.json 已声明：@icon-park/svg、elkjs、mathjax-full、pptxgenjs、playwright-core）
git clone https://github.com/harryopo/feishu-board-studio.git
cd feishu-board-studio
npm install

# 一键环境体检（只读检查依赖、lark-cli、user 登录态与 LaTeX 等可用工具，并给出 nextActions；本地直出不强制要求 lark-cli）
node scripts/feishu-setup.mjs --doctor

# 【仅当要写入飞书时才做】安装并授权官方 lark-cli（连接飞书的前置条件）：
node scripts/feishu-setup.mjs --install-lark-cli   # 一键安装官方 lark-cli（已安装自动跳过）
node scripts/feishu-setup.mjs --login               # 输出授权链接 + 二维码 PNG；浏览器确认授权后运行 --complete-login

# 2. 用内置样例一键出图（以下命令逐行执行，Bash / PowerShell 通用）
node scripts/build-diagram.mjs evals/samples/agent-arch.ir.json --out-dir ./out/arch
node scripts/build-diagram.mjs evals/samples/style-editorial.ir.json --out-dir ./out/editorial
node scripts/build-diagram.mjs evals/samples/react-flow.ir.json --out-dir ./out/flow
node scripts/build-diagram.mjs evals/samples/react-seq.ir.json --out-dir ./out/seq
node scripts/build-diagram.mjs evals/samples/paper-unet.ir.json --out-dir ./out/paper-unet --venue neurips
```

每个输出目录包含：
- `diagram.png` — 可直接放进文档/PPT 的高清预览图
- `diagram.svg` — 符合画板规范的 SVG 矢量源文件
- `qa-report.json` — 四重门禁报告与自动重试轨迹（`ok: true` 代表硬门禁全过）
- `layout.json` — 布局坐标与引擎指标
- **`style: "paper"` 额外产出**：`figure.tex`（可 `\input{}` 的 TikZ）、`figure.pdf`（有 LaTeX 环境时自动编译的精确会场宽度矢量 PDF）、`diagram.pptx`（原生可编辑 PowerPoint，默认保护手改不覆盖）、`paper-critique.json`（Critic 评分与改进建议）

---

## 写自己的第一张图

新建 `my.ir.json`（模型或人手写都可以，**不需要写任何坐标**）：

```json
{
  "style": "pure-arch",
  "kind": "architecture",
  "title": "订单系统分层架构",
  "subtitle": "接入层 → 业务核心 → 数据与缓存底座",
  "containers": [
    { "id": "web", "label": "接入层" },
    { "id": "core", "label": "业务核心" },
    { "id": "data", "label": "数据底座" }
  ],
  "nodes": [
    { "id": "app", "label": "Web 前端", "note": "用户下单入口", "icon": "computer", "container": "web" },
    { "id": "api", "label": "订单 API", "note": "下单与查询接口", "icon": "api", "container": "web" },
    { "id": "svc", "label": "订单服务", "note": "订单状态机流转", "icon": "document", "container": "core", "focus": true },
    { "id": "pay", "label": "支付服务", "note": "对接支付渠道", "icon": "box", "container": "core" },
    { "id": "db", "label": "MySQL 集群", "note": "订单持久化存储", "icon": "disk", "container": "data" },
    { "id": "cache", "label": "Redis 缓存", "note": "热点订单加速", "icon": "lightning", "container": "data" }
  ],
  "edges": [
    { "from": "app", "to": "api" },
    { "from": "api", "to": "svc" },
    { "from": "svc", "to": "pay" },
    { "from": "svc", "to": "db" },
    { "from": "svc", "to": "cache" }
  ]
}
```

执行：

```bash
node scripts/build-diagram.mjs my.ir.json --out-dir ./out/my
```

想换风格？只把 `"style"` 改成 `"editorial"` / `"claude"` / `"blueprint"` / `"sketch"` / `"notion"` 再跑一次即可。

完整字段说明见 **[IR Schema 规范](./references/ir-schema.md)**。

---

## 写入飞书画板

写入飞书画板的前置连接工具是飞书官方 [`lark-cli`](./references/env-and-auth.md)（包名 `@larksuite/cli`），且**必须使用 `user` 身份**（`bot` 身份无个人画板写入权限）：

```bash
# 1. 前置自检与安装 lark-cli（若 --doctor 显示已安装则跳过）
node scripts/feishu-setup.mjs --doctor
node scripts/feishu-setup.mjs --install-lark-cli

# 2. 设备流登录（两步走，严格按顺序，不阻塞对话）：
# Step 1：生成授权链接与二维码 PNG（约 10 分钟有效）
node scripts/feishu-setup.mjs --login
#    -> 把输出的 verificationUrl 原样发给自己，打开链接或用飞书扫 lark-login-qr.png 确认授权
# Step 2：确认授权完成后，收口并核对 user 身份就绪
node scripts/feishu-setup.mjs --complete-login

# 3. 编译原生节点并写入（--yes 前只做本地生成与 dry-run 探测，不碰云端）
# 方式 A：一键新建飞书文档并内嵌画板（未加 --yes 不会建文档，加 --yes 才创建并写入）
node scripts/feishu-publish.mjs --publish ./out/my/layout.json --out-dir ./out/my \
  --create-doc-title "订单系统分层架构" --typography-preset classic
node scripts/feishu-publish.mjs --publish ./out/my/layout.json --out-dir ./out/my \
  --create-doc-title "订单系统分层架构" --typography-preset classic --yes --preview

# 方式 B：写入已有画板（拖动卡片连线跟随；覆盖重建需 --overwrite --yes）
node scripts/feishu-publish.mjs --publish ./out/my/layout.json --out-dir ./out/my \
  --whiteboard-token wbcnXXX --overwrite --yes --preview
```

- 写入后框、文字、卡片间连线都是**飞书画板原生对象**（`composite_shape` / `text_shape` / `connector`），可在画板里直接改字、拖动连线跟随；图标和 LaTeX 公式/特殊算子（如 `⊗`）以独立矢量 `svg` 节点精确呈现。
- 写入的 `ok` 与 `readbackVerify` 读回核对（以及 `--preview` 预览图导出）结果绑定；输出 `feishu-readback.json` 记录读回节点数、绑定端点数和关键文案。
- 若只想用 `lark-cli` 原生命令做有损 SVG 快照写入（不推荐作主路径），也可运行 `lark-cli whiteboard +update --as user --whiteboard-token <token> --input_format svg --source @./out/my/diagram.svg --idempotent-token "unique-key-20261230"`。
- 新建文档、追加画板、幂等与覆盖注意事项见 **[写入与复核指南](./references/write-and-verify.md)** 与 **[环境与认证](./references/env-and-auth.md)**。
- 本仓库不包含任何密钥或 Token，认证凭据完全由你本地 `lark-cli` 配置掌控。

---

## 质量门禁与测试（红绿测试自证有效）

四重门禁结合上游设计规范（diagram-design）的「审美约束 CI 化」机制与飞书画板官方校验链：

| 门禁 | 检查什么 | 失败处理 |
|---|---|---|
| 1. 几何与像素遮挡门禁 | 重叠、穿线、穿源/目标身体、非正交、缺箭头、图标覆盖率、容器边线骑跨、孤儿标签；Chromium 实测 `getBBox()` + `elementsFromPoint` 像素遮挡；WCAG 对比度契约 | 报错并自动重试 |
| 2. 静态语义校验 | `validate-diagram.mjs` 节点归属、文字溢出公式、禁项元素扫描 | 报错并自动重试 |
| 3. 官方画板兼容检查 | `whiteboard-cli --check`（`textOverflow` / `nodeOverlap` / `textOcclusion` 三项全 0） | 报错并自动重试 |
| 4. 渲染目检 | 导出 `diagram.png`，Agent 模式下模型必须看图复核 | 改 IR 重排 |

```bash
npm run test:all      # 一键跑完全部 8 套测试套件
npm test              # 门禁红绿测试：4 类图端到端全绿 + 7 个定向破坏样本精确拦截
npm run test:styles   # 多风格测试：跨图种 + paper 回归 + 焦点配额共 13 项，全部 0 error 0 warning
npm run test:paper    # 论文范式专项：6 大骨架、LaTeX 真编译 0 超框、Critic 单调性红测、PPTX 保护、跨会场导出
npm run test:v27      # v2.7 专项：证据溯源 strict 红绿、遗忘/漂移回归与历史最优回退、感知审计单调性
npm run test:feishu-native # v2.9 专项：原生节点/折点/公式与图标矢量/配色/端点绑定、读回口径与 CLI 安全契约
npm run test:portability # 可移植性专项：硬编码路径扫描、依赖声明、重试开关、%dp0% 与无 .workbuddy 沙盒验证
npm run test:fast     # 快速模式（跳过需联网的 whiteboard-cli 检查）
```

门禁原理与工程约束见 **[质量门禁规范](./references/quality-gates.md)**。

---

## 作为 Agent Skill 安装使用

本仓库遵循标准 Agent Skills 目录规范（含根目录 `SKILL.md`），可直接放进支持该规范的 Agent 技能目录：

```bash
# 克隆到你的 Agent skills 目录（以通用 ~/.agents/skills 为例）
git clone https://github.com/harryopo/feishu-board-studio.git ~/.agents/skills/feishu-board-studio
cd ~/.agents/skills/feishu-board-studio && npm install
node scripts/feishu-setup.mjs --doctor
```

若 `--doctor` 提示 `larkCli.installed: false` 或 `feishuAuth.userReady: false`，需要写入飞书时执行 `node scripts/feishu-setup.mjs --install-lark-cli` 并按 `--login` / `--complete-login` 两步完成用户授权（二维码扫码即可）。Agent 按 `SKILL.md` 执行时会在 Phase 0 自动引导这一前置连接步骤。

安装后，对 Agent 说「画一张 XX 架构图到飞书」「来个手绘风流程图」「换 Notion 极简风重画」，它会自动按 `SKILL.md` 的七阶段流程（本地构建 → 门禁 → 预览确认 → 写入飞书 → 导出复核）执行。

适配环境：WorkBuddy、Claude Code、Codex 及其他兼容 `SKILL.md` 的宿主。

---

## 文档导航

| 文档 | 内容 |
|---|---|
| [SKILL.md](./SKILL.md) | Agent 七阶段执行入口、画图技能族分工与常见问题索引 |
| [论文配图完全指南](./references/paper-figures.md) | **论文图首选参考**：8 类顶会首图路由、会场 pt 尺寸、公式白名单、5 大骨架 IR 模板、Paper Critic 与 LaTeX/PPT 指南 |
| [风格范式规范](./references/style-paradigms.md) | 7 套范式的 Token/造型/纪律规格卡、最小 IR 与扩展 SOP |
| [第三方规则与开源致谢](./THIRD_PARTY_NOTICES.md) | FigGenie（MIT）、PaperVizAgent（Apache-2.0）规则与阈值引用许可说明 |
| [IR Schema](./references/ir-schema.md) | 节点、容器、连线、循环帧字段定义与写作技巧 |
| [质量门禁规范](./references/quality-gates.md) | 四重门禁规则明细与门禁工程原则 |
| [环境认证与飞书授权](./references/env-and-auth.md) | `lark-cli` 安装与两步设备流认证 |
| [写入与导出复核](./references/write-and-verify.md) | 写入飞书三条路径、幂等与有损覆盖规则 |
| [CHANGELOG](./CHANGELOG.md) | 版本演进记录 |

<details>
<summary><strong>命令行参数与目录结构（点击展开）</strong></summary>

### `build-diagram.mjs` 参数

```text
node scripts/build-diagram.mjs <ir.json>
  [--out-dir <目录>]                 产物输出目录（默认 ./diagram-output）
  [--engine auto|tala-grid|tala|elk] 指定布局引擎（默认 auto；显式指定后重试不会擅换引擎）
  [--max-attempts <次数>]            自动重试最大轮数（默认 4）
  [--strict]                         将 warning 也视为失败
  [--skip-whiteboard-cli]            跳过官方画板检查（离线快速预览用）
  [--venue neurips|iclr|cvpr|icml|acl|aaai]  paper 导出 PDF/TikZ 的目标会场版心宽度
  [--column double|single]           paper 全宽或单栏模式（默认 double）
  [--no-latex-pdf] / [--no-pptx]      paper 跳过 LaTeX 编译或 PPTX 导出
  [--force-pptx]                     paper 允许覆盖已存在的 diagram.pptx（默认保护手改）
  [--preview-png]                    paper 同时输出 LaTeX 编译 PDF 的预览 PNG
```

### 项目结构

```text
feishu-board-studio/
├── SKILL.md                  # Agent Skill 标准入口
├── README.md / README.en.md  # 中英文说明文档
├── scripts/
│   ├── build-diagram.mjs     # 一键构建 + 自动门禁重试主入口
│   ├── layout-diagram.mjs    # 布局引擎调度（TALA 网格锁定 / 自由 TALA / ELK / 时序确定性）
│   ├── render-ir.mjs         # 纯架构风渲染与主题分发
│   ├── verify-geometry.mjs   # 静态几何 + Chromium 像素遮挡 + WCAG 对比度门禁
│   ├── validate-diagram.mjs  # 画板 SVG 静态语义校验
│   ├── export-tikz.mjs       # 出版级 TikZ 导出 + 真实 LaTeX 编译 + TeX 测宽反馈
│   ├── export-pptx.mjs       # 原生可编辑 PowerPoint 导出
│   ├── export-publication.mjs# 从 layout.json 独立重导出（换会场不重画白版）
│   └── lib/                  # IR 规范化、图标、公式引擎、Paper Critic 与各范式渲染/布局模块
├── references/               # 范式、IR、门禁、构图、风格、飞书写入规范文档
├── assets/                   # IconPark 之外的 35 个手绘兜底图标与海报/商务风模板
├── evals/samples/            # 已验证可一键出图的标准 IR 样例（通用 + 风格 + 8 个 paper 论文 IR）
├── docs/examples/            # 由本工具自动生成的样张
└── tests/                    # 红绿测试与多风格跨图种测试
```
</details>

---

## 致谢与 License

- 本项目代码以 **[MIT License](./LICENSE)** 开源。
- **设计灵感致谢**：`editorial` 范式的色彩 Token 与单焦点克制原则吸收自 Cathryn Lavery 的开源项目 [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design)（MIT）；同时感谢 Anthropic 技术插图、Notion 设计语言带来的启发。
- **学术规则致谢**：`paper` 范式的图种统计、版心尺寸、色板与阈值规则吸收自开源项目 [FigGenie-paper-diagram-skill](https://github.com/Sleepy-Avacado/FigGenie-paper-diagram-skill)（MIT）；两级评价与 Critic 闭环、NeurIPS 风格规范理念参考 [PaperVizAgent / PaperBanana](https://github.com/google-research/papervizagent)（Apache-2.0，arXiv:2601.23265）。具体许可全文见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
- **底层技术与图标**：布局引擎使用 [D2 / TALA](https://github.com/d2lang/d2)（MPL-2.0，可选外部 CLI）与 [elkjs / Eclipse ELK](https://github.com/kieler/elkjs)（EPL-2.0，npm 依赖）；数学公式排版使用 [MathJax](https://www.mathjax.org/)（Apache-2.0，本地离线）；PPTX 导出使用 [PptxGenJS](https://gitbrent.github.io/PptxGenJS/)（MIT）；图标使用 [IconPark](https://iconpark.oceanengine.com/)（Apache-2.0）；画板校验使用 [whiteboard-cli](https://www.npmjs.com/package/@larksuite/whiteboard-cli)。
