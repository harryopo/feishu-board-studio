---
name: feishu-board-studio
description: >
  飞书画板与架构图终极工坊。触发词：画架构图、画流程图、画时序图、架构图、流程图、时序图、纯架构图、
  画板、飞书画板、飞书架构图、信息图、海报图、知识卡片图、把架构画到飞书、画到飞书、白板图、微服务拓扑图。
  IR 声明式输入 + 自动布局（TALA 网格锁定/自由 TALA/ELK 多策略寻优/时序确定性布局），模型不再手算坐标；
  四重硬门禁（几何与像素级遮挡门禁、静态语义校验、官方 whiteboard-cli 兼容检查、渲染 PNG）+ 自动换引擎重试；
  纯架构图风默认（淡彩分区+数字徽章+IconPark 图标 100% 覆盖，零解释文字），另含海报风/商务风/科研论文风。
  覆盖 lark-cli 认证、写入飞书画板原生节点、导出复核。独立自包含。
agent_created: true
version: 2.0.0
metadata:
  requires:
    bins: ["node"]
---

# 飞书画板工坊 feishu-board-studio

把一段逻辑/一个架构变成一张「先讲清楚、再好看」的架构图、流程图、时序图，并可直接写入飞书画板成为原生可编辑节点。

**核心原则：模型只写结构 IR（节点、容器、连线），绝不手算 SVG 坐标。** 坐标、正交走线、图标嵌入、几何避障与质量门禁全部由程序保证。

## 画图技能族分工（与全局其它画图 skill 的边界）

本 skill 是**画进飞书画板 / 纯架构风架构、流程、时序图**的首选入口。外部路由约定保持一致：要"美"（编辑级品牌海报 HTML）走 `diagram-design`，要"改"（可拖拽 `.drawio` 源文件）走 `diagram-skill`，LaTeX 走 `harryopo-office` TikZ；用户要画进飞书画板或要纯架构风三图，用本 skill。

## 总流程（七步，按序执行）

### Phase 0 · 环境自检（只查真正需要的）

1. **本地出图（默认）**：
   ```bash
   node -v                       # 建议 ≥20
   # 首次使用在本 skill 目录安装布局依赖（elkjs）：
   cd <本skill目录> && npm install --no-audit --no-fund
   ```
   - 本机若装有 D2（环境变量 `D2_BIN` 或 PATH 中的 `d2`）自动启用 **TALA 引擎**（分层网格锁定 + 自由布局）；未装 D2 时自动回退 **ELK（elkjs）** 后端，无需任何额外二进制。
   - 门禁中的「像素级文字遮挡检查」在本机有 Chromium / Playwright 时自动启用；无浏览器环境自动降级为纯几何静态检查，并在报告 `domMode` 中如实标注（不谎报）。
2. **需要写入飞书才检查 lark-cli**（只在本地预览/画图给 PNG 时**不需要 lark-cli**）：
   ```bash
   lark-cli --version            # ≥1.0.90
   lark-cli auth status          # user 状态 ready 或 needs_refresh
   ```
   未认证 → 按 [`references/env-and-auth.md`](references/env-and-auth.md) 安装与两步设备流认证（链接+二维码一起给用户）。画板读写必须 `--as user`。Windows 坑：参数含 `&` 时用 node 直跑入口，不走 cmd。

### Phase 1 · 内容提炼与撰写 IR

先内部提炼（不问用户）：一句话主题 → 层带/参与者 → 节点（名称 + 可选一行小注 ≤14 字）→ 主链路与回流/分支。删掉不改变读者判断的细节；节点超过 14 个时优先合并同义节点，不堆注脚墙。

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

### Phase 2 · 风格与色板

**画架构图 / 流程图 / 时序图一律默认纯架构图风（IR 流水线）**：

- 色板 `palette`：`tech-blue`（科技蓝，默认）、`warm-amber`（暖纸琥珀）、`graphite`（石墨灰蓝）。
- 卡片结构：IconPark 真图标（**100% 覆盖，程序内嵌，禁 `[Icon]` 占位**）+ 名称 + 可选一行小注（≤14 字）；分区容器带圆形数字徽章与左色条。
- **纯架构风铁律（门禁强制拦截）**：禁金句收尾、示例演示区、适用场景卡、优势 vs 局限、关系总结文字块；禁 `<filter>`（含 `feDropShadow`）/`pattern`/`clipPath`/`mask`/`radialGradient`/`font-family`；文字 ≥14px；只允许实线主流程 + 虚线辅助回流两种线义。规范细节 → [`references/style-architecture.md`](references/style-architecture.md)。
- **海报风 / 商务风 / 科研论文风**（非纯架构风需求才走）：沿用 `assets/templates/` 中的 `poster.svg` 等模板与 [`references/style-poster.md`](references/style-poster.md) / [`references/style-business.md`](references/style-business.md) / [`references/style-paper.md`](references/style-paper.md)，仍须过 Phase 4 门禁。其中 `templates/flowchart.svg`、`sequence.svg` 是已验收的效果参考样张，纯架构三图请优先走 IR 流水线。

