# 风格范式规范（Style Paradigms）— IR 流水线的 7 套视觉范式

> 注：`references/style-paper.md` 是 v1 手写模板时代的学术配色参考；**画论文图请统一使用 `style: "paper"` IR 范式**（完整权威规范见 [`paper-figures.md`](./paper-figures.md)，本文件 2.7 节给出核心规格摘要）。

## 0. 什么是「风格范式」（Style Paradigm）

**范式 ≠ 色板**。色板只换颜色；范式是一套**完整、可执行的设计契约**，包含六个不可拆分的部分：

1. **设计血统与适用语境**（这套风格为什么存在、给谁看）
2. **语义色 Token 表**（背景 / 卡底 / 描边 / 主文字 / 次文字 / 图标 / 焦点色 / 连线色，均满足 WCAG 对比度契约）
3. **节点造型规格**（形状、圆角、描边宽度、图标尺寸与摆位、文字层级与对齐）
4. **容器与徽章规格**（分区底色、边界线型、标题与数字徽章形态）
5. **连线与箭头规格**（主/辅线色与宽度、虚线 pattern、箭头长宽、标签色与新增线义）
6. **程序强制纪律**（不靠模型自觉、由代码强制执行的范式铁律）+ **构图与布局偏好**

所有范式**共用同一条 IR 自动布局与四重门禁流水线**（`build-diagram.mjs`）。在 IR 顶层写一个字段 `"style": "<范式名>"` 即可切换，**不需要也不应该修改 SVG 或手调坐标**。

---

## 1. 范式选择路由表（用户意图 → `style`）

| 用户说法 / 场景信号 | `style` 值 | 默认主方向 | 视觉一句话 | 什么时候别选它 |
|---|---|---|---|---|
| 正式架构评审、画到飞书、架构图就是架构、默认 | `pure-arch` | DOWN | 白底淡彩层带 + 数字徽章胶囊 + 左色条图标卡 + 蓝实线/灰虚线 | 用户明确要活泼/手绘/深色视觉时 |
| 杂志风、编辑级、像 diagram-design、高级感克制、发技术博客 | `editorial` | **RIGHT（左→右）** | 雾白纸 + 墨字 + 蓝石灰细线 + 焦橘 1~2 焦点 + 右上单色小图标 | 需要严格多层上下堆叠且色彩丰富的传统汇报 |
| Claude 风、暖色风、暖纸风、Anthropic、温和讲解 AI | `claude` | DOWN | 暖奶油底 + 4 色 pastel 分层 + 竖版居中图标卡 | 严肃黑白投标文档、需要冷静蓝灰商务感时 |
| 蓝图风、工程图、蓝图纸、部署拓扑、云原生蓝图 | `blueprint` | DOWN（或自由拓扑） | 深海蓝图纸底 + 亮青方角细线 + 工程括号角标 | 需要嵌入浅色打印文档且不能大面积深底时 |
| 手绘风、草图、铅笔、涂鸦、讨论稿、头脑风暴 | `sketch` | 按图种（流程图自动排） | 暖纸底 + 铅笔双道抖线框（文字锐利）+ 墨线 | 需要精确工业制图的正式交付文档 |
| Notion 风、极简、嵌入文档/Wiki、干净柔和 | `notion` | DOWN | 白底浅灰卡 + pastel 图标底托 + 虚线分组 + 全图统一细蓝线 | 强调复杂多色告警/状态语义映射时 |
| 论文架构图、顶会方法图、Figure 1、NeurIPS/ICML/CVPR 风、研究技术路线图、开题报告图 | `paper` | RIGHT（横向 `spine` 方法图）/ DOWN（技术路线图） | 横幅低饱和 pastel（或黑白灰度）+ 深灰细前向线 + 虚线残差 + ⊕ 圆算子 + `×N` 层叠 + 左上 Legend | 需要 LaTeX 原生数学字体逐像素对齐的排版终稿（可出 SVG 再进 Inkscape/TikZ 润色） |

`palette` 字段（`tech-blue` / `warm-amber` / `graphite`）**只对 `pure-arch` 生效**；其它范式的色值已按各自 WCAG 契约固化在 token 表中，换色请直接换范式。

---

## 2. 各范式详细规格卡（与代码参数一致）

