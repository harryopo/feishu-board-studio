# 质量门禁体系（Quality Gates）与红绿测试

## 布局方法论与工程契约来源（吸收行业最佳 Skill 调研）

本流水线吸收了多个具备真实几何门禁项目的布局方法（规则均来自其公开 SKILL.md / 规范文档 / 官方参考）：

- **Archify**（typed JSON IR + `finalize` 四级门禁）：
  - 检查族借鉴：`container_border_runs`（对应本 skill `container-border-run`：连线不得贴非端点节点边框平行滑动，净距 `<8px` 且平行长 `>30px` 报错）、`route_rhythm`（折线节奏，对应 `short-terminal-segment`）、端点净空与走廊概念。
  - **原子交付（deliver）**：先在临时目录渲染与校验，全部通过才写入目标正式产物；失败时旧的合格 HTML/SVG 保持不变。本 skill 实现为 `.staging/` 构建 + `atomicWrite`（rename 覆盖）替换 `diagram.svg`/`diagram.png`/`layout.json`/`qa-report.json`，失败只写 `qa-failure.json`。
  - **证据化修复单（`diagnostics.mjs` 理念）**：失败不抛裸堆栈，报告附带 `{ evidence: { actual, required, relation }, supportedFixes: [{ action, irHint }] }`，Agent 按单修改 IR 收敛。
- **diagram-design**（6 条不可协商连线规则 + 复杂度预算）：
  - 禁角点连接（对应 `corner-port`：起终点距节点角点 `<12px` 报错）；平行同向线间距约束（对应 `parallel-lines-too-close` warning，默认阈值 10px 对齐 ELK）；复杂度超预算建议拆「总览 + 细部」；精简/合并元素须交「保真清单」（本 skill 用 `fidelityLedger.removedTransitiveEdges` 记录精简边）。
- **drawio-skill**：
  - 「目标前最后一段直段必须 ≥20px，否则箭头与弯折重叠断裂」（对应 `short-terminal-segment`：折线末段至箭头尖端距离 `<20px` 报错）。
  - 传递约简（transitive reduction）降交叉 + 自动修复循环上限（本 skill 在 `auto` 重试计划第 3/4 轮启用传递约简候选，并设 `--max-attempts` 上限）。
- **ELK 官方参考与 next-ai-draw-io**：
  - ELK 默认 `edgeEdge`/`edgeNode` 净距均为 `10px`（作为平行线净距阈值参考）；next-ai-draw-io Rule 7「NEVER use corner connections」与绕行障碍物留余量规则（支撑角点禁令与边框净距检查）。

对标行业最佳开源图表 skill（`diagram-design`）的 CI 硬门禁理念，并结合飞书画板专有校验链实现：**门禁必须可执行、失败即非零退出、门禁本身有红测试证明能抓坏图**。

## 四重门禁链（`build-diagram.mjs` 自动串跑）

| 关卡 | 脚本 / 工具 | 检查内容 | 通过标准 |
|---|---|---|---|
| 1. 几何与像素遮挡门禁 | `scripts/verify-geometry.mjs` | 见下方明细 | 0 error（`--strict` 时 warning 也失败） |
| 2. 静态语义校验 | `scripts/validate-diagram.mjs` | 画板 SVG 语义标记、基础 text-overflow 公式、正交性、节点重叠、语义色数 | 0 error 0 warning |
| 3. 官方画板兼容检查 | `@larksuite/whiteboard-cli` `--check` | `textOverflow` / `nodeOverlap` / `textOcclusion`（画板官方引擎判定） | 0 error 0 warning |
| 4. 渲染与模型目检 | `whiteboard-cli` 导出 `diagram.png` + 模型看图 | 结构美感、阅读顺序、标签归属、焦点突出（机器测不出的审美维度） | 模型目检认可 |

## 关卡 1 明细（`verify-geometry.mjs`）

