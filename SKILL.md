---
name: feishu-board-studio
description: >
  飞书画板与架构图终极工坊。触发词：画架构图、画流程图、画时序图、架构图、流程图、时序图、纯架构图、
  画板、飞书画板、飞书架构图、信息图、海报图、知识卡片图、把架构画到飞书、画到飞书、白板图、微服务拓扑图、
  杂志风架构图、编辑级架构图、手绘架构图、手绘流程图、蓝图风架构图、Notion 风架构图、Claude 暖色架构图、换个风格、
  论文架构图、论文方法图、顶会方法图、论文配图、模型结构图、模型解剖图、Figure 1、NeurIPS/ICLR/CVPR/ICML/ACL 配图、U-Net 结构图、
  Transformer 编码器解码器图、消融对比图、Baseline vs Ours 对比图、技术路线图、研究框架图、开题报告技术路线图、LaTeX 架构图、
  TikZ 配图、可编辑论文 PPT 配图、矢量论文 PDF 图、去 AI 味论文配色、语义配色、公式动词画出来、公式展开、小示意图 glyph、建议生图。
  版式范式、版式风格、左右对比双栏、横版阶段管线、纵向嵌套信息图、参考图反推版式、bipanel、teaser、stacked。
  IR 声明式输入 + 自动布局（TALA 网格锁定/自由 TALA/ELK 多策略寻优/时序确定性布局/横纵主干总线/U 型对称/双柱/镜像对比泳道/网格/嵌套区块版式 bipanel·teaser·stacked），模型不再手算坐标；
  四重硬门禁（几何与像素级遮挡门禁、静态语义校验、官方 whiteboard-cli 兼容检查、渲染 PNG）+ 自动重试；
  paper 范式内置 Paper Critic 两级评审与多候选择优、元素级证据溯源（explicit/derived/missing）、多轮改图回归门禁（防遗忘/防质量漂移/历史最优回退）、SciFig-Eval 确定性感知审计、LaTeX/MathJax 矢量公式（无缺字问题）、出版级 TikZ/LaTeX PDF 与原生可编辑 PPTX 导出。
  v2.9 从 layout 直接编译飞书 OpenAPI 原生可编辑节点（composite_shape 内嵌主标题 + 独立 text_shape 小注 + connector 原生三角箭头/turning_points 折点/captions/卡片边框端点绑定 + 矢量公式与非安全算子及 IconPark 图标 svg），4 套飞书原生排版预设（仅字重/斜体/字号/颜色等原生字段，不臆造 font-family）。前置连接飞书官方 CLI（lark-cli）：提供 feishu-setup.mjs 一键自检、依赖与 lark-cli 安装、两步设备流二维码授权，以及 feishu-publish.mjs 认证检测、覆盖 dry-run 探测、幂等写入、+export raw 读回复核与预览导出闭环。
  纯架构图风默认（淡彩分区+数字徽章+IconPark 图标覆盖，零解释文字），另含 6 套风格范式与论文专用范式。覆盖 lark-cli 前置安装与授权、原生节点写入飞书画板。
  v2.14：一条横排主干 `spine`+`direction:"RIGHT"`+`"compact": true`（等比例定宽、纯文字卡，Word 415pt 实测 7.0pt、454pt 7.75pt、523pt 9.0pt）；`scripts/recommend-layout.mjs` 按内容结构在 spine-row/lanes-h/spine-down/serpentine 间实测择优并给出最小版心宽；飞书原生补齐卡片角标（badge→text_shape、verdict/state→svg）并修复 snake_case 命名被公式零源码门禁误杀导致 openapi.json 不落盘的问题。
  v2.15：布局选型新增「拥挤度/呼吸感」硬约束（labelPt<8.2pt 或走廊过窄判 crowded 禁入选），Word A4 的 Linux RAS 8 节点终版为 `lanes-h` 横向等大框（8.75pt / Critic 96.8），一条横排仅留给内容少或版心够宽；「可编辑」成为交付契约（`--editable` 一次出 diagram.pptx + diagram.openapi.json + diagram.drawio + diagram.vsdx），`--html` 出 Archify 式自包含交互 HTML（light/dark）；新增 Nature mm 版心（89/136/183mm）与 `nature-schematic` 主题；外部 skill 吸纳矩阵见 references/skill-absorption-matrix.md。
  v2.15.3：出图前强制 Phase 0.5 需求调研问卷（投放场景 / 风格+配色+字体 / 可编辑端 / 图标或生图 四项一次问清，给默认推荐）；只交付选定的成品、不把内部测试件与全家桶导出当交付；用户要飞书就必须真实 publish 写入并读回给链接。
  v2.15.5：Phase 0.5 升级为「先定架构划分（分层/前后端/Agent 核心/进程部署/数据流/自定义）并确认结构大纲 → 再按 references/routing-matrix.md 的『风格族 → 导出端』能力矩阵路由」；论文/技术报告强制 F1 paper 族（可 PDF/TikZ/PPTX 且可同 layout 出飞书），屏幕/飞书族 F2 仅 SVG/PNG/飞书/可选 drawio·vsdx·HTML，不再承诺 F2 不能导出的论文交付物。
  v2.17：三套版式范式 `bipanel`/`teaser`/`stacked`（嵌套区块引擎 layout-blocks.mjs）；Phase 0.5A2 先问版式骨架再问颜色字体；参考图反推方法见 references/layout-paradigms.md。
  v2.17.1：按 TDSF 14 版实测反馈，F2 层间箭头再收细一档；`stacked` 曾定为 F2/飞书/常规讲解的主推荐选项。`v2.17.3`：F2 层间箭头平衡为头宽 30px / 总长 40px / 头长 11px / 尾巴 29px / 杆宽 12px（头杆比 2.5，尾巴够长且不细）；容器 label 自带手写序号时自动隐藏圆形数字徽章，避免「圈 1 + 文字 1」重复。`v2.17.4`：按最新实测，**F2/飞书/分层与进程架构的主推荐改回基础分层（TALA 网格 + editorial + `layerArrows: true` + 自动圆徽章）**；`stacked` 保留为竖版/知识讲解备选。`v2.17.5`：v2.15 的 drawio/vsdx/html 导出测试改用仓库内自包含夹具（去除本机绝对路径），新增 `AGENTS.md` / `CLAUDE.md` AI 开发规范。`v2.18.0`：新增 **Strands Agents SDK 全版式 Showcase（24 图）**：14 条版式路径 × F2 屏幕/飞书 6 风格 × F1 论文 theme/font，全部四重门禁 0 error / 0 warning；根 README 与 `docs/showcase/strands-agent/README.md` 提供 24 图对照表与完整选型手册（版式 / 配色 / 字体 / 导出）。`v2.18.1`：README 顶部视觉重做——纸感编辑风 SVG banner（暖纸底 / 墨黑 / 陶土橙、建筑剖面式层带小图）、移除彩色 shields 徽章改为克制单行元信息、导航压缩为单行；中英文 README 头部同步。
  v2.16：新增 Phase 0.5C 连线密度必问（层级大箭头/混合/逐模块细边/无箭头；边数 >8 或 >节点数必须主动问）；IR 新增 `layerArrows`（混合连线模式：每层间自动画大/粗/宽块状箭头，搭配 2~3 条关键细边），paper/editorial/claude/blueprint/sketch/notion/pure-arch 的 SVG/PNG 与 paper TikZ/PDF 统一支持，paper 导出为箭头间隙保底 24pt 映射高度不压扁。
  v2.18.2：README 定位改写为「架构图与流程图绘制 Skill + 飞书画板原生可编辑导出」，中英文 README 精简，banner 同步新定位。
  v2.18.3：README 改用面向人的表述，新增「核心构建方法」五步流程与源码主线说明，去除 F1/F2、IR 驱动、四重硬门禁等内部术语式首屏文案。
  v2.18.4：根 README 恢复 24 图双列大图对照表（飞书/屏幕族 12 + 论文族 12），图片由 190px 放大为半栏满宽，描述压缩为一句；中英文 README 同步。
  v2.17：新增三套真正的**版式范式**（不是换配色/字体）：`layout: "bipanel"` 左右不等宽对比双栏、`layout: "teaser"` 16:9 横版阶段管线、`layout: "stacked"` 纵向编号嵌套信息图；`layout-blocks.mjs` 递归嵌套区块排版（parent/children/dir/row/stack/pad/gap/header/aside/number/fill/stroke/dashed + 节点 fill/stroke/radius/icon:"none"），Phase 0.5 增加版式骨架必问项，三张参考图逐图反推方法见 `references/layout-paradigms.md`。
agent_created: true
version: 2.18.4
metadata:
  requires:
    bins: ["node"]
---

# 飞书画板工坊 feishu-board-studio

把一段逻辑/一个架构变成一张「先讲清楚、再好看」的架构图、流程图、时序图。**默认先在本地直接出图**（高清 PNG/SVG；论文图附学术衬线 LaTeX 矢量 `figure.pdf`、300 DPI `figure-300dpi.png`、可 `\input{}` 的 `figure.tex`、原生可编辑 `diagram.pptx`），**不强制连接飞书**；**当用户明确要求「写进飞书 / 飞书可编辑 / 画到画板里」时**，再经飞书官方 CLI（`lark-cli`）转换为飞书原生可编辑节点写入并读回核对。

**核心原则：模型只写结构 IR（节点、容器、连线），绝不手算 SVG 坐标。** 坐标、正交走线、图标嵌入、几何避障与质量门禁全部由程序保证。

## 双模式产线路由（先直接出图，按需转飞书）

| 模式 | 触发条件 | 执行路径 | 前置依赖 | 最终交付 |
|---|---|---|---|---|
| **模式 1 · 本地直接出图（默认）** | 用户说「画个架构图 / 流程图 / 论文图」「来几个风格看看」，未要求飞书内编辑 | Phase 1 ~ Phase 5（出图、四重门禁、目检）后**直接交付并结束，不写飞书** | 仅本地 npm 依赖就绪（`npmDeps.ok === true`）；论文 PDF 需本机 `xelatex`（无则交付 `.tex`/PNG/PPTX） | `diagram.png` / `diagram.svg`；论文范式另附 **`figure.pdf`**（默认学术衬线 XITS+宋体）+ **`figure-300dpi.png`** + **`figure.tex`** + **`diagram.pptx`** |
| **模式 2 · 转飞书原生可编辑（按需）** | 用户明确说「要能在飞书里改」「画到飞书画板」「给我飞书可编辑版本」 | 先做 Phase 0 的 **`lark-cli` 连接前置**，再跑 Phase 1 ~ 5 本地出图 → Phase 6 ~ 7 编译原生节点写入飞书并读回 | **`lark-cli`（`@larksuite/cli`）已安装且 user 身份就绪（`userReady === true`）** | 飞书文档/画板链接 + 云端读回核对报告 + 本地全套出版文件 |

