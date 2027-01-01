# Strands Agents SDK 全版式 Showcase（24 图）

> 同一领域：**Strands Agents SDK（AWS 开源 Agent SDK）架构**。用 `feishu-board-studio` 的 14 条版式路径 × F2 屏幕 / 飞书族与 F1 论文族 × 多套配色 × 多套字体，共生成 **24 张**可复现对照图（12 张 F2 + 12 张 F1），全部通过四重门禁（0 error / 0 warning）。
>
> 本页是完整选型手册；根目录 [README](../../../README.md) 已内嵌全部 24 张图的速览表。所有源 IR 在 [ir/](./ir/)，机器可读清单在 [manifest.json](./manifest.json)。

![Strands Agents SDK 24 版式总览](./overview-grid.png)

## 0. 架构依据与非官方声明

- 本展示是 **Strands Agents SDK 架构的非官方可视化整理**，基于 2027-01-01 查阅的官方公开资料：[GitHub strands-agents/harness-sdk](https://github.com/strands-agents/harness-sdk)、[Strands 文档 · Agent Loop](https://strandsagents.com/docs/user-guide/sdk/agents/agent-loop/)、[Multi-agent patterns](https://strandsagents.com/docs/user-guide/sdk/multi-agent/multi-agent-patterns/)、[Strands FAQ](https://strandsagents.com/faq/)。
- 基准内容：`Agent` 配置（model / system_prompt / tools）、`@tool` 自定义工具、MCP（`MCPClient`（作为 ToolProvider）接入 MCP 工具源）、模型驱动 Agent Loop（上下文 → 模型调用 → StopReason → 工具执行 → 回写 → 下一轮，直到 end_turn / limit / cancel）、模型提供方（Amazon Bedrock 默认，兼容多厂商）、多智能体（Agents-as-tools / Workflow / Graph / Swarm）、Sessions & Memory、Hooks / Limits、流式事件与 OpenTelemetry 追踪、Harness 与 Harness SDK 的分层定位。
- 不同版式为了表达清楚各自主题，会使用**同一领域下侧重点不同的 IR**（例如流程图讲 StopReason 决策、时序图讲一次工具调用、contrast 讲 Harness vs Harness SDK），不是把同一张 IR 机械套 24 次。

## 1. 先选路线：F2 还是 F1？

| 路线 | 视觉家族 | 能力与导出 | 什么时候选 |
|---|---|---|---|
| **F2 屏幕 / 飞书族** | `editorial` / `pure-arch` / `blueprint` / `notion` / `claude` / `sketch` | SVG / PNG / 飞书原生可编辑画板（openapi）；可选 `--drawio` / `--vsdx` / `--html`。无 PDF / TikZ / PPTX / 300DPI / 物理版心 | 飞书画板、网页、PPT 截图、文档内嵌、团队协作；默认首选 `editorial` |
| **F1 论文族** | `style: "paper"` + `paperTheme` + `fontFamily` / `academicPreset` + `venue` | `figure.tex` / `figure.pdf`（xelatex 真编译）/ `figure-300dpi.png` / `diagram.pptx` / SVG / PNG；同 layout 也能发布飞书画板（字体回退为 Noto Sans SC） | 论文投稿、技术报告、学位论文、黑白打印、Nature/NeurIPS 等版心；要物理字号与 LaTeX/TikZ/PPTX 必须走 F1 |

**注意**：飞书画板正文固定 Noto Sans SC，且不支持 `font-family`；F1 的学术字体只保留在 `figure.pdf` / `figure.tex` / `diagram.pptx` 中。想要“论文观感 + 飞书协同”，用同一份 F1 layout 先出论文文件、再 publish 到飞书画板。

## 2. 怎么选版式（14 条路径）

| 版式骨架 | 适合回答的问题 | 选用条件 | 本展示对应 |
|---|---|---|---|
| 基础分层（TALA 网格） | 系统分几层？每层有哪些模块？ | `kind:"architecture"` + `containers` 层带；**F2 主推荐**：`style:"editorial"` + `layerArrows:true` + 自动圆徽章（label 不手写序号） | 01–06、23 |
| 自由拓扑（TALA / ELK） | 谁是中心？各能力如何辐射/依赖？ | 无 `containers` 或 `engine:"tala"/"elk"`；Hub-and-Spoke 关系图 | 07、24 |
| 流程图 | 判断、循环与终止条件是什么？ | `kind:"flowchart"`，配 `decision` / `start` / `end` | 08 |
| 时序图 | 一次调用中谁先谁后、消息如何往返？ | `kind:"sequence"`，`edges` 顺序 = 时间顺序，可加 `loops` | 09 |
| bipanel 左右双栏 | 两套方案 / 两个域怎么对照？ | `layout:"bipanel"`，左右根容器 + 嵌套行；F2 专用 | 10 |
| teaser 横版阶段管线 | 端到端分几个阶段？ | `layout:"teaser"`，3–5 个根容器横排；F2 专用 | 11 |
| stacked 纵向嵌套 | 层级包含关系 / 竖屏知识讲解 | `layout:"stacked"`，外层大框 + 内层编号框；F2 专用 | 12 |
| spine 主干总线 | 主链 + 分支 + 回流；论文方法总览 | `layout:"spine"`，`spine` 写容器或节点 id；F1 | 13、14、22 |
| lanes-h 横向等大分区 | 3–4 个阶段要“方框一样大” | `layout:"lanes-h"` + `direction:"RIGHT"` + `spine:["c1",…]`；F1 | 15、16 |
| serpentine 蛇形折行 | 窄版心里的长线性流程 | `layout:"serpentine"` + `wrapCols`；纯线性无大扇出；F1 | 17 |
| unet U 型对称 | 对称编解码 / U 型展开 | `layout:"unet"` + `uLeft/uRight/uBottleneck`；F1 | 18 |
| dual-column 双柱 | 两列结构对照 / 控制面-执行面 | `layout:"dual-column"` + `columns:{left,right}`；F1 | 19 |
| contrast 对比泳道 | Baseline vs Ours / 两方案镜像 | `layout:"contrast"` + `lanes` + `(a)/(b)` tag；F1 | 20 |
| grid 等宽网格 | 能力全景 / 模块清单 | `layout:"grid"` + `gridCols`；F1 | 21 |

**F2 默认推荐**：基础分层 `editorial` + `layerArrows: true` + 容器自动圆徽章（`label` 不写 1/2/3）；竖版/知识讲解再换 `stacked`；两域对照换 `bipanel`；横版阶段/PPT 首图换 `teaser`。**不要只换颜色就声称换了版式**——版式差异是骨架差异。

## 3. 怎么选颜色

**F2 风格族是整套视觉语言，不是色板切换**：`editorial`（纸白 + 墨黑 + 陶土橙单焦点）、`pure-arch`（白底淡彩 + `palette: tech-blue / warm-amber / graphite`）、`blueprint`（深海蓝图 + 青蓝细线 + 琥珀焦点）、`notion`（纯白/浅灰 + pastel 底托 + 细蓝箭头）、`claude`（暖纸 + pastel）、`sketch`（暖纸 + 手绘抖线）。

**F1 `paperTheme` 速查**：

| 配色主题 | 气质 / 主色 | 最适合 | 本展示 |
|---|---|---|---|
| `ink-carmine` 墨黑胭脂 | 墨黑暖灰 + **学术酒红 #B23A48** | 系统/硬件/论文首图；想要克制高级的酒红色 | 13、16、19、23 |
| `mono-blue` 科技蓝 | **科技蓝 #1D4ED8** 单色明度梯度 | 科技/系统/AI 论文；统一主题色、不花哨 | 14、24 |
| `science` | Science 靛蓝/青绿/AAAS 红 | 计算机/工程/信息科学的硬朗科技感 | 15 |
| `forest-ochre` | 森林绿 #2F5B47 + 赭石 #AE7E2B | 生医/生态/材料/交叉学科 | 17 |
| `midnight-copper` | 午夜蓝 #28435E + 铜色 #B5672D | 容错/网络/芯片/系统流水线 | 18 |
| `verdict` | prior 灰 vs ours 蓝 + 裁决角标 | Baseline vs Ours、消融对比 | 20 |
| `neurips` | 顶会 pastel 蓝灰/米黄/薄荷/淡紫 + 琥珀焦点 | 通用顶会 Figure 1，最稳妥默认 | 21 |
| `grayscale` | 严格 R=G=B 纯中性灰 + 深墨黑焦点 | 黑白打印、学位论文硬指标 | 22 |

其他可选：`office`、`state`、`jama`、`okabe-ito`、`mono-teal`、`mono-violet`、`earth-wine`、`charcoal-vermilion`、`nature-schematic` 以及任意 `themeColor: "#RRGGBB"` 自定义单色梯度（详见 [配色与字体指南](../../../references/color-and-font-guide.md)）。

## 4. 怎么选字体

- **F2**：字体由风格 token 固定（`editorial` 等不支持字体自定义）；飞书后端固定 Noto Sans SC。
- **F1**：`fontFamily` 可选 `academic`（XITS + 宋体）、`times`（Times New Roman + 宋体）、`campus`（Times New Roman + 微软雅黑）、`sans`（Arial + 微软雅黑）、`lexend`（自带 Lexend + 微软雅黑）、`roboto-serif`（自带 Roboto Serif + 宋体）；也可用 `academicPreset` 一键套餐，或 `fontFamily: {latin,cjk,math}` 任意搭配。字体缺失会自动回退并在报告中回显 `resolvedMainFont`。
- **本展示覆盖**：`academic`（13/19）、`times`（16/22）、`campus`（15/20）、`sans`（18/21）、`lexend`（14/24）、`roboto-serif`（17/23）。

## 5. F2 屏幕 / 飞书族（12 图）

| # | 预览（点击查看大图） | 版式骨架 | 风格族 · 主题与配色 | 字体 | 最适合 |
|---|---|---|---|---|---|
| [01](./ir/01-layered-editorial.json) | [<img src="./images/01-layered-editorial.png" width="190" alt="01 基础分层 · Editorial 编辑杂志风">](./images/01-layered-editorial.png) | 01 基础分层 | Editorial 编辑杂志风<br/><sub>纸白 #F5F5F5 · 墨黑 #2D3142 · 陶土橙 #BF4520</sub> | Editorial 固定无衬线（字体不可自定义） | F2 / 飞书 / 分层架构主推荐；默认首选 |
| [02](./ir/02-layered-pure-arch-tech-blue.json) | [<img src="./images/02-layered-pure-arch-tech-blue.png" width="190" alt="01 基础分层 · Pure-Arch · tech-blue">](./images/02-layered-pure-arch-tech-blue.png) | 01 基础分层 | Pure-Arch · tech-blue<br/><sub>白底 + 科技蓝淡彩层带 + 左色条图标卡</sub> | Pure-Arch 固定无衬线 | 科技蓝记忆点、正式评审与工程汇报 |
| [03](./ir/03-layered-blueprint.json) | [<img src="./images/03-layered-blueprint.png" width="190" alt="01 基础分层 · Blueprint 工程蓝图风">](./images/03-layered-blueprint.png) | 01 基础分层 | Blueprint 工程蓝图风<br/><sub>深海蓝图纸底 + 青蓝细线 + 琥珀焦点</sub> | Blueprint 工程等宽感字体 | 云原生 / 基础设施 / 深色技术文档 |
| [04](./ir/04-layered-notion.json) | [<img src="./images/04-layered-notion.png" width="190" alt="01 基础分层 · Notion 极简文档风">](./images/04-layered-notion.png) | 01 基础分层 | Notion 极简文档风<br/><sub>纯白 / 浅灰卡 + pastel 图标底托 + 细蓝箭头</sub> | Notion 系统无衬线 | Wiki / 知识库 / 文档内嵌 |
| [05](./ir/05-layered-claude.json) | [<img src="./images/05-layered-claude.png" width="190" alt="01 基础分层 · Claude 暖纸插图风">](./images/05-layered-claude.png) | 01 基础分层 | Claude 暖纸插图风<br/><sub>暖奶油纸 #F8F6F3 + 4 色 pastel 层带</sub> | Claude 暖纸无衬线 | 课程讲解 / 产品方案 / 亲和型分享 |
| [06](./ir/06-layered-sketch.json) | [<img src="./images/06-layered-sketch.png" width="190" alt="01 基础分层 · Sketch 手绘草图风">](./images/06-layered-sketch.png) | 01 基础分层 | Sketch 手绘草图风<br/><sub>暖纸 + 程序化双道手绘抖线 + 陶土焦点</sub> | Sketch 手写感无衬线 | 头脑风暴 / 讨论稿 / 概念草图 |
| [07](./ir/07-free-topology-editorial.json) | [<img src="./images/07-free-topology-editorial.png" width="190" alt="02 自由拓扑（TALA / ELK） · Editorial 编辑杂志风">](./images/07-free-topology-editorial.png) | 02 自由拓扑（TALA / ELK） | Editorial 编辑杂志风<br/><sub>雾白 + 蓝石灰 + 焦橘焦点</sub> | Editorial 固定无衬线 | 没有固定层带的关系拓扑 / Agent 能力辐射图 |
| [08](./ir/08-flowchart-pure-arch-tech-blue.json) | [<img src="./images/08-flowchart-pure-arch-tech-blue.png" width="190" alt="03 流程图 · Pure-Arch · tech-blue">](./images/08-flowchart-pure-arch-tech-blue.png) | 03 流程图 | Pure-Arch · tech-blue<br/><sub>科技蓝 + 淡彩层带</sub> | Pure-Arch 固定无衬线 | 讲清楚 Agent Loop 分支、循环与终止条件 |
| [09](./ir/09-sequence-blueprint.json) | [<img src="./images/09-sequence-blueprint.png" width="190" alt="04 时序图 · Blueprint 工程蓝图风">](./images/09-sequence-blueprint.png) | 04 时序图 | Blueprint 工程蓝图风<br/><sub>深海蓝图纸底 + 青蓝细线 + 琥珀焦点</sub> | Blueprint 等宽工程字 | 讲清一次请求里模型、工具与存储的交互顺序 |
| [10](./ir/10-bipanel-editorial.json) | [<img src="./images/10-bipanel-editorial.png" width="190" alt="05 bipanel 左右双栏 · Editorial 编辑杂志风">](./images/10-bipanel-editorial.png) | 05 bipanel 左右双栏 | Editorial 编辑杂志风<br/><sub>纸白 + 蓝石灰 + 陶土橙焦点</sub> | Editorial 固定无衬线 | Harness 与 Harness SDK 两种使用方式对照 |
| [11](./ir/11-teaser-editorial.json) | [<img src="./images/11-teaser-editorial.png" width="190" alt="06 teaser 横版阶段管线 · Editorial 编辑杂志风">](./images/11-teaser-editorial.png) | 06 teaser 横版阶段管线 | Editorial 编辑杂志风<br/><sub>纸白 + 层带低饱和色块 + 陶土橙焦点</sub> | Editorial 固定无衬线 | PPT 首图 / 系统管线 / 横向阶段总览 |
| [12](./ir/12-stacked-editorial.json) | [<img src="./images/12-stacked-editorial.png" width="190" alt="07 stacked 纵向嵌套 · Editorial 编辑杂志风">](./images/12-stacked-editorial.png) | 07 stacked 纵向嵌套 | Editorial 编辑杂志风<br/><sub>纸白 + 四层淡彩 + 蓝色核心卡</sub> | Editorial 固定无衬线 | 竖屏信息图 / 知识解剖 / 报告内页 |

## 6. F1 论文族（12 图）

| # | 预览（点击查看大图） | 版式骨架 | 风格族 · 主题与配色 | 字体 | 最适合 |
|---|---|---|---|---|---|
| [13](./ir/13-spine-ink-carmine.json) | [<img src="./images/13-spine-ink-carmine.png" width="190" alt="08 spine 主干总线 · Paper · ink-carmine（墨黑胭脂）">](./images/13-spine-ink-carmine.png) | 08 spine 主干总线 | Paper · ink-carmine（墨黑胭脂）<br/><sub>学术酒红 #B23A48 + 墨黑暖灰</sub> | academic（XITS + 宋体） | 论文方法总览 / 系统架构首图（酒红学术风） |
| [14](./ir/14-spine-mono-blue.json) | [<img src="./images/14-spine-mono-blue.png" width="190" alt="08 spine 主干总线 · Paper · mono-blue（科技蓝）">](./images/14-spine-mono-blue.png) | 08 spine 主干总线 | Paper · mono-blue（科技蓝）<br/><sub>科技蓝 #1D4ED8 单色明度梯度</sub> | Lexend + 微软雅黑 | 科技公司技术报告 / 蓝色系论文架构图 |
| [15](./ir/15-lanes-h-science.json) | [<img src="./images/15-lanes-h-science.png" width="190" alt="09 lanes-h 横向等大分区 · Paper · science（Science AAAS）">](./images/15-lanes-h-science.png) | 09 lanes-h 横向等大分区 | Paper · science（Science AAAS）<br/><sub>Science 靛蓝 / 青绿 / AAAS 红</sub> | campus（Times New Roman + 微软雅黑） | 横向 4 阶段 / 论文跨栏总览 |
| [16](./ir/16-lanes-h-ink-carmine.json) | [<img src="./images/16-lanes-h-ink-carmine.png" width="190" alt="09 lanes-h 横向等大分区 · Paper · ink-carmine（墨黑胭脂）">](./images/16-lanes-h-ink-carmine.png) | 09 lanes-h 横向等大分区 | Paper · ink-carmine（墨黑胭脂）<br/><sub>酒红 + 暖灰纸感 + 三栏等大</sub> | times（Times New Roman + 宋体） | 三阶段等大框 / 酒红正式论文插图 |
| [17](./ir/17-serpentine-forest-ochre.json) | [<img src="./images/17-serpentine-forest-ochre.png" width="190" alt="10 serpentine 蛇形折行 · Paper · forest-ochre（森林赭石）">](./images/17-serpentine-forest-ochre.png) | 10 serpentine 蛇形折行 | Paper · forest-ochre（森林赭石）<br/><sub>森林绿 #2F5B47 + 赭石 #AE7E2B</sub> | roboto-serif（Roboto Serif + 宋体） | A4 / 单栏受限版心下的长链流程 |
| [18](./ir/18-unet-midnight-copper.json) | [<img src="./images/18-unet-midnight-copper.png" width="190" alt="11 unet U 型对称 · Paper · midnight-copper（午夜蓝铜）">](./images/18-unet-midnight-copper.png) | 11 unet U 型对称 | Paper · midnight-copper（午夜蓝铜）<br/><sub>午夜蓝 #28435E + 铜色 #B5672D</sub> | sans（Arial + 微软雅黑） | U 型对称方法图（循环展开 / 编解码结构） |
| [19](./ir/19-dual-column-ink-carmine.json) | [<img src="./images/19-dual-column-ink-carmine.png" width="190" alt="12 dual-column 双柱 · Paper · ink-carmine（墨黑胭脂）">](./images/19-dual-column-ink-carmine.png) | 12 dual-column 双柱 | Paper · ink-carmine（墨黑胭脂）<br/><sub>酒红 + 暖灰 + 双柱对齐</sub> | academic（XITS + 宋体） | 双柱编码-解码 / 控制面与执行面对照 |
| [20](./ir/20-contrast-verdict.json) | [<img src="./images/20-contrast-verdict.png" width="190" alt="13 contrast 对比泳道 · Paper · verdict（蓝灰裁决）">](./images/20-contrast-verdict.png) | 13 contrast 对比泳道 | Paper · verdict（蓝灰裁决）<br/><sub>prior 灰 vs ours 蓝 + 裁决角标</sub> | campus（Times New Roman + 微软雅黑） | Baseline vs Ours / 两种方案镜像对照 |
| [21](./ir/21-grid-neurips.json) | [<img src="./images/21-grid-neurips.png" width="190" alt="14 grid 等宽网格 · Paper · neurips（顶会 pastel）">](./images/21-grid-neurips.png) | 14 grid 等宽网格 | Paper · neurips（顶会 pastel）<br/><sub>NeurIPS 2025 Soft Tech Pastels + 琥珀焦点</sub> | sans（Arial + 微软雅黑） | 能力全景 / 模块清单 / contribution mosaic |
| [22](./ir/22-spine-grayscale.json) | [<img src="./images/22-spine-grayscale.png" width="190" alt="08 spine 主干总线 · Paper · grayscale（黑白灰）">](./images/22-spine-grayscale.png) | 08 spine 主干总线 | Paper · grayscale（黑白灰）<br/><sub>纯中性灰阶 + 深墨黑焦点</sub> | times（Times New Roman + 宋体） | 黑白打印安全 / 学位论文硬指标 |
| [23](./ir/23-layered-paper-ink-carmine.json) | [<img src="./images/23-layered-paper-ink-carmine.png" width="190" alt="01 基础分层（paper 适配） · Paper · ink-carmine（墨黑胭脂）">](./images/23-layered-paper-ink-carmine.png) | 01 基础分层（paper 适配） | Paper · ink-carmine（墨黑胭脂）<br/><sub>学术酒红 #B23A48 + 暖灰纸感</sub> | roboto-serif（Roboto Serif + 宋体） | 论文正文里的分层架构 / 正式报告插图 |
| [24](./ir/24-free-topology-paper-mono-blue.json) | [<img src="./images/24-free-topology-paper-mono-blue.png" width="190" alt="02 自由拓扑（TALA / ELK） · Paper · mono-blue（科技蓝）">](./images/24-free-topology-paper-mono-blue.png) | 02 自由拓扑（TALA / ELK） | Paper · mono-blue（科技蓝）<br/><sub>科技蓝 #1D4ED8 单色明度梯度</sub> | lexend（Lexend + 微软雅黑） | 论文中的关系拓扑 / Hub-and-Spoke 能力图 |

## 7. 如何复现

所有 IR 都在 [ir/](./ir/)；图片已按最长边 / 最大宽度 1800px 优化，原始构建产物在本地临时目录（不随仓库提交）。

```bash
# F2：屏幕 / 飞书族（SVG + PNG）
node scripts/build-diagram.mjs docs/showcase/strands-agent/ir/01-layered-editorial.json \
  --out-dir ./out/strands-01 --no-openapi

# F1：论文族（含 TikZ/PDF/PPTX 全量导出；只预览 PNG 可加 --no-latex-pdf --no-pptx）
node scripts/build-diagram.mjs docs/showcase/strands-agent/ir/13-spine-ink-carmine.json \
  --out-dir ./out/strands-13
```

> 重新生成图片后请保持 `manifest.json` 与 README 表格同步；新增图需要重新跑四重门禁并更新版本号 / CHANGELOG。
