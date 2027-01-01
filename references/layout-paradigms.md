# 版式范式（Layout Paradigms）— 真正的版式风格，不是换配色

> 用户红线：**“风格”不等于颜色/字体/图标换皮**。颜色、字体只是皮肤；真正让架构图好看、清晰、有辨识度的是**版式骨架（layout paradigm）**：信息怎么分组、怎么嵌套、谁大谁小、谁横谁纵、留白和密度怎么分配、线条怎么出现。
>
> v2.17 起新增三套嵌套区块版式引擎 `layout: "bipanel" | "teaser" | "stacked"`，由用户提供的三张喜欢的参考图反推而来；`scripts/lib/layout-blocks.mjs` 负责递归嵌套排版，`render-themed.mjs` 负责渲染嵌套区块。
>
> 使用纪律：参考图反推出通用版式模板只是第一步；**必须用用户当前要画的真实项目内容（例如 TDSF 三进程架构）分别套进所选版式各出一版成图**，模板示范不能当最终交付。

## 何时用哪套（Phase 0.5 必问项）

| 版式 `layout` | 视觉特征 | 最适合的内容 | 不适合 |
|---|---|---|---|
| `bipanel` | 左右不等宽双栏面板；两栏等外高；栏内多层嵌套：等比卡片行、纵向胶囊、底部整宽结论卡、虚线重点区 | 两套方案/两种产品对照；左“绑定/旧范式”右“解耦/新范式”；对象到项目映射；前后对比 | 线性流程、单概念讲解、节点 >20 |
| `teaser` | 16:9 横版阶段管线；3~5 个阶段列顶对齐、宽度不等；每列内嵌套模块/小卡/胶囊；中心阶段可加大；可选底部总结条 | 论文/PPT 的整体架构 teaser；输入→多阶段→输出的系统管线；模型方法总览 | 需要精确分栏等宽对比、纵向移动端信息图 |
| `stacked` | 纵向叠层信息图；居中大标题；外层→内层编号大框（`01`/`02`）；层内并排等大卡；重点卡放大填色；细箭头只连层级 | 概念讲解图、知识卡片、移动端/文章内嵌信息图；把一个概念逐层拆成 01→02→03 | 宽屏报告、横向流程、需要每模块连线的依赖图 |

> `layout` 是**版式骨架**；`style`（editorial/claude/blueprint/sketch/notion/pure-arch）是**颜色/字体/材质皮肤**。两者正交：同一套 `teaser` 可以换用不同 `style`，但通常 `editorial` 与这三套版式最贴（低饱和淡彩、细描边、墨色文字、大留白）。

---

## 参考图 1 · 多 Agent 产品 vs DSH-projects（左右对比双栏）

### 观察到的设计
- **布局**：约 1:2 的不等宽双栏；两张外层大面板**同高**、顶对齐；左栏浅灰底，右栏白底 + 浅蓝描边。
- **左栏**：标题行「常见的多 Agent 产品」+ 右对齐副标题；下方居中「用户」胶囊 → 三列**等宽等大**的 Agent 卡片（A/B/C）；每张 Agent 卡内竖向排列三枚胶囊：上下文（淡蓝）/ Skills（白）/ runtime（淡琥珀），底部一行「三者绑定」；最下方整宽白色结论卡「Agent = 角色 + Skills + runtime + 上下文」+ 两行要点。
- **右栏**：标题行「DSH-projects」+ 右对齐副标题；主体分左右两列：左侧窄列「环境上下文」竖排 4 枚采集胶囊 + 时间线卡 + 记忆卡；右侧宽列顶部「个人助理 Tacit」整宽卡 → 下方两个**等宽**「项目 A / 项目 B」面板，各自含「项目上下文」卡 + 任务 1/2/N 胶囊 → 最底部整宽**琥珀色虚线**大框「runtime：一次性执行会话，可按任务替换」，内部三枚 runtime 胶囊横排居中。
- **样式**：淡灰/白/淡蓝/淡琥珀低饱和分组；1.2~1.4px 细描边；圆角 8~14px；胶囊圆角全满；无阴影、无渐变；胶囊内不放图标；大量留白。
- **效果**：不靠箭头，仅靠「绑定 vs 解耦」的左右结构、嵌套层级与颜色分组，就能一眼读出「左：每个 Agent 各自绑定上下文与 runtime；右：上下文按项目/任务沉淀，runtime 可整体替换」。

