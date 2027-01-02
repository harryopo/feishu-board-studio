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
    <sub><a href="./CHANGELOG.md">v2.18.2</a> · <a href="./LICENSE">MIT License</a> · Node ≥ 20</sub>
  </p>

  <p>
    <sub><a href="#看效果">看效果</a> · <a href="#快速上手">快速上手</a> · <a href="#写入飞书画板">写入飞书</a> · <a href="#论文配图">论文配图</a> · <a href="#版式风格与导出">版式与导出</a> · <a href="./SKILL.md">SKILL.md</a></sub>
  </p>
</div>

---

## 这是什么

**feishu-board-studio** 是给 AI Agent 用的**架构图、流程图、时序图绘制 Skill**，也是**飞书画板原生可编辑导出工具**。

- **只写结构，自动排版**：用 IR 描述节点、分区和连线，程序负责坐标、正交走线、避让与对齐，不靠模型手算坐标。
- **先本地出图**：直接生成 PNG / SVG；论文配图可出 300 DPI PNG、LaTeX 矢量 PDF、TikZ 源码和可编辑 PPTX。
- **按需写入飞书**：把同一份结构编译为飞书画板原生节点，卡片、文字和连线都能继续编辑，拖动卡片时连线会自动跟随。也支持 draw.io、Visio 和交互式 HTML 导出。
- **版式不只是换色**：7 套视觉范式、14 条版式路径，覆盖分层架构、自由拓扑、流程图、时序图、左右双栏、横版阶段管线、纵向嵌套和论文骨架。

---

## 看效果

### 六套通用视觉范式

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

用同一份 **Strands Agents SDK 架构**，按 14 条版式路径 × F2 屏幕/飞书族 × F1 论文族 × 多套配色与字体生成 24 张对照图，全部通过交付前检查。

![Strands Agents SDK 24 版式总览](./docs/showcase/strands-agent/overview-grid.png)

- **要飞书、网页或汇报图** → F2 屏幕族：PNG / SVG / 飞书原生画板，可选 draw.io / Visio / HTML。
- **要论文 PDF、TikZ、300 DPI 或 PPTX** → F1 论文族（`style: "paper"`）；同一版式也可以再发飞书。
- **颜色与字体**：F2 用整套视觉范式；F1 可选学术酒红 `ink-carmine`、科技蓝 `mono-blue`、`grayscale`、`science` 等色板，以及 `academic` / `times` / `campus` / `sans` / `lexend` / `roboto-serif` 字体预设。

完整 24 图对照表、选型手册、源 IR 与复现命令见 **[Strands Showcase](./docs/showcase/strands-agent/README.md)**。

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

输出目录包含 `diagram.png`、`diagram.svg`、`layout.json` 和 `qa-report.json`。`style: "paper"` 会额外生成 `figure.tex`、`figure.pdf`、`figure-300dpi.png` 和 `diagram.pptx`；样例都在 `evals/samples/`，字段写法见 **[IR Schema](./references/ir-schema.md)**。

**安装为 Agent Skill**：把仓库克隆到你的 Agent 技能目录（例如 `~/.agents/skills/feishu-board-studio`），然后在这个目录执行 `npm install`。Agent 会按 **[SKILL.md](./SKILL.md)** 的流程完成需求确认、出图、检查与导出。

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

`style: "paper"` 面向论文与技术报告：支持 Paper Critic 多候选择优、元素级证据溯源、矢量公式、学术版心、LaTeX 编译 `figure.pdf`、`figure.tex`、300 DPI PNG 和原生可编辑 PPTX。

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

## 版式、风格与导出

| 你需要 | 选择 | 交付物 |
|---|---|---|
| 飞书 / Wiki / 汇报图 | F2 屏幕族：默认 `editorial`，另有 `pure-arch`、`blueprint`、`notion`、`claude`、`sketch` | PNG / SVG / 飞书画板原生节点；可选 draw.io / Visio / 交互式 HTML |
| 论文 / 技术报告 | F1 论文族：`style: "paper"` | `figure.pdf`、`figure.tex`、`figure-300dpi.png`、`diagram.pptx`；同一 layout 也可发飞书 |
| 换一种版式骨架 | 14 条版式路径：分层、自由拓扑、流程图、时序图、`spine`、`lanes-h`、`serpentine`、`unet`、`dual-column`、`contrast`、`grid`、`bipanel`、`teaser`、`stacked` | 见 **[版式总目录](./references/layout-catalog.md)** |
| 查风格与能力边界 | 7 套风格范式、路由与导出端能力矩阵 | 见 **[风格范式规范](./references/style-paradigms.md)** 与 **[路由矩阵](./references/routing-matrix.md)** |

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
