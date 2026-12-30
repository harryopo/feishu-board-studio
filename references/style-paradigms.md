# 风格范式规范（Style Paradigms）— IR 流水线的 7 套视觉范式

> 注：`references/style-paper.md` 是 v1 手写模板时代的学术配色参考；**画论文图请统一使用本文件 2.7 节的 `style: "paper"` IR 范式**（走自动布局与四重门禁流水线，支持 `×N` 堆叠、⊕ 圆算子、残差旁路与图例）。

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

### 2.7 `paper` —— 学术论文范式（顶会方法图 & 技术路线图）

- **血统与统计依据**：Google Research《NeurIPS 2025 Diagram Style Guide》（"Soft Tech & Scientific Pastels"）+ PaperBanana 附录 F + Top-Conf Figure Gallery（2,298 张顶会主图：宽高比中位数 **2.35:1**、94% >1.5:1）与 FigGenie 惯例。线宽细统一、扁平无阴影、饱和度只给主角。
- **两套子主题（`paperTheme` 字段，默认 `neurips`）**：
  - `neurips`（Soft Tech & Pastels）：纯白 `#FFFFFF` 画布；卡片低饱和淡色填充 + 同色系深一档描边（sw=1.4）：浅蓝 `#E6F1FD/#5B8DEF`（计算子层）、奶油 `#FBF4E4/#C7A157`（输入数据）、薄荷 `#E4F5EC/#3F9E74`（输出结果）、淡紫 `#F0ECFA/#8E76CC`（变换/结构）、岩灰 `#F3F5F7/#8A97A6`（基础）。**核心创新模块（`focus: true`）**：暖杏 `#FEF3E2` + 暖珊瑚描边 `#C2610C`（2px）+ 深暖标题字 `#7C2D12`。**前向主数据流用深灰 `#334155`（非工程蓝！）1.7px 实线**；**残差/跳跃/辅助流用 `#64748B` `5 4` 细虚线**；`style:"link"` 用于学术蓝 `#2563EB` 高亮关键路径。
  - `grayscale`（黑白打印/色盲安全）：灰白 `#F4F5F7` / `#F8FAFC` 卡底 + `#64748B` 1.3px 描边，唯一学术蓝 `#2563EB` 淡底 `#E8F0FE` 标核心创新阶段；连线主 `#1F2937`、辅 `#64748B`。
- **学术专属构件与程序纪律**：
  1. **⊕ 圆形算子（`kind: "op"`）**：画 `56×56` `rx=28` 正圆（`<rect>` 形态确保画板识别为节点），内写 `symbol`（默认 `+`，可写 `⊗` 等），`symbol` 自动作为 `label`；**豁免图标门禁**（符合顶会“算子用纯符号圆节点”规范），文字深墨 22px bold。
  2. **×N 层叠概括（`repeat: 6` 或 `stack: "×6"`）**：卡片右下角画 **2 条 L 形 polyline 侧边轮廓线**表现“一叠层”厚度，右上角写 `×6` 角标。**绝不用错位 `<rect>` 叠底**（画板 `whiteboard-cli` 会把错位矩形判 `nodeOverlap`）。
  3. **图例（`legend: [{ label, color, stroke } 或 { label, dashed: true, color }]`）**：在左上角一次性定义。位置按 **`minAllY`（全图节点、容器、连线、标签的最小 y 值）减 44px 动态计算**——永远位于所有图形元素上方的空白带，不与残差车道或节点相撞；图例色块画在所有连线与卡片之后的顶层。
  4. **焦点克制**：`focus: true` 最多 2 个（超出自动降级）。
  5. 论文方法图**默认不画大标题**（`title: ""` 或不传，图题交给 LaTeX `\caption{}`）。
- **推荐骨架：横向 Spine-Bus（`layout: "spine"` + `direction: "RIGHT"`）**：
  - `spine` 列出主链节点/容器 id（如 `["inp", "encBlk", "add", "core", "out"]`），所有站中心严格对齐同一水平中轴 `spineY`（偏移=0）；相邻站扇出/汇流走**垂直母线**（`busBars` 无箭头主干 + 分支带箭头，零重叠线段）；容器内子模块沿 y 竖排（内边距左右 32px、顶 52px）。
  - **残差/跳跃连接**：从较前的节点（如 `inp`）连到跨过中间站之后的 `op` 节点（`ti > si+1`），程序自动走**上方水平旁路车道**（`laneY = 112 + k×28` 递增）绕行，从源顶向上、水平过顶、向下进 ⊕ 顶——零交叉！
  - **反馈/回传边**（`ti < si`）：自动走**下方水平反馈车道**。