### 反推实现
- 顶层 `layout: "bipanel"`，两个根容器 `left` / `right`，引擎自动让两个根容器**同高**（`h = max(root heights)`），左根给 `weight` 或固定 `width` 控制约 1:2 比例；`canvasWidth` 可指定总宽（超出自然宽的部分按 `weight` 分配）。
- 递归容器树：`containers[].parent` / `children` 定义嵌套；`dir: "row"` 横排（等宽子容器可用相同 `width`），`dir: "stack"` 纵向堆叠并默认 `stretch` 撑满内宽。
- 颜色由容器 `fill`/`stroke` 覆盖，没有为每个容器单独定义新样式；`dashed: true` 画重点虚线框；`badge: false` + 空 `label` 可画出「无标题透明分组容器」（如 `user_row`、`agents`、`projects`、`rt_row`）。
- 胶囊全部是 `kind: "pill"` + `icon: "none"`，按语义填色覆盖 `fill`/`stroke`；结论卡是普通 `card` + `icon: "none"`。
- 这类叙事不需要连线，`edges: []` 最干净。

---

## 参考图 2 · GigaBrain-0.8-WAM 整体架构（横版论文 teaser）

### 观察到的设计
- **布局**：约 16:9 横版；顶部居中主标题 + 一行副标题；主体横向 4 个阶段列，**宽度不等**：TargetMemory（窄）→ FlexView（中）→ DynamicMoT（中心最大）→ EventImagine + DecoupledAction 上下堆叠（右列）；各阶段顶对齐、同高标题行。
- **阶段内部**：左列两张纵向卡片；第二列内「小视窗卡三连排 → 共享 VAE 卡 → 相机嵌入卡」；中心列上半紫色「视频专家」框内浅层/中层/深层三枚胶囊，中间两张并列小卡「同层双向交互 / 动态跨层读取」，下半浅绿「动作专家」框内 L/R 三枚胶囊；右列上「EventImagine」含三枚视窗小卡 + 说明卡，下「DecoupledAction」含两枚动作胶囊。
- **样式**：淡紫/淡青/淡蓝/淡绿多色低饱和分组；卡片白底、细描边；中心阶段有更明显的紫色小标题框与蓝色强调卡；胶囊圆角；小标题左对齐、副标题右对齐；阶段间用很短的细箭头或仅靠左右顺序衔接。
- **效果**：从左到右一眼读成「记忆 → 多视角编码 → 跨层交互 → 事件想象/动作解耦」的管线；中心大阶段成为视觉重心，两侧轻、中心重；不需要解释文字就懂数据如何逐阶段加工。

### 反推实现
- 顶层 `layout: "teaser"`，3~5 个根容器横排、顶对齐；每个阶段宽度由其内部内容自然撑开或显式 `width` 指定；某个阶段可用更大的内部组件/更多列制造视觉重心；`canvasWidth` 可按 `weight` 分配额外宽度。
- 阶段内部用嵌套容器：`dir: "row"` 放三枚视窗卡/胶囊，`dir: "stack"` 放「视窗 → VAE → 相机」；带标题的内层框用容器 `label` + `fill`/`stroke`；不需要外框的相位分组用 `fill: "none"`、`stroke: "none"`、空标题、`badge: false`。
- 右列上下两个阶段放到一个 `fill:"none" stroke:"none"` 的透明根容器里，再纵向 `stack` 子容器；这样外层标题「输出」可以只出现一次。
- 小卡排列用 `kind: "card"` + `icon: "none"` + 显式 `width`/`height`；胶囊用 `kind:"pill"` + `icon:"none"`；如需焦点可在节点写 `focus: true` 或自定义 `fill`/`stroke`（注意 editorial 全图 focus 预算最多 2 个）。
- 底部总结条带：目前可用追加一个整宽根容器（`dir:"stack"`, `stretch:true`, 单节点卡）实现；`teaser` 引擎本身不强制生成条带。

