<div align="center">
  <img src="./docs/banner.svg" alt="feishu-board-studio — 架构图与流程图绘制 Skill，支持飞书画板可编辑导出" width="100%" />

  <p>
    <sub><strong>简体中文</strong> · <a href="./README.en.md">English</a></sub>
  </p>

  <p>
    <strong>画架构图与流程图，写入飞书画板继续编辑</strong><br/>
    <sub>本地出 PNG / SVG；需要可编辑时导出飞书画板原生节点，也支持 PPTX / draw.io / Visio / 论文 PDF</sub>
  </p>

  <p>
    <sub><a href="./CHANGELOG.md">v2.18.4</a> · <a href="./LICENSE">MIT License</a> · Node ≥ 20</sub>
  </p>

  <p>
    <sub><a href="#核心构建方法">核心构建方法</a> · <a href="#看效果">看效果</a> · <a href="#快速上手">快速上手</a> · <a href="#写入飞书画板">写入飞书</a> · <a href="#论文配图">论文配图</a> · <a href="./SKILL.md">SKILL.md</a></sub>
  </p>
</div>

---

## 这是什么

**feishu-board-studio** 是一个给 AI 助手用的画图工具，也可以直接当命令行工具使用。它擅长画三类图：

- **系统架构图**：分层架构、进程 / 部署边界、微服务拓扑、技术路线
- **流程图与时序图**：分支、循环、多角色交互
- **论文配图**：模型结构、方法总览、消融对比、技术路线

你把结构和关系说清楚，排版、连线、避让和视觉风格交给程序。结果既可以是本地图片，也可以是飞书画板里可以继续拖、继续改的原生图形。

---

## 核心构建方法

**只描述结构，不写坐标。** 从一句想法到一张可交付的图，走这五步：

1. **写结构**：用一份简单的 JSON 描述节点、所在分区和连线，例如「用户 → API → 订单服务 → 数据库」。不需要写任何坐标。
2. **自动布局**：程序根据内容选择版式——分层架构、自由拓扑、流程图、时序图、横向阶段、纵向嵌套、U 型、双柱、对比泳道等——再计算节点位置与正交走线，尽量避开交叉、压线和文字重叠。
3. **渲染成图**：套用选定的视觉风格，生成 SVG 与高清 PNG；论文模式额外走 LaTeX / TikZ，产出矢量 PDF、300 DPI PNG 和可编辑 PPTX。
4. **交付前检查**：自动检查重叠、线穿节点、文字溢出、飞书画板兼容性和实际渲染效果；发现问题会自动调整间距或换布局重试。
5. **按需导出**：要协作就写入飞书画板原生节点（卡片、文字、连线均可编辑）；要二次编辑可导出 PPTX、draw.io 或 Visio；要放进网页可导出交互式 HTML。

对应到仓库里的主线：`scripts/build-diagram.mjs`（总入口）→ `layout-diagram.mjs`（排版）→ `render-ir.mjs`（渲染）→ `verify-geometry.mjs` / `validate-diagram.mjs`（检查）→ `feishu-publish.mjs` 与 `export-*.mjs`（各端导出）。

下图就是**用这个工具自己画自己**的：

<div align="center">
  <img src="./docs/examples/how-it-works.png" alt="feishu-board-studio 工作原理（由本工具自动生成）" width="88%" />
  <br />
  <sub>模型只写了节点和连线，坐标、走线与排版全部由程序自动生成。</sub>
</div>

---

## 看效果

### 六套日常视觉风格

<table>
  <tr>
    <th width="33%"><code>pure-arch</code><br/>纯架构风（默认）</th>
    <th width="33%"><code>editorial</code><br/>编辑杂志风</th>
    <th width="33%"><code>claude</code><br/>暖纸插图风</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/agent-arch.png" alt="pure-arch 纯架构风" /></td>
    <td><img src="./docs/examples/style-editorial.png" alt="editorial 编辑杂志风" /></td>
    <td><img src="./docs/examples/style-claude.png" alt="claude 暖纸插图风" /></td>
  </tr>
  <tr>
    <td>白底淡彩层带、数字徽章、左色条图标卡，适合正式评审。</td>
    <td>纸白 + 墨黑 + 陶土橙，焦点克制，适合文档与汇报。</td>
    <td>暖奶油底 + 柔和色带，适合讲解与方案分享。</td>
  </tr>
  <tr>
    <th><code>blueprint</code><br/>工程蓝图风</th>
    <th><code>sketch</code><br/>手绘草图风</th>
    <th><code>notion</code><br/>极简文档风</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/style-blueprint.png" alt="blueprint 工程蓝图风" /></td>
    <td><img src="./docs/examples/style-sketch.png" alt="sketch 手绘草图风" /></td>
    <td><img src="./docs/examples/style-notion.png" alt="notion 极简文档风" /></td>
  </tr>
  <tr>
    <td>深海蓝图纸底 + 青蓝细线，适合云原生与基础设施。</td>
    <td>程序化手绘抖线，文字保持锐利，适合讨论稿。</td>
    <td>pastel 图标底托 + 虚线分组，适合 Wiki 与知识库。</td>
  </tr>
