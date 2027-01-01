# 写入飞书与导出复核（v2.9 原生可编辑 + lark-cli 闭环）

## 核心原则：保住飞书画板的「可编辑」

飞书画板的价值在于节点可改、连线可拖。把 SVG 作为视觉快照导入虽然能还原像素外观，但会丢掉语义：实测 `whiteboard-cli -f svg -t openapi -F data` 解析一张 6 节点论文图会得到近百个扁平节点，大量文字变成静态 `svg` 块、连线箭头变成 `none`，连线与卡片之间没有绑定关系。

主路径改为**从 `layout.json` 编译飞书 OpenAPI 原生节点**（`diagram.openapi.json`，`--input_format raw`），并通过官方 `lark-cli`（`--as user`）写入。

### v2.9 原生节点结构与本地预览的对应关系

| 视觉元素 | 飞书原生节点 | 可编辑性与位置规则 |
|---|---|---|
| 卡片 / 起止药丸 / 圆算子 / 判断菱形 / 学术图元 | `composite_shape`（`round_rect` / `round_rect2` / `ellipse` / `diamond` / `trapezoid` / `cube` 等），内嵌原生 `text` 主标题或符号 | **主标题内嵌在形状内**，拖动卡片时主标题自动跟随；填充色/描边色/虚线线型与所选风格色板一致 |
| 节点小注 `note`、容器标题、主副标题、图例文字、时序 loop 标签、自由文本 | 独立 `text_shape` | 放在与本地 SVG 对应的空白区（如无公式卡片下半部作小注、卡片上方作容器标题），不与主标题重叠；可单独选中改字 |
| 业务连线 | `connector`：`shape: "polyline" \| "right_angled_polyline" \| "straight"`、`turning_points`（复数，坐标**相对该 connector 包围盒左上角 `(x, y)`**，不是相对起点）、`end.arrow_style: "triangle_arrow"`（母线支线 `isBranch` 无箭头） | 折线几何按布局原始折点精确还原；标签走原生 `connector.captions.data` |
| 端点绑定 | 仅当折线端点落在目标 `composite_shape` 卡片边框容差内时输出 `attached_object: {id, snap_to, position}`（同级不写 `position`），并同步官方兼容字段 `start_object` / `end_object` | **拖动卡片时主流程连线自动跟随**；母线分配/汇流支线、时序消息（起点在生命线而非头卡）、生命线等使用精确绝对坐标，避免被强行吸附到源卡造成几何变形 |
| 母线、时序生命线 | 底层 `connector`（`border_style: "dash"` 或实线，`arrow_style: "none"`） | 保留主干总线拓扑与生命线竖直基准 |
| 图标 | 独立 `svg` 节点（`svg.svg_code` 含 `viewBox` 和 `xmlns`，保留原 `<g>` 的 `fill`/`stroke` 属性，按图标坐标系 48 或 28 精确计算宽高） | 可选中/移动/删除，线性图标不会变黑块 |
| 独立公式 `math` 与非安全算子（如 `\otimes`） | 独立矢量 `svg` 节点（由 `lib/svg-flatten.mjs` 对 MathJax `<g>` 的全部嵌套 `transform` 做矩阵烘焙，输出 `viewBox="0 0 w h"` 的扁平像素坐标 `<path>`，无嵌套 `<g>`、无 `scale(1,-1)`） | 保持 LaTeX 精确矢量外观（`⊗`、`\hat{H}`、`\frac` 分式等），规避画板 SVG 解析器对嵌套 `<g transform>` 渲染成分式黑块的问题；卡片主文字留空不重复 |
| 行内 `$...$` 公式混排（label / note / 边 caption） | 所在原生 `text` / `text_shape` / `captions` 内的纯文本 | 转可读安全字符（`$x_1$` → `x_1`，`\hat{H}` → `H`），不残留反斜杠 LaTeX 宏、不出现缺字豆腐字符 |
| `tokens` 格条 | 外层 `composite_shape` 容器锚点（承接连线绑定）+ `N-1` 条分隔竖线 `connector` + N 个居中格内 `text_shape` | 视觉还原格条分格结构，每个格内文字单独可编辑，连线依然绑定外框 |