### 2.1 `pure-arch` —— 纯架构图风（默认招牌）

- **血统**：本 skill 原创，提炼自 PLM 系统架构、Java 分层、Hermes Agent、AI 客服四张标杆图。
- **核心 Token**（以 `palette: "tech-blue"` 为例）：
  - 背景 `#FFFFFF`；主文字 `#172033`；小注 `#6B778C`；容器标签文字 `#4B5C75`
  - 卡片：填充 `#FFFFFF`，描边 `#4E78D6`（focus 卡 2.8px 主蓝 `#3B7BE0`），圆角 `rx=10`；左缘 `4px` 圆角色条（随分区主色 `#3B7BE0` / `#4FA572` / `#C9953C`）
  - 分区容器：3 组淡彩循环（`#EEF4FD/#CFE0F8` 蓝、`#EFF8F2/#D2ECDA` 绿、`#FCF7EC/#F1E3C3` 琥珀），顶部左侧白底/色块圆徽章 r=13 + 分区名
  - 连线：主 `#3B7BE0` 2.5px 实线；辅 `#7C8798` 1.8px `dasharray="6 5"`；polygon 箭头长 14px、半宽 6.5px
- **造型**：图标 36px 左置于 `x+20`，名称 `17px bold` 在 `x+68`（基线 `y+36`），小注 `14px` 在 `y+64`；起止药丸 `rx=h/2` 图标+文字居中；判断菱形 `248×148` 琥珀底 `#FCF7EC` + 问号图标。
- **程序强制纪律**：禁金句/示例演示/适用场景/优势局限（标题与全文门禁拦截）；禁 `<filter>`；图标 100% 覆盖；只允许实线主流程与虚线辅助两种线义。
- **最小骨架**：
  ```json
  { "style": "pure-arch", "kind": "architecture", "palette": "tech-blue", "title": "系统分层架构",
    "containers": [{ "id": "l1", "label": "接入层" }, { "id": "l2", "label": "核心层" }],
    "nodes": [{ "id": "u", "label": "Web 端", "icon": "computer", "container": "l1" },
              { "id": "s", "label": "核心服务", "icon": "server", "container": "l2", "focus": true }],
    "edges": [{ "from": "u", "to": "s" }] }
  ```

### 2.2 `editorial` —— 编辑级杂志风（diagram-design 官方基因）

- **血统**：`cathrynlavery/diagram-design`（GitHub 8.5 万星）官方 `style-guide.md` 与 `type-architecture.md`。
- **核心 Token**：
  - 背景（雾白纸）`#F5F5F5`；容器底 `#ECECEC`；卡片底 `#FFFFFF`
  - 主墨 `ink #2D3142`（名称 18px bold、标题 36px）；蓝石灰 `muted #4F5D75`（小注 14px、**默认连线与箭头色**、图标色）；容器文字 `#4F5D75`
  - 描边：普通卡 `#D4D7DE` `1.3px` `rx=6`（小圆角细发丝边，**无左色条**）
  - **唯一强调色 accent `#BF4520`（焦橘）**：焦点卡底 `#FDF3EF` + 焦橘描边 2px + 焦点图标/焦点入线同色
  - 外部 HTTP/API 线（`edge.style: "link"`）：`link #2E5AA8`（1.8px 实线）
- **造型**：**文字主导排版**——左侧大字名称 + 下方小注，**右上角 24px 单色小图标**（不抢文字）；图标卡尺寸预算给标题留足右侧空间。
- **连线与箭头**：主 `#4F5D75` `1.8px`；辅 `#4F5D75` `1.4px` `dasharray="4 3"`（上游规则：虚线用同色轻线宽）；link 线 `#2E5AA8`；**箭头小巧精致（长 10~11px，半宽 ~5px，非粗三角）**；边标签色同连线色。
- **程序强制纪律（Focus Budget）**：
  - **全图焦橘焦点 ≤ 2 个**。代码按 `显式 focus:true 优先、decision 其次` 排序只取前 **2** 个赋焦橘（`_effectiveFocus`），超出的 `focus:true` 自动降级为墨色中性卡（普通 `#FFFFFF` 底 + `#D4D7DE` 边），连入它的连线也不会变焦橘。
  - 箭头色纪律：普通连线一律蓝石灰，只有流入焦点的 `main` 线才上焦橘——保证 1-accent 视觉重心。