**改稿与回环原则**：改结构/改文案/换风格优先改本地 IR 重出图（秒级、字体任意选）；飞书画板内的文本固定为黑体（Noto Sans SC），**论文投稿或注重排版美观时永远以本地 `figure.pdf` / `figure.tex` / `diagram.pptx` 为成品母版**，飞书画板只作协同改稿草稿板；用户在飞书里提出修改后，把修改同步回 IR 重新生成，保证单一事实源（IR）不漂移。

## 按投放载体选版心与布局（v2.11 起：先想清楚图放在哪一页纸上）

**图在屏幕上看比例好不等于放进 Word/论文里好看。** 宽度受版心限制时，一行塞 6~8 张卡会被压成 6pt 蚂蚁字或超出版心宽；竖排一长串 6 级节点又会占掉大半页。写论文 IR 前先按投放载体定 `venue` 与骨架：

| 投放场景 | `venue`（对应物理版心宽） | 推荐布局与参数 | 实测参考（Linux RAS 8 节点） |
|---|---|---|---|
| **Word 一条横排主干（v2.14；**仅**内容少 / 版心足够宽时可用，别硬塞）** | `"word-a4"`（415pt）/ `"word-a4-25"`（454pt）/ `"word-a4-narrow"`（523pt） | **`layout: "spine"`、`direction: "RIGHT"`、`"compact": true`**（IR 顶层开关，opt-in）：去 glyph/图标变纯文字卡，按全局最大 `K` 等比例定宽各卡，走廊最短 40px、外边距 24px、容器包边 48px、扇出母线钳在走廊内；`spine` 写节点或容器 id，未入 spine 的支撑模块自动挂到目标下方 | Linux RAS 8 节点实测：a4 → 主标 7.0pt（Critic 89.4）、a4-25 → 7.75pt（94.3）、narrow → 9.0pt（97.3），0 交叉、8/8 边 1:1。**7.0pt / 7.75pt 在实际版面里明显拥挤，8 节点 RAS 不要用它做终版**——415pt 下 7.0pt 已是物理上限（P=7.25 走廊可行式 0.263 < 0.284 失败）；同一内容在 word-a4 用 `lanes-h` 可得 8.75pt（见下一行） |
| **Word 横向左→右三阶段并排（3 个容器且要「方框一样大」时的终版首选，v2.13 起；v2.15 定为 RAS 终版）** | `"word-a4"`（版心 **14.64cm = 415pt**） | **`layout: "lanes-h"`、`direction: "RIGHT"`、`spine` 写容器 id**（如 `["c1","c2","c3"]`）：1/2/3 容器框**严格等宽等高、顶对齐、间距相等**，卡片同宽同高、站内拓扑保序竖直连，同源扇出走走廊竖直分配母线，反馈走顶部单走廊横干线 + 左外通道进左端口；默认简洁纯文字卡（`cleanTextCards: false` 可保留 glyph 小图标） | 实测 **14.64×8.16cm、0 交叉、最大弯折 3、主标 8.75pt、Critic 96.8、8/8 边 1:1、四重门禁 0 error 0 warning**，占页高度约三分之一；badge 低/中/高危在卡片右上角 |
| **Word 单栏 A4（纵向分层，页边距 3.18cm）** | `"word"` 或 `"word-a4"`（版心 **14.64cm = 415pt**） | **带分级扇出/反馈/分层阶段的架构首选外竖内横分层混合**：`layout: "spine", direction: "DOWN"` 且 `spine` 写**容器 id**（如 `["c1","c2","c3"]`），引擎自动做站内拓扑保序、相邻站汇流/扇出母线、外侧 C 环反馈与最少弯 Z/L 直连；**只有纯顺序无扇出的线性长链**才选 `layout: "serpentine"`（`wrapCols: 3`） | 外竖内横链式 RAS（含 3 路处置扇出+巡检反馈）实测 **14.64×10.49cm、0 交叉、最大弯折 3、字号 8.25~9.25pt**；母线汇流版总弯折仅 3、Critic 99.4 |
| **Word 毕业论文常见 2.5cm 边距** | `"word-a4-25"`（版心 **16.0cm = 454pt**） | 同上，版心稍宽对卡片更宽容 | 字号更易保持在 9~9.5pt |
| **Word「窄」页边距 1.27cm / 横向页** | `"word-a4-narrow"`（版心 **18.46cm = 523pt**） | 同上；或节点少（≤4~5 个）时 `direction: "RIGHT"` 短横排 | 适合稍宽流水线 |
| **Word 纵向纯竖流程**（短链 3~4 步） | `"word-a4"` | `engine: "elk"` + `direction: "DOWN"`（**同容器内不要用链式边串多个节点**，否则会被 ELK 竖着叠成窄高柱） | 短链比例适中；长链纯竖排会高 18cm 占大半页 |
| **顶会双栏 LaTeX**（NeurIPS/CVPR/ICLR 等） | `"neurips"` / `"cvpr"` / `"iclr"` 等（默认沿用） | 按原有 8 类 `paperKind` 与会场 pt 版心（横排 `spine`、双柱、U 型等） | 走原有双栏会场规范 |
| **Nature / 国际期刊 mm 版心（v2.15，吸纳 schematic-figure）** | `"nature-single"`（89mm = 252.3pt）/ `"nature-136"`（136mm = 385.5pt）/ `"nature-double"`（183mm = 518.7pt） | `paperTheme: "nature-schematic"`（中文别名「自然示意风」）或 `academicPreset: "nature-schematic"`：细描边（≤0.75pt 等效）、低饱和淡彩分区带、无阴影无渐变、无衬线字体档；Critic 对 `nature-*` 用 **7.0pt** 达标线（其余版心仍 8.2pt） | `ir-H-lanes-equal` @ nature-136 实测：385.5pt(=136.0mm) × 214.37pt、labelPt 7.5 / min 6.5、Critic 96.8、门禁 0/0、overfull 0；**`nature-single` 89mm 装 8 节点会溢出（实测排成 260pt、6pt 字）**，窄版心请用 ≤5 节点短链或改 nature-136 |

**Word 版面铁律（实测沉淀）**：
- **用户明确要求「横排 / 左→右流向」或「各阶段方框一样大、整齐不复杂」时，优先用 `layout: "lanes-h"`**：三个容器作站横向并排且严格等宽等高，`spine` 写容器 id；默认简洁纯文字卡（同宽同高、去掉琐碎小图标以免挤压文字与角标），比蛇形或外竖内横在「方框等大 + 横向直觉」上更干净直接。**Linux RAS 8 节点内容在 Word A4（415pt）的终版就是它：主标 8.75pt、Critic 96.8**；一条横排 compact 在同版心只有 7.0pt，用户实看就是「太挤」（v2.15 结论）。
- **布局按内容结构灵活选用，不搞「一律横排」或「一律等大框」，更不为「横一条」牺牲字号**：内容是 3 个阶段容器 → `lanes-h`；4~6 级分层架构 → `spine: DOWN`（容器作站）；纯顺序长链且版心窄 → `serpentine`；只有**内容少（约 ≤5 站）/ 版心足够宽**、选型器实测一条横排能到 `labelPt ≥ 8.2pt` 且 `crowded=false` 时才用 `spine: RIGHT` + `compact: true`。**拿不准就先跑选型器**（纯 JS、不起 LaTeX、不联网）：`node scripts/recommend-layout.mjs ./ir.json --venue word-a4 --target-pt 7 --md`。它把 `spine-row / lanes-h / spine-down / serpentine` 四个候选实跑布局 + `exportTikZ` 实测 `labelPt`，并新增**拥挤度判据**（v2.15）：任一候选 `labelPt < 8.2pt`（与 Critic 舒适阈值一致）或最小走廊 `< 6pt` 或横向走廊总余量 `< 版心宽 4%` 即标 `crowded: true` 并**禁止入选**（ranking 里多出 `corridorSlack / minGapPt / density / crowded / crowdReasons` 字段）；只有全部候选都拥挤时才在拥挤池里择优，并明确提示换更宽版心。实测（v2.15）：RAS 终版 IR（3 容器 3/2/3）在 word-a4 / a4-25 / narrow 均推荐 **lanes-h**；v2.14 的单容器 wine 原型在 word-a4（一条横排 6.75pt）被判拥挤，改推 `spine-down`；4 站小线性链仍推荐 `spine-row`（9.5pt）。
- **不要把 6+ 节点的长链单行横排直接插进 Word**：`word-a4` 下旧的非紧凑纯横排会超出版心宽（约 15.66cm）且字号触底 **6pt**；开 `compact: true` 后能压回 415pt 但只有 **7.0pt**（a4-25 7.75pt，narrow 9.0pt）——所以除非内容真的少或版心够宽，一律先考虑 `lanes-h` / `spine: DOWN`。先跑选型器看 `crowded` 与 `minRowWidthPt`。
- **分支条件（低/中/高危、是/否等）在扇出分支多、空间紧时，写进目标节点的 `badge` 右上角角标**（如 `badge: "低危"`）而不是三条并行短边硬塞三个 `label`——避免标签挤在走廊放不下导致四重门禁拒绝。
- **有「一对多分级扇出 + 反馈回路」的架构不要默认用蛇形折行**：蛇形强行把同级处置兄弟拆进不同折行（如一个进主链、其余挤溢出带），极易逼出跨行绕圈回头线。用容器作站的外竖内横分层（`spine` 写容器 id），让扇出母线水平展开、反馈走外侧 C 环才清晰直接。连线布线已内置 `direct-ortho-router.mjs`（0 弯直连 > 1 弯 L > 2 弯 Z > 3 弯外拱 > 高惩罚 A*），候选择优先按 `lineCleanScore`（扣交叉与高弯折惩罚）而非纯静态对称 Critic 分，杜绝选出「分高但来回拐」的版本。
- **Word 默认插画宽高比黄金区间约 `1.35 : 1 ~ 2.2 : 1`**（西工大图书馆官方教材推荐插图如 13.5×9.0cm、9.0×6.75cm，均在此区间）。Word 场景下 Critic 已内置实测 `exportTikZ` 物理字号择优（`estimatedLabelPt < 8.2pt` 自动扣分），优先挑印出来字大的候选。
- **插进 Word 后的实操**：投稿/打印要最清晰用矢量（`diagram.svg` 可在 Office 365 直接「插入 → 图片 → SVG」，或插高清 `figure-300dpi.png` 并把 Word「文件→选项→高级→图像大小和质量」设为不压缩/220~300DPI）；**图片所在段落行距务必改成「单倍行距」**（Word 正文若设了「固定值 20 磅」行距，插图会被裁得只露下半截！）。用 LaTeX 则直接 `\includegraphics[width=\textwidth]{figure.pdf}`。

## 画图技能族分工（与全局其它画图 skill 的边界）

本 skill 是**架构、流程、时序图 / 论文架构图与模型方法图配图（含 LaTeX/TikZ PDF、300 DPI PNG、原生可编辑 PPTX / drawio / Visio `.vsdx` / 飞书原生节点、以及自包含交互 HTML 导出）/ 飞书画板原生可编辑画图**的首选入口。外部路由约定保持一致：要"美"（编辑级品牌海报 HTML）走 `diagram-design`，要"改"（可拖拽 `.drawio` 源文件）走 `diagram-skill`；纯长篇 LaTeX 论文文档排版/算法伪代码环境走 `harryopo-office`；用户要画论文方法图 / 模型结构图 / 对比图 / 技术路线图，或要画进飞书画板，都用本 skill（论文配图走 `style: "paper"` 范式）。