> 说明：原生路径的所有节点 `locked: false`，采用 4 层组装顺序：底层容器/母线（`layerBase`）→ 卡片 `composite_shape`（`layerCards`）→ 业务连线 `connector`（`layerEdges`）→ 覆盖层文字与矢量图标公式（`layerTop`）。卡片排在连线之前、连线与卡片在同一次批量请求内提交，是飞书后端将连线 `attached_object` 正确绑定到同批新建卡片的关键前提。

## 排版预设（飞书不支持 font-family）

飞书画板不支持 `font_family`，也不支持文本混排。4 套原生排版预设控制三项样式：`font_weight`、`font_size`、`italic`（此外节点 `text` 附带飞书原生对齐 `horizontal_align`/`vertical_align` 与颜色 `text_color` 等合法原生字段，绝不包含 `font_family`）。通过 `--typography-preset` 或 IR 顶层 `"typographyPreset"` 指定：

| 预设 | 卡片标题 `title` | 小注 `note` | 边标签 `edge` | 容器标题 `container` |
|---|---|---|---|---|
| `classic`（默认） | bold 17 | regular 14 | regular 14 | bold 16 |
| `academic` | bold 16 | regular 14 | italic 14（边标签斜体） | bold 15 |
| `compact` | bold 14 | regular 14 | regular 14 | bold 14 |
| `presentation` | bold 20 | regular 16 | bold 16 | bold 18 |

字号硬下限 14px（如 `note` 基准字号不足 14 时提升到 ≥14），严格只输出飞书原生 Text 字段。

## 前置：连接 `lark-cli`

首次使用或 `lark-cli` 未登录 `user` 时，按 [`env-and-auth.md`](./env-and-auth.md) 执行：

```bash
node scripts/feishu-setup.mjs --doctor            # 检查环境；缺 lark-cli 用 --install-lark-cli 安装
# userReady=false 时：
node scripts/feishu-setup.mjs --login             # 把 URL + 二维码给用户后结束本轮，等用户确认
node scripts/feishu-setup.mjs --complete-login    # 用户确认后下一轮执行收口
```

## 完整发布闭环（`scripts/feishu-publish.mjs`）

```bash
# 1. 检查认证与画板工具（只读，不在 cwd 创建多余目录）
node scripts/feishu-publish.mjs --check

# 2. 编译原生节点 + dry-run 探测（不写入云端，不加 --yes）
# 若传 --whiteboard-token 为目标画板且不加 --yes，返回 ok:true, written:false, awaitingConfirmation:true（并做 --dry-run 探测）。
node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out \
  --svg ./out/diagram.svg --whiteboard-token wbcnXXX --typography-preset academic

# 3. 用户确认后正式写入（--overwrite 清空重建必须 --yes，且已完成影响说明）
node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out \
  --svg ./out/diagram.svg --whiteboard-token wbcnXXX --overwrite --yes --preview
```

- **`--publish` 流程**：`user` 身份检查（未就绪返回 `ok:false` 并附登录指引，绝不退到 bot）→ 解析画板 token → 编译原生节点（写 `diagram.openapi.json`）→ `--dry-run` 探测 → 幂等写入（`--idempotent-token` ≥10 字符，同次逻辑更新复用）→ `readbackVerify` 读回复核（写 `feishu-readback.json`）→ `--preview` 时导出预览图 `feishu-board-final.jpg`（不指定 `--preview` 时不强制导出图片，`ok` 绑定已请求的检查项）。
- **`ok` 与 `written` 语义**：
  - dry-run 阶段：`ok: true, written: false, awaitingConfirmation: true`（如果目标画板已存在还包含 `probe` 结果；若是 `--create-doc-title` 但还没 `--yes`，返回 `ok:true, pendingCreate, awaitingConfirmation:true`，**不会在云端偷建空文档**）。
  - 正式写入（`--yes`）：只有「写入成功」且「读回核对通过（若 `--no-readback` 未关）」且「预览导出成功（若 `--preview` 开启）」时顶层 `ok` 才为 `true`。若画板已写入但读回不一致，返回 `ok:false, written:true` 并附 `readback` 详情（方便判断是「没写进去」还是「写进去了但样式被重排」）。