- **构图偏好**：默认 `direction: "RIGHT"`（左→右阅读）；适合无容器自由流或 2 个左右信任域分组。
- **最小骨架**：
  ```json
  { "style": "editorial", "kind": "architecture", "title": "Edge to Origin",
    "nodes": [
      { "id": "u", "label": "Reader 读者", "note": "HTTPS 请求", "icon": "user" },
      { "id": "cdn", "label": "CDN Edge", "note": "边缘缓存", "icon": "cloud-storage" },
      { "id": "app", "label": "App Origin", "note": "SSR 渲染核心", "icon": "server", "focus": true }
    ],
    "edges": [{ "from": "u", "to": "cdn", "label": "HTTPS", "style": "link" }, { "from": "cdn", "to": "app", "label": "SSR" }] }
  ```

### 2.3 `claude` —— 暖纸人文插图风（Anthropic 博客插图基因）

- **血统**：Anthropic Claude 博客技术插图规范（柔色块 + 深灰描边 + 温润纸感）。
- **核心 Token**：
  - 背景暖奶油 `#F8F6F3`；文字主 `#1A1A1A`（17px bold）、小注 `#2E2E2E`（14px，均 >8:1 对比度）
  - 4 色 pastel 分层卡底（按层 `colorIndex` 原始序号 `% 4` 循环）：**柔蓝 `#A8C5E6` → 薄荷绿 `#9DD4C7` → 暖米黄 `#F4E4C1` → 雾灰 `#E8E6E3`**
  - 卡片描边深灰 `#4A4A4A` `2.2px` `rx=12`；focus 描边暖陶土 `#B85C38` `3px`
  - 容器：透明底 `fill="none"` + 暖灰虚线 `stroke="#C8C2B8"` `dasharray="6 4"`，标签 `#5A5550`（安全扫描避开连线）
  - 连线：主 `#5A5A5A` `2.2px`；辅 `#7A756E` `1.6px` `dasharray="5 4"`；箭头长 12px 半宽 6px。
- **造型（标志性差异）**：**竖版居中卡（高 116px 带小注 / 96px 无小注）**——顶部 `32px` 墨色图标居中（`y+15`），下方名称居中（基线 `y+77`），小注居中（基线 `y+101`）。起止药丸填暖米黄，判断菱形填暖米黄。
- **程序强制纪律**：4 色严格按层循环（同层同色、层间交替），不逐节点乱配色；文字 100% 深色不随卡色变浅。
- **写作技巧**：想让主链从上到下笔直，在各层 `nodes` 声明里把主链上下游放在**相同的列位置序号**上。
- **最小骨架**：同 `evals/samples/style-claude.ir.json`（把 `"style"` 改为 `"claude"` 即可复用到自己的分层 IR）。

### 2.4 `blueprint` —— 工程蓝图风

- **血统**：经典工程晒图蓝图 + Blueprint 技术图规范。
- **核心 Token**：
  - 图纸底 `#0B223D`；卡片底 `#102C4D`；容器底 `#0E2745`
  - 主描边/主连线亮青 `#4CC3F0`（卡 `1.5px` `rx=2` 方角）；图标亮青 `#7FDBFF`；文字浅青白 `#EAF8FF`（17px bold）、小注 `#8FD8FF`（14px）
  - focus / 判断焦点琥珀 `#FFB547`（描边 2.4px / 菱形描边）
  - 容器边界青色虚线 `stroke="#3B9AC9"` `dasharray="6 4"`；连线主 `#4CC3F0` 2.2px、辅 `#5AA9D6` 1.5px `6 4` 虚线；箭头长 12px 半宽 5.5px。
- **造型细节**：
  - **四角内侧工程括号 L 标**：距卡边 4px、边长 10px 的青色细 L 折线（严格避开文字行基线位置），外部再配画布四角的图纸 L 外框角标（距边 44px、长 28px，不横贯画布顶部以免碰主标题）。
  - 分区标题优先走「安全位置纯文字 + 青圆徽章（亮青 `#4CC3F0` 圆配深海蓝黑数字）」，找不到空位时用深色底胶囊衬底；时序循环帧标签块为**亮青 `#4CC3F0` 底配 `#0B223D` 深色字**（对比度 ~8.4:1，实测合规）。