### Phase 3 · 一键构建与自动门禁修复

产物目录规范：`./diagrams/YYYY-MM-DDTHHMMSS/`。

```bash
node <本skill目录>/scripts/build-diagram.mjs ./ir.json \
  --out-dir ./diagrams/$(date +%Y-%m-%dT%H%M%S)
```

一条命令自动完成：**图标批量解析与清洗 → 自动布局与多策略择优 → 纯架构风 SVG 渲染 → 四重硬门禁校验 → 不过自动换引擎/加间距重试（默认最多 4 轮）→ 渲染 `diagram.png`**。

产物：`diagram.svg`（画板兼容 SVG 源）、`diagram.png`（预览图）、`layout.json`（布局坐标）、`qa-report.json`（各门禁结果与重试轨迹）、`validation.json`（legacy 校验详情）。

- 退出码 `0` 且 `qa-report.json` 的 `ok === true` 才算构建合格；若 4 轮自动尝试仍 `ok: false` → 看 `qa-report.json` 里的 `geometryIssues` / `whiteboardIssues`，回到 Phase 1 **改 IR**（减少交叉回流、合并节点、缩短小注、调 `containers` 分层或 `gapLayer`）后重新运行，不手改 SVG 坐标硬凑。

### Phase 4 · 门禁清单与强制视觉目检

门禁完整规则 → [`references/quality-gates.md`](references/quality-gates.md)。`build-diagram.mjs` 已自动串跑以下四关（手动单独验图可用 `node scripts/verify-geometry.mjs diagram.svg --layout layout.json`）：

1. **几何与像素遮挡门禁 `verify-geometry.mjs`**：节点重叠（含菱形）、连线穿非端点节点、穿源/目标身体、非正交斜段、缺 polygon 箭头、图标 100% 覆盖、画布 40px 边距、容器内边距、文字骑跨分区容器边线、边标签贴框或孤儿化（离所属线 >52px）、禁项元素/禁词；有 Chromium 时追加 `getBBox()` 实测溢出 + `elementsFromPoint` 像素遮挡检测。
2. **静态语义校验 `validate-diagram.mjs`**（0 error 0 warning）。
3. **画板官方兼容检查 `whiteboard-cli --check`**（`textOverflow` / `nodeOverlap` / `textOcclusion` 三项全 0，0 error 0 warning；脚本内部直接调 node 入口规避 Windows 含空格路径拆词）。
4. **渲染出 `diagram.png` 并模型亲自目检（不可省！）**：机器全绿不等于好看。必须打开 `diagram.png` 目检：主链路是否一眼读通？有没有箭头方向别扭、标签归属含混、焦点被抢？目检不满意 → **改 IR 重跑 Phase 3**（只调 IR 结构/文案/容器归属/焦点标记，不改坐标）。

单跑回归测试（验证门禁本身有效）：`cd <本skill目录> && npm test`（含 4 类图端到端四重门禁 + 7 个破坏样本拦截红测试）。

### Phase 5 · 第一阶段交付（预览确认）

向用户展示：`diagram.png`（本地预览）+ 一句话「选了什么构图与布局后端 + 为什么」+ 最多 3 项「待确认」。**此时停止，不写飞书。** 用户改 → 改 IR 局部重跑预览；用户确认 → Phase 6。（用户明确说「直接写入 / 不用确认」可跳过。）

### Phase 6 · 写入飞书

细节与坑 → [`references/write-and-verify.md`](references/write-and-verify.md)。推荐路径（SVG 纯架构风转成飞书原生可编辑节点）：

```bash
# A. 新建文档承载（多图/首次交付推荐）
lark-cli docs +create --as user --doc-format xml --content @./doc.xml
#   doc.xml 里放 <whiteboard type="svg"></whiteboard> 结构或先建 blank 画板再写入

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

- 幂等 token：同一次逻辑更新复用同一个，重试不换新。
- 原生文本图备选通道（用户点名要 mermaid / plantuml 时）：`--input_format mermaid` 或 `--input_format plantuml`（画板原生支持，但样式是画板默认风格，不走纯架构风）。

### Phase 7 · 导出复核

```bash
lark-cli whiteboard +export --as user --whiteboard-token <token> \
  --output-type preview --output ./board-final.jpg   # 必须 .jpg + 相对路径
```

核对飞书重排后的文字/连线/边界（注意 preview 缓存：覆盖更新后换文件名重新导出）。最终回复：飞书链接 + 本地预览 + 「仍可调整结构/文案/配色」。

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