---

## 参考图 3 · AI 的 12 个核心概念（纵向嵌套信息图）

### 观察到的设计
- **布局**：纵向单列信息图（约 4:5~3:4 竖版）；居中大标题 + 副标题；顶部「用户需求」胶囊；主体为**层层嵌套的大圆角外框**：外层 `01 Agent 智能体`，内层 `02 Harness 运行框架`，再内层四张并列卡 `Prompt 03 / Memory 04 / RAG 05 / Skills 06`；四卡汇聚到整宽 `07 Context 上下文` 宽条；再接重点蓝底大卡 `09 LLM 大语言模型`（左大）+ `10 Tools 工具`（右小）非对称两列；最后 `11 Workflow` / `12 MCP 协议` 等外围连接；外框下「任务成果」宽条与底部三行解释总结。
- **样式**：外层用较粗深色描边大圆角框（1.8~2px），内层框用细边；编号 01~12 直接嵌在标题文本前；填充以白/极浅灰为主，只有重点卡（LLM）用淡蓝填充 + 蓝色描边；细灰箭头/虚线只表达层级或调用；留白大。
- **效果**：像一张「知识解剖图」——从最外层概念逐层向内拆，读者跟着编号和框的包含关系往下读；重点卡通过填色与大小形成唯一视觉焦点。

### 反推实现
- 顶层 `layout: "stacked"`，根容器纵向排列、同宽；外层容器用 `label` + `number`（`"01"`）+ `aside`（右侧副标题），`fill`/`stroke` 自定；内层继续嵌套子容器表达包含关系。
- 容器 `header` 控制标题行高度（标签容器建议 48~54px；无标题透明分组用 0~14px），`pad`/`gap` 控制层间呼吸感；外层边距大、内层紧一些。
- 层内并列卡：子容器 `dir: "row"` + 每张卡相同显式 `width` + 相同 `height`；纵向承接用 `dir: "stack"` 默认 `stretch: true` 让宽条卡撑满。
- 重点卡用节点级 `fill`/`stroke` 覆盖 + 可加 `focus: true`；若需要「左大右小」非对称两列：子容器 `dir:"row"` 指定不同 `width` 或权重，或直接用两个根容器嵌套。
- 层级连接只需要少量细边（例如四卡 → Context → LLM → 交付），`layoutBlocks` 内部用直连/正交路由，通常 0 弯折。

---

## 引擎与 IR 速查（v2.17）

### 顶层
- `"layout": "bipanel" | "teaser" | "stacked"`：启用嵌套区块版式引擎 `layoutBlocks`。
- `"canvasWidth": number`：仅 `bipanel`/`teaser` 使用；大于自然总宽时按根容器 `weight` 分配剩余宽度；小于自然宽时无效。
- `"style"`：建议 `editorial`（三套版式的示范都以 editorial 呈现）；其它 F2 风格同样可渲染嵌套区块，但配色 token 不同。
- `"edges": []` 可完全无连线；有边时按直连/正交避障路由。

### Container 字段
| 字段 | 作用 |
|---|---|
| `parent` | 父容器 id；顶层根容器不写或写不存在的 id |
| `children` | 子项顺序数组，元素可以是子容器 id 或节点 id；不写时按 `parent` / 节点 `container` 出现顺序 |
| `dir` | `"stack"`（默认，纵向）或 `"row"`（横排） |
| `width` / `height` | 显式宽高下限（自然内容更宽/更高时取大者） |
| `weight` | 仅顶层 `bipanel`/`teaser` 分配 `canvasWidth` 剩余宽度时的权重 |
| `pad` / `gap` / `header` | 内边距 / 子项间距 / 标题行高度（显式 `0` 即 0，不再强制 48） |
| `fill` / `stroke` / `dashed` / `radius` | 覆盖底色、描边、虚线（`"none"` 可透明）；`radius` 目前作用于普通单层分区 `<rect data-zone>`，嵌套区块外框用直角 polyline（避免 whiteboard-cli 误报重叠） |
| `number` / `aside` / `label` / `badge` | 标题前缀编号（如 `01`）/ 右侧副标题 / 标题 / 是否画圆形徽章；`badge:false` + 空标签可作无标题分组 |
| `stretch` | 仅 `stack` 使用，默认 `true` 撑满内宽；`false` 按自然宽居中 |