</table>

### 同一份架构的 24 张图

用同一份 **Strands Agents SDK 架构**，按 14 条版式路径、不同版式和视觉风格、多套配色与字体生成 24 张对照图，全部通过交付前检查。

![Strands Agents SDK 24 版式总览](./docs/showcase/strands-agent/overview-grid.png)

- **日常汇报 / 飞书 / 网页**：PNG、SVG、飞书原生画板，可选 draw.io、Visio、交互式 HTML。
- **论文 / 技术报告**：`style: "paper"`，输出 `figure.pdf`、`figure.tex`、`figure-300dpi.png`、`diagram.pptx`；同一份版式也可以再发飞书。
- **颜色与字体**：日常风格整套切换；论文风格可选学术酒红 `ink-carmine`、科技蓝 `mono-blue`、黑白灰 `grayscale`、`science` 等色板，搭配 `academic`、`times`、`campus`、`sans`、`lexend`、`roboto-serif` 字体。

### 飞书 / 屏幕族（12 张）

<table>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/01-layered-editorial.png"><img src="./docs/showcase/strands-agent/images/01-layered-editorial.png" width="100%" alt="#01 · 基础分层 · Editorial 编辑杂志风"></a><br/>
  <strong>#01 · 基础分层 · Editorial 编辑杂志风</strong><br/>
  <sub>纸白 + 陶土橙 · 飞书 / 汇报首选</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/02-layered-pure-arch-tech-blue.png"><img src="./docs/showcase/strands-agent/images/02-layered-pure-arch-tech-blue.png" width="100%" alt="#02 · 基础分层 · Pure-Arch 科技蓝"></a><br/>
  <strong>#02 · 基础分层 · Pure-Arch 科技蓝</strong><br/>
  <sub>白底淡彩 + 科技蓝 · 正式评审 / 工程汇报</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/03-layered-blueprint.png"><img src="./docs/showcase/strands-agent/images/03-layered-blueprint.png" width="100%" alt="#03 · 基础分层 · Blueprint 工程蓝图"></a><br/>
  <strong>#03 · 基础分层 · Blueprint 工程蓝图</strong><br/>
  <sub>深海蓝图纸 + 青蓝细线 · 云原生 / 深色文档</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/04-layered-notion.png"><img src="./docs/showcase/strands-agent/images/04-layered-notion.png" width="100%" alt="#04 · 基础分层 · Notion 极简文档"></a><br/>
  <strong>#04 · 基础分层 · Notion 极简文档</strong><br/>
  <sub>纯白浅灰 + 细蓝箭头 · Wiki / 知识库</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/05-layered-claude.png"><img src="./docs/showcase/strands-agent/images/05-layered-claude.png" width="100%" alt="#05 · 基础分层 · Claude 暖纸插图"></a><br/>
  <strong>#05 · 基础分层 · Claude 暖纸插图</strong><br/>
  <sub>暖奶油纸 + 柔和色带 · 讲解 / 产品方案</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/06-layered-sketch.png"><img src="./docs/showcase/strands-agent/images/06-layered-sketch.png" width="100%" alt="#06 · 基础分层 · Sketch 手绘草图"></a><br/>
  <strong>#06 · 基础分层 · Sketch 手绘草图</strong><br/>
  <sub>暖纸 + 手绘抖线 · 讨论稿 / 概念草图</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/07-free-topology-editorial.png"><img src="./docs/showcase/strands-agent/images/07-free-topology-editorial.png" width="100%" alt="#07 · 自由拓扑 · Editorial 编辑杂志风"></a><br/>
  <strong>#07 · 自由拓扑 · Editorial 编辑杂志风</strong><br/>
  <sub>雾白 + 焦橘焦点 · 关系拓扑 / 能力辐射</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/08-flowchart-pure-arch-tech-blue.png"><img src="./docs/showcase/strands-agent/images/08-flowchart-pure-arch-tech-blue.png" width="100%" alt="#08 · 流程图 · Pure-Arch 科技蓝"></a><br/>
  <strong>#08 · 流程图 · Pure-Arch 科技蓝</strong><br/>
  <sub>科技蓝淡彩 · Agent Loop 分支与循环</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/09-sequence-blueprint.png"><img src="./docs/showcase/strands-agent/images/09-sequence-blueprint.png" width="100%" alt="#09 · 时序图 · Blueprint 工程蓝图"></a><br/>
  <strong>#09 · 时序图 · Blueprint 工程蓝图</strong><br/>
  <sub>深蓝图纸 + 青蓝线 · 一次工具调用</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/10-bipanel-editorial.png"><img src="./docs/showcase/strands-agent/images/10-bipanel-editorial.png" width="100%" alt="#10 · 左右双栏 · Editorial 编辑杂志风"></a><br/>
  <strong>#10 · 左右双栏 · Editorial 编辑杂志风</strong><br/>
  <sub>纸白 + 陶土橙 · 两种用法对照</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/11-teaser-editorial.png"><img src="./docs/showcase/strands-agent/images/11-teaser-editorial.png" width="100%" alt="#11 · 横版阶段管线 · Editorial 编辑杂志风"></a><br/>
  <strong>#11 · 横版阶段管线 · Editorial 编辑杂志风</strong><br/>
  <sub>纸白 + 低饱和色块 · PPT 首图 / 阶段总览</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/12-stacked-editorial.png"><img src="./docs/showcase/strands-agent/images/12-stacked-editorial.png" width="100%" alt="#12 · 纵向嵌套 · Editorial 编辑杂志风"></a><br/>
  <strong>#12 · 纵向嵌套 · Editorial 编辑杂志风</strong><br/>
  <sub>四层淡彩 + 蓝色核心 · 竖版信息图 / 报告内页</sub>