**外部 skill 吸纳矩阵（v2.15）**：archify（交互 HTML）、diagram-design（editorial token）、schematic-figure（Nature 预设）、codex-visio-paper-figure-skill（.vsdx）、drawio-skill（.drawio）、Cocoon（dark HTML）等 12 个调研对象各自「已吸纳 / 已被覆盖 / 未吸纳及原因」逐项记录在 [`references/skill-absorption-matrix.md`](references/skill-absorption-matrix.md)，每项落地能力都带对应测试文件与实测数字。

## 总流程（默认走 Phase 1 ~ 5；要飞书可编辑时前置 Phase 0 的 lark-cli 连接并走 Phase 6 ~ 7）

### Phase 0 · 环境自检与连接飞书 CLI（`lark-cli`）

> **前置定位**：`npmDeps`（本地 npm 依赖）是所有本地出图的必备基础；而 **`lark-cli`（飞书官方 CLI，`@larksuite/cli`）是「写入飞书画板成为原生可编辑节点」这条链路的必备前置组件**——负责自建应用凭据、OAuth user 登录态与自动刷新、`whiteboard +update/+export` 和 `docs` 命令通道。飞书画板 OpenAPI 读写**必须使用用户身份 `user`（`--as user`）**（`bot` 机器人身份无个人画板写入权限）。因此：只做本地直接出图时跑完第 1~2 步确保 `npmDeps.ok === true` 即可进入 Phase 1；一旦用户要求写飞书，必须按第 2~3 步把 `lark-cli` 装好并连好 user 身份。

统一前置脚本：`<本skill目录>/scripts/feishu-setup.mjs`（命令全部在本 skill 目录上下文执行，跨平台 Bash / PowerShell 均可）。

1. **一键自检（开始前跑一次）**：
   ```bash
   node <本skill目录>/scripts/feishu-setup.mjs --doctor
   ```
   返回 JSON 重点看：`npmDeps.ok`（本地依赖是否齐全）、`larkCli.installed`（`lark-cli` 是否已安装）、`feishuAuth.userReady`（user 身份是否就绪，`status` 为 `ready` 或 `needs_refresh` 均算就绪，自动刷新）、`nextActions`（下一步可直接照做的命令）。
2. **缺什么补什么（按 `nextActions` 执行）**：
   - 本地依赖缺失（`npmDeps.ok === false`）：
     ```bash
     node <本skill目录>/scripts/feishu-setup.mjs --install-deps
     # 等价于在 skill 目录执行 npm install --no-audit --no-fund
     ```
     会安装 `elkjs`（布局）、`mathjax-full`（离线 LaTeX 矢量公式）、`@icon-park/svg`（IconPark 图标，已在 `package.json` 声明）、`pptxgenjs`（原生 PPTX 导出）、`playwright-core`（调用本机浏览器做 DOM `getBBox()` 门禁；本身不下载浏览器）。
   - **`lark-cli` 未安装（`larkCli.installed === false`）**：
     ```bash
     node <本skill目录>/scripts/feishu-setup.mjs --install-lark-cli
     ```
     若用户尚未绑定飞书自建应用（跑 `lark-cli auth status` 报未配置应用），普通终端运行 `lark-cli config init --new --brand feishu` 浏览器引导创建；若处于设置了 `OPENCLAW_HOME`/`HERMES_HOME` 的 Agent 托管工作区，`config init` 默认拒绝建平行应用，须先征得用户同意后用 `lark-cli config bind --identity user-default` 绑定已有应用（**必须 `user-default`，默认 `bot-only` 画板写不了**）。细节见 [`references/env-and-auth.md`](references/env-and-auth.md)。
3. **连接飞书 user 身份（仅当用户要求写入飞书且 `feishuAuth.userReady === false` 时必做，两步设备流 + 二维码）**：
   - **Step A（本轮内只做这一步，发完即停）**：运行
     ```bash
     node <本skill目录>/scripts/feishu-setup.mjs --login
     ```
     拿到 `verificationUrl` 和本地二维码 PNG 路径 `qrPath`。**严格按官方设备流规则交付**：先**原样**展示 `verificationUrl`（不编码、不改动），**紧接着展示二维码图片**；然后**结束当前轮回复**，提示用户「请在约 10 分钟内打开链接或扫码确认授权，完成后回复『已授权』」。**不要**在同一轮里阻塞执行 `--device-code`！
   - **Step B（下一轮用户确认「已授权」后执行）**：运行
     ```bash
     node <本skill目录>/scripts/feishu-setup.mjs --complete-login
     ```
     收口并自动核对 `userReady === true`。若提示过期（超过约 10 分钟），重新执行 `--login` 获取新链接与二维码。
4. **本地预览与云端写入解耦（默认本地直接出图）**：默认模式下不登录飞书也能完成全部本地出图——只要 `npmDeps.ok === true` 即可走 Phase 1~5 交付本地成品（含 `figure.pdf` / `figure-300dpi.png` / `diagram.pptx`）。只有进入 Phase 6 写飞书前，才必须确保 `lark-cli` user 身份已连接。
   - 本地引擎说明：有 D2（`D2_BIN` 或 PATH）自动用 **TALA**（分层网格锁定/自由拓扑）；无 D2 自动回退 **ELK**（无需额外二进制）。`paper` 范式有 `pdflatex`/`xelatex` 时自动真编译 `figure.pdf`（中文自动 `xelatex`），无 LaTeX 时照常交付 `figure.tex` / SVG / PNG。有本机 Chromium/Edge/Chrome 时自动开启 Chromium DOM 门禁（`domMode: "chromium-getBBox"`），否则静态降级并如实标 `domMode: "skipped"`。

`lark-cli` 写操作细节：脚本内部已用 `process.execPath` 直跑解析后的 `run.js` 入口（正确处理 Windows `lark-cli.cmd` 内 `%dp0%` 展开），规避 Node 22 `EINVAL` 与 URL 含 `&` 拆词。完整认证与权限说明见 [`references/env-and-auth.md`](references/env-and-auth.md)。

### Phase 0.5 · 需求调研问卷（必备前置，出图前先问清）

**新画一张图（不是在同一份 IR 上微调）且用户尚未说明选型时，必须先完成 Phase 0.5 再写 IR。禁止照搬上一张图的风格/配色/字体/图标策略/导出格式。** 决策顺序固定为 **先骨架 → 再风格族 → 再导出端**；完整能力矩阵与组合速查见 [`references/routing-matrix.md`](references/routing-matrix.md)。用可点击选项工具（如 `interaction_ask`，一题 2~4 个带说明选项，可多选标 `multi_select`）或正文编号问题一次问清；每项给明确默认推荐与理由（用户说「按你推荐」就拍板，不罗列全部）：

**Step 0.5A · 先定架构划分与结构大纲（必问，先于风格）**
1. 问「这张图按什么架构来画」：① 分层架构（表现/业务/数据，或前端/后端/数据）② 前后端 ③ 以 Agent 为核心 ④ 进程/部署边界 ⑤ 数据流/管线 ⑥ 自定义。
2. 选定后先写 **结构大纲** 给用户确认（容器/层带 → 每层 2~4 个节点 label/note → 主链与反馈边 → 焦点 → 成员数），确认后才写 IR。用户说「按你推荐」时采用推荐划分并给出理由，但仍要展示大纲。**不允许没问架构划分就直接开画套模板。**
3. 结构硬约束建议：全图 8~12 个节点；每层（容器）2~4 个；跨层边优先相邻层；反馈边 ≤2 条，否则先重构层级归属（层内边、相邻层边为主）。

**Step 0.5A2 · 版式范式（版式骨架必问，先于颜色/字体）**
3b. 问「版式骨架要哪一种」——**这是和配色/字体完全不同的维度**，不要只给 6 套颜色皮肤：
   - ① **常规分层/流程**（默认，按内容走 `spine` / `lanes-h` / TALA / 时序等既有引擎）
   - ② **左右对比双栏 `bipanel`**：两套方案/两种产品对照；左旧右新、左绑定右解耦；建议两栏等外高、约 1:2 宽、能多层嵌套卡片与胶囊
   - ③ **横版阶段管线 `teaser`**：论文/PPT 整体架构 teaser；3~5 个阶段列顶对齐、宽度不等，中心阶段可放大；可嵌套小卡/胶囊/虚线框
   - ④ **纵向嵌套信息图 `stacked`**：概念讲解/知识卡片/移动端竖图；居中大标题 + 01→02→03 编号嵌套大框 + 层内等大卡片 + 重点卡填色
   - 用户贴了喜欢的参考图时：先按 `references/layout-paradigms.md` 的方法逐图拆解「布局/排版/样式/效果」→ 反推该用哪套 `layout` 与嵌套容器树，再继续问颜色/字体。**反推完成后必须把用户当前要画的真实内容（如 TDSF、具体项目架构）实际放进所选版式出成图；只拿通用示例内容做模板示范不算交付。**
   - 用户没有偏好时按内容给推荐：**F2 / 飞书 / 分层与进程架构 → 首选基础分层（TALA 网格 + `style:"editorial"` + `layerArrows:true` + 容器自动圆徽章，label 不手写 1/2/3）（v2.17.4 实测最佳）**；竖版知识图/报告内页 → `stacked`（次选/竖版首选）；两域对比 → `bipanel`；论文/系统总览横图 → `teaser`；纯分层但不需要层间大箭头时可去掉 `layerArrows`。

**Step 0.5B · 风格族（决定可导出清单，必须与投放匹配）**
4. 先判投放：**论文 / 技术报告 / 投稿 → 强制 F1 论文族 `style:"paper"`**；飞书/博客/屏幕 → F1 或 F2 均可；**答辩/汇报要 PPTX → 强制 F1**（`diagram.pptx` 只有 paper 产线有）。
   - **F1 论文族**（`style:"paper"`）：`paperTheme` 19 种（如 `ink-carmine`/`midnight-copper`/`nature-schematic` 等）、`academicPreset` 5 套、`fontFamily` 自定义、`venue` 11 种（`word-a4` 415pt=14.64cm、`nature-136` 等）→ 可出 `figure.tex`/`figure.pdf`/`figure-300dpi.png`/`diagram.pptx`，**同样可出飞书原生画板**（同 layout publish，不再另用 F2）。
   - **F2 屏幕/飞书族**（`pure-arch`/`editorial`/`claude`/`blueprint`/`sketch`/`notion`）：出 SVG/PNG/飞书/可选 drawio·vsdx·HTML；**没有** PDF/TikZ/300dpi/PPTX/物理版心/公式排版；`glyph` 仅 `editorial` 支持（v2.15.4），其余 F2 风格用 IconPark 图标。
   - 用户在 F2 风格下要求论文交付物时，必须停下说明冲突：改 F1，或接受 F2 只能交 PNG/SVG/飞书（要 PDF 不能用 editorial）。
   - 配色+字体：F1 问 `paperTheme` + `academicPreset`/`fontFamily`；F2 风格 token 固定（`editorial` 等不支持字体定制），不要承诺不存在的自由度。
