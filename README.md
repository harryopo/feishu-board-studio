# feishu-board-studio

**飞书画板与纯架构风出图工坊** —— 用声明式 JSON 描述结构，自动生成「白底淡彩分区 + IconPark 图标 + 零冗余文字」的架构图、流程图、时序图，四重硬门禁保证质量，并可写入飞书画板成为原生可编辑节点。

支持 **WorkBuddy / Claude Code / Codex** 等兼容 Agent Skills 规范的环境。

## 六套视觉风格画廊（同一 IR 结构换 `"style"` 即可切换，全部自动布局 + 四重门禁）

> 完整的范式 Token 表、造型规格、程序强制纪律（如 `editorial` 全图最多 2 个焦点）、最小可复制 IR 骨架与「如何新增第 7 套范式」SOP，见权威规范 [`references/style-paradigms.md`](references/style-paradigms.md)。

| `style` | 视觉风格与来源基因 | 最适合 |
|---|---|---|
| `pure-arch`（默认） | 纯架构风：白底淡彩层带 + 数字徽章 + 图标卡，零解释文字 | 正式架构评审与技术文档 |
| `editorial` | 编辑级杂志风（吸收 8.5 万星 `diagram-design` 官方 token：焦橘单焦点 + 蓝石灰细线 + 雾白纸） | 技术博客、产品架构叙事 |
| `claude` | Anthropic Claude 暖纸插图风（4 色 pastel 语义分层 + 竖版居中图标卡） | AI/Agent 方案讲解 |
| `blueprint` | 工程蓝图风（深海蓝底 + 青色工程角标 + 方角细线） | 云原生 / K8s / 部署拓扑 |
| `sketch` | 手绘铅笔草图风（程序化铅笔抖线、文字锐利，不用 filter） | 讨论稿、头脑风暴、手绘配图 |
| `notion` | Notion 极简文档风（pastel 图标底托 + 虚线分组 + 细蓝统一箭头） | 文档 / Wiki / SaaS 介绍 |

| `editorial`（编辑级杂志风） | `claude`（暖纸插图风） | `blueprint`（工程蓝图风） |
|---|---|---|
| ![editorial](docs/examples/style-editorial.png) | ![claude](docs/examples/style-claude.png) | ![blueprint](docs/examples/style-blueprint.png) |

| `sketch`（手绘草图风） | `notion`（Notion 文档风） | |
|---|---|---|
| ![sketch](docs/examples/style-sketch.png) | ![notion](docs/examples/style-notion.png) | |

复现全部风格样例：

```bash
for s in editorial claude blueprint sketch notion; do
  node scripts/build-diagram.mjs evals/samples/style-$s.ir.json --out-dir ./out/style-$s
done
npm run test:styles   # 5 套新风格四重门禁 + 0 对比度警告测试
```

## 实测效果图（默认纯架构风，全部由 IR 一键自动生成，无任何手调坐标）

| 分层架构（`tala-grid` 网格锁定布局） | 流程图（判断循环 + 回环） |
|---|---|
| ![分层架构](docs/examples/agent-arch.png) | ![流程图](docs/examples/react-flow.png) |

| 时序图（确定性时序布局） | 微服务拓扑（TALA / ELK 择优） |
|---|---|
| ![时序图](docs/examples/react-seq.png) | ![微服务拓扑](docs/examples/micro-topology.png) |

## 核心特性

- **模型只写结构，不算坐标**：输入是一份 IR JSON（节点、分区、连线），布局、正交走线、箭头方向、图标嵌入全部自动完成。
- **多后端自动布局择优**：
  - 分层架构：TALA 网格锁定（层带自上而下、同层水平一字排开，TALA 负责正交避障走线）；
  - 流程图 / 自由拓扑：TALA 与 ELK 多策略寻优**按几何指标择优**；
  - 时序图：确定性布局器（自动生命线间距、激活条合并、自消息折角、`loop` 循环帧避字包络）。
  - 未安装 D2 时自动回退内置 **ELK（elkjs）**，零外部二进制依赖。
- **IconPark 图标 100% 覆盖**：2000+ IconPark 图标程序化内嵌（与飞书画板内置图标同源），内置同义词纠偏表防关键词误匹配，35 个手绘图标兜底。
- **四重硬门禁 + 自动重试**：几何/像素遮挡门禁 + 静态语义校验 + 官方 `whiteboard-cli --check` + 渲染 PNG 目检；任一不过自动换引擎与间距重试。
- **红绿测试证明门禁有效**：7 个定向破坏（mutation）测试确保门禁真的能抓坏图，不是摆设。