</td>
</tr>
</table>

### 论文 / 报告族（12 张）

<table>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/13-spine-ink-carmine.png"><img src="./docs/showcase/strands-agent/images/13-spine-ink-carmine.png" width="100%" alt="#13 · spine 主干 · Paper 墨黑胭脂"></a><br/>
  <strong>#13 · spine 主干 · Paper 墨黑胭脂</strong><br/>
  <sub>学术酒红 + 暖灰 · XITS + 宋体 · 论文首图</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/14-spine-mono-blue.png"><img src="./docs/showcase/strands-agent/images/14-spine-mono-blue.png" width="100%" alt="#14 · spine 主干 · Paper 科技蓝"></a><br/>
  <strong>#14 · spine 主干 · Paper 科技蓝</strong><br/>
  <sub>科技蓝单色梯度 · Lexend + 微软雅黑 · 技术报告</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/15-lanes-h-science.png"><img src="./docs/showcase/strands-agent/images/15-lanes-h-science.png" width="100%" alt="#15 · lanes-h 横向分区 · Paper Science"></a><br/>
  <strong>#15 · lanes-h 横向分区 · Paper Science</strong><br/>
  <sub>靛蓝 / 青绿 / 红 · Times + 雅黑 · 四阶段等大框</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/16-lanes-h-ink-carmine.png"><img src="./docs/showcase/strands-agent/images/16-lanes-h-ink-carmine.png" width="100%" alt="#16 · lanes-h 横向分区 · Paper 墨黑胭脂"></a><br/>
  <strong>#16 · lanes-h 横向分区 · Paper 墨黑胭脂</strong><br/>
  <sub>酒红 + 暖灰 · Times + 宋体 · 三阶段等大框</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/17-serpentine-forest-ochre.png"><img src="./docs/showcase/strands-agent/images/17-serpentine-forest-ochre.png" width="100%" alt="#17 · serpentine 蛇形折行 · Paper 森林赭石"></a><br/>
  <strong>#17 · serpentine 蛇形折行 · Paper 森林赭石</strong><br/>
  <sub>森林绿 + 赭石 · Roboto Serif + 宋体 · A4 长链</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/18-unet-midnight-copper.png"><img src="./docs/showcase/strands-agent/images/18-unet-midnight-copper.png" width="100%" alt="#18 · unet U 型对称 · Paper 午夜蓝铜"></a><br/>
  <strong>#18 · unet U 型对称 · Paper 午夜蓝铜</strong><br/>
  <sub>午夜蓝 + 铜色 · Arial + 雅黑 · U 型方法图</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/19-dual-column-ink-carmine.png"><img src="./docs/showcase/strands-agent/images/19-dual-column-ink-carmine.png" width="100%" alt="#19 · dual-column 双柱 · Paper 墨黑胭脂"></a><br/>
  <strong>#19 · dual-column 双柱 · Paper 墨黑胭脂</strong><br/>
  <sub>酒红 + 暖灰 · XITS + 宋体 · 编码 / 解码对照</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/20-contrast-verdict.png"><img src="./docs/showcase/strands-agent/images/20-contrast-verdict.png" width="100%" alt="#20 · contrast 对比泳道 · Paper 蓝灰裁决"></a><br/>
  <strong>#20 · contrast 对比泳道 · Paper 蓝灰裁决</strong><br/>
  <sub>prior 灰 vs ours 蓝 · Times + 雅黑 · 方案对比</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/21-grid-neurips.png"><img src="./docs/showcase/strands-agent/images/21-grid-neurips.png" width="100%" alt="#21 · grid 等宽网格 · Paper NeurIPS"></a><br/>
  <strong>#21 · grid 等宽网格 · Paper NeurIPS</strong><br/>
  <sub>顶会 pastel + 琥珀焦点 · Arial + 雅黑 · 能力全景</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/22-spine-grayscale.png"><img src="./docs/showcase/strands-agent/images/22-spine-grayscale.png" width="100%" alt="#22 · spine 主干 · Paper 黑白灰"></a><br/>
  <strong>#22 · spine 主干 · Paper 黑白灰</strong><br/>
  <sub>纯灰阶 + 深墨黑 · Times + 宋体 · 黑白打印</sub>
