# IR Schema — 声明式图结构规范（v2 自动布局流水线输入）

模型只写这份 JSON，不写任何坐标。完整可跑样例在 `evals/samples/`（4 个文件均已实测四重门禁全绿）。

## 顶层字段

| 字段 | 类型 | 必填 | 说明 |
|---|---|---|---|
| `kind` | `"architecture" \| "flowchart" \| "sequence"` | 是 | 图种。缺省 `architecture` |
| `style` | `"pure-arch" \| "editorial" \| "claude" \| "blueprint" \| "sketch" \| "notion"` | 否 | 视觉风格，默认 `pure-arch`。只改皮肤与卡片/线型语言，IR 结构不变。`editorial` 未指定 `direction` 时默认左→右 `RIGHT` |
| `title` | string | 建议 | 顶部主标题（36px bold），客观命名，**禁口号/金句** |
| `subtitle` | string | 否 | 一行客观副标题（16px 灰），如「多端接入 → 规划推理 → 工具执行」 |
| `palette` | `"tech-blue" \| "warm-amber" \| "graphite"` | 否 | 色板，默认 `tech-blue`（科技蓝） |
| `engine` | `"auto" \| "tala-grid" \| "tala" \| "elk" \| "spine"` | 否 | 默认 `auto` 自动选引擎；指定 `tala` 强制自由拓扑布局；设 `layout: "spine"` 时自动用主干总线布局 |
| `layout` | `"spine"` | 否 | **主干总线模式**：主链严格同 x 居中、扇出/汇流走对称母线零叠线、支撑节点右侧短直连、回流走左侧车道 |
| `spine` | string[] | 配 `layout` | 主链顺序数组，元素可混写节点 id 或容器 id（容器内并列节点作为该站内部子模块）。留空时若有容器自动按 `containers` 顺序作为主链 |
| `direction` | `"DOWN" \| "RIGHT"` | 否 | 主阅读方向，默认 `DOWN`（主要用于 `elk` 与自由拓扑） |
| `gapLayer` | number | 否 | 层间基础间距（默认 72，流程图 76）。标签拥挤时增大到 88~104 |
| `gapNode` | number | 否 | 同层节点水平间距（默认 48） |
| `containers` | Container[] | 视构图 | 分层架构的分区（**数组顺序就是层带自上而下顺序**） |
| `nodes` | Node[] | 是 | 节点数组（时序图中数组顺序 = 参与者从左到右顺序） |
| `edges` | Edge[] | 是 | 连线（时序图中**数组顺序就是消息发生的时间顺序**） |
| `loops` | Loop[] | 否 | 仅 `sequence`：循环帧声明 |

## Node 字段

| 字段 | 说明 |
|---|---|
| `id` | 唯一字符串 id（推荐短英文如 `gw`, `p1`） |
| `label` | 节点主标题（17px bold），建议 ≤10 个汉字宽 |
| `note` | 可选一行小注（14px 灰），**视觉宽度 ≤14 个汉字**（英文按 0.65 字折算）。超宽会被 IR 预检拒绝 |
| `icon` | IconPark 英文关键词或中文语义（程序内置同义词表自动纠偏；找不到自动用 35 手绘图标兜底）。常用映射见下 |
| `kind` | `card`（默认架构卡）/ `process`（流程卡，同卡片渲染）/ `start` 或 `end`（起止药丸）/ `decision`（判断菱形，琥珀强调） |
| `container` | 所属 `containers[].id`（可选；无容器则参与自由拓扑布局） |
| `focus` | `true` 加粗主色描边突出（全图建议 1 个焦点，克制原则） |
| `width` / `height` | 可选覆写卡片像素尺寸（一般不用，程序按文字长度自动预算并取 4 倍数） |

### 推荐 IconPark 语义关键词（已写入自动纠偏表）

`user`（用户）、`computer`（前端/Web）、`iphone`（移动端）、`message`（消息/IM/答案）、`api`（接口）、`exchange`（网关/路由/队列）、`shield`（安全/鉴权）、`brain`（思考/推理/LLM 规划）、`cpu`（模型算力/LLM）、`layers`（上下文/分层）、`tool` / `toolkit`（工具）、`terminal`（沙箱/执行）、`search`（检索/RAG）、`disk`（数据库/记忆/存储，**别写 database**）、`lightning`（缓存）、`robot`（Agent 核心）、`setting`（配置/注册中心）、`check`（完成）、`help`（判断菱形）。

## Container 字段

`id`（唯一）、`label`（分区名，如「接入层」，自动配圆形数字徽章）、`colorIndex`（可选 0/1/2 指定 3 组淡色之一，默认按数组下标循环）。

## Edge 字段

| 字段 | 说明 |
|---|---|
| `from` / `to` | 两端节点 `id`（时序图 `from === to` 自动画 U 型自消息） |
| `label` | 可选连线标签（≤6 字最佳，如「是」「否」「派发」「反馈」），程序自动放在不压线/不碰节点/不骑跨容器的空位 |
| `style` | `"main"`（默认，主流程实线）/ `"aux"`（虚线，用于回流、返回、异步、辅助依赖）/ `"link"`（外部 HTTP/API 调用线，仅在 `editorial` 风格下显示为 link 蓝 `#2E5AA8`，其它风格按主线处理） |

## Loop 字段（仅 sequence）

`{ "label": "loop [条件]", "from": <消息下标0起 或 消息id>, "to": <消息下标 或 消息id> }`。程序自动算循环帧外框（闭合 polyline）与左上角蓝色标签块（polygon），并保证首条消息标签与帧标签块错开 ≥20px、loop 顶框与前一条 loop 外消息净距 ≥36px。支持嵌套循环。

## 三类图 IR 写作建议（避开返工）

1. **分层架构**：每个节点归属一个 `container`；`containers` 顺序严格按业务阅读方向排（用户 → 接入 → 核心 → 执行 → 数据底座）；主链路用 `main` 实线自上而下，反馈回路用 `style: "aux"` 虚线（TALA 自动走外侧通道）。同层卡片之间无真实流向关系时**不要**硬画连线（硬画同层非相邻边会绕大圈）。
2. **流程图**：`kind: "flowchart"`；开始/结束写 `kind: "start"` / `"end"`；判断节点写 `kind: "decision"`（菱形内自动配问号图标，label 写「任务完成？」等短问句）；回环边 `style: "aux"` 带短 label（「否」或「否 · 继续循环」）。
3. **时序图**：`kind: "sequence"`；节点只写 `id, label, icon`（不要放 `containers`）；`edges` 按时间顺序排列；返回/异步消息写 `style: "aux"` 灰色虚线，调用消息默认 `main` 实线。消息标签建议 ≤12 个汉字宽，程序会自动加宽生命线间距避免标签互相碰撞。

## 常见 IR 错误与预检信息

- `节点 xx 小注过宽（超过约 14 个汉字宽）` → 缩短 `note` 文案，不要缩字号。
- `边 eXX from/to 不存在` → 检查 id 拼写，连线引用的必须是在 `nodes` 中声明过的 `id`。
- 构建重试 4 轮仍失败（`qa-report.json` 报标签无合法空位或交叉多） → 减少跨多层的长连线、去掉非必要交叉边、或显式增大 `gapLayer`（如 96~112）后重跑。
