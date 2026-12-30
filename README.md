<div align="center">
  <img src="./docs/banner.svg" alt="feishu-board-studio banner" width="100%" />

  <p><strong>声明式 IR 驱动、自动布局与四重硬门禁护航：架构 / 流程 / 时序图一键写入飞书原生节点，顶会论文配图一键产出 LaTeX 矢量 PDF / TikZ / 可编辑 PPTX</strong></p>

  <p>
    <strong>简体中文</strong> · <a href="./README.en.md">English</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/version-2.8.0-3B82F6" alt="version 2.8.0" />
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
- **飞书原生可编辑优先（v2.8 重磅升级）**：不再把 SVG 当视觉快照导入。直接从 `layout.json` 编译飞书 OpenAPI 原生节点 `diagram.openapi.json`（`composite_shape` 原生形状 + `text_shape` 原生文本 + `connector` 原生三角箭头且 `start/end.attached_object` 端点绑定卡片，移动卡片时连线自动跟随 + 独立可选中 `svg` 图标），配套 4 套原生排版预设与 `lark-cli` 认证检测 / dry-run 覆盖探测 / 幂等写入 / `+export raw` 读回复核完整闭环。
- **论文级学术配图流水线（v2.7 升级）**：内置 `paper` 范式吸收 PaperBanana（两级评审与 Critic 迭代）、FigGenie（3,528 篇顶会 Figure 1 统计骨架）、Agent2Figure（元素级证据溯源）、PaperBanana-Interact / CRAFTER（多轮改图防遗忘与防漂移）、SciFig-Eval（确定性感知审计）与 TikZ 排版规范——**Paper Critic 多候选择优 + 五大论文骨架 + 证据溯源 strict 门禁 + 回归门禁与历史最优回退 + 离线 LaTeX 矢量公式（杜绝画板豆腐字）+ 真实 LaTeX 编译 `figure.pdf` + `figure.tex` + 原生可编辑 `diagram.pptx`**，本地离线、零外部模型 API。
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

不只是“换个浅色皮肤”——我们把 **PaperBanana** 的两级评价与 Critic 迭代闭环、**FigGenie** 从 3,528 篇顶会 Figure 1 统计出的图种与版式规律、**NeurIPS 2025 官方风格指南**和 **TikZ 印刷物理**落进了代码。权威规范见 **[论文配图完全指南](./references/paper-figures.md)**。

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