- **目标画板解析优先级**：`--whiteboard-token` > `--doc-url` / `--doc-id`（文档里已有画板则直接用；无画板且指定 `--create-doc-title` 且 `--yes` 时自动追加空白画板）> `--create-doc-title`（`--yes` 时用 `<title>...</title><whiteboard type="blank"></whiteboard>` 一步创建新飞书文档及空白画板，自动提取 `block_token`，兜底 `+fetch` 或再 `append` 读 `data.new_blocks[].block_token`）。
- 单独子能力：`--openapi`、`--from-svg-openapi`（调 `whiteboard-cli -f svg -t openapi -F data` 转换 SVG 对照产物，仅作兜底）、`--probe`、`--write`、`--export raw|svg|source|preview`、`--query raw|svg|code|image`、`--readback`、`--login`、`--complete-login`。

## 读回复核口径（`readbackVerify`）

写入后调用 `lark-cli whiteboard +export --output-type raw --output <outDir>/feishu-readback.raw.json --overwrite --as user`，从落盘文件读回（落盘文件是纯 `{nodes:[...]}`，避免终端 stdout 多一层 `{ok, identity, data}` 包装）。

报告字段区分清楚：
- `nodeCount`：画板总节点数。
- `connectorCount`：`type === "connector"` 的原生连线总数（含母线/生命线/图例线）。
- `boundEndpointCount`：**绑定端点计数**（所有连线 `start`/`end` 上带 `attached_object` 的个数）。
- `attachedConnectorCount`：**两端都绑定到卡片**的连线数（注意：旧版曾把端点数与连线数混比导致误报失败，v2.9 已分离）。
- `arrowConnectorCount`：`end.arrow_style === "triangle_arrow"` 的连线数。

传入 `expected.minBoundEndpoints` 等阈值时，任一不满足即 `readbackVerify.ok = false`，并落盘 `feishu-readback.json`。

## 安全与合规契约

- **认证**：`user` 未就绪时返回明确的两步设备流指引，不静默降级到 bot。
- **覆盖确认**：`--overwrite` 必须同时传 `--yes`；`writeWhiteboard({overwrite:true, yes:false})` 直接拒绝执行（`refused: true`）。
- **云端创建确认**：新建文档或往已有文档追加画板只在 `allowWrite === true`（即传了 `--yes`）时执行。
- **幂等**：同一次逻辑更新复用同一个 `--idempotent-token`（≥10 字符），重试不换新；未显式传时由目标与节点内容生成稳定 token。
- **敏感信息**：报告与日志里 token 一律用 `maskToken` 遮蔽为 `wbcnTE****7890` 形式。
- **Windows 调用**：直接以 `process.execPath` 执行 `lark-cli` 的 `run.js` 入口（自动展开 `.cmd` 里的 `%dp0%`），规避 `EINVAL` 与含空格/`&` 参数拆词。

## 飞书后端实测契约（v2.9 经真实云端写入与读回验证）

1. **画板 token 格式与新建块路径**：
   - 独立画板 token 通常以 `wbcn` 开头；**文档内嵌画板的 `--whiteboard-token` 就是该 `whiteboard` 块的 `block_token`**（如 `DzwYwTY...`，不保证 `wbcn` 前缀）。`resolveBoardToken` 按通用 token 格式 `/^[A-Za-z0-9_-]{12,}$/` 校验，`lark-cli whiteboard +update` 直接接受该 token。
   - `docs +create` / `docs +update` 新建的画板块列表在真实返回中位于 **`data.document.new_blocks`**（部分命令或版本在 `data.new_blocks`），代码两处兼容读取 `block_type == "whiteboard"` 的 `block_token`；解析不到时只做只读 `docs +fetch` 从 `<whiteboard token="...">` 兜底提取，**不再 fallback 重复 `append` 画板**（避免文档里多出空白画板）。
