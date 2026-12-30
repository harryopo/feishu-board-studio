# Changelog

## 2.2.0 (2026-12-30)

### 范式固化与完善：正式《风格范式规范》+ 焦点配额纪律 + 跨图种全覆盖

- **新增权威规范文档 `references/style-paradigms.md`**：把 6 套风格正式定义为「风格范式（Style Paradigm）」（六要素设计契约：血统与语境、语义 Token 与对比度契约、节点造型、容器徽章、连线箭头、程序强制纪律与布局偏好），含选择路由表、精确到像素/hex 的规格卡、最小可复制 IR 骨架、共享底线契约与「新增第 7 套范式」SOP。`SKILL.md` 与 `README.md` 均挂载链接。
- **范式纪律代码化（Focus Budget）**：`editorial` 范式的「全图最多 1~2 个焦橘焦点」从提示词建议升级为程序强制执行——按显式 `focus:true` 优先、`decision` 其次排序取前 2 个赋焦橘，超出焦点自动降级为中性墨卡，连入焦点外的连线也不上焦橘色。新增对应断言测试。
- **对比度门禁修正与真实缺陷修复**：
  - 修复 `verify-geometry.mjs` 的 WCAG 背景色查找（此前只搜 `<rect>` 漏了 `<polygon>` 循环帧标签块，导致白字误判 1.0:1），改为严格按 DOM 绘制顺序取文字下层面积最小的填充形状（支持 rect/polygon/circle、剔除箭头）。
  - 门禁修正后精准抓出 `blueprint` 时序循环标签「亮青 `#4CC3F0` 底配白字仅 2.02:1 对比度」的真实缺陷，已改为亮青底配深海蓝黑字 `#0B223D`（对比度 ~8.4:1）。
- **跨图种覆盖完善**：`tests/test-styles.mjs` 扩展为 **11 项验收**（5 套新风格架构/流程 + 5 套新风格时序图 + 1 个焦点配额纪律断言），全部要求四重门禁 0 error 且 **0 warning（含 WCAG 对比度 0 警告）**，实测 ALL PASS。清理 `ir.mjs` 冗余表达式。

## 2.1.0 (2026-12-30)

### 新增：5 套特色视觉风格（吸收顶级架构 skill 设计基因）+ WCAG 对比度门禁

- **风格系统架构**：新增 `scripts/lib/styles/specs.mjs` 与 `scripts/lib/styles/render-themed.mjs`；IR 顶层新增 `style` 字段（默认 `pure-arch` 纯架构风不变，完全向后兼容），只需在 IR 加 `"style"` 即可切换风格，布局与自动门禁流水线完全复用。
- **五套新风格（造型/线型/色彩角色/图标摆位各异，非单纯换色调）**：
  - `editorial`：吸收 `cathrynlavery/diagram-design` 官方 style-guide 色板与对比度契约——雾白纸 `#F5F5F5`、墨 `#2D3142`、蓝石灰连线 `#4F5D75`、焦橘强调 `#BF4520` 仅用于焦点（1-accent 原则），文字主导卡片 + 右上角单色小图标，新增 `style: "link"` 外部 HTTP 蓝线（`#2E5AA8`），默认左→右阅读方向。
  - `claude`：Anthropic 博客插图风——暖奶油底 `#F8F6F3`，4 色 pastel 语义分层（柔蓝/薄荷绿/暖米黄/雾灰），深灰描边圆角，顶部居中图标 + 居中文字竖版卡。
  - `blueprint`：工程蓝图风——深海蓝图纸底 + 青蓝细线方角卡 + 四角内侧工程括号标 + 四角图纸外框 L 角标（无 `<pattern>` 兼容画板）。
  - `sketch`：手绘铅笔草图风——借鉴 diagram-design「只抖图形不抖文字」原则，用确定性 PRNG 双道手绘抖线 polyline 替代画板禁用的 `<filter>`，卡片与菱形均为铅笔回声笔触，文字 100% 锐利。
  - `notion`：Notion 文档极简风——白底浅灰卡、虚线分组、全图单一细蓝箭头，左侧 pastel 圆角底托（squircle）+ 单色小图标。