5. **导出端**在风格族允许清单里多选（详见 `routing-matrix.md` 第 3 节）：F1 全量；F2 只选 SVG/PNG、飞书、drawio/vsdx/HTML。**只导出用户选中的那种**，绝不默认 `--editable --html` 全家桶；选了飞书必须 Phase 6 真实 publish + Phase 7 读回 + 链接（只落本地 openapi 不算交付）。论文图不需要可编辑时加 `--no-pptx` 避免多余文件。
6. **图标 / 配图**（可多选）：IconPark 图标 / 本地 glyph（F1 或 editorial；`matrix-heat`…`image-slot`）/ AI 生图插画（先展示 Prompt 与位置建议，确认后再生成）/ 纯文字卡。F1 的 `paper` 默认不画图标，要图标必须显式写 `icon` 并克制（建议 ≤2 个）；混用建议 2 个核心 icon + 若干 glyph + 其余纯文字。
   - 若选「IconPark 图标 + glyph」：`paper` 风用 `lanes-h` 时须设 `"cleanTextCards": false` 保留左侧图形区。
   - 若选「纯文字卡」：显式记下，不要默认；若默认被用户说“连图标都没有”，说明选型没问到。

**Step 0.5C · 连线密度与箭头层级（必问，节点或边多时尤其关键）**
7. 问用户要哪种流向表达方式（**不允许默认把每个模块都用细箭头连起来**）：
   - **层级大箭头 / 宽箭头**：每两层之间只放一条大、粗、宽箭头（向下/向上/双向），只表达整体流向，模块之间不画细箭头。适合分层/进程分区图，节点 ≥8 或用户只关心层级关系时**推荐**，最清爽。
   - **混合**：层间大箭头表达主流向 + 只保留 2~3 条关键细箭头（如审批回传、观察回传、外部调用）。
   - **逐模块细箭头**：每个模块依赖都画清楚，精确但节点 >8 或边 >8 时容易乱；选它时先提醒并建议精简掉层内/可传递的边。
   - **不画箭头**：只靠分区、编号与自上而下顺序表达。
   - 硬阈值：边数 > 8 或边数 > 节点数时，必须主动问用户是否改为「层级大箭头」或「混合」，不得直接出 12 条模块连线图。

**选型记录**：把用户选择写成回复首段「设计简报」（架构划分方式 / 连线模式 / 场景 / 焦点 / 主方向 / 风格族+配色+字体 / 图标策略 / 交付端），再映射到 IR 字段（`style`、`paperTheme`、`fontFamily`、节点 `icon`/`glyph`/`illustrate`、`cleanTextCards` 等）与构建参数（`--venue`、`--editable` 等）。

**交付纪律**：只交付用户选定的成品。内部验收件（`word-page-sim.png`、`pptx-com-preview.png`、`vsdx-preview.png`、`html-light/dark.png`、选型报告、`ir.json`、`layout.json`、`diagram.openapi.json` 等）留在工作/测试目录，**不进 `present_files`、不堆多版本**；用户明确要才附。

### Phase 1 · 内容提炼与撰写 IR

#### 分支 A：用户要「论文图 / 学术方法图 / 技术路线图」（`style: "paper"` 专用快速通道）

**当用户提到论文、顶会、Figure 1、方法图、模型结构图、Baseline 对比、消融、开题技术路线图或 LaTeX/PDF/PPT 论文配图时：**
1. **必读 [`references/paper-figures.md`](references/paper-figures.md)**（8 大图种统计路由、会场 pt 尺寸表、图元与 `$...$` 公式规则、5 大骨架完整 IR 模板、Paper Critic 自迭代协议与 LaTeX/PPT 用法）；**涉及配色风格选择或字体搭配/换字体时，必读 [`references/color-and-font-guide.md`](references/color-and-font-guide.md)**（顶刊 Nature/Science/JAMA 配色、6 套去 AI 味语义双色板与颜色含义图例、纯黑白灰、单色明度梯度与任意主色 `themeColor`、色盲安全色、Tint/Shade 原理、任意西/中文字体自由指定与自带开源字体 Lexend / Roboto Serif 方法）。
2. 先确定 **`paperKind`**（顶会首图 8 类统计选型）与 **`venue` / `column`**：
   - `stage-pipeline`（26%，有序阶段交接）→ `layout: "spine"` + `direction: "RIGHT"`，2~5 个带标题 `containers` 作阶段，交接物写边 `label`；
   - `model-anatomy`（27%，模型内部结构、冻结/训练、新模块）→ `spine` 横向（端到端/多分支融合）、`layout: "unet"`（U-Net 对称编解码）、或 `layout: "dual-column"`（Transformer 双柱自下而上 K/V 跨柱）；
   - `side-by-side-contrast`（22%，方案/消融对比）→ `layout: "contrast"` + `lanes`（或每泳道一个 `containers`）+ `paperTheme: "verdict"`，`containers[].tag` 写 `"(a)"` / `"(b)"`，**prior 在前 ours 在后**；
   - `scope-overview`（5%）/ `contribution-mosaic`（4%）→ `layout: "grid"` + `gridCols`（等大卡片网格）；
   - 技术路线图/研究框架 → `layout: "spine"` + `direction: "DOWN"` + `paperTheme: "grayscale"`（黑白打印安全）。
3. **写论文 IR 的六条铁律**：
   - **模型解剖默认不写图标**（顶会 `model-anatomy` 66% 无图标，纯文字模块更地道）；只有 `actor-interaction`（角色交互）或用户明确要求时才写 `icon`。
   - **公式一律写 `$...$` 或 `math` 字段**：`label: "Input $x_t$"`、`note` 或边 `label` 里写 `$K, V$`、节点 `math: "\\mathcal{L}_{\\mathrm{CE}}"`、`op` 圆算子 `symbol: "⊗"`。程序会用 MathJax 渲染成 Computer Modern 衬线斜体矢量轮廓（画板渲染无字形缺失），TikZ 导出时变回原生 `$...$`。**禁止在普通文字里写 Unicode 下标（`x₁`）或裸 `⊗`/`∇`**（触发 `unsupported-glyph` 门禁，画板字体缺失该字形）。
   - **善用学术图元**：`kind:"tensor"`（2.5D 特征图块，配 `dims:"64×64×64"` 尺寸）、`kind:"trapezoid"`（编码器 `taper:"right"` / 解码器 `taper:"left"`）、`kind:"tokens"`（`tokens:["$x_1$","$x_2$","…","$x_n$"]` 等宽 token 格条，超 9 项自动折叠省略号）、`kind:"op"`（⊕/⊗ 圆算子）、`repeat` 或 `stack`（数字自动 `×N` 层叠）、`state:"frozen"/"trainable"`（矢量雪花/火焰）、`verdict:"good"/"bad"`（矢量 ✓/✗）、`focus:true`（核心创新暖色，全图程序上限 2 个）。
   - **线型含义分明**：`main` 深灰实线前向流、`aux` 灰虚线残差/skip、`grad` 赭色点线梯度/损失监督（避免数据流与梯度流同线型）；不同线型含义用 `legend`（或自动图例）解释清楚。
   - **忠实性默认开启**：`paper` 下 `allowAutoEdges` 默认 `false`（没声明的相邻站不自动补连线）、`allowTransitiveReduction` 默认 `false`（不擅自删边），保证 100% 忠于作者的方法逻辑。
   - **多分区外框必须等宽对齐**：`paper` 卡片宽度默认按每条文字长度单独计算，用 `containers` + `tala-grid`/ELK 画多条带时会让各分区外框宽窄不一（实测 c1 856 / c2 768 / c3 860 / c4 776，左右边界错位）。在 IR 里给所有节点显式统一 `"width": 256`（保证最长 label/note 不溢出）后再布局，使 4 个 `data-zone` 外框坐标一致（本 Skill 实测统一后每列 `x=56 / w=984 / right=1040`，画布宽统一 1168）；对比图拼版也必须按**同一像素宽度**缩放，不要各自按高度 fit。
4. **v2.10 论文图去 AI 味与图形化五大武器（吸收 PaperDraw 方法并工程化超越，详见 `references/paper-figures.md` 第 9 节）**：
   - **颜色必须有含义、去 AI 味**：优先使用 6 套低饱和语义双色板 `ink-carmine`（墨黑+胭脂）/ `midnight-copper`（午夜蓝+铜色）/ `forest-ochre`（森林绿+赭石）/ `slate-ultramarine` / `earth-wine` / `charcoal-vermilion`（中文别名 `墨黑胭脂`、`午夜蓝铜` 等均支持），或 `nature/science/jama/okabe-ito`；这些色板按节点语义角色（焦点/故障/恢复/损失/基线/输入/常规处理）着色并**自动生成带含义的图例**（如「故障 / 异常状态」「恢复 / 保护动作」）。可用节点 `colorRole`（`"focus"/"fault"/"recovery"/"loss"/"baseline"/"input"/"process"`）显式指定，不要靠颜色顺序乱涂色。
   - **能用图表述就用图（`glyph` 矢量小示意图）**：给节点加 `"glyph"` 自动在卡片左侧绘制几何小图（零额外模型 token，四端 SVG/LaTeX PDF/PPTX/飞书原生全支持），可选值：`matrix-heat`（注意力/相关性矩阵）、`signal-wave`（脉冲/翻转/时序信号）、`trend-up` / `trend-down`（上升/下降趋势）、`bar-compare`（多指标对比）、`network-attn`（注意力汇聚）、`network-chain`（链式串行）、`network-tree`（树状分支）、`distribution`（分布曲线）、`image-slot`（预留给生图插画的占位相框）。
   - **公式里的动词要画出来（`formula` 字段）**：给节点写 `"formula": "Out = Softmax(MatMul(Q, K))"` 或 `"Score = Norm(Concat(CE, MCE))"`，程序自动用 AST 解析把 **MatMul、Softmax、Concat、Norm、Linear、Pool、Conv、LayerNorm、Loss、Add(+)/Mul(×)/Sub(-)/Div(÷)** 等动词展开为真实算子节点/圆算子并接好上下游主链，参数（如 `CE, MCE`、`Q, K`）写入算子小注或输入药丸，专业缩写不拆单字母；纯简单等式（如 `formula: "d_{\\min} = 3"`）没有动词可拆时自动作为卡片第二行矢量公式 `math` 显示。
   - **公式排版绝不露源码**：卡片 `label` / `note` / 边 `label` 中写 `$...$` 一律由 MathJax 渲染成真矢量（真分式 / 真下标），本地 SVG、LaTeX PDF、PPTX（Cambria Math runs）与飞书原生节点（自动拆为顶层可编辑文本 + MathJax 矢量 `svg`）绝不出现 LaTeX 源码；飞书原生编译内置 `hasLatexSourceLeak` 硬门禁兜底（IR 里的蛇形命名如 `mc_event` 属字面量，不按下标源码误杀）。
   - **建议生图顾问（Skill 本身不生图）**：每次 paper 正式构建自动生成 `illustration-suggestions.md`（与 `.json`），对适合用插画/真实样本照片表达的对象（写 `illustrate: true` 或 `illustrationPrompt: "..."` 或场景类标签自动识别）给出**可直接复制的中英生图 Prompt**（含白底、少色、图内无文字数字约束与推荐比例）+ 对应本地 `glyph` 替代建议；生成插画后在 PPT 或飞书画板的 `image-slot` 占位处直接插入图片即可。

