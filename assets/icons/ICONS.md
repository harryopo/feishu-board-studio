# 图标库索引（35 个 · 28×28 · 描边风格）

来源文件：`icons.svg`（每个 `<g id="i-*">` 内是局部坐标片段）。

**用法**：打开 icons.svg，复制对应 `<g>` 的**子元素**，包一层定位：

```svg
<g transform="translate(卡片x+宽-46, 卡片y+16)" fill="none" stroke="#B8863B" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
  …粘贴图标子元素（把其中 fill="#3D3229" 的实心点也换成同色）…
</g>
```

- 颜色：海报风默认 `#3D3229`（墨）或分区语义色（琥珀 `#B8863B` / 绿 `#5B7A4A` / 砖红 `#B5543D`）；商务风按卡片描边色（`#4E78D6` / `#D4A93C` / `#8B67D6` / `#4FA572` / `#D56A63`）。
- 缩放：`scale(0.8)` ≈ 22px（管线节点）、`scale(1)` = 28px（宫格卡）、`scale(0.65)` ≈ 18px（场景行）。
- 规则：每卡 ≤1 个图标；全图统一 stroke-width 与风格；位置避开文字（估宽后留 ≥8px 间隙）。

| id | 语义 | id | 语义 | id | 语义 |
|---|---|---|---|---|---|
| i-chat | 对话/面板 | i-terminal | 终端/命令 | i-robot | AI/Agent |
| i-user | 用户 | i-users | 团队/协作 | i-shield | 安全 |
| i-shield-check | 审批/通过 | i-lock | 权限 | i-key | 凭据 |
| i-gear | 配置/引擎 | i-database | 数据/记忆 | i-layers | 分层/架构 |
| i-grid | 注册表/清单 | i-list | 任务清单 | i-check-circle | 完成/验证 |
| i-warning | 风险/局限 | i-rocket | 部署/发布 | i-target | 目标 |
| i-eye | 感知/观察 | i-search | 检索 | i-doc | 文档 |
| i-book | 知识库 | i-bulb | 想法/规划 | i-link | 连接 |
| i-plug | 通道/桥 | i-cloud | 云/远程 | i-server | 服务器 |
| i-network | 网络拓扑 | i-refresh | 循环/回流 | i-chart | 监控/指标 |
| i-funnel | 过滤/裁剪 | i-sliders | 模式切换 | i-clock | 排队/时限 |
| i-flow | 流程 | i-code | 代码 | | |

缺图标时现画规范：28×28 局部坐标、只用 rect/circle/ellipse/polygon/polyline/line/path(弧)，
stroke-width 2、圆角端点；先在草稿区目检再入版。
