---
name: feishu-board-studio
description: >
  飞书画板终极工坊：从环境连接到出图的全流程单一 skill。触发词：画架构图、画流程图、画板、
  飞书画板、飞书架构图、信息图、海报图、知识卡片图、把架构画到飞书、画到飞书、白板图。
  三风格体系：纯架构图风（架构/流程/时序默认，淡彩分区+数字徽章+图标节点，零解释文字）、
  信息图海报风（编号徽章 + UI 图标 + 分区知识卡，适合大赛路演/科普）与
  低饱和商务风（适合汇报）。IconPark 图标程序嵌入 + 35 内置图标库 + 画板原生图标库映射、四套主题色板、10 种构图原型、SVG 模板、
  静态校验脚本；覆盖 lark-cli 安装、两步设备流认证、SVG 创作、渲染校验、两阶段交付、
  写入飞书、导出复核与已知坑修复。独立自包含，不依赖其他 skill。
agent_created: true
version: 1.5.0
metadata:
  requires:
    bins: ["lark-cli", "node"]
---

# 飞书画板工坊 feishu-board-studio

把一段逻辑/一个架构/一份讲稿变成一张"先讲清楚、再好看"的飞书画板。
本 skill 是全流程唯一入口：**环境认证 → 内容提炼 → 构图 → 风格 → SVG 创作 → 校验 → 预览确认 → 写入飞书 → 导出复核**。

## 总流程（七步，按序执行）

### Phase 0 · 环境与认证

跑一次检查，通过则跳到 Phase 1：

```bash
lark-cli --version          # ≥1.0.90
lark-cli auth status        # identities.user.status == "ready" 或 "needs_refresh"
```

- `needs_refresh` 可直接调 user API（自动刷新）；未认证或无 lark-cli → 按 [`references/env-and-auth.md`](references/env-and-auth.md) 安装 + 两步设备流认证（需要用户浏览器操作，链接+二维码一起给）。
- 画板读写必须 `--as user`（bot 看不到用户画板）。
- Windows 坑：凡参数含 `&`（如 auth qrcode 的 URL），必须用 node 直跑入口，cmd 会拆命令。

### Phase 1 · 内容提炼与构图

先内部提炼（不问用户）：一句话结论 → 主要实体 → 主链路方向 → 分支/回流/异常 → 状态与里程碑。删掉不改变读者判断的细节；缺失信息标"待确认"，最多 3 项。

然后读 [`references/composition.md`](references/composition.md) 选构图，命中即停：

| 信号 | 构图 |
|---|---|
| 日期/里程碑/进度 | timeline |
| 角色/职责交接/审批 | swimlane |
| 系统分层/上下游 | layered-architecture |
| 输入→加工→资产→反馈回流 | operating-loop |
| 方案分叉/多路径 | branching-paths |
| 稳定主链路+痛点/改造点 | mainline-improvements |
| **知识讲解/路演科普/一个概念讲透** | **poster-infographic**（本 skill 新增，见 Phase 2） |
| 网络拓扑、hub-spoke 中心辐射、服务依赖图、"类似拓扑图/别一层层堆" | **network-topology**（中心 hub 闭环 + 点对点连线 + 虚线域分组 → [`references/composition.md`](references/composition.md)） |
| 消息时序、交互顺序、"画个时序图" | **sequence**（`templates/sequence.svg` 实测示例 + 要点 → [`references/composition.md`](references/composition.md)） |
| 步骤流、审批流、含判断/循环的"画个流程图" | **flowchart**（药丸起止 + 过程卡 + 判断菱形 + 回环外侧通道 → [`references/composition.md`](references/composition.md)） |

多个关系并存时只选一个主构图，其余用局部容器/虚线表达。

### Phase 2 · 风格选择与设计简报

三选一（**画架构图/流程图/时序图默认纯架构风**；用户没说时：概念讲解/路演科普用海报风、汇报用商务风）：

- **纯架构图风（technical-architecture）★默认**：白底 + 淡彩分区容器 + 数字徽章 + 图标节点（名称+一行小注）+ 主实线/辅虚线。**架构图就是架构**：禁止金句收尾、示例演示区、适用场景卡、优势vs局限、关系总结文字块。规范 → [`references/style-architecture.md`](references/style-architecture.md)
- **信息图海报风**：编号方块 + 大图标节点 + 分区知识卡（核心组件 N 宫格 / 机制横卡；"示例演示/底部金句"仅用户明确要求才加）。四套主题色板（暖纸琥珀/科技蓝/墨绿/石墨黑金）+ 自定义主色。规范 → [`references/style-poster.md`](references/style-poster.md)
- **低饱和商务风**：浅色容器 + 语义色卡片 + 图例。规范 → [`references/style-business.md`](references/style-business.md)
- **科研论文风**（论文方法图/学术汇报/技术评审）：灰度+单强调（学术极简）/ NeurIPS 柔和科技淡彩 / 现代极简三子主题；线宽统一、扁平、正交、虚线=辅助流。规范 → [`references/style-paper.md`](references/style-paper.md)