- **程序强制纪律**：**禁 `<pattern>` 网格**（画板不支持且会干扰走线门禁），蓝图网格感由图框角标与方角线型表达；文字与线对比度全过 WCAG 检查（0 warning）。
- **最小骨架**：同 `evals/samples/style-blueprint.ir.json`。

### 2.5 `sketch` —— 手绘铅笔草图风

- **血统**：diagram-design sketchy「Filter shapes, NOT text（只抖图形不抖文字）」原则 + C4 暖纸铅笔回声（pencil echoes）。
- **核心 Token**：
  - 暖纸底 `#FBF9F4`；卡片纸白 `#FFFFFF`（极淡底线 `#E8E2D6` `rx=3`）；铅笔主墨色 `#3D3A33`；文字主 `#2B2823`（17px bold）、小注 `#5E574B`（14px）
  - 容器底 `#F6F2E9`，配铅笔灰抖线框 `stroke="#8C8478" 1.2px`；判断菱形填 `#F5EBDD` 描边陶土 `#B85C38`
  - 连线：主墨色 `#3D3A33` `2px` **严格正交**（画板要求连线必须正交，手绘感只放在卡片/容器外框上！）；辅 `#6E675C` `1.6px` `5 4` 虚线；箭头长 13px 半宽 7px（略宽铅笔三角）。
- **造型（手绘抖线生成算法）**：
  - 用固定种子 PRNG（`mulberry32`，按节点 id 哈希）沿矩形四边每 ~28px 布点，在法线方向加 **±1.8~2.1px** 偏移，画 **2 道闭合 `<polyline>`**：第 1 道 `#3D3A33` `1.6px` 实色，第 2 道 `stroke-opacity="0.4" 1px` 微错位叠加 → 形成铅笔来回描的「回声感」。
  - 判断菱形同样用两道法向偏移（±4.5px / ±5.5px）抖线 polyline 描绘，与卡片笔触统一。
- **程序强制纪律**：
  - **文字 100% 不参与抖动**，且手绘 polyline 不带 `data-connector`（不触发连线正交/箭头门禁）、不带 `data-box`（不触发节点重叠），且离文字框保持安全距离（门禁实测验证 0 碰撞）。
  - 绝对不用 `<filter>` / `feTurbulence`（画板一票否决项）。
- **最小骨架**：同 `evals/samples/style-sketch.ir.json`。

### 2.6 `notion` —— Notion 极简文档风

- **血统**：Notion Clean 规范（大留白、细虚线分组、单一箭头色、扁平无阴影），并按用户「图标必须」偏好加入 Notion 页面图标的 pastel 底托语言。
- **核心 Token**：
  - 背景纯白 `#FFFFFF`；卡片浅灰 `#F9FAFB` 描边 `#E5E7EB` `1.2px` `rx=8`（focus 卡蓝描边 `#3B82F6`）
  - 文字主 `#111827`（17px `font-weight="600"`）、小注 `#4B5563`（14px）；容器文字 `#4B5563`
  - 图标底托 3 色 pastel（按层 `% 3`）：蓝底 `#EBF3FE` 配蓝图标 `#2563EB` / 绿底 `#ECF7F0` 配绿图标 `#2E9E5B` / 琥珀底 `#FDF4E7` 配琥珀图标 `#D97706`
  - 容器：透明底 `fill="none"` + 虚线框 `stroke="#D1D5DB"` `dasharray="5 4"`；连线：**全图统一 `#3B82F6`**（主 2px 实线、辅 1.6px `4 3` 虚线，同色蓝！），箭头长 11px 半宽 5px；边标签 `#2563EB`。
- **造型**：卡左侧 **44×44 圆角底托（`rx=11`）** + 内嵌 `24px` 单色小图标，文字统一在 `x+70` 左对齐；卡高 88（带小注）/ 76（无小注）。
- **程序强制纪律**：单一箭头色（除字色深一号蓝 `#2563EB` 保证文字对比度外，线条与箭头全部 `#3B82F6`）；底托色严格控制 3 种，全图非白填充色数 ≤4（远低于校验器 ≤7 限制）。
- **最小骨架**：同 `evals/samples/style-notion.ir.json`。