最小论文 IR 示例（横向方法图）：

```json
{
  "style": "paper", "paperTheme": "state", "layout": "spine", "direction": "RIGHT",
  "paperKind": "model-anatomy", "venue": "neurips",
  "nodes": [
    { "id": "x", "kind": "tokens", "tokens": ["$x_1$", "$x_2$", "…", "$x_T$"], "colorRole": "cream" },
    { "id": "enc", "kind": "trapezoid", "label": "ViT Encoder", "state": "frozen" },
    { "id": "proj", "label": "Projector", "math": "\\hat{H} = W H", "focus": true },
    { "id": "llm", "label": "LLM Backbone", "repeat": 32, "colorRole": "blue" }
  ],
  "spine": ["x", "enc", "proj", "llm"],
  "edges": [
    { "from": "x", "to": "enc" },
    { "from": "enc", "to": "proj", "label": "$H_v$" },
    { "from": "proj", "to": "llm", "label": "visual tokens" }
  ]
}
```

**v2.7 多轮改图防漂移 / 防遗忘**：用户在同一输出目录上迭代改图时，写一份结构化 `requirements.json`（`must-keep` / `must-remove` / `constraint` + `preserveBaseline` + `driftThreshold`），构建传 `--requirements requirements.json`（或 `--preserve-baseline`）。回归门禁会核对基线节点/边是否丢失、Critic 分数是否滑坡、约束是否满足；任一失败则**回退历史最优**、原 `diagram.svg` / `figure.pdf` 不被覆盖，并写 `revision-regression.json` 与 `edit_log.json`。每轮诊断与补丁以类型化记录累积，不把越来越长的自然语言堆进 prompt（吸收 PaperBanana-Interact / CRAFTER）。`paper-critique.json` 同步给出 `evidenceAudit` 与 `perceptualAudit`（SciFig-Eval 确定性感知指标）。

#### 分支 B：通用架构图 / 流程图 / 时序图（非论文场景）

先完成 **Phase 0.5**（Step 0.5A 先定架构划分并确认结构大纲；用户已明说则记录后跳过），再按已确认的大纲落成节点与边：一句话主题 → 层带/参与者 → 节点（名称 + 可选一行小注 ≤14 字）→ 主链路与回流/分支。删掉不改变读者判断的细节；节点超过 14 个时优先合并同义节点，不堆注脚墙。

写 4 行设计简报：① 图种（分层架构 / 流程图 / 时序图 / 自由拓扑）与引擎选择；② 唯一视觉焦点（`focus: true` 或判断菱形）；③ 主阅读方向；④ 色板（默认科技蓝 `tech-blue`）。

然后写出 `ir.json`（**字段完整规范与示例见 [`references/ir-schema.md`](references/ir-schema.md)**）。最小骨架：

```json
{
  "kind": "architecture",
  "title": "系统架构标题",
  "subtitle": "一句话客观结构说明（不写口号/金句）",
  "palette": "tech-blue",
  "containers": [{ "id": "layer1", "label": "接入层" }],
  "nodes": [
    { "id": "u", "label": "Web 端", "note": "用户入口", "icon": "computer", "container": "layer1" }
  ],
  "edges": [{ "from": "u", "to": "gw", "label": "请求" }]
}
```

**图种与引擎对应（默认 `engine: "auto"` 自动选）：**

| `kind` | 触发场景 | 自动布局策略 |
|---|---|---|
| `architecture`（带 `containers`） | 分层架构、系统架构、平台架构 | **TALA 网格锁定**（层带按 `containers` 顺序竖排、同层一字排开，TALA 负责正交避障走线）；无 D2 自动用 ELK 寻优 |
| `architecture`（无容器） / `engine: "tala"` | 微服务依赖图、hub-spoke 网络拓扑、自由关系图 | TALA 自由布局与 ELK 多策略寻优**评分择优**（交叉/折点/穿线最少者胜） |
| `flowchart` | 流程图、判断分支、含循环流程 | TALA / ELK 自动择优；`kind: start/end` 药丸、`kind: decision` 菱形四顶点自动正交接线 |
| `sequence` | 时序图、交互消息顺序 | **确定性时序布局器**：等距生命线、自动激活条、自消息折角、`loops` 循环帧自动包络避字 |

**线条秩序特殊模式：`layout: "spine"`（主干总线布局）**
当用户反馈「线条太乱、交叉换道、想要更规范舒服/一气呵成」，或结构本身就是「**清晰线性主链 + 某站内部并行分支（扇出/汇流）+ 侧挂支撑模块 + 回流反馈**」时，在 IR 顶层加 `"layout": "spine"` 与 `"spine": [...]`：
- `"spine"` 数组按主链从上到下的顺序列出节点 id 或容器 id（例如 `["ir", "plan", "engines", "render", "gate"]`，其中 `engines` 是内含多个并列引擎卡的 `container.id`）。
- 纵向（`direction: "DOWN"`）不在 `spine` 里的节点作为**右侧侧挂节点**短直连、回流走左侧车道；横向（`direction: "RIGHT"`）未列入 `spine` 的侧挂节点自动放到连接目标下方短垂线汇入（不打散主轴相邻站），向前跨站跳跃走上方旁路车道、向后反馈走下方车道。
- 程序保证主轴中心偏移 `maxDeviation = 0`、扇出/汇流走**零重叠母线**（箭头只在进卡处）。规范参数见 [`references/ir-schema.md`](references/ir-schema.md)。
- **`compact: true`（v2.14，仅 `spine` + `direction: "RIGHT"` 消费，opt-in）**：Word 等受限版心把横向主链压进 415pt 时开它——卡片改纯文字（去 glyph/图标）、按全局 `K` 等比例定宽（`compactCardSizes`）、走廊最短 40px、外边距 24px、容器包边 48px、扇出母线钳在走廊内。不开时行为与旧版完全一致。字号上限由版心宽决定：415pt≈7.0pt、454pt≈7.75pt、523pt≈9.0pt（见「按投放载体选版心与布局」表）。

**版式范式：`layout: "bipanel" | "teaser" | "stacked"`（v2.17，嵌套区块排版引擎）**
当用户要的是「版式/构图真的不一样」而不是换颜色字体，或贴了参考图让你反推时，用 `layout-blocks.mjs` 的三套范式（详细逐图反推、字段表与踩坑见 [`references/layout-paradigms.md`](references/layout-paradigms.md)；**全部 14 条版式路径、各自条件与飞书导出约束见 [`references/layout-catalog.md`](references/layout-catalog.md)**）：
- `bipanel`：左右不等宽双栏对比；两个根容器自动等外高；`canvasWidth` + 根容器 `weight` 控制总宽与栏比；栏内多层嵌套（横排等宽卡片行、竖向胶囊、整宽结论卡、虚线重点区）。
- `teaser`：16:9 横版阶段管线；根容器横向顶对齐、宽度按内容自然不等；每列内可递归嵌套分组；中心阶段可放更大/更多组件形成重心。
- `stacked`：纵向编号嵌套信息图；根容器纵向等宽排列；容器 `number` 写 `01/02` 前缀、`aside` 写右侧副标题；层内 `dir:"row"` 排等大卡片、`dir:"stack"` 宽条撑满。
- 通用嵌套字段：容器 `parent` / `children` / `dir:"row"|"stack"` / `width` / `height` / `weight` / `pad` / `gap` / `header` / `fill` / `stroke` / `dashed` / `radius` / `number` / `aside` / `badge:false` / `stretch`；节点 `icon:"none"` / `fill` / `stroke` / `radius` / 显式 `width`/`height`。`edges: []` 可以完全无连线。
- 示范：`out-blocks-test`（stacked 纵向嵌套）、`out-blocks-teaser`（teaser 横版四阶段）、`out-blocks-bipanel`（bipanel 左右对比）三套均 0 交叉 0 弯折、0 error 0 warning。三套版式当前接在 F2 主题渲染路径，`paper`（F1）仍走既有学术骨架。

### Phase 2 · 风格与色板

> 先定版式骨架（Phase 0.5A2：`layout` 决定构图、层级、嵌套、留白），再选视觉皮肤（`style` 决定颜色/字体/描边材质）。**不要把“换配色”当“换风格”交付。**

**IR 流水线支持 7 套内置视觉风格（`ir.json` 顶层加 `"style"` 字段即可，布局与四重门禁完全复用）**：

| `style` | 风格名称与来源基因 | 视觉与骨架特征（非换色调） | 最适合 |
|---|---|---|---|
| `pure-arch`（默认） | **纯架构图风**（本 skill 招牌，参考 PLM/Java 分层等） | 白底 + 淡彩分区容器 + 数字徽章胶囊 + 左色条图标卡 + 蓝实线/灰虚线。色板 `palette`：`tech-blue`/`warm-amber`/`graphite` | 正式架构文档、技术评审（架构图就是架构） |
| `editorial` | **编辑级杂志风**（吸收 8.5 万星 `diagram-design` 官方 token） | 雾白纸 `#F5F5F5`、墨 `#2D3142`、蓝石灰细线箭头、**焦橘 `#BF4520` 全图仅 1~2 个焦点**；文字主导卡 + 右上角单色小图标；支持 `edge.style: "link"`（外部 HTTP 蓝 `#2E5AA8`）；未指定时默认左→右方向 | 技术博客主图、产品架构叙事、对外分享 |
| `claude` | **暖纸人文插图风**（Anthropic Claude 博客插图） | 暖奶油底 `#F8F6F3`，4 色 pastel 语义分层（柔蓝/薄荷绿/暖米黄/雾灰），深灰描边，**图标居上 + 文字居中竖版卡**，容器细虚线分组 | AI/Agent 架构讲解、亲和型方案汇报 |
| `blueprint` | **工程蓝图风** | 深海蓝图纸底、青蓝细线方角卡、四角内侧工程括号标、图纸四角 L 外框标；青蓝主连线 + 琥珀焦点（无 `<pattern>`，画板兼容） | 基础设施/云原生/K8s/部署拓扑、工程蓝图感展示 |
| `sketch` | **手绘铅笔草图风** | 暖纸底，**程序化双道手绘抖线边框**（替代画板禁用的 filter，文字 100% 锐利不抖），墨色手绘线条 + 陶土焦点 | 方案讨论稿、头脑风暴、文章手绘配图 |
| `notion` | **Notion 极简文档风** | 纯白底、浅灰卡、虚线分组框、**全图统一细蓝箭头**；左侧 **pastel 圆角方块图标底托 + 单色小图标** | 嵌入文档/Wiki/Notion 风格页面、SaaS 方案介绍 |
| `paper` | **学术论文范式 v2**（NeurIPS 2025 官方指南 + PaperBanana 两级评审 + FigGenie 3,528 篇顶会语料） | 5 套色板 `paperTheme`（`neurips`/`office`/`state`/`verdict`/`grayscale`）；学术图元 `tensor`/`trapezoid`/`tokens`/`op` + 雪花火焰/勾叉 + `$...$` 矢量数学公式；5 种布局骨架（横/纵 `spine`、`unet`、`dual-column`、`contrast`、`grid`）+ Paper Critic 多候选择优；**额外自动导出 `figure.tex`、LaTeX 原生编译 `figure.pdf`、原生可编辑 `diagram.pptx` 与 `paper-critique.json`** | 顶会 Figure 1、模型结构解剖图、基线对比图、开题技术路线图、LaTeX/TikZ 投稿配图 |