### 静态几何层（无需浏览器，CI 可跑）
- **禁项**：`<filter>`（含 feDropShadow）、`<pattern>`、`<clipPath>`、`<mask>`、渐变、`foreignObject`、外链 `<image>`、`font-family`。
- **铁律**：文字 ≥14px（<12px 直接 error）；标题/副标题/正文含「金句/适用场景/优势vs局限/核心启示/示例演示」等纯架构风禁词即报错。
- **图标覆盖**：每个非豁免 `data-box` 节点必须恰好有对应的 `data-icon-for` 内嵌图标（`data-kind="op"` 圆算子与 `data-no-icon="1"` 的学术纯排版块显式豁免——顶会 `model-anatomy` 66% 无图标；配图标节点则必须 100% 覆盖，禁 `[Icon]` 占位）。
- **豆腐字形硬门禁（`unsupported-glyph`，v2.6 实测飞书字库白名单沉淀）**：`<text>` 中含飞书实测无字形会渲染成 `□` 的字符（Unicode 下标 `₀-₉`/`ₙ`/`ₜ`/`ᵢ`、上标 `⁰`/`ᵀ`、`⊗`、`∇`、`∉`/`⊂`/`⊆`/`∅` 等）或会渲染成突兀彩色 emoji 的 `↔`，直接报错并建议改用 `paper` 的 `"$x_1$"` / `math` / `symbol` 矢量公式写法。公式一律走 MathJax 矢量 `<path>` 组（`data-math`），且渲染前强制 `stroke="none"`（防飞书忽略 `stroke-width="0"` 把 `θ` 内孔描边填死）、把分数线 `<rect>` 转成 `<polygon>`（防被当成重叠节点）。
- **重叠与走线**：节点 bbox 互叠（含菱形 polygon）；非正交斜段；`data-connector` 连线缺少对应 `polygon` 箭头（断头线）；连线穿过非端点节点；连线深入源/目标节点身体（`edge-pierces-own-node`，防回环斜切穿菱形内部）。
- **边距与容器**：节点与连线距画布四边 ≥40px；分区容器（`data-zone`）内节点左右下净距 ≥30px、顶部 ≥46px；连线端点不悬空脱钩（`endpoint-detached`，时序图生命线语义豁免；母线分配支线豁免，改查精确接母线）。
- **线条秩序三项硬门禁（Spine-Bus 沉淀）**：
  - `overlapping-segments`：任意两条流向线/汇流支线之间共线重叠 >4px 即报错（拦截画板里的叠压线）；
  - `bus-branch-off-bus`：分配支线（`data-from-bus`）起点、汇流支线（`data-bus-branch`）终点必须精确落在公共母线段上（≤2px），母线支线本身也须正交不穿节点；
  - `dom-arrow-occluded`（DOM 层）：Chromium `elementsFromPoint` 检查每个箭头多边形中心像素是否被后绘制的不透明块/文字遮挡，箭头不可见直接报错。标题胶囊选择位置时会自动避开连线与箭头扫描。
- **文字与标签**：文字不得骑跨分区容器边线（`text-crosses-zone-border`）；边标签与节点外框净距 ≥4px（不贴框）；边标签距所属连线 ≤52px（`orphan-edge-label`，防孤儿标签）。

### 浏览器实测层（有 Chromium 时自动开启，报告 `domMode: "chromium-getBBox"`）
- 用 `getBBox()` 获取每个 `<text>` 的**真实渲染框**（不用估算字宽），检查卡内文字不溢出 rect（`dom-text-overflow`）、梯形内文字四角都在多边形内（`dom-trapezoid-overflow`，用 `data-pts` 精确顶点做点包含测试）、菱形内文字不超出斜边安全区。
- **LaTeX 公式组实测（`data-math`）**：带 `transform` 的 `<g>` 用 `root.getScreenCTM().inverse().multiply(el.getScreenCTM())` 把局部 `getBBox()` 四角精确变换回根 SVG 用户坐标，检查公式不超出所属 `data-math-for` 节点框（`dom-math-overflow`）、公式边标签不贴节点框且距所属折线 ≤52px、公式不与任何 `<text>` 碰撞（`dom-math-overlap`）。
- 文字框两两不重叠。
- **线穿文字双保险**：① 像素级 `document.elementsFromPoint()` 栈顶采样（栈顶是线笔画或后绘制的不透明块才算真实遮挡，下层生命线被 loop 蓝块盖住不误报）；② 精确 Liang-Barsky 求线段与文字框的相交区间中点，再对该交点做浏览器命中遮挡核验（既不漏 2.5px 细线穿过笔画间隙，也不误报被遮挡的底层线）。
- 边标签实测框不贴节点外框、不骑跨/紧贴容器四边（净距 ≥7.5px，与 whiteboard-cli 的 text-overflow 判定完全对齐）。