### 2.7 `paper` —— 学术论文范式 v2（顶会 Figure 1 / 模型解剖 / 对比图 / LaTeX 投稿配图）

> **完整权威文档**：[`paper-figures.md`](./paper-figures.md)（8 类顶会首图统计路由、会场 pt 宽度表、公式与字形白名单、5 大布局骨架完整模板、Paper Critic 自迭代 SOP、LaTeX/TikZ/PDF/PPTX 用法与反模式表）。此处仅列六要素规格摘要。

- **血统与依据**：NeurIPS 2025 "Soft Tech & Scientific Pastels" + PaperBanana/PaperVizAgent（四维两级评价、Critic 迭代）+ FigGenie（3,528 篇顶会 Figure 1 与 16,105 张系统插图统计规则，MIT）+ LaTeX/TikZ 印刷物理（第三方许可与署名见 `THIRD_PARTY_NOTICES.md`）。
- **语义 Token 与色板（`paperTheme`）**：5 套色板 —— `neurips`（低饱和 pastel + 暖杏 `#FEF3E2`/`#C2610C` 焦点）、`office`（Office 色板 `office-pastel`）、`state`（蓝训 `#DEEBF7` / 灰冻 `#E7E6E6` / 杏新 `#FBE5D6`）、`verdict`（灰 prior / 蓝 ours / 红绿 ✓✗）、`grayscale`（黑白灰 + 单学术蓝 `#2563EB` 焦点）。模块 rect 填充色严格 ≤6 种以过 `semantic-fills ≤7`；前景文字对比度全部 ≥4.2 门禁。
- **节点造型与图元**：
  - 普通模块圆角 `rx=8` **默认纯文字无图标**（anatomy 66% 无图标）；显式写 `icon` 才画左侧单色图标。`start/end/pill` 胶囊输入奶油输出薄荷。
  - `kind:"op"` 圆算子（`symbol` 为 `+⊕⊙×` 直接写文字，`⊗`/LaTeX 命令走 MathJax 矢量轮廓）；`kind:"tensor"` 2.5D 特征图块（顶/侧面 `<polygon>` 明度面 + 正面直角 `data-box` + `dims` 标注）；`kind:"trapezoid"` 梯形（`taper:"right"` 编码收窄 / `"left"` 解码扩张）；`kind:"tokens"` 等宽 token 格条（单外框 rect + 分隔线 + 格内文字，>9 项自动省略号折叠）。
  - `state:"frozen"/"trainable"`（矢量雪花/火焰）、`verdict:"good"/"bad"`（矢量折线 ✓/✗）、`badge`、`repeat/stack`（`×N` 层叠线）；右上角一角一标优先级 `verdict > state > badge > stack`。
- **连线与公式语言**：前向主流深灰实线 `main`（`#334155` 1.7px）、残差辅助 `aux` 虚线、梯度/监督 `grad` 赭色点线（`#B45309`）、重点 `link` 蓝；行内 `$...$` 与 `math` 字段渲染 Computer Modern 衬线斜体矢量轮廓（强制 `stroke="none"` 防空心字被描边填实、分数线 rect 转 polygon），TikZ 导出为原生 `$...$`。
- **布局骨架**：`layout:"spine"`（横向主轴 `spineY` 零偏移 + 残差上旁路 + 反馈下车道 + 未列入 spine 的侧挂放目标下方短垂直汇入；纵向技术路线图主轴 + 右方法侧挂）、`"unet"`（左右镜像同高 + 纯水平同层 skip + 底部瓶颈对称 L 桥）、`"dual-column"`（自下而上双柱 + 容器外侧残差道 + K/V 垂直母线）、`"contrast"`（跨泳道严格列对齐 + `(a)(b)` tag + prior 在前 ours 在后）、`"grid"`（等大卡片网格）。
- **程序强制纪律**：焦点 `focus` ≤2 个；忠实性默认 `allowAutoEdges=false`、`allowTransitiveReduction=false`；图例未写时自动 Auto-Legend（≤4 项按色板取色），写了支持色块/`role`/线样/图标四种样例；布局走 Paper Critic 多候选寻优（快筛 → Top3 严格四重门禁 0/0 → 选最高分），原子发布，PPTX 默认不覆盖手改。
- **最小可复制 IR**：直接复制下方模板或 `paper-figures.md` 第 5 节的 5 个骨架 IR（均已实测四重门禁 0/0 与 LaTeX 编译通过）：