用户没指定风格时**默认 `pure-arch`**；用户说「换个风格」「来杂志风/手绘风/蓝图风/Notion 风/Claude 暖色风」时直接改 IR 的 `style` 字段重新构建即可，无需改结构（也可顺手微调 `title`/`subtitle` 语气以贴合场景）。

**权威范式规范**：7 套范式的精确 Token 表、造型尺寸、连线参数、程序强制纪律（如 `editorial` **Focus Budget 程序强制全图最多 2 个焦橘焦点**；`paper` 焦点上限 2 个且学术图元丰富）与最小可复制 IR 骨架 → [`references/style-paradigms.md`](references/style-paradigms.md)（其中 `paper` 完整规范与骨架模板见更详尽的 [`references/paper-figures.md`](references/paper-figures.md)）。纯架构风铁律（禁金句/示例/适用场景/优势局限、禁 `<filter>`）对**全部 IR 风格**生效（已由门禁强制拦截）。
- 卡片结构：IconPark 真图标（**100% 覆盖，程序内嵌，禁 `[Icon]` 占位**）+ 名称 + 可选一行小注（≤14 字）；分区容器带圆形数字徽章与左色条。
- **纯架构风铁律（门禁强制拦截）**：禁金句收尾、示例演示区、适用场景卡、优势 vs 局限、关系总结文字块；禁 `<filter>`（含 `feDropShadow`）/`pattern`/`clipPath`/`mask`/`radialGradient`/`font-family`；文字 ≥14px；只允许实线主流程 + 虚线辅助回流两种线义。规范细节 → [`references/style-architecture.md`](references/style-architecture.md)。
- **海报风 / 商务风 / 科研论文风**（非纯架构风需求才走）：沿用 `assets/templates/` 中的 `poster.svg` 等模板与 [`references/style-poster.md`](references/style-poster.md) / [`references/style-business.md`](references/style-business.md) / [`references/style-paper.md`](references/style-paper.md)，仍须过 Phase 4 门禁。其中 `templates/flowchart.svg`、`sequence.svg` 是已验收的效果参考样张，纯架构三图请优先走 IR 流水线。

### Phase 3 · 一键构建与自动门禁修复

产物目录规范：`./diagrams/YYYY-MM-DDTHHMMSS/`。

```bash
node <本skill目录>/scripts/build-diagram.mjs ./ir.json \
  --out-dir ./diagrams/$(date +%Y-%m-%dT%H%M%S)
```

一条命令自动完成：**图标批量解析与清洗 → 自动布局与多策略择优 → 范式 SVG 渲染 → 四重硬门禁校验 → 不过自动换引擎/加间距/传递约简重试（默认最多 4 轮）→ 原子发布**。

- **`paper` 范式专属 Paper Critic 闭环**：自动在同一骨架下生成多组间距候选（不擅自翻转主方向），先快筛（`legacy` + `whiteboard-cli` + Critic Tier1）→ 按 Critic 分取前 3 名跑严格四重门禁（0 error 0 warning）→ 选全过且分最高者原子发布。支持 `--venue neurips|iclr|cvpr|icml|acl|aaai|word|word-a4|word-a4-25|word-a4-narrow|nature-single|nature-136|nature-double`、`--column double|single`、`--no-latex-pdf`、`--no-pptx`、`--force-pptx`、`--preview-png`、`--editable`（= `--drawio` + `--vsdx`）、`--drawio`、`--vsdx`、`--html [--html-theme light|dark]` 参数。
  - **Paper Critic-Refiner 自迭代（论文图必做）**：构建成功后读 `paper-critique.json` 的 `suggestions`（如前 3 条）与 `concisenessRedFlags`，**亲自 `ViewImage` 目检 `diagram.png`（并看 `figure-preview.png` 若生成）**，对照 `visualReviewChecklist` 8 条清单复核；不满意就按建议改 IR 重跑（原子保护保证改坏了也不会弄丢上一张合格图）。
  - **PPTX 手改保护**：`paper` 产物目录里若已有 `diagram.pptx`，重跑不会覆盖它，而是另存为 `diagram.generated.pptx`；确认覆盖加 `--force-pptx`。
  - **学术版式套餐（`academicPreset`，推荐优先让用户 4 选 1，用户不纠结字体细节时给这几套「很学术官方」的搭配即可）**：在 IR 顶层写 `"academicPreset": "<套餐名>"` 或构建传 `--academic-preset <套餐名>`，自动配好色板与字体（用户显式写 `paperTheme` / `fontFamily` 时优先覆盖套餐默认）：

    | 套餐 `academicPreset` | 中文名与适用审美 | 自动搭配的色板 + 字体组合 |
    |---|---|---|
    | `neurips-sans`（**顶会官方经典风**，最像顶会 Figure 1 主流排版） | 西文 Arial 无衬线 + 中文微软雅黑黑体 + 原生衬线斜体数学公式（NeurIPS 官方指南推荐的「无衬线标签 + 衬线公式」组合） | `paperTheme: "neurips"`（低饱和蓝灰 pastel）+ `fontFamily: "sans"` |
    | `campus-tnr-hei`（**国内高校模板混搭风**，毕业论文/基金书常见「中文黑体+英文TNR」规范） | 中文微软雅黑黑体 + 西文 Times New Roman + 标准衬线公式，清爽醒目 | `paperTheme: "office"`（清爽 pastel）+ `fontFamily: "campus"` |
    | `academic-serif`（**国际期刊全衬线风**，正式学报/论著严肃感） | 西文 XITS（Times 风）+ XITS Math 公式 + 中文宋体 | `paperTheme: "neurips"` + `fontFamily: "academic"` |
    | `classic-times`（**传统 Times+宋体版**） | 西文 Times New Roman + 中文宋体 + 标准衬线公式 | `paperTheme: "state"` + `fontFamily: "times"` |
    | `nature-schematic`（**Nature 示意图风**，v2.15 吸纳 schematic-figure） | 细描边 + 低饱和淡彩分区带 + 无阴影无渐变 + 无衬线，配 `--venue nature-single|nature-136|nature-double` 使用 | `paperTheme: "nature-schematic"` + `fontFamily: "sans"` |

  - **单独微调字体预设（`fontFamily`，一般优先用上面的 `academicPreset` 套餐）**：支持 `"academic" | "times" | "campus" | "sans"` 四档。`figure.tex` 片段本身不写死字体，`\input{}` 进论文后自动跟随论文正文字体。
  - **换投稿会场不重画白版**：用 `node scripts/export-publication.mjs <layout.json> --out-dir <新目录> --venue cvpr --column single`（可加 `--font-family times`）直接从 `layout.json` 重新导出 `figure.tex` / `figure.pdf` / `figure-300dpi.png`（按目标会场宽度与 6pt 字重排并再次真实 LaTeX 编译）。若 LaTeX 编译失败，`compile` 结果会返回结构化 `diagnostics`（含出错行号、错误类型、出错源码行、修复提示），不要盲猜改坐标，直接按 `diagnostics` 修 LaTeX 语法或换字体预设。

产物（**原子发布，吸收 Archify 契约**）：正式目录只有 `diagram.svg`（画板兼容 SVG 源）、`diagram.png`（预览图）、`layout.json`（布局坐标）、`qa-report.json`（门禁结果与重试轨迹）、`validation.json` 在**全部通过后才原子替换**；构建过程先写 `.staging/` 临时目录。

- **成功判定**：退出码 `0` 且返回/新生成 `qa-report.json` 的 `ok === true`（`publishedAtomically: true`）才算本次合格。
- **失败判定（重要契约）**：若返回非零退出码（`ok: false`），**目录里原有的 `diagram.svg` / `diagram.png` / `qa-report.json` 是上一次合格的旧图、未被覆盖！** 本次失败原因与修复单在 **`qa-failure.json`**（含 `supportedFixes` 与每轮 `geometryIssues`/`whiteboardIssues`/`evidence`）和返回对象的 `supportedFixes` 里——**不要误读旧的 `qa-report.json` 以为本次通过了**。按 `supportedFixes` 给出的 IR 修改建议（如增大 `gapLayer`、改 `layout: "spine"`、缩短标签）改 IR 后重跑，不手改 SVG 坐标硬凑。
- **传递约简保真台账**：自动重试若使用了传递约简（剔除可由 `A→B→C` 替代的冗余直达 `A→C` 以减少跨层冗线，可达性不变），会把精简掉的边列在 `qa-report.json` 的 `fidelityLedger.removedTransitiveEdges`。**若该数组非空，在 Phase 5 预览确认时明确告知用户精简了哪几条冗余直达边，由用户确认是否保留**。

### Phase 4 · 门禁清单与强制视觉目检

门禁完整规则 → [`references/quality-gates.md`](references/quality-gates.md)。`build-diagram.mjs` 已自动串跑以下四关（手动单独验图可用 `node scripts/verify-geometry.mjs diagram.svg --layout layout.json`）：

1. **几何与像素遮挡门禁 `verify-geometry.mjs`**：节点重叠（含菱形）、连线穿非端点节点、穿源/目标身体、非正交斜段、缺 polygon 箭头、图标 100% 覆盖、画布 40px 边距、容器内边距、文字骑跨分区容器边线、边标签贴框或孤儿化；**布局秩序门禁**：角点端口（<12px）、箭头前末段过短（<20px）、贴边平行摩擦、线段重叠（>4px）、母线支线脱母、箭头被衬底遮挡；平行线净距过近 warning；以及 WCAG 对比度；有 Chromium 时追加 `getBBox()` 实测溢出 + `elementsFromPoint` 像素遮挡检测。
2. **静态语义校验 `validate-diagram.mjs`**（0 error 0 warning）。
3. **画板官方兼容检查 `whiteboard-cli --check`**（`textOverflow` / `nodeOverlap` / `textOcclusion` 三项全 0，0 error 0 warning；脚本内部直接调 node 入口规避 Windows 含空格路径拆词）。
4. **渲染出 `diagram.png` 并模型亲自目检（不可省！）**：机器全绿不等于好看。必须打开 `diagram.png` 目检：主链路是否一眼读通？有没有箭头方向别扭、标签归属含混、焦点被抢？目检不满意 → **改 IR 重跑 Phase 3**（只调 IR 结构/文案/容器归属/焦点标记，不改坐标）。