> **无 Chromium 环境**：自动降级为仅静态层，`domMode` 如实写 `"skipped"` 并给原因；绝不伪造浏览器检测通过。

## 自动重试策略（`build-diagram.mjs`）

- 通用路径（非 `paper`）：每轮执行「布局（自动引擎择优）→ 渲染 → 门禁 1/2/3」；任一不过自动换引擎或放大 `gapLayer`（×1.15/×1.25/×1.35）或翻转方向（默认最多 4 轮，可传递约简并记台账）。
- **`paper` 范式专属 Paper Critic 多候选闭环（`lib/paper-builder.mjs`）**：
  1. 在同骨架内生成间距候选（不擅自翻转方向、不传递约简删边、不自动补未声明边）；
  2. 阶段一快筛（`legacy` + `whiteboard-cli` + 无未放置标签 + Critic Tier 1 通过）淘汰差候选；
  3. 按 Paper Critic（PaperBanana 两级框架：Conciseness 35 + Aesthetics 65）分数排序取前 3 名跑完整四重门禁（`verifySvg` 强制 `strict: true`，0 error 0 warning）与 PNG 渲染，选全过最高分者（≥88 分早停）原子发布；同时产出 `paper-critique.json` 供 Agent 按 `suggestions` 与 `visualReviewChecklist` 做下一轮 Refiner 改图。
- **出版级导出与 TeX 自身字体度量门禁（`export-tikz.mjs` + `publication.mjs`）**：
  - 通过四重门禁的 `paper` 图自动生成 `figure.tex`（分段单调坐标重映射：按会场 pt 版心伸缩走廊留白而绝不低于节点文字所需宽度，数学上严格单调双射保持正交/容器包含/零交叉拓扑；字号硬下限 6pt；图例独立 pt 条带自动换行）。
  - 本机有 `pdflatex`/`xelatex` 时真实编译 `figure.pdf`（中文自动 `xelatex` + `xeCJK`），并在编译时用 **TeX 原生 `\setbox0=\hbox{...}\typeout{\the\wd0}` 实测每个标签行的精确 pt 宽度**（LaTeX 自己的字体度量，零估算误差）与映射后框净宽比对；若有超框（`fitViolations`），用单调递增下界的牛顿步反馈重导出（≤3 轮收敛）直至 **0 超框、0 Overfull** 才发布 PDF。出版导出失败不会拖累已合格主图发布（如实写入报告）。
- **证据溯源与多轮改图回归门禁（v2.7）**：
  - `evidencePolicy:"strict"` 下 `paper-critic.mjs` 的 `evidenceAudit` 只认当前 IR 声明的 `evidence`/`source`（不回退读 layout 残留元数据），任何 `missing`/未标注节点或边触发 Tier 1 `evidence-missing` 否决；`report` 模式输出覆盖率与来源清单。
  - `revision-ledger.mjs` 在发布前对基线 `layout.json` + `paper-critique.json` 做回归检查：`must-keep`/`must-remove`/`constraint` 断言、自动遗忘检测（`preserveBaseline`）、质量漂移检测（`driftThreshold`，默认 3 分）。回归失败即不采纳候选，保留历史最优并写 `revision-regression.json`；成功则追加 `edit_log.json` 类型化编辑记录。
  - `perceptualAudit` 提供 SciFig-Eval 确定性启发式客观诊断（画布利用率、留白均衡、数据墨水比、对齐一致性、无重叠、色相克制、可选实测字号一致性；WCAG 对比度由几何门禁负责、不伪造测量值），不参与 100 分排名。
