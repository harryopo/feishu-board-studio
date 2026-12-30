# Changelog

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