</td>
</tr>
<tr>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/23-layered-paper-ink-carmine.png"><img src="./docs/showcase/strands-agent/images/23-layered-paper-ink-carmine.png" width="100%" alt="#23 · 基础分层（论文版）· Paper 墨黑胭脂"></a><br/>
  <strong>#23 · 基础分层（论文版）· Paper 墨黑胭脂</strong><br/>
  <sub>学术酒红 + 暖灰 · Roboto Serif + 宋体 · 论文分层图</sub>
</td>
<td width="50%" align="center" valign="top">
  <a href="./docs/showcase/strands-agent/images/24-free-topology-paper-mono-blue.png"><img src="./docs/showcase/strands-agent/images/24-free-topology-paper-mono-blue.png" width="100%" alt="#24 · 自由拓扑（论文版）· Paper 科技蓝"></a><br/>
  <strong>#24 · 自由拓扑（论文版）· Paper 科技蓝</strong><br/>
  <sub>科技蓝单色梯度 · Lexend + 微软雅黑 · 论文关系拓扑</sub>
</td>
</tr>
</table>

点击任意图片可查看原图；完整配色、字体、选型说明与复现命令见 **[Strands Showcase](./docs/showcase/strands-agent/README.md)**。

---

## 快速上手

只画本地图不需要飞书账号，只需要 **Node.js ≥ 20**。

```bash
git clone https://github.com/harryopo/feishu-board-studio.git
cd feishu-board-studio
npm install

# 用内置样例出图
node scripts/build-diagram.mjs evals/samples/agent-arch.ir.json --out-dir ./out/arch
```

输出目录包含 `diagram.png`、`diagram.svg`、`layout.json` 和 `qa-report.json`。`style: "paper"` 会额外生成 `figure.tex`、`figure.pdf`、`figure-300dpi.png` 和 `diagram.pptx`；更多样例都在 `evals/samples/`，字段写法见 **[IR Schema](./references/ir-schema.md)**。

想在 AI 助手里使用：把仓库克隆到 Agent 的技能目录（例如 `~/.agents/skills/feishu-board-studio`）并执行 `npm install`，之后直接说「画一张 XX 架构图到飞书」即可，Agent 会按 **[SKILL.md](./SKILL.md)** 的流程完成。

---

## 写入飞书画板

写入飞书画板需要飞书官方 `lark-cli` 和 **user 身份授权**。

```bash
node scripts/feishu-setup.mjs --doctor
node scripts/feishu-setup.mjs --install-lark-cli
node scripts/feishu-setup.mjs --login
node scripts/feishu-setup.mjs --complete-login

# 先本地编译与 dry-run；确认后加 --yes 真正创建文档并写入
node scripts/feishu-publish.mjs --publish ./out/arch/layout.json --out-dir ./out/arch \
  --create-doc-title "订单系统分层架构" --yes --preview
```

写入后，卡片、文字和卡片间连线都是**飞书画板原生可编辑对象**；脚本会读回核对并输出 `feishu-readback.json`。授权步骤见 **[环境与认证](./references/env-and-auth.md)**，覆盖与复核规则见 **[写入与复核](./references/write-and-verify.md)**。

---

## 论文配图