- 原子发布契约不变：只有全部硬门禁同时通过才替换正式 `diagram.svg/.png/layout.json/qa-report.json`；失败保留旧好图并把详情写 `qa-failure.json`。`diagram.pptx` 已存在时默认不覆盖（另存 `diagram.generated.pptx` 保护手改）。

## 红绿测试（验证门禁本身）

```bash
npm test                  # 质量门禁红绿测试（4 绿 + 7 破坏红测）
npm run test:styles       # 7 范式跨图种与 paper 回归 + 焦点配额（13 项）
npm run test:spine        # 主干总线主轴对齐与线条秩序红测
npm run test:methodology  # 原子哈希保护、传递约简与布局方法论红测
npm run test:paper        # 论文范式专项（6 骨架、LaTeX 真编译 0 超框、Critic 单调、PPTX 保护、跨会场重导出）
npm run test:v27          # 证据溯源、多轮改图防漂移/防遗忘、SciFig-Eval 感知审计专项
npm run test:feishu-native # 飞书原生可编辑节点（端点绑定/三角箭头/captions/排版预设/CLI 闭环）专项
npm run test:fast         # 跳过 whiteboard-cli（快，适合离线迭代）
```

`tests/test-quality-gates.mjs` 包含：
- **绿测试**：4 个真实场景（分层架构、带回环流程图、含 loop 时序图、12 节点微服务拓扑）端到端四重门禁全过。
- **红测试（7 个定向破坏 mutation）**：对真实合格 SVG 分别破坏（线穿字、斜切穿节点身体、孤儿标签、删箭头、删图标、文字超长溢出、加 filter 与金句），断言门禁**必须报错且命中指定的检查项名称**——防止「因为其它无关错误碰巧失败」的假阳性。

## v2.8 原生可编辑性契约（除四重门禁外的写入侧校验）

`compileFeishuNative` 从 `layout.json` 直接编译 `diagram.openapi.json`，测试 `tests/test-feishu-native.mjs` 校验：
- 原生节点 id 唯一、几何字段合法、`locked: false`；类型限于 `composite_shape` / `text_shape` / `connector` / `svg`。
- `connector` 数量 = IR 边数；`end.arrow_style === "triangle_arrow"`；`start/end` 的 `position` 与 `attached_object` **二选一**；`attached_object.id` 必须指向存在的卡片；带标签连线生成原生 `captions.data`。
- 排版预设只输出飞书原生 Text 字段（无 `font_family`），字号 ≥14px；数学转安全纯文本无豆腐字形；图标 `<g data-icon-for>` 用平衡 `<g>` 提取为独立 `svg` 节点。
- CLI 安全契约：未确认 `--overwrite` 一律拒绝；token 遮蔽；`user` 身份状态如实返回。

## 工程教训（写门禁必须遵守的原则）

1. **退化线段宽度为 0**：判断水平/垂直线与矩形相交不能用「区间长度差 >0」——线段宽度为 0 时交集宽度恒为 0，导致检查永远静默通过！必须用坐标包含判断或 Liang-Barsky 参数区间。
2. **碰撞检测用包络，渲染必须与包络对齐**：标签碰撞框的大小/文字基线位置必须和实际渲染出的文字位置一致，否则差 2px 就会漏判骑跨。用真实 `getBBox()` 是最终裁决。
3. **硬约束先筛、软偏好再排（Hard-Filter, Then Rank）**：用「加权扣分取最小」选位置，权重一旦漏项就会选出违规点。必须先过滤掉违反任何一条硬约束的候选，再按美观距离排序。
4. **好路径不二次扭曲**：布局引擎给出的干净正交折线原样保留，只在检测到穿身等异常时做局部修复。
5. **门禁全绿 ≠ 视觉好看**：必须保留「模型 Read PNG 目检」环节，并把目检发现的新缺陷沉淀为新的自动化门禁或红测试样本（本次所有门禁均源于真实踩坑闭环）。
