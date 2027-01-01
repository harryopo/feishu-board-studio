# 版式总目录（Layout Catalog）— 能出哪些版式、各自条件、飞书导出约束

> 回答三个问题：1）skill 到底能出几种版式（按版式骨架，不按颜色/字体）；2）每种版式需要什么 IR 条件；3）哪些能发飞书、飞书导出有哪些硬约束。
> 版本基准：v2.17.4。

## 0. 先给结论

- **显式 `layout` 值共 10 个**：`spine`、`lanes-h`、`serpentine`、`unet`、`dual-column`（别名 `seq2seq`）、`contrast`（别名 `lanes`）、`grid`、`bipanel`、`teaser`、`stacked`。
- **不写 `layout` 时由 `engine`/`kind` 自动选择的版式共 4 类**：分层带 TALA 网格、自由拓扑 TALA/ELK、流程图、时序图。
- 因此合计 **14 条可出图的版式路径**。其中：
  - **F1 论文族（`style:"paper"`）已验证**：4 类基础版式中的 4 类 + `spine` / `lanes-h` / `serpentine` / `unet` / `dual-column` / `contrast` / `grid`。
  - **F2 屏幕/飞书族已验证**：基础版式（分层 TALA 网格、自由拓扑、流程图、时序图）+ v2.17 新增 `bipanel` / `teaser` / `stacked`。其余论文专用骨架在 F2 主题渲染器未逐一验收（`spine` 的母线/`freeTexts` 等 themed 渲染未完整接入），需要它们请走 F1。
  - `bipanel` / `teaser` / `stacked` 目前**只接 F2 主题渲染路径**（`editorial` 已实测；其它 F2 风格可跑但未逐风格验收）；F1 paper 未接（不能承诺 TikZ/PDF/PPTX）。
  - **v2.17.4 主推荐：F2 / 飞书 / 分层与进程架构首选基础分层（TALA 网格 + `style:"editorial"` + `layerArrows: true` + 容器自动圆徽章）**——TDSF 14 版最新实测最佳（01 基础分层）；`stacked` 改为竖版/知识讲解备选（07）、`bipanel` 两域对比、`teaser` 横向阶段/PPT 首图。F2 层间箭头已平衡为细长箭形（头宽 30px、总长 40px、头长 11px、尾巴 29px、杆宽 12px），paper 保持原论文块状箭头。**使用层间箭头时容器 `label` 不要再手写 `1/2/3`**（默认自动圆徽章会编号；renderer 也已自动隐藏重复徽章）。

## 1. 基础版式（不写 `layout`，由 `kind` / `engine` / 结构自动选择）

| 版式 | 触发与条件 | 布局特征 | 已验证路线 | 飞书 |
|---|---|---|---|---|
| 分层带（TALA 网格锁定） | `kind:"architecture"` + `containers` ≥ 1 + `engine:"auto"`/`"tala-grid"`；节点用 `container` 归属；需要 d2（无则自动 ELK 回退） | **F2 主推荐（v2.17.4）**：`containers` 数组顺序 = 自上而下层带；同层一字排开；TALA 正交避障走线；可加 `layerArrows:true` 生成层间细长箭头 | F1 / F2（基准测试 4 类绿样本覆盖） | 可 |
| 自由拓扑（TALA/ELK 择优） | 无 `containers` 的 architecture，或显式 `engine:"tala"|"elk"`；节点 + 边 | 不保证层带，按交叉/折点评分择优（hub-spoke、微服务依赖） | F1 / F2 | 可 |
| 流程图 | `kind:"flowchart"`；节点可用 `start`/`end`/`pill`/`process`/`decision` | TALA/ELK 自动择优；菱形判断、药丸起止、回边 | F1 / F2 | 可 |
| 时序图 | `kind:"sequence"`；`nodes` 数组顺序 = 参与者从左到右；`edges` 数组顺序 = 消息时间顺序；可选 `loops` | 确定性时序布局器：等距生命线、激活条、自消息折角、loop 帧自动包络 | F1 / F2（多风格 seq 测试通过） | 可 |