2. **节点临时句柄与连线绑定必须在同一批次完成**：
   - 飞书后端会忽略客户端提交的节点 `id` 并为新建节点分配自己的系统 ID（如 `o1:47`）。只有当提交的 `id` 是带冒号的官方临时句柄格式（`o001:1` / `a001:1` / `c001:1` / `d001:1`）时，后端才会把同一批次内连线 `attached_object.id` 中的临时句柄**自动重映射为对应新建卡片的真实 ID**。
   - 提交不带冒号的语义 id（如 `n_web`）会被后端当作「已存在的系统节点 ID」去查找，导致 `2890002 ... node_id does not exist`；同理，跨批次单独 `append` 追加带 `attached_object` 的连线（即使填画板上真实存在的 `o1:xx` ID）也会报 `node_id does not exist`。**因此整图原生节点（含连线）必须在单次 `+update` 请求中一次性写入**（`feishu-publish.mjs` 主流程即如此执行）。本地语义 id 映射保存在 `meta.localIds`。
3. **连线 `connector` 的 `style` 禁止携带填充色字段**：连线只允许 `border_color` / `border_style` / `border_width` / `border_opacity` 等描边字段；一旦包含 `fill_color` / `fill_opacity` / `theme_fill_color_code`，整批写入返回 `2890002 Invalid request parameter: -.`（批量接口不返回具体字段名，本编译器已对连线统一走无填充 `style` 分支）。
4. **写后瞬态未就绪 `2890007` 自动退避**：刚写入节点后立即执行 `+export raw` 读回，后端可能短暂返回 `2890007 This whiteboard is not ready yet`（索引异步建立中，通常 1~4 秒恢复）。`runLark` 对错误码 `2890007` 内置固定原参数同步退避重试（最多 4 次，间隔 1.5 / 2 / 3 / 4 秒；`--dry-run` 不触发重试）。
5. **公式 SVG 扁平化**：飞书 `svg` 节点解析器对含多层非平凡 `<g transform>` 的 MathJax 输出（典型为 `\frac` 分子分母子组 `translate(x,y) scale(s)` 配合外层 `scale(1,-1)`）存在矩阵叠加异常，会把分子分母叠成一团黑块。`lib/svg-flatten.mjs` 把所有祖先矩阵预先计算进 `<path>` 坐标并平移归零，生成零 `transform` 的扁平 SVG，已在真实画板预览中验证分式、上下标、求和号渲染完全正常。
6. **`lark-cli` 本地文件路径白名单（`--source @file` / `--output`）**：`lark-cli` 对本地文件参数强制限制在「进程当前工作目录 `process.cwd()`、系统临时目录 `os.tmpdir()`、用户主目录 `~/files`」三个根目录之内，超出会报 `outside the built-in allowlist`（当 Agent 在 skill 目录执行命令而 `--out-dir` 指向用户项目盘符目录时极易触发）。`feishu-cli.mjs` 通过 `isLarkPathAllowed` 检测，并在 `probeOverwrite` / `writeWhiteboard`（输入暂存复制到 `os.tmpdir()/fbs-lark-staging` 后上传、用完即删）与 `exportWhiteboard` / `queryWhiteboard` / 二维码生成（先输出到 `os.tmpdir()` 再复制回目标路径）做了透明兜底，任意 `--out-dir` 均可直接使用。
7. **深色画布风格的画布底色**：飞书画板本身默认白底，而 `blueprint` 等深色风格的主标题（如 `#EAF8FF`）与副标题/标签（如 `#8FD8FF`）按深底高对比浅色设计。原生编译器检测到主题 `bg` 亮度 < 0.35 时，会在最底层 `layerBase` 首位铺一张 `x:0, y:0`、尺寸为画布宽高的原生 `composite_shape` 底色框（边框与底色同色），使浅字落在深海蓝画布底上，完美还原本地深底观感。
8. **预览导出与原生吸附的实测表现（非缺陷，勿误判）**：
   - **preview 固定正方形视口**：`+export --output-type preview` 实测固定导出 `2560×2560` 像素 JPG（正方形视口居中取景），不按内容最小包围盒裁切。因此竖高图（如 `layout.width×height = 1012×1752` 的蓝图分层图）左右两侧会露出画板白底、横扁图（`paper` 流水线）下方会露出大片白底——属飞书导出接口的固有行为，**不要误判为 `layout.width` 漏算折点或 `canvas_bg` 宽度不足而去拉大画布或底色框**。
   - **端点吸附与坐标差异**：启用 `attached_object` 卡片绑定后，飞书会根据吸附位置自行决定连线接入卡片的边与连接点（从而保证拖卡片时连线跟随），折线的接入边与本地 SVG 手工指定的端口略有不同属原生可编辑的正常特性；文本框位置按官方经验系数 `font_size * 1.0724` 换算，与浏览器排版存在像素级差异，属正常。
   - **`pure-arch` 容器标题胶囊自动避障**：本地 SVG 渲染器放置分区标题胶囊时优先选左上角 `c.x + 12`，若检测到与现有连线段相交（如上方层竖向入卡箭头穿过左上空位），会向右平移寻找首个无相交的位置，或下移至底部内侧空位。因此某些层标题胶囊位于层带中部偏右是主动避线的设计行为（门禁已保证零压线、零遮挡），不属于错位。