```json
{
  "style": "paper", "paperTheme": "neurips", "layout": "spine", "direction": "RIGHT",
  "paperKind": "stage-pipeline", "venue": "neurips",
  "containers": [{ "id": "s1", "label": "Encode", "tag": "1" }, { "id": "s2", "label": "Fuse", "tag": "2" }, { "id": "s3", "label": "Predict", "tag": "3" }],
  "nodes": [
    { "id": "e", "label": "Encoder", "container": "s1", "math": "H = f_{\\theta}(x)" },
    { "id": "f", "label": "Fusion", "container": "s2", "focus": true },
    { "id": "h", "label": "Head", "container": "s3", "kind": "end" }
  ],
  "spine": ["s1", "s2", "s3"],
  "edges": [
    { "from": "e", "to": "f", "label": "$H$" },
    { "from": "f", "to": "h" }
  ]
}
```

## 3. 全部范式共享的底线契约（不可绕过）

1. **画板兼容铁律**：禁 `<filter>`（含 `feDropShadow`）、`<pattern>`、`<clipPath>`、`<mask>`、渐变、`font-family`；文字字号 ≥14px（徽章小数字 ≥12px 且实测 14px）；流向线一律正交 `<polyline>` + 手绘 `<polygon>` 三角箭头。
2. **文字零冗余铁律**：所有范式默认遵循「图就是图」——禁金句收尾、示例演示区、适用场景卡、优势 vs 局限、关系总结文字块（标题与正文门禁扫描拦截）。
3. **图标规范**：非豁免节点必须配内嵌 IconPark 图标（`data-icon-for` 一一对应，同义词纠偏+手绘兜底，严禁 `[Icon]` 占位）；明确豁免的只有 `kind:"op"` 圆算子与 `paper` 中未显式指定 `icon` 的学术纯排版模块（`data-no-icon="1"`，源自顶会 anatomy 66% 无图标统计）。
4. **几何与可读性硬门禁**：四重门禁全过（含 whiteboard-cli `textOverflow`/`nodeOverlap`/`textOcclusion` 全 0）+ WCAG 对比度检查（文字 vs 下层最小填充色块 <4.2:1 报警，徽章数字按其实际底色豁免核验）+ 模型 Read PNG 目检。

---

## 4. 如何新增第 8 套范式（扩展 SOP）

新增范式必须走完整注册与测试闭环，不允许只改代码不加测试和规格卡：

1. **注册风格名与尺寸/线型**：在 `scripts/lib/styles/specs.mjs` 的 `STYLE_NAMES` 加入新名；实现或调整 `styleNodeSize(n, style, kind)`（按新卡片排版预留文字与图标宽度，取 4 倍数）与 `edgeVisual(e, styleSpec, layout)`（主/辅/link 线色、线宽、虚线、箭头尺寸、标签色）。
2. **注册色板与造型渲染**：在 `scripts/lib/styles/render-themed.mjs` 的 `SPECS` 中加入完整 token（所有文字与背景组合先自算对比度 ≥4.5:1）；若卡片摆位或容器边框是全新画法，在节点/容器渲染分支中补充实现（必须保留 `data-node`/`data-box`/`data-for`/`data-icon-for` 标记，装饰 polyline 不带 `data-connector` 且远离文字）。
3. **写规格卡与最小样例**：在本文件 §2 增加一节规格卡（含 Token 表、造型参数、程序纪律、最小 IR）；在 `tests/test-styles.mjs` 的 `STYLE_SAMPLES` 加主样例（会自动加入时序跨图种测试）并导出到 `evals/samples/style-<name>.ir.json`；效果图生成到 `docs/examples/style-<name>.png`。
4. **跑测试验收**：执行 `npm run test:styles`（必须 0 error 且 **0 对比度/字号警告**）和 `npm test`（确认原有范式零回归），并亲自 Read PNG 目检审美。全部通过后更新 `SKILL.md` 风格表、`README.md` 画廊、`CHANGELOG.md` 并升版本提交。