写 4 行设计简报（构图+原因 / 唯一视觉焦点 / 主阅读方向 / 颜色角色分配）。

### Phase 3 · SVG 创作

- 从 `assets/templates/` 骨架改内容，不从空白画布排。**架构/分层用 `architecture.svg`（纯架构风首选）**，拓扑/总线用 `bus-topology.svg`（hub-spoke 改 `layered-architecture.svg` 或参考 composition.md），**时序图用 `sequence.svg`（实测全绿示例）**，**流程图用 `flowchart.svg`（实测全绿示例）**，海报风用 `poster.svg`，流程用 `flow.svg`（含判断/循环的流程图 → composition.md flowchart 要点），其余参考商务模板自行排版。
- 图标三轨接入（详见 [`references/feishu-icon-library.md`](references/feishu-icon-library.md)）：
  1. **IconPark 嵌入（首选）**：`node scripts/iconpark-fetch.mjs <关键词> --color <主题色>` 按语义取 2000+ 图标（与画板内置 IconPark 同源），输出清洗后的 48×48 `<g>` 片段，改 translate 坐标内联进主 SVG；
  2. **内置手绘库兜底**：`assets/icons/` 35 个片段（索引 `assets/icons/ICONS.md`）；
  3. **画板原生图标库**：API 不可建，出图后按映射表给用户中文搜索词，画板左侧图标面板手动拖入。
- 图标布局硬规则（海报/商务风卡片）：**带序号的卡片，序号方块放最左侧、垂直居中**（36×36 圆角方块，`y = card.y + (card.h−36)/2`，标题正文右移至 x+68）；管线节点序号方块 32×32（x+14, y+36）。**纯架构风不用序号方块**，用圆形数字徽章 r=16 + 卡片左色条（→ [`references/style-architecture.md`](references/style-architecture.md)）。图标要大且与内容适配：宫格卡 40px 右上角、管线节点 40-48px、场景行 26-28px；图标高 ≤ 卡高−40。每卡至多 1 个图标，同图统一主题与线宽。
- 硬规则（违反会被画板拒绝或降级）：
  - 文字只用 `<text>`/`<tspan>`，**不写 font-family**（画板硬编码 Noto Sans SC）；正文 ≥14px，标签 ≥12px
  - 禁 `<pattern>`/`<clipPath>`/`<mask>`/`<filter>`（**含 feDropShadow，校验器一票否决**）/`radialGradient`；立体感靠描边、左色条与色块分层
  - 连线用正交 `<polyline>`（水平/垂直折点），主流程实线 2.5-3px，配置/回流虚线 1.5-2px；**方向用 `<polygon>` 手绘三角箭头**（长 14px 尖头贴目标边缘，线体缩短到三角底边；polyline 不支持 marker）
  - 纯架构风遵守**垂直主干原则**：跨层连线优先纯垂直直线（调整同带节点顺序对齐中心），确需折线走画布左右留白通道、折点 ≤2 → [`references/style-architecture.md`](references/style-architecture.md)
  - 中文按 1em、拉丁按 0.6em 估宽，容器宽留足；text-overflow 报错时**缩短文案**，不缩字号
  - 保留 `data-node`/`data-box`/`data-for`/`data-connector`/`data-from`/`data-to` 标记
- 产物目录：`./diagrams/YYYY-MM-DDTHHMMSS/`（diagram.svg / diagram.png / validation.json）。

### Phase 4 · 校验与渲染

```bash
cd <产物目录>
# 1) 静态语义校验（0 error 才能继续）
node <本skill目录>/scripts/validate-diagram.mjs diagram.svg --json validation.json
# 2) 画板兼容性检查（0 error 0 warning 才能继续）
npx -y @larksuite/whiteboard-cli@^0.2.13 -i diagram.svg -f svg --check
# 3) 渲染 PNG 目检（视觉焦点/阅读顺序/溢出/交叉连线/留白）
npx -y @larksuite/whiteboard-cli@^0.2.13 -i diagram.svg -o diagram.png -f svg
```