## 2. 论文族专用骨架（`layout` 显式值，F1 `style:"paper"` 已验收）

| `layout` | 必须的结构条件 | 版式特征 | 适合 | 飞书 |
|---|---|---|---|---|
| `spine` | `spine` 数组列出主链节点 id 或容器 id（缺省按 containers 顺序）；`direction:"DOWN"|"RIGHT"` | 主干总线：主轴零偏移、扇出/汇流母线、侧挂模块、外侧反馈车道；`layerArrows` 可在层间加方向箭头；`compact:true` 仅用于 `RIGHT` 窄版心 | 线性主链 + 分支/反馈的分层架构、方法总览 | 可（建议 F1 同布局 publish） |
| `lanes-h` | `layout:"lanes-h"`、`direction:"RIGHT"`、`spine` 写**容器 id**（通常 3 个阶段容器）；节点放容器内 | 各容器框严格等宽等高顶对齐、卡片同宽同高、站内按有向边拓扑保序竖连、母线分配 | 1/2/3 阶段且要求「方框一样大」的横向架构（Word A4 终版验证 8.75pt / Critic 96.8） | 可（F1 layout 实测飞书 openapi） |
| `serpentine` | 纯线性长链（`spine` 或线性 nodes），无大量扇出/反馈；`wrapCols` 2~6（或自动多候选） | 蛇形 S 形多行折行，同列折返纯垂直转向；目标长宽比 1.35~2.35 | 窄版心（A4/Word）下的长链流程 | 可（走 F1） |
| `unet` | `uLeft` / `uRight` / `uBottleneck` / `uLabels` 齐全，左右对称 | U 型编解码对称布局：左臂自上而下、右臂同层镜像对齐、瓶颈在底部 | U-Net 类对称模型结构图 | 可（走 F1） |
| `dual-column`（别名 `seq2seq`） | `columns:{left:[],right:[]}`、`flow:"up"|"down"`、可选 `colLabels`/`uLabels` | 双柱编码-解码，左右塔对齐、跨柱箭头 | Transformer 编码器-解码器类图 | 可（走 F1） |
| `contrast`（别名 `lanes`） | `lanes:string[][]` 每条数组一条泳道；`containers[].tag` 写 `"(a)"/"(b)"`；常用 `paperTheme:"verdict"` | 镜像对比泳道；prior 在左 ours 在右 | Baseline vs Ours、消融对比图 | 可（走 F1） |
| `grid` | `gridCols`（默认自适应 ≤3~4） | 等宽卡片网格、无主链 | scope-overview、contribution-mosaic、多模块并列清单 | 可（走 F1） |

## 3. F2 嵌套区块版式（v2.17 新增，`layout` 显式值，只接 F2 主题渲染路径）

| `layout` | 必须的结构条件 | 版式特征 | 适合 | 飞书 |
|---|---|---|---|---|
| `bipanel` | 左右两个顶层根容器（`parent` 不写）；`children` 树；`canvasWidth` + 根 `weight` 可分配宽度；节点必须归属容器 | 左右不等宽对比双栏，两栏外框自动等高；栏内可多层嵌套等宽卡片行 / 胶囊 / 整宽结论卡 / 虚线重点区 | 两套方案/两种域对照（如 TDSF 本地执行 vs 推理与外部边界） | 本地 openapi 编译通过；真实云端 publish 未实测 |
| `teaser` | 3~5 个顶层根容器横排；`children` 递归嵌套；`weight`/`canvasWidth` 可选；节点必须归属容器 | 16:9 横版阶段管线：列顶对齐、宽度不等、中心阶段可放大并嵌套内框 | 论文/PPT 首图式横向阶段总览、系统管线 | 本地 openapi 编译通过；真实云端 publish 未实测 |
| `stacked` | 顶层根容器纵向等宽；容器 `number`（`01`）/`aside` 副标题；`dir:"row"|"stack"`；节点必须归属容器 | 纵向编号嵌套信息图：外层大框 → 内层编号框 → 层内等大卡片 / 撑满宽条 | **竖版首选 / 次选（v2.17.4 起由基础分层升为主推荐）**：竖屏信息图、知识解剖图、报告内页分层说明 | 本地 openapi 编译通过；真实云端 publish 未实测 |