- **技术路线图（`paperTheme: "grayscale"` + `direction: "DOWN"`）**：`spine` 写 `["q","p1","p2","p3","g"]`（科学问题 → 三个研究阶段 → 预期成果，阶段含 note 一句话小注），把每阶段「研究方法」节点不放进 `spine`，用 `aux` 虚线连向对应阶段节点——程序自动把方法卡排在右侧同高位置并用短水平虚线相连（左主线、右方法支撑），创新阶段标 `focus: true`。
- **尺寸规范**：横幅方法图由横向 spine 自然产出约 **2.2~2.9:1** 宽高比（接近顶会中位 2.35:1），单站走廊 136px。文字字号 14~16px（受画板 ≥14px 约束）；若投稿需印刷 ≥6pt 与 LaTeX 数学字体一致，可把产出的矢量 `diagram.svg` 导入 Inkscape / Illustrator / LaTeX 微调缩放与字体。
- **最小可复制 IR（横向顶会方法图）**：
  ```json
  { "style": "paper", "paperTheme": "neurips", "layout": "spine", "direction": "RIGHT", "kind": "architecture",
    "legend": [{ "label": "输入", "color": "#FBF4E4", "stroke": "#C7A157" }, { "label": "核心方法", "color": "#FEF3E2", "stroke": "#C2610C" }, { "label": "残差 (skip)", "dashed": true, "color": "#64748B" }],
    "containers": [{ "id": "blk", "label": "Encoder ×6" }],
    "nodes": [
      { "id": "emb", "label": "Input Embed", "note": "B × L × d", "icon": "layers", "colorRole": "cream" },
      { "id": "mha", "label": "Attention", "icon": "eye", "container": "blk", "colorRole": "blue" },
      { "id": "ffn", "label": "FFN", "icon": "cpu", "container": "blk", "colorRole": "blue" },
      { "id": "add", "kind": "op", "symbol": "+" },
      { "id": "mine", "label": "Our Module", "icon": "brain", "focus": true },
      { "id": "out", "label": "Prediction", "icon": "target", "kind": "end" }
    ],
    "spine": ["emb", "blk", "add", "mine", "out"],
    "edges": [
      { "from": "emb", "to": "mha" }, { "from": "emb", "to": "ffn" },
      { "from": "mha", "to": "add" }, { "from": "ffn", "to": "add" },
      { "from": "add", "to": "mine" }, { "from": "mine", "to": "out" },
      { "from": "emb", "to": "add", "label": "skip", "style": "aux" }
    ] }
  ```
  （完整实测样例：`evals/samples/paper-model.ir.json` 与 `evals/samples/paper-roadmap.ir.json`，效果图 `docs/examples/paper-model.png` / `paper-roadmap.png`。）

---

## 3. 全部范式共享的底线契约（不可绕过）

1. **画板兼容铁律**：禁 `<filter>`（含 `feDropShadow`）、`<pattern>`、`<clipPath>`、`<mask>`、渐变、`font-family`；文字字号 ≥14px（徽章小数字 ≥12px 且实测 14px）；流向线一律正交 `<polyline>` + 手绘 `<polygon>` 三角箭头。
2. **文字零冗余铁律**：所有范式默认遵循「图就是图」——禁金句收尾、示例演示区、适用场景卡、优势 vs 局限、关系总结文字块（标题与正文门禁扫描拦截）。
3. **图标 100% 覆盖**：每个节点必须有内嵌图标（`data-icon-for` 与节点数一一对应），IconPark 自动清洗与同义词纠偏，找不到用手绘库兜底，严禁 `[Icon]` 文字占位。
4. **几何与可读性硬门禁**：四重门禁全过（含 whiteboard-cli `textOverflow`/`nodeOverlap`/`textOcclusion` 全 0）+ WCAG 对比度检查（文字 vs 下层最小填充色块 <4.2:1 报警，徽章数字按其实际底色豁免核验）+ 模型 Read PNG 目检。

---

## 4. 如何新增第 7 套范式（扩展 SOP）

新增范式必须走完整注册与测试闭环，不允许只改代码不加测试和规格卡：

1. **注册风格名与尺寸/线型**：在 `scripts/lib/styles/specs.mjs` 的 `STYLE_NAMES` 加入新名；实现或调整 `styleNodeSize(n, style, kind)`（按新卡片排版预留文字与图标宽度，取 4 倍数）与 `edgeVisual(e, styleSpec, layout)`（主/辅/link 线色、线宽、虚线、箭头尺寸、标签色）。
2. **注册色板与造型渲染**：在 `scripts/lib/styles/render-themed.mjs` 的 `SPECS` 中加入完整 token（所有文字与背景组合先自算对比度 ≥4.5:1）；若卡片摆位或容器边框是全新画法，在节点/容器渲染分支中补充实现（必须保留 `data-node`/`data-box`/`data-for`/`data-icon-for` 标记，装饰 polyline 不带 `data-connector` 且远离文字）。
3. **写规格卡与最小样例**：在本文件 §2 增加一节规格卡（含 Token 表、造型参数、程序纪律、最小 IR）；在 `tests/test-styles.mjs` 的 `STYLE_SAMPLES` 加主样例（会自动加入时序跨图种测试）并导出到 `evals/samples/style-<name>.ir.json`；效果图生成到 `docs/examples/style-<name>.png`。
4. **跑测试验收**：执行 `npm run test:styles`（必须 0 error 且 **0 对比度/字号警告**）和 `npm test`（确认原有范式零回归），并亲自 Read PNG 目检审美。全部通过后更新 `SKILL.md` 风格表、`README.md` 画廊、`CHANGELOG.md` 并升版本提交。