| 能力 | 怎么做到的（对应吸收的开源方案） |
|---|---|
| **Paper Critic 两级评审 + 多候选择优** | 吸收 **PaperBananaBench** 两级决策（可读/忠实 Tier 1 硬否决 + 简洁/美观 Tier 2 打分）与 **FigGenie** 实测阈值（`node_budget`、`ai.bare` 裸骨架、6pt 字重底线、宽高比/印刷高度甜区）：构建器自动在同一骨架内比较多个间距候选，快筛后对前 3 名跑严格四重门禁（0/0），发布最高分者并写 `paper-critique.json`（含具体改图建议与 8 条目检清单） |
| **五大顶会骨架引擎** | `spine`（横/纵主干总线）、`unet`（左右镜像同高 + 对称瓶颈 L 桥）、`dual-column`（自下而上双柱 + 容器外残差道 + K/V 母线）、`contrast`（跨泳道列对齐）、`grid`（等大卡片）——全部按顶会图种结构信号选型 |
| **LaTeX 矢量公式 + 豆腐字门禁** | 本地离线 **MathJax** 把 `$x_t$`、`\mathcal{L}`、`⊗` 渲染成 Computer Modern 衬线斜体矢量轮廓（实测攻克画板忽略 `stroke-width="0"` 把 `θ` 填实与分数线重叠两个坑）；**新增 `unsupported-glyph` 门禁**拦截画板会变 `□` 的 Unicode 下标 `x₁` 和裸 `⊗` |
| **真实 LaTeX 编译出版级 `figure.pdf`** | 自动探测本机 `pdflatex`/`xelatex`（如 TinyTeX / TeX Live），用**分段单调坐标重映射**把走廊留白按精确会场 pt 版心伸缩（数学上保持正交与零交叉），再用 **TeX `\wd` 实测字宽做牛顿反馈迭代（≤3 轮）保证零超框、零 Overfull**，字号 ≥6pt（默认 7.5pt 起） |
| **TikZ 源码 `figure.tex` + 原生可编辑 `diagram.pptx`** | `figure.tex` 可直接 `\input{}`（颜色定义组内隔离、原生 `$...$` 跟随正文数学字体）；`diagram.pptx` 每个框/圆/梯形都是 PowerPoint 原生形状、每条连线是原生箭头连接线，并**默认不覆盖已存在的 PPTX**（自动另存 `diagram.generated.pptx` 保护手改） |
| **科研忠实性契约** | `paper` 默认不自动补画未声明的连线（`allowAutoEdges: false`）、不自动传递约简删边（论文里的残差直达边往往是核心贡献！），`fidelityLedger` 明确记账 |
| **元素级证据溯源（v2.7，Agent2Figure）** | 每个节点与连线可标注 `evidence:"explicit"\|"derived"\|"missing"` 与 `source:"§3.2 Eq.(4)"`；`evidencePolicy:"strict"` 下任何未溯源元素触发 Tier 1 `evidence-missing` 否决，`evidenceAudit` 输出覆盖率与来源清单，杜绝「模块瞎编、连线反了」 |
| **多轮改图防漂移 / 防遗忘（v2.7，PaperBanana-Interact / CRAFTER）** | 用 `requirements.json` 固化 `must-keep` / `must-remove` / `constraint`、`preserveBaseline` 与 `driftThreshold`；基线元素丢失或 Critic 分滑坡即触发**历史最优回退**（原 SVG/PDF 不被覆盖），成功时写 `revision-regression.json` 与类型化 `edit_log.json` |
| **SciFig-Eval 确定性感知审计（v2.7）** | `perceptualAudit` 输出画布利用率、留白均衡、数据墨水比、对齐一致性、无重叠、色相克制等 0–10 客观诊断；WCAG 对比度由几何门禁负责，不伪造未测数值 |
| **飞书原生可编辑节点与排版预设（v2.8）** | 从 `layout.json` 直接编译 `diagram.openapi.json`：`composite_shape`/`text_shape`/`connector`/`svg` 原生节点，`end.arrow_style:"triangle_arrow"` + `attached_object` 端点绑定（拖卡片连线自动跟随）+ 原生 `captions`；4 套原生排版预设 `classic/academic/compact/presentation` 只用飞书支持的 `font_weight`/`italic`/`font_size`/对齐/主题色（飞书硬编码 Noto Sans SC，无 `font-family`） |
| **飞书 CLI 全闭环（v2.8）** | `scripts/feishu-publish.mjs` 串起 `lark-cli` 认证检测与两步设备流引导、文档 token 解析、`--overwrite --dry-run` 覆盖探测、幂等写入（未确认拒绝覆盖）、`+export raw` 读回复核与 `preview` 导出；Windows 自动解析 `lark-cli.cmd` 的真实 JS 入口直跑 |

一条命令出全套论文产物（有 TinyTeX / TeX Live 时自动多出 `figure.pdf`）：

```bash
node scripts/build-diagram.mjs evals/samples/paper-unet.ir.json --out-dir ./out/paper-unet --venue neurips --preview-png
# 改投 CVPR 全宽 / 单栏时无需重画白版，一键从 layout.json 重导出 PDF 与 TikZ：
node scripts/export-publication.mjs ./out/paper-unet/layout.json --out-dir ./out/paper-cvpr --venue cvpr --column double
```

LaTeX 正文里直接用 `\includegraphics{figure.pdf}` 或 `\input{figure.tex}`；Overleaf 同样适用（中文图请用 XeLaTeX 编译并加载 `ctex`）。

## 一分钟快速上手

> 只需要 **Node.js ≥ 20**（推荐 22+）。**本地出图不需要飞书账号、不需要装 D2**（可选装 D2 获得更强 TALA 布局，不装自动用内置 ELK 引擎）。

