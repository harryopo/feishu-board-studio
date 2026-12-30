<div align="center">
  <img src="./docs/banner.svg" alt="feishu-board-studio banner" width="100%" />

  <p><strong>声明式 IR 驱动、自动布局、四重硬门禁护航的架构图 / 流程图 / 时序图生成器，一键写入飞书画板原生节点</strong></p>

  <p>
    <strong>简体中文</strong> · <a href="./README.en.md">English</a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/version-2.5.0-3B82F6" alt="version 2.5.0" />
    <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-22C55E" alt="MIT License" /></a>
    <img src="https://img.shields.io/badge/node-%3E%3D20-339933" alt="Node >= 20" />
    <img src="https://img.shields.io/badge/paradigms-6%20styles-8B5CF6" alt="6 style paradigms" />
    <a href="./tests/test-quality-gates.mjs"><img src="https://img.shields.io/badge/tests-passing-22C55E" alt="tests passing" /></a>
    <a href="https://github.com/harryopo/feishu-board-studio"><img src="https://img.shields.io/github/stars/harryopo/feishu-board-studio?style=flat&logo=github" alt="GitHub stars" /></a>
  </p>

  <p>
    <a href="#一分钟快速上手">快速上手</a> ·
    <a href="#六套风格范式画廊">风格画廊</a> ·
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
- **6 套「风格范式」（Style Paradigms），不是换色调**：每套范式有独立的卡片造型、图标摆位、线型语言、色彩角色和程序强制纪律（例如 `editorial` 强制全图最多 2 个焦点）。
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

核心流水线：**IR 校验与尺寸预算 → 多后端布局（TALA 网格锁定 / 自由 TALA / ELK 寻优 / 时序确定性布局）→ 六范式渲染 → 四重门禁 → 失败自动重试（最多 4 轮）→ SVG / PNG / 飞书画板**。

---

## 六套风格范式画廊

只需在 IR 顶层改一个字段 `"style"`，同样的结构即可切换整套视觉语言。所有范式在架构、流程、时序三类图上都通过了门禁验收。精确参数与选型边界见权威文档 **[风格范式规范](./references/style-paradigms.md)**。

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

## 学术 / 论文图范式（`paper`）

针对论文配图专门内置了 `style: "paper"` 范式（遵循 NeurIPS 2025 官方配色指南与顶会 Figure 1 统计惯例），支持两种常见论文图：

| 顶会 AI 方法图（`neurips` 色板，2.32:1 横幅） | 研究技术路线图（`grayscale` 灰度学术蓝，开题/基金风） |
|---|---|
| ![顶会方法图](docs/examples/paper-model.png) | ![技术路线图](docs/examples/paper-roadmap.png) |

- **方法图**（`layout: "spine"` + `direction: "RIGHT"`）：左→右横幅主轴、`×N` 层叠重复块、上方残差 `skip` 虚线旁路绕行进 **⊕ 圆形算子**、只在维度变化处写维度小注、左上角图例、暖珊瑚色只给核心创新模块。
- **技术路线图**（`paperTheme: "grayscale"` + `direction: "DOWN"`）：「科学问题 → 研究阶段 → 预期成果」竖直单主线，右侧挂各阶段「研究方法」虚线支撑，黑白打印安全。
- 字段用法：节点可写 `"kind": "op"`（圆算子，配 `"symbol": "+"`）、`"repeat": 6`（自动显示 `×6` 层叠）、`"focus": true`（核心模块高亮）；顶层可配 `"legend": [...]`、`"paperTheme": "neurips" | "grayscale"`。完整规格见 [`references/style-paradigms.md`](references/style-paradigms.md) 2.7 节。

## 一分钟快速上手

> 只需要 **Node.js ≥ 20**（推荐 22+）。**本地出图不需要飞书账号、不需要装 D2**（可选装 D2 获得更强 TALA 布局，不装自动用内置 ELK 引擎）。

```bash
# 1. 克隆并安装依赖（仅一个布局依赖 elkjs）
git clone https://github.com/harryopo/feishu-board-studio.git
cd feishu-board-studio
npm install

# 2. 用内置样例一键出图（以下命令逐行执行，Bash / PowerShell 通用）
node scripts/build-diagram.mjs evals/samples/agent-arch.ir.json --out-dir ./out/arch
node scripts/build-diagram.mjs evals/samples/style-editorial.ir.json --out-dir ./out/editorial
node scripts/build-diagram.mjs evals/samples/react-flow.ir.json --out-dir ./out/flow
node scripts/build-diagram.mjs evals/samples/react-seq.ir.json --out-dir ./out/seq
```

每个输出目录包含：
- `diagram.png` — 可直接放进文档/PPT 的高清预览图
- `diagram.svg` — 符合画板规范的 SVG 矢量源文件
- `qa-report.json` — 四重门禁报告与自动重试轨迹（`ok: true` 代表硬门禁全过）
- `layout.json` — 布局坐标与引擎指标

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
npm test              # 门禁红绿测试：4 类图端到端全绿 + 7 个定向破坏样本必须被精确拦截
npm run test:styles   # 多风格测试：5 范式跨图种 + 焦点配额纪律共 11 项，全部 0 error 0 warning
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
| [风格范式规范](./references/style-paradigms.md) | 6 套范式的 Token/造型/纪律规格卡、最小 IR 与新增范式 SOP |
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
│   └── lib/                  # IR 规范化、图标引擎、标签放置与 6 范式渲染模块
├── references/               # 范式、IR、门禁、构图、风格、飞书写入规范文档
├── assets/                   # IconPark 之外的 35 个手绘兜底图标与海报/商务风模板
├── evals/samples/            # 已验证可一键出图的 9 个标准 IR 样例
├── docs/examples/            # 由本工具自动生成的样张
└── tests/                    # 红绿测试与多风格跨图种测试
```
</details>

---

## 致谢与 License

- 本项目代码以 **[MIT License](./LICENSE)** 开源。
- **设计灵感致谢**：`editorial` 范式的色彩 Token 与单焦点克制原则吸收自 Cathryn Lavery 的开源项目 [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design)（MIT）；同时感谢 Anthropic 技术插图、Notion 设计语言带来的启发。
- **底层技术与图标**：布局引擎使用 [D2 / TALA](https://github.com/d2lang/d2)（MPL-2.0，可选外部 CLI）与 [elkjs / Eclipse ELK](https://github.com/kieler/elkjs)（EPL-2.0，npm 依赖）；图标使用 [IconPark](https://iconpark.oceanengine.com/)（Apache-2.0）；画板校验使用 [whiteboard-cli](https://www.npmjs.com/package/@larksuite/whiteboard-cli)。