### Node 视觉覆盖
- `icon: "none"`：不画图标（胶囊/纯文字卡必须显式写，否则门禁 icon-coverage 报错）。
- `fill` / `stroke` / `radius`：覆盖节点底色/描边/圆角；普通 F2 卡与 `pill` 均生效。
- `kind: "pill"`：全圆角胶囊；无 icon 时文字水平垂直居中。
- `width` / `height`：显式尺寸；行内并排的卡要设相同宽高才整齐。

### 渲染细节（排障用）
- 嵌套大容器用**两条 polyline**：`data-zone-bg`（仅底色填充，`stroke="none"`）与 `data-zone-frame`（仅边框，`fill="none"`）。
  - 不能改成嵌套 `<rect>`：whiteboard-cli 会把嵌套彩色 rect 报 `node-overlap` warning 导致构建失败。
  - 不能把填充和描边画成同一条带 fill 的 polyline：Chromium `elementsFromPoint` 采样文字空隙时会命中 polyline 填充，误报 `dom-line-over-text`。`verify-geometry.mjs` 已按 `data-zone-bg` 放行底色层，但仍拦截真正的 `data-zone-frame` 与连线。
- 容器标题统一画在 `c.y + 32` 基线；`aside` 右对齐同基线；标题行 `header` 必须留足子项顶部空间（≥48px 较稳，避免文字与第一个子项重叠）。
- F2（非 paper）节点小注受「≤14.5 个汉字宽」硬限制（`normalizeIR` 校验）；超长文案拆成多行卡/胶囊，或改用 `paper` 风格。
- 飞书画板字体没有 `font-family`；嵌套区块、胶囊、色块均为原生可编辑图形（`feishu-native.mjs` 走 layout 通用编译）。

### 边界
- 三套版式引擎当前接在 F2 主题渲染器（`render-themed.mjs`）路径上；`paper`（F1）请继续用既有 `spine`/`lanes-h`/`unet`/`dual-column`/`contrast`/`grid` 骨架，不要把 `bipanel`/`teaser`/`stacked` 当作 paper 的 TikZ/LaTeX 版式。
- 每个节点必须归属某个容器（`container` 或出现在某容器 `children` 中），否则 `layoutBlocks` 会抛「节点未归属任何容器」。
- 行内 `dir:"row"` 的子项不拉伸（按各自 `width` 居中排）；要让横排卡片等宽，必须给每个子容器/节点写相同 `width`。

## 实测基线（v2.17，三套示范全部 0 error 0 warning）
| 示范 | IR | engine | 交叉 / 弯折 | 画布 | 说明 |
|---|---|---|---|---|---|
| 纵向嵌套信息图 | `blocks-test.json` | `blocks-stacked` | 0 / 0 | 1848×1872 | 01 Agent → 02 Harness → Prompt/Memory/Skills 三卡 → Context → LLM（focus）→ 03 交付 |
| 横版阶段管线 | `blocks-teaser.json` | `blocks-teaser` | 0 / 0 | 3728×1488 | TargetMemory → FlexView → DynamicMoT（中心大）→ EventImagine/DecoupledAction |
| 左右对比双栏 | `blocks-bipanel.json` | `blocks-bipanel` | 0 / 0 | 4224×1912 | 左：三 Agent 卡+结论卡；右：环境上下文+项目 A/B+虚线 runtime |