`style: "paper"` 面向论文与技术报告：支持 Paper Critic 多候选择优、元素级证据溯源、矢量公式、学术版心，输出 LaTeX 编译的 `figure.pdf`、`figure.tex`、300 DPI PNG 和原生可编辑 PPTX。

<table>
  <tr>
    <th width="50%">多模态模型解剖（<code>state</code> 色板 + 冻结标记 + 层级叠放）</th>
    <th width="50%">U 型编解码（<code>layout: "unet"</code>，张量块 + 跳跃连接）</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-mllm.png" alt="MLLM 多模态模型解剖论文图" /></td>
    <td><img src="./docs/examples/paper-unet.png" alt="U-Net 对称编解码论文图" /></td>
  </tr>
  <tr>
    <th>Transformer 双柱（<code>layout: "dual-column"</code>，编码器 / 解码器 + 跨柱连接）</th>
    <th>基线对比泳道（<code>layout: "contrast"</code>，镜像对齐 + 裁决标记）</th>
  </tr>
  <tr>
    <td><img src="./docs/examples/paper-transformer.png" alt="Transformer 编码器解码器双柱论文图" /></td>
    <td><img src="./docs/examples/paper-contrast.png" alt="Baseline vs Ours 镜像对比论文图" /></td>
  </tr>
</table>

完整图种、版心尺寸、色板与字体指南见 **[论文配图指南](./references/paper-figures.md)**。

---

## 版式与风格怎么选

| 你想画的内容 | 推荐选择 | 交付物 |
|---|---|---|
| 飞书、Wiki、汇报里的日常图 | 日常风格：默认 `editorial`，另有 `pure-arch`、`blueprint`、`notion`、`claude`、`sketch` | PNG / SVG / 飞书画板原生节点；可选 draw.io / Visio / HTML |
| 分层架构、进程或部署边界 | 基础分层版式；需要更强的层级关系可加层间宽箭头 | 同上 |
| 流程图、时序图、方案对比、横向阶段、竖版信息图 | 对应版式：`flowchart`、`sequence`、`bipanel`、`teaser`、`stacked` | 同上 |
| 论文或技术报告插图 | `style: "paper"`，按内容选 `spine`、`lanes-h`、`unet`、`dual-column`、`contrast`、`grid` 等 | `figure.pdf`、`figure.tex`、`figure-300dpi.png`、`diagram.pptx`；同一 layout 也可发飞书 |

全部 14 条版式路径与适用条件见 **[版式总目录](./references/layout-catalog.md)**；风格与导出能力边界见 **[路由矩阵](./references/routing-matrix.md)** 和 **[风格范式规范](./references/style-paradigms.md)**。

---

## 交付前检查

每张图交付前都会经过四重检查：几何与像素遮挡、静态语义、飞书画板兼容检查和渲染目检；不通过时自动重试或重新排版。快速验证跑 `npm run test:fast`，完整测试跑 `npm run test:all`。

---

## 文档

| 文档 | 内容 |
|---|---|
| [SKILL.md](./SKILL.md) | Agent 执行入口、需求确认流程与常见问题 |
| [Strands Showcase](./docs/showcase/strands-agent/README.md) | 24 张对照图、版式 / 配色 / 字体选型手册与复现命令 |
| [版式总目录](./references/layout-catalog.md) | 14 条版式路径的条件与飞书导出约束 |
| [路由矩阵](./references/routing-matrix.md) | 架构划分、风格族与导出端能力边界 |
| [论文配图指南](./references/paper-figures.md) | 顶会图种、版心尺寸、公式与 LaTeX / PPTX 导出 |
| [IR Schema](./references/ir-schema.md) | 节点、容器、连线与布局字段说明 |
| [写入与复核](./references/write-and-verify.md) | 写入飞书、幂等与覆盖规则 |
| [CHANGELOG](./CHANGELOG.md) | 版本记录 |

---

## 致谢与 License

- 代码以 **[MIT License](./LICENSE)** 开源。
- `editorial` 风格的色彩与单焦点克制原则参考 [cathrynlavery/diagram-design](https://github.com/cathrynlavery/diagram-design)（MIT）；学术配图规则参考 [FigGenie-paper-diagram-skill](https://github.com/Sleepy-Avacado/FigGenie-paper-diagram-skill)（MIT）与 [PaperVizAgent](https://github.com/google-research/papervizagent)（Apache-2.0）。完整说明见 [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)。
- 构建依赖：D2 / TALA（可选）、elkjs、MathJax、PptxGenJS、IconPark 与飞书 `@larksuite/whiteboard-cli`。