单跑回归测试（验证门禁本身有效）：`cd <本skill目录> && npm test`（4 类图端到端四重门禁 + 7 个破坏红测）；全套测试为 `npm run test:all`（`test`（quality-gates）、`test:styles`、`test:spine`、`test:methodology`、`test:paper`、`test:v27`、`test:feishu-native`、`test:portability` 与 `test:v210`~`test:v215`，覆盖论文骨架门禁、LaTeX 编译超框检查、Critic 单调性、缺字门禁、证据溯源、多轮回归、飞书原生 OpenAPI 节点绑定/折点/公式矢量/角标 badge、lanes-h 飞书输出完整性、布局选型器（含拥挤度）、一条横排紧凑模式字号下限、drawio 结构自检、Visio vsdx 导出、交互 HTML 导出、Nature mm 版心与主题、无硬编码路径与脱离 `.workbuddy` 沙盒可移植性）；快速子集 `npm run test:fast`（跳过需联网的 whiteboard-cli）；v2.15 专项 `npm run test:v215`。

### Phase 5 · 本地出图交付（默认在此完成交付；按需决定是否转飞书）

向用户展示本地成品图并简要说明「构图骨架与选型理由」，按场景交付对应文件：

- **通用架构/流程/时序图**：`diagram.png`（高清预览）与 `diagram.svg`（矢量源）。
- **论文图（`style: "paper"`）**：
  - **`figure.pdf`**：出版级单页矢量 PDF（默认 `academic` 学术衬线字体：XITS 西文 + XITS Math 数学 + 宋体中文、锐利 `Stealth` 箭头，TeX `\wd` 实测宽度保证 0 超框；论文投稿首选，直接 `\includegraphics{figure.pdf}` 或在正文放 `figure.tex`）。
  - **`figure-300dpi.png`**：由 `figure.pdf` 直接渲染的 **300 DPI** 出版级高清位图（插入 Word、毕业论文或汇报 PPT 放大不糊）。
  - **`figure.tex`**：可直接 `\input{}` 进 LaTeX 论文的干净 TikZ 片段（不硬编码正文字体，自动继承用户论文模板的字体；公式为原生 `$...$`）。
  - **`diagram.pptx`**：**PowerPoint 原生可编辑 PPT**（每个卡片/分区/箭头/文字都是 PPT 原生形状和文本框，公式用 Cambria Math 原生上下标，双击可改字、改色、拖动；单页画布按图比例自适应，不是整篇 16:9 汇报幻灯片）。

**「可编辑」交付契约（v2.15，用户说「要能编辑 / 要改 / 能编辑」时照此交付）**：一次给齐四件可编辑产物，`--editable` 一条命令全出；任一项失败不影响已通过门禁的出版产物，失败原因写在 `qa-report.json` 的 `editableExports`：

| 产物 | 编辑端 | 生成方式 |
|---|---|---|
| `diagram.pptx` | PowerPoint / WPS（原生形状 + Cambria Math 公式） | paper 产线默认（`--force-pptx` 覆盖已有手改件） |
| `diagram.openapi.json` | 飞书画板（原生节点：badge→text_shape、captions、turning_points、母线） | 默认产出（`--no-openapi` 关闭） |
| `diagram.drawio` | draw.io / diagrams.net（mxfile XML，边绑定 `source/target` + 折点；`validateDrawioXml` 结构自检 danglingSources=0） | `--drawio` 或 `--editable` |
| `diagram.vsdx` | Microsoft Visio（PowerShell + Visio COM，原生 Shape 无位图；同时出 `vsdx-preview.png`） | `--vsdx` 或 `--editable`（需本机 Visio + PowerShell；无 Visio 时该项 `ok:false` 不影响其它产物） |

- **交互 HTML**：`--html`（或单独 `node scripts/export-html.mjs <layout.json> --out diagram.html [--theme light|dark] [--svg diagram.svg] [--title ...]`）产出自包含 `diagram.html`：内联 SVG（按 viewBox 注入固有宽高）、滚轮光标中心缩放、拖拽平移、复位、导出 SVG / 2x PNG、打印隐藏控制条；`--theme light` 纸白/墨黑/陶土橙，`--theme dark` slate-950 + 等宽字体栈（Cocoon 风；内联 SVG 本身仍保留原图配色，未做全图暗色反相）。零外链 CDN / 零外链字体，离线可开。

**默认流程在 Phase 5 交付本地文件即完成本轮任务，不主动写入飞书。** 用户改 → 改 IR 局部重跑预览；只有当用户明确要求「写进飞书 / 要飞书可编辑画板」时，才进入 Phase 6 转换写入（若用户同时给了 `--yes` 明确写飞书指令可连着执行）。**用户一旦说要飞书画板/飞书可编辑，就必须实际执行 Phase 6 写入 + Phase 7 读回核对并交付文档链接（或新建文档链接），只在本地生成 `diagram.openapi.json` 不算交付飞书版本。**

### Phase 6 · 按需转飞书：写入飞书画板（前置 lark-cli 连接 + 原生可编辑优先）

**触发条件**：仅在用户明确要求画进飞书 / 要飞书可编辑画板时执行。飞书转换只是把已生成的 `layout.json` 编译成飞书原生节点格式写入云端，本地已出的 `figure.pdf` / `figure.tex` / `diagram.pptx` 不受影响，仍是论文排版与演示的最佳成品。

**v2.9 主路径：原生 OpenAPI 节点，不把 SVG 当视觉快照导入。** `build-diagram.mjs` 自动产出 `diagram.openapi.json`（可用 `--no-openapi` 关闭）。写入前必须确认 `lark-cli` 已安装且 `user` 身份就绪（`node scripts/feishu-setup.mjs --doctor` 查 `feishuAuth.userReady`；未就绪走 Phase 0 第 3 步 `--login` → 展示 URL+二维码结束本轮 → 用户确认后 `--complete-login`）。画板写入一律 `--as user`。

**v2.9 原生节点结构（与本地预览逐层对齐）**：
- `composite_shape`（`round_rect`/`round_rect2`/`ellipse`/`diamond`/`trapezoid`/`cube` 等）承载卡片框 + 内嵌主标题 `text`（拖卡片标题跟着走）；`note` 小注、容器标题、主副标题、图例文字、时序 loop 标签用独立 `text_shape` 按实际位置摆放，避免拼进同一 `text` 导致溢出。
- `connector` 原生连线：`shape: "polyline" | "right_angled_polyline" | "straight"`、`turning_points`（**复数**，坐标**相对该节点包围盒 `(x, y)`**，严格还原折点）、原生三角箭头（`end.arrow_style: "triangle_arrow"`，母线支线无箭头）、`captions` 原生连线标签；端点**仅在落在目标卡片边框容差内时**用 `attached_object` 绑定（并输出官方兼容的 `start_object`/`end_object`），母线支线、时序消息和生命线用精确绝对坐标避免错吸变形；母线与时序生命线、loop 框均保留。
- 独立 `svg` 矢量节点：IconPark / 手绘兜底图标（按 48 或 28 坐标系精确算 `viewBox` 与尺寸、保留 `fill`/`stroke` 防黑块）+ **独立 `math` 公式与非安全算子（如 `\otimes`）的 MathJax 矢量轮廓**（公式外观精确保留，卡片原生文字不重复不残留 LaTeX 源码；行内 `$...$` 混排转可读安全纯文本）。
- **卡片右上角角标（v2.14 原生输出）**：`badge`（如「低危 / 中危 / 高危」「LoRA」）编译为原生 `text_shape`——粗体 14px、右对齐、颜色取该卡 `noteColor`、距卡片右边 12px，非药丸卡 `y = n.y + 8`、药丸卡 `y = n.y + h/2 − 6`；`verdict`（✓/✗/★）与 `state`（冻结/训练）编译为原生 `svg` 矢量节点（不臆造飞书字段，也不进可编辑文本集合）。优先级 `verdict > state > badge > stackLabel`，`meta` 里记 `badgeNodes / verdictSvgs / stateSvgs / skippedCornerMarks` 便于核对。
- **公式零源码门禁分级（v2.14 修复）**：飞书原生编译对纯 IR 字面量走 `nativeTextHasLeak`——只有含 `$`、反斜杠或花括号的文本才交给完整的 `hasLatexSourceLeak`，蛇形命名（`mc_event`、`page_offline` 之类）不再被误判成 LaTeX 下标源码而整体报错不落盘。
- 非 `paper` 风格（claude/editorial/blueprint/sketch/notion）复用主题色板保留卡片、分区与连线配色，不再退化为白底；全部节点 `locked: false` 且按 4 层顺序组装。
- 飞书不支持 `font-family`；用 `--typography-preset classic|academic|compact|presentation` 或 IR 顶层 `"typographyPreset"` 选原生排版预设（预设控制 `font_weight`/`font_size`/`italic`，`text` 另带原生对齐与 `text_color`，字号 ≥14px，无 `font_family`）。

> **论文配图的字体边界与产线选型（字体由用户自由决定，本地出版产线与飞书协同产线分工不同）**：本 skill 默认先在本地独立完成出图与四重门禁（`lark-cli` 未登录也能出全部本地文件），飞书只是**可选的下游协同编辑端**，把 `layout.json` 编译转换成飞书原生节点。本地 `figure.pdf` 的字体可随意指定（预设名或 `{ latin, cjk, math }` 任意字体对象，也可 `--font-latin` / `--font-cjk`，见 [`references/color-and-font-guide.md`](references/color-and-font-guide.md)），`figure.tex` 片段则自动跟随用户 LaTeX 正文模板字体。而飞书文字硬编码 **Noto Sans SC** 且 OpenAPI 无 `font_family`、不支持段落内中西文混排富文本 run，飞书画板内的**普通中文/英文标签只能用黑体**，无法指定宋体 / Times New Roman（数学公式除外：独立 `math` 与非安全 `op` 已走 MathJax 矢量轮廓 `svg`，在飞书里仍是 Computer Modern 衬线数学字形）。按用户目标选最终产线：
> - **论文投稿 / Overleaf（要 Times New Roman、宋体或与正文一致 LaTeX 字体）**：用本地导出的 **`figure.pdf`（原生 `$...$` LaTeX 公式 + TeX 编译矢量 PDF）** 或 **`figure.tex`**；飞书画板只作为给导师/组内拖动改结构、改文案的草稿板。
> - **组会 PPT / 答辩（要在 PowerPoint 里改字体如 Cambria Math）**：用本地导出的原生可编辑 **`diagram.pptx`**。
> - **飞书文档内协同修改结构与文案**：用原生画板（接受普通文本为 Noto Sans SC 黑体，公式矢量衬线不变）。
> - **飞书文档只读展示、要求出版级字体视觉但不需要在画板内拖动改字**：直接将本地 `figure.pdf`（或高清 `diagram.png`）作为图片插入文档，不要转原生节点。