- **门禁增强**：`verify-geometry.mjs` 新增 WCAG 对比度契约检查（吸收上游 `verify-contrast.py` 理念，检查文字与所在底色对比度 <4.2:1 报警告，徽章数字豁免）；修复 `colorIndex` 存原始层序号由各风格自行取模。
- **测试与样例**：新增 `tests/test-styles.mjs`（5 套新风格四重门禁 + 0 对比度警告验收），`evals/samples/style-*.ir.json` 5 个样例，`docs/examples/style-*.png` 5 张效果图，README 风格画廊。

## 2.0.0 (2026-12-30)

### 核心架构升级：从「模型手算 SVG 坐标」到「声明式 IR + 自动布局 + 四重硬门禁」

- **新增声明式 IR 流水线**：模型只写节点/容器/连线的结构 JSON（`references/ir-schema.md`），程序统一完成尺寸预算、图标批量解析、自动布局、正交渲染与质量认证。
- **多后端自动布局引擎（`scripts/layout-diagram.mjs`）**：
  - **TALA 网格锁定后端（`tala-grid`）**：分层架构按容器顺序严格竖向排层、同层节点水平一字排开（用 Barycenter 重心排序减少交叉），坐标作为 `top/left` 锁定交给 TALA 做专业正交避障走线。分层架构首选。
  - **自由 TALA 后端（`tala`）**：支持 hub-spoke、微服务依赖等自由拓扑；自动为 `decision` 节点生成 `shape: diamond`；自动 ASCII 全限定名映射避免 D2 容器作用域生成幽灵节点；使用 `execFileSync` 分离 stderr 防止污染 JSON 输出。
  - **ELK 多策略寻优后端（`elk`）**：内置 `elkjs`，零外部二进制；自动在 7 组 `nodePlacement` / `cycleBreaking` / 间距参数组合中按几何代价函数（重叠、穿节点、交叉、折点、标签压卡）择优。
  - **时序图确定性布局器**：生命线自动按最大标签宽度等距拉开；消息顺序即时间轴；自消息自动折角；激活条区间自动合并；循环帧自动包络并保证标签块与消息、loop 外消息间距。
- **纯架构风渲染器（`scripts/render-ir.mjs`）**：程序化生成符合画板与 `validate-diagram.mjs` 规则的 SVG（polygon 方向自适应箭头、左色条、数字徽章、分区淡彩、图标 100% 内嵌）。色板支持 `tech-blue` / `warm-amber` / `graphite`。容器标签被连线穿过时自动换位。
- **批量图标解析器（`scripts/lib/icons.mjs`）**：内置同义词纠偏表（修复 `database` 误中电池/告警、`question` 误中文件、`lock` 误中闹钟等坑）、同进程缓存复用、清洗 `clip-path`/`filter`/`mask`、35 手绘库自动兜底。

### 硬质量门禁与测试

- **新增 `scripts/verify-geometry.mjs`**：静态几何层 + Chromium 实测层（`getBBox()` 精确测字宽、`elementsFromPoint` 栈顶遮挡检测 + 精确相交子段中点遮挡核验）。检查项覆盖图标 100% 覆盖、穿线、穿自身节点身体、正交性、箭头完整性、容器边线骑跨、孤儿标签/贴框标签等。
- **新增 `scripts/build-diagram.mjs`**：一键构建流水线，四重门禁不过自动切换引擎与间距重试（最多 4 轮），只有全部硬门禁通过才标记 `ok: true` 并导出 PNG。
- **新增 `tests/test-quality-gates.mjs`**：4 类真实场景端到端四重门禁测试 + 7 个定向破坏（mutation）红测试，断言门禁必须命中指定检查项，证明门禁本身有效。
- **新增文档**：`references/ir-schema.md`、`references/quality-gates.md`、`evals/samples/*.ir.json`、`docs/examples/*.png`（实测效果图）。
- 安装依赖：`npm install` 安装 `elkjs`（`package-lock.json` 锁定版本）。保留 v1 手写模板与脚本向后兼容。