## 常见错误速查

| 症状 | 原因 / 解法 |
|---|---|
| 写入报权限不足 / 403 / user missing | `lark-cli` 未登录 user 或 scope 不全 → 跑 `feishu-setup.mjs --login` → 用户授权 → `--complete-login` |
| `--create-doc-title` 后没有新文档 | 未传 `--yes` 时按安全契约只返回 `pendingCreate`，确认写入阶段加 `--yes` |
| 整批写入报 `2890002` / `node_id does not exist` | 节点 `id` 未用带冒号临时句柄（如 `o001:1`）、跨批次单独提交绑定连线，或连线 `style` 带了 `fill_color`；使用本编译器产出的 `diagram.openapi.json` 整批写入即可避免 |
| 分式公式（`\frac`）在画板上呈黑块 | 旧版直接内嵌 MathJax 嵌套 `<g transform>` 触发画板解析 bug；v2.9 已改为 `svg-flatten.mjs` 烘焙扁平 `<path>`，重新执行 `--publish ... --overwrite --yes` 覆盖更新即可 |
| 报 `--source ... is outside the built-in allowlist` | `lark-cli` 限制文件参数必须在 cwd/temp/~/files 内；v2.9 已内置 `isLarkPathAllowed` 自动暂存与回拷，请更新到最新 `feishu-cli.mjs` |
| 深色风格（blueprint）标题/标签在白底上看不清 | 主题浅字色需搭配画布深底色块；v2.9 已在底层自动生成 `canvas_bg` 原生底色框，重新 `--overwrite --yes` 即可 |
| 写入后立刻读回报 `2890007` | 画板索引异步未就绪，稍候 1~4 秒重试即可（`runLark` 已内置自动退避重试） |
| 移动卡片后连线不跟随 | 检查该连线端点是否被刻意设成绝对坐标（母线支线/时序消息本就不绑头卡）；普通卡片间主连线已自动绑定，用 `--export raw` 查 `attached_object` |
| 连线箭头变粗黑三角重叠 | 检查是否把 SVG 手绘 `<polygon>` 箭头与原生 connector 箭头叠加（主路径走原生 `diagram.openapi.json` 不会重复） |
| 卡片文字位置与本地预览略有差异 | 飞书文本基线换算使用官方经验系数（约 `font_size * 1.0724`），字体统一 Noto Sans SC，文字行宽与浏览器字体度量可能有像素级差异，读回 `preview` 确认即可 |