```bash
# 1. 检查认证与工具（只读；不在 cwd 创建多余目录）
node scripts/feishu-publish.mjs --check

# 2. 编译原生节点 + dry-run 探测（不加 --yes 绝不写入云端）
node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out \
  --whiteboard-token wbcnXXX --typography-preset academic

# 3. 经用户确认后正式写入（往已有画板整板重绘加 --overwrite --yes；新建画板首次写入加 --yes 即可）
node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out \
  --whiteboard-token wbcnXXX --overwrite --yes --preview
```

- **目标画板三种给法**：
  - `--whiteboard-token <token>`：直接写已有画板（兼容独立画板 `wbcn...` token 与文档内嵌画板的 `block_token`，后者通常不以 `wbcn` 开头）；
  - `--doc-url <URL>` / `--doc-id <ID>`：读该文档里第一个已有画板；若文档里暂无画板且同时传了 `--create-doc-title` 并确认 `--yes`，会在文档末尾追加空白画板（不会重复追加多个空白画板）；
  - `--create-doc-title "<标题>"`：一键新建飞书文档并在其中创建空白画板。**安全契约：未加 `--yes` 时只返回 `ok:true, pendingCreate` 预览，绝不在云端偷建空文档**；加 `--yes` 后才真正创建并写入。
- 未传 `--yes` 时不会做任何云端写操作（`written:false, awaitingConfirmation:true`），dry-run 成功返回 `ok:true`。
- 幂等 token 同一次逻辑更新复用同一个（≥10 字符），`--idempotent-token` 可显式指定。
- 对照通道（有损兜底，非默认）：`node scripts/feishu-publish.mjs --from-svg-openapi ./out/diagram.svg --out-dir ./out` 或直接用 `lark-cli whiteboard +update --as user --whiteboard-token <wbcn> --input_format svg --source @./out/diagram.svg`（用户明确要 SVG 快照时再用）。用户点名 mermaid / plantuml 时才走 `mermaid`/`plantuml` 格式。详见 [`references/write-and-verify.md`](references/write-and-verify.md)。

### Phase 7 · 导出复核（读回核对原生可编辑性）

`--publish ... --yes` 默认执行 `whiteboard +export --output-type raw --output <outDir>/feishu-readback.raw.json --overwrite --as user` 读回核对并写 `feishu-readback.json`；加 `--preview` 时额外导出 `feishu-board-final.jpg` 预览图。**顶层 `ok` 与读回核对和已请求的预览导出结果绑定**：若画板已写入但读回失败，返回 `ok:false, written:true` 并附失败项（可据此判断是未写入还是飞书重排差异）。

`readbackVerify` 区分两类指标避免误判：`boundEndpointCount`（带 `attached_object` 的端点总个数）与 `attachedConnectorCount`（两端都绑定的连线数），同时核对 `minNodes` / `minConnectors` / `minArrowConnectors` / `requiredTexts`（关键文案）。

**真实飞书后端契约要点（v2.9 已实测验证，详见 [`references/write-and-verify.md`](references/write-and-verify.md)「飞书后端实测契约」）**：
- 文档内嵌画板的 token 就是该块的 `block_token`（通常不以 `wbcn` 开头，合法可写）；新建画板块列表位于 `data.document.new_blocks`（兼容 `data.new_blocks`）。
- 连线端点绑定必须在**单次批量写入**内完成：编译器自动为节点生成带冒号的临时占位句柄（`o001:1` 等）并由后端重映射到真实卡片 ID（语义 id 保存在 `meta.localIds`），因此不要把多个 `append` 分批拼一张绑定图，也不要手改 `nodes[].id` 为无冒号字符串。
- 连线 `style` 严禁含 `fill_color`（否则报 `2890002`）；写入后遇 `2890007`（画板索引瞬态未就绪）`runLark` 已内置 1.5~4 秒退避重试。
- 分式等公式 `svg` 已由 `lib/svg-flatten.mjs` 矩阵烘焙为扁平像素 `<path>`（零嵌套 `transform`），避免画板把分子分母画成黑块。

```bash
node scripts/feishu-publish.mjs --export raw --whiteboard-token wbcnXXX --out-dir ./out
node scripts/feishu-publish.mjs --query raw --whiteboard-token wbcnXXX --out-dir ./out
```

若 `--preview` 已导出 `feishu-board-final.jpg`，模型必须打开它目检：拖卡片连线是否跟随、主链路方向是否清晰、公式矢量是否正常、文字/连线有无遮挡（注意 preview 缓存：覆盖更新后若图片没变可换文件名重新导出）。最终回复：飞书文档/画板链接 + 本地预览 + 「仍可调整结构/文案/配色」。

## 特殊模式

- **仓库架构图**（「把这个项目架构画出来」）：先读 [`references/repo-mode.md`](references/repo-mode.md) 梳理仓库模块与依赖，整理成 IR 的 `containers`（分层/子系统）与 `nodes`/`edges`，再走标准 IR 流水线。
- **离线/CI 无浏览器校验**：`node scripts/verify-geometry.mjs diagram.svg --layout layout.json --no-dom` 跑纯静态几何检查（CI 上同时加 `--skip-whiteboard-cli` 可单独跑 `npm run test:fast` 跳过需联网的官方 CLI 检查）。

## 不触发（反例）

- 与出图无关的请求：写文档、改代码、纯概念问答 → 直接处理，不进七步流程。
- 用户只是问「这个 skill 怎么用 / 能画什么」 → 直接解释，不启动流程。
- 用户只想在 draw.io 里拖拽改图（明确要 `.drawio`） → 转 `diagram-skill`；要海报级品牌视觉 HTML → 转 `diagram-design`。

## 已知坑速查（实测沉淀）

| 坑 | 解法 |
|---|---|
| Windows 路径含空格时 `npx` shell 拼接拆词报错 | 用 `process.execPath` 直接调包入口 JS（`build-diagram.mjs` 已内置，手写脚本时照此办理） |
| D2 跨容器连线裸写子节点名会生成同名顶层幽灵节点 | 引用容器内节点必须写全路径 `容器.子节点`（IR 流水线自动做别名映射，手写 D2 时注意） |
| TALA 对 `shape: diamond` 与矩形连线端点规则不同 | IR 里判断节点写 `kind: "decision"`，D2 生成器自动带 `shape: diamond` |
| 文字骑跨容器边框被画板判 `text-overflow` | 标签必须离容器四边 ≥8px；新门禁 `dom-text-zone-border` 已拦截，改 `gapLayer` 或删无关标签 |
| 图标关键词陷阱：`database` 命中告警/电池、`question` 命中文件、`lock` 命中闹钟 | 流水线 `lib/icons.mjs` 已内置同义词纠偏表（`database→disk` 等），手写时查此表 |
| 同一文件多条 Edit 并行调用会互相覆盖（最后写入者胜出） | 编辑同一文件必须串行逐条执行 |
| 画板不支持 filter/pattern/clipPath/mask | 一律不用；立体感靠描边、左色条、色块分层 |
| 画板 `<text>` 不支持 Unicode 下标（`x₁`）与 `⊗`/`∇`（渲染成 `□`） | `unsupported-glyph` 门禁强制拦截；改用 `paper` 范式写 `"$x_1$"`、`symbol:"⊗"` 或 `math:"\\otimes"`（自动 MathJax 矢量轮廓） |
| MathJax 默认 `stroke-width="0"` 在画板被忽略，导致 `θ` 内孔被描边填死 | `math-tex.mjs` 已强制 `stroke="none"` 并将 `<rect>` 分数线转 `<polygon>`，手写数学组时不要带回 `stroke` 属性 |
| 论文图 LaTeX 里框够大但文字被超宽模块撑开 | `figure.pdf` 构建用 TeX `\wd` 精确测宽牛顿迭代保证文字不溢出；若版心宽物理放不下，按提示拆两行流水线或选 `--venue cvpr` / `--column single` |
| 目录里已有 `diagram.pptx` 时重跑，读到的 `diagram.pptx` 仍是**上一轮旧版** | PPTX 手改保护会另存 `diagram.generated.pptx`。交付前看目录里有没有 `.generated.pptx`：有就说明正式件没更新，重跑加 `--force-pptx`（或改从新件取） |
| 一条横排开了 `compact` 字号仍只有 7pt 左右 | 这是版心物理上限不是 bug：415pt 下 7.0pt 可行、7.25pt 走廊可行式失败。要更大字就换 `word-a4-25`(→7.75pt) / `word-a4-narrow`(→9.0pt)，或删掉部分边标签；先用 `node scripts/recommend-layout.mjs ir.json --venue word-a4 --target-pt 8 --md` 看 `minRowWidthPt` 再定版心 |
| 飞书里卡片角标（低危/中危/高危、LoRA）没出现在画板 | v2.14 起 `badge` 编译为原生 `text_shape`、`verdict`/`state` 为 `svg`；若旧产物缺，检查 `diagram.openapi.json` 的 `meta.badgeNodes` 是否 >0（老版本根本没有这个分支） |
| 想「一条横排」但用户看图说太挤 | 先看选型器的 `crowded` 与 `labelPt`：`labelPt < 8.2pt` 就是挤。RAS 8 节点在 word-a4 的一条横排只有 7.0pt、a4-25 只有 7.75pt，改用 `lanes-h`（8.75pt）或 `spine: DOWN`；别靠继续压间距硬撑 |
| 交互 HTML 打开后图区空白 | 来源 SVG 只有 `viewBox` 没有 `width/height`，内联进绝对定位容器会塌成 0 尺寸。`export-html.mjs` 已按 viewBox 注入固有宽高（`ensureSvgIntrinsicSize`），回归测试锁住 |
| `nature-single`（89mm）构建出来字只有 6pt 或超宽 | 89mm 单栏装不下 8 节点（实测排成 260pt 超 7.7pt）。窄版心只用 ≤5 节点短链，或改 `nature-136`（136mm，实测 7.5pt / Critic 96.8）/ `nature-double`（183mm） |
| Visio 导出的 `vsdx-preview.png` 糊、卡片里两行字偏挤 | `Page.Export` 默认约 96dpi（Visio 行为），要清晰的出版图请用 `figure.pdf` / `figure-300dpi.png`；`.vsdx` 定位是「原生可编辑源文件」，连线是 1D polyline 贴合几何而非 Visio 连接点 glue。v2.15.1 起卡片字号随版心自适应（`clamp(6, 10, WidthPt * 7.5 / 415)`）并收紧文本框 margin，修掉 415pt 下固定 10pt 把两行小注撑出框的旧病 |
| `--vsdx` / `--editable` 报 vsdx 失败 | 需要本机装有 Visio（COM `Visio.Application`）与 PowerShell。失败只写进 `qa-report.json.editableExports.vsdx`，不影响 pdf/pptx/openapi/drawio 等其它产物；无 Visio 的机器可只用 `--drawio --html` |