目检不过 → 迭代（最多 2 轮）；whiteboard-cli 渲染崩溃或两轮仍 text-overflow → 弃 SVG 换 mermaid 重画（Mermaid 多行节点用字面 `\n`；避免 `&` `<` `>`；`<br/>` 会被 XML 当标签）。

### Phase 5 · 第一阶段交付（预览确认）

向用户展示：diagram.png + 一句话"选了什么构图+为什么" + 最多 3 项"待确认"。**此时停止，不写飞书。** 用户改 → 局部调整重新预览；用户确认 → Phase 6。
（用户明确说"直接写入/不用确认"可跳过本阶段。）

### Phase 6 · 写入飞书

按目标分三条路，细节与坑 → [`references/write-and-verify.md`](references/write-and-verify.md)：

```bash
# A. 新建文档承载（多图/首次交付推荐）
lark-cli docs +create --as user --doc-format xml --content @./doc.xml
#   doc.xml 里每个图一个 <whiteboard type="mermaid|svg"> 块

# B. 追加到已有文档
lark-cli docs +update --doc <doc_id> --command append \
  --content '<whiteboard type="blank"></whiteboard>' --as user
#   取响应 new_blocks[].block_token，然后：

# C. 写入画板（token 来自 A/B 或用户直接给的 wbcn Token）
lark-cli whiteboard +update --as user --whiteboard-token <token> \
  --input_format svg --source @./diagram.svg \
  --idempotent-token "<10字符以上唯一串>"
#   覆盖已有画板才加 --overwrite（整板重建，须先确认）
```

- 幂等 token：同一次逻辑更新复用同一个，重试不要换新。
- 已有画板的编辑（增量/微调/重绘）与有损确认 → [`references/write-and-verify.md`](references/write-and-verify.md)。

### Phase 7 · 导出复核

```bash
lark-cli whiteboard +export --as user --whiteboard-token <token> \
  --output-type preview --output ./board-final.jpg   # 必须 .jpg + 相对路径
```

核对飞书重排后的文字/连线/边界；有问题修 SVG 源码重写再导。最终回复：飞书链接 + 本地预览 + "仍可调整结构/文案/配色"。

## 特殊模式

- **仓库架构图**（"把这个项目架构画出来"）：先读 [`references/repo-mode.md`](references/repo-mode.md) 做仓库梳理，再走标准流程。

## 不触发（反例）

- 与出图无关的请求：写文档、改代码、纯概念问答 → 走对应能力，不进本流程
- 用户只是问"这个 skill 怎么用 / 能画什么" → 直接解释，不启动七步流程
- 一次性小改动（改个颜色/文字）且无画板 token → 先要 token，不要整板重画

## 已知坑速查（全流程实测沉淀）

| 坑 | 解法 |
|---|---|
| Windows cmd 拆含 `&` 的参数 | 用 node 直跑 `node <npm-root>/@larksuite/cli/scripts/run.js <子命令>` |
| mermaid 多行标签：`docs +create` 通道 `\n` 有效，`whiteboard +update` 通道渲染成字面 `\n` | mermaid 尽量走 create；或改单行标签 |
| preview 导出有缓存 | 覆盖更新后换文件名重新导出 |
| 设备码/verification_url 约 10 分钟过期 | 过期重跑 `auth login --recommend --no-wait --json` 拿新码，不要反复短 timeout 重试 |
| `--format json` 判成功看 `ok == true` | 不要看 `code == 0`（成功信封没有 code） |
| 画板不支持 pattern/clipPath/mask/blur | 直接不用；**`<filter>` 一律不支持（含 feDropShadow），阴影/发光全靠描边与色块分层模拟** |
| 渐变 `gradientUnits="userSpaceOnUse"` 会降级成不可编辑图片 | 沿用默认 objectBoundingBox |

## 质量门槛

- 一张图只有一个第一视觉焦点；主链路从头到尾连续。
- **一气呵成检查**（纯架构风）：层带间距 30px 均匀无中部空洞、画布无预留死高度、连线数 ≤ 节点数×0.8、无跨层上行长箭头（→ [`references/style-architecture.md`](references/style-architecture.md)）。
- 颜色表达语义；≥3 种线条语义必须有图例（纯架构风只允许实线/虚线两种语义，无需图例）。
- 卡片结构分风格：**纯架构风 = 图标 + 名称 + 一行小注（≤14 字）**；海报风 = "编号/类型 → 标题 → 说明（≤3 行）→ 产出/状态"。
- **纯架构风硬禁项**：金句收尾条、示例演示区、适用场景卡、优势vs局限对照、"关系总结"文字块——架构图只画架构。
- 宁可减内容，不缩成注脚墙。