通用嵌套字段：容器 `parent` / `children` / `dir` / `weight` / `width` / `height` / `pad` / `gap` / `header` / `fill` / `stroke` / `dashed` / `number` / `aside` / `stretch` / `badge:false`；节点 `icon:"none"` / `fill` / `stroke` / `radius` / 显式 `width` / `height`。详见 [layout-paradigms.md](layout-paradigms.md)。

## 4. 飞书导出硬约束（能不能导、导出来是什么）

1. **不是另一种版式，而是下游导出端**：任何已通过门禁的 `layout.json` 都可以用 `feishu-native.mjs` 编译成 `diagram.openapi.json`（原生 composite_shape 卡片/text_shape 文字/connector 折点+端点绑定/矢量和 icon svg），再经 `feishu-publish.mjs --publish` 写入飞书。F1 与 F2 都能走，但前提是 layout 本身在对应渲染路径已验收。
2. **字体固定**：飞书画板 OpenAPI 没有 `font-family`，正文固定 Noto Sans SC，不能指定宋体/Times/Computer Modern，也不支持段落内中西文混排 run。`typographyPreset` 只能调字重/字号/斜体/颜色；**F1 的学术字体与 LaTeX 排版不会原样带进飞书文本**。
3. **公式**：F1（paper）的 `$...$` / `math` 以 MathJax 矢量 `svg` 节点保留在飞书画板（视觉是公式轮廓，文本不露源码）；F2 不解析 `$...$`，按普通文字画，F2 请写可读纯文本。
4. **图形限制**：全产线门禁已禁止 `filter` / `pattern` / `clipPath` / `mask` / `radialGradient` / `font-family`；图标以 IconPark svg 节点保留；飞书里卡片、文字、连线是原生可编辑对象，但布局的行列/嵌套框会变成多个原生图形（如 v2.17 blocks 版 TDSF 三版 openapi 本地编译节点数分别 52/47/60，包含 composite_shape + text_shape + svg）。
5. **前置与真实交付**：需要 `lark-cli` user 身份授权、目标文档/画板 token；写入后必须读回验证（`feishu-readback.json` / `feishu-board-final.jpg`）并给用户链接；只生成本地 `diagram.openapi.json` 不算完成飞书交付。未登录时仍可本地出 SVG/PNG/PDF/PPTX。
6. **各版式飞书适用性**：
   - 基础分层/自由拓扑/流程图/时序图：F1/F2 均可，飞书可。
   - 论文专用 `spine`/`lanes-h`/`serpentine`/`unet`/`dual-column`/`contrast`/`grid`：走 **F1** 构建（含 TikZ/PDF/PPTX），同 layout 可再发布到飞书；F2 主题渲染未完整接这些骨架，**不要拿 F2 做这些版式**。
   - v2.17 `bipanel`/`teaser`/`stacked`：走 **F2** 构建；本地 openapi 编译通过，真实 publish 仍待实测；F1 paper 未接，不能承诺论文 PDF/TikZ/PPTX。

## 5. 为什么“纯论文路线”更好看

- **F1 paper 渲染层不同**：走 `render-paper.mjs` + Paper Critic + 多候选择优，使用真实 LaTeX/TikZ 编译出 `figure.pdf`、`figure.tex`、`figure-300dpi.png`、`diagram.pptx`；字体可指定学术字体（Times/XITS/宋体/思源等）、公式由 MathJax/TikZ 排版、有物理版心（Word 415pt、Nature 89/136/183mm、NeurIPS/CVPR 等）。
- **F2 是屏幕/飞书族**：固定 token、无衬线字体，无 venue/LaTeX/PPTX/Paper Critic；适合屏幕/网页/飞书协作。
- **飞书又是另一条字体约束**：即使 F1 paper 布局发布到飞书，飞书正文仍是 Noto Sans SC，学术字体与公式排版只在 PDF/PPTX 等 F1 产物里保留。要论文观感优先走 F1 local 构建；需要协同编辑再用同一 layout 发布飞书。