## 一分钟跑通（本地出 PNG，不需要飞书账号）

环境要求：Node.js ≥ 20（建议 22+）。可选：安装 D2 v0.12+ 启用 TALA 引擎（推荐）；不装则自动使用内置 ELK。

```bash
git clone https://github.com/harryopo/feishu-board-studio.git
cd feishu-board-studio
npm install

# 用自带样例一键出图（产物含 diagram.svg / diagram.png / qa-report.json）
node scripts/build-diagram.mjs evals/samples/agent-arch.ir.json --out-dir ./out/arch
node scripts/build-diagram.mjs evals/samples/react-flow.ir.json --out-dir ./out/flow
node scripts/build-diagram.mjs evals/samples/react-seq.ir.json  --out-dir ./out/seq
node scripts/build-diagram.mjs evals/samples/micro-topology.ir.json --out-dir ./out/topo
```

查看 `out/arch/qa-report.json`，当 `ok: true` 时表示全部硬门禁已通过。

## 写一个自己的 IR

最小示例 `my.ir.json`：

```json
{
  "kind": "architecture",
  "title": "订单系统分层架构",
  "subtitle": "接入层 → 业务核心 → 数据与缓存底座",
  "palette": "tech-blue",
  "containers": [
    { "id": "web", "label": "接入层" },
    { "id": "core", "label": "业务核心" },
    { "id": "data", "label": "数据底座" }
  ],
  "nodes": [
    { "id": "app", "label": "Web 前端", "note": "用户下单入口", "icon": "computer", "container": "web" },
    { "id": "api", "label": "订单 API", "note": "下单与查询接口", "icon": "api", "container": "web" },
    { "id": "svc", "label": "订单服务", "note": "订单状态机流转", "icon": "document", "container": "core", "focus": true },
    { "id": "pay", "label": "支付服务", "note": "对接支付渠道", "icon": "box", "container": "core" },
    { "id": "db", "label": "MySQL 集群", "note": "订单持久化存储", "icon": "disk", "container": "data" },
    { "id": "cache", "label": "Redis 缓存", "note": "热点订单加速", "icon": "lightning", "container": "data" }
  ],
  "edges": [
    { "from": "app", "to": "api" }, { "from": "api", "to": "svc" },
    { "from": "svc", "to": "pay" }, { "from": "svc", "to": "db" },
    { "from": "svc", "to": "cache" }
  ]
}
```

运行：`node scripts/build-diagram.mjs my.ir.json --out-dir ./out/my`

完整字段说明见 [`references/ir-schema.md`](references/ir-schema.md)。

## 写入飞书画板

本地预览确认后，使用官方 `lark-cli`（需 `lark-cli auth login` 完成用户授权）：

```bash
lark-cli whiteboard +update --as user --whiteboard-token <token> \
  --input_format svg --source @./out/my/diagram.svg \
  --idempotent-token "<10字符以上唯一串>"
```

本仓库不包含任何密钥；`lark-cli` token 由使用者自行配置。

## 测试与质量门禁

```bash
npm test            # 4 类图四重门禁全链路 + 7 个破坏样本拦截红测试
npm run test:fast   # 跳过 whiteboard-cli 的快速测试
node scripts/verify-geometry.mjs <svg路径> --layout <layout.json>
```

门禁原理与规则明细见 [`references/quality-gates.md`](references/quality-gates.md)。

## 目录结构

```text
SKILL.md                    # Agent 技能入口（七步标准流程）
scripts/
  build-diagram.mjs         # 一键构建 + 自动门禁重试流水线
  layout-diagram.mjs        # 布局调度（TALA 网格/自由、ELK 寻优、时序确定性）
  render-ir.mjs             # 纯架构风渲染器
  verify-geometry.mjs       # 几何与 Chromium 像素遮挡硬门禁
  lib/                      # 图标解析、网格规划、标签放置、几何原语等模块
  iconpark-fetch.mjs        # v1 单图标命令行工具（兼容保留）
  validate-diagram.mjs      # 静态语义校验
references/                 # IR 规范、门禁规范、风格规范、飞书认证与写入指南
assets/templates/           # v1 手工模板（海报风/商务风等）与已验收参考样张
evals/samples/              # 已实测通过的 4 个标准 IR 样例
docs/examples/              # 由 IR 自动生成的示例效果图
tests/                      # 红绿测试
CHANGELOG.md                # 版本记录
```

## License

MIT（新增代码）；IconPark 图标版权归其原项目所有，遵循其开源许可。