```bash
# 1. 克隆并安装依赖（纯 JS npm 依赖：elkjs 布局、mathjax-full 离线公式、pptxgenjs 导出 PPTX）
git clone https://github.com/harryopo/feishu-board-studio.git
cd feishu-board-studio
npm install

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

只有当你需要**写进飞书画板**时，才需要飞书官方 [`lark-cli`](./references/env-and-auth.md) 并完成用户认证：

```bash
lark-cli auth login --recommend

# 写入已有画板（--as user 必需，bot 身份看不到用户画板）
lark-cli whiteboard +update --as user --whiteboard-token <你的画板token> \
  --input_format svg --source @./out/my/diagram.svg \
  --idempotent-token "unique-key-20261230"
```

- 写入后所有节点、连线都是**飞书画板原生对象**，可以在画板里继续拖拽改字，不是死图片。
- 新建文档承载画板、追加到已有文档、幂等与覆盖注意事项见 **[写入与复核指南](./references/write-and-verify.md)**。
- 本仓库不包含任何密钥或 Token，认证凭据完全由你本地掌控。

---

## 质量门禁与测试（红绿测试自证有效）

我们把上游顶级设计 Skill（diagram-design）的「审美硬约束 CI 化」理念与飞书画板官方校验链结合，做成四重门禁：

| 门禁 | 检查什么 | 失败处理 |
|---|---|---|
| 1. 几何与像素遮挡门禁 | 重叠、穿线、穿源/目标身体、非正交、缺箭头、图标覆盖率、容器边线骑跨、孤儿标签；Chromium 实测 `getBBox()` + `elementsFromPoint` 像素遮挡；WCAG 对比度契约 | 报错并自动重试 |
| 2. 静态语义校验 | `validate-diagram.mjs` 节点归属、文字溢出公式、禁项元素扫描 | 报错并自动重试 |
| 3. 官方画板兼容检查 | `whiteboard-cli --check`（`textOverflow` / `nodeOverlap` / `textOcclusion` 三项全 0） | 报错并自动重试 |
| 4. 渲染目检 | 导出 `diagram.png`，Agent 模式下模型必须看图复核 | 改 IR 重排 |

```bash
npm run test:all      # 一键跑完全部 7 套测试套件
npm test              # 门禁红绿测试：4 类图端到端全绿 + 7 个定向破坏样本精确拦截
npm run test:styles   # 多风格测试：跨图种 + paper 回归 + 焦点配额共 13 项，全部 0 error 0 warning
npm run test:paper    # 论文范式专项：6 大骨架、LaTeX 真编译 0 超框、Critic 单调性红测、PPTX 保护、跨会场导出
npm run test:v27      # v2.7 专项：证据溯源 strict 红绿、遗忘/漂移回归与历史最优回退、感知审计单调性
npm run test:feishu-native # v2.8 专项：OpenAPI 原生节点、端点绑定、排版预设、CLI 安全契约
npm run test:fast     # 快速模式（跳过需联网的 whiteboard-cli 检查）
```

门禁原理与踩坑记录见 **[质量门禁规范](./references/quality-gates.md)**。

---

## 作为 Agent Skill 安装使用

本仓库遵循标准 Agent Skills 目录规范（含根目录 `SKILL.md`），可直接放进支持该规范的 Agent 技能目录：

```bash
# 克隆到你的 Agent skills 目录（以通用 ~/.agents/skills 为例）
git clone https://github.com/harryopo/feishu-board-studio.git ~/.agents/skills/feishu-board-studio
cd ~/.agents/skills/feishu-board-studio && npm install
```

安装后，对 Agent 说「画一张 XX 架构图到飞书」「来个手绘风流程图」「换 Notion 极简风重画」，它会自动按 `SKILL.md` 的七阶段流程（本地构建 → 门禁 → 预览确认 → 写入飞书 → 导出复核）执行。

适配环境：WorkBuddy、Claude Code、Codex 及其他兼容 `SKILL.md` 的宿主。

---

## 文档导航

| 文档 | 内容 |
|---|---|
| [SKILL.md](./SKILL.md) | Agent 七阶段执行入口、画图技能族分工与踩坑速查 |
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
