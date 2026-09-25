# 飞书图标库双轨接入

画板 UI 左侧"图标库"面板（IconPark / 网络架构图 / 办公文档等贴纸套件）**无法经 API 创建**。
因此图标分两轨：能程序化的走 IconPark 嵌入，画板原生的给用户手动补充映射表。

## 轨道 A：IconPark 程序嵌入（默认，全自动）

IconPark 是字节开源图标库（2000+ 图标），**与画板内置 IconPark 面板同源**，四主题（outline 线性/filled 填充/two-tone 双色/multi-color 四色）。

```bash
# 依赖一次安装：npm install @icon-park/svg --prefix "C:\Users\Administrator\.workbuddy\binaries\node\workspace"
# 取图标（输出 48x48 局部坐标 <g> 片段到 stdout）
NODE_PATH="C:\Users\Administrator\.workbuddy\binaries\node\workspace\node_modules" \
  node <skill>/scripts/iconpark-fetch.mjs computer --theme outline --size 48 --stroke 3 --color "#4E78D6"
# --list 列全部图标名/分类/标签；多关键词取第一个命中
```

嵌入规则：
- 输出的 `<g transform="translate(0,0)">` 改 translate 为目标坐标；缩放加 `scale(s)`（size 48 × scale 0.8 ≈ 38px）。
- 颜色已统一为目标色（脚本把 #000/currentColor 替换掉）；双色主题输出两个颜色，嵌入前检查语义。
- 内联进主 SVG → 画板解析为**可编辑形状节点**；若图标极复杂（>60 path），改走 image 节点（独立 svg → lark-cli media 上传 → raw image 节点）避免降级。

### 语义 → 图标关键词映射表

| 语义 | IconPark 关键词（英文） | 备选 |
|---|---|---|
| 计算机/主机 | computer | desktop, laptop |
| 服务器 | server | database-storage |
| 终端/命令行 | terminal | code, cmdline |
| LLM/大模型 | brain | artificial-intelligence, chip, circuit |
| Agent/智能体 | robot | boy-one（拟人） |
| 工具/工具调用 | tool | wrench, setting-two |
| 网络 | network | share, internet, connection |
| 云/远程 | cloud | cloud-connection |
| 安全/护栏 | shield | safe, lock |
| 审批/校验 | correctness | verified, badge-check |
| 数据库/记忆 | database | save, flashdrive |
| 用户 | user | people, VIP |
| 文档/知识库 | doc | book-one, notebook |
| 任务/清单 | list | todo, calendar |
| 监控/指标 | chart-line | dashboard, data |
| 风险/局限 | warning | attention, horn |
| 目标 | target | aim |
| 循环/回流 | refresh | exchange, sync |
| 部署/发布 | rocket | send, launch |
| 分层/架构 | layers | structure, application-menu |
| 检索/RAG | search | magnifier, filter |
| 消息/对话 | chat | comment, speech |

## 轨道 B：画板内置图标库（出图后手动，给用户映射表）

出图后在画板左侧面板"图标库/贴纸"搜索拖入，替换对应卡片旁的自绘图标（原生贴纸更精致、有网络架构图整套）。

| 语义 | 画板面板搜索词（中文） | 所在套件 |
|---|---|---|
| 计算机/终端 | 电脑、笔记本、终端 | IconPark |
| 服务器/存储 | 服务器、存储、数据库 | IconPark / 网络架构图 |
| LLM/智能 | AI、大脑、芯片、机器人 | IconPark |
| 工具 | 工具、设置、扳手 | IconPark |
| 网络/拓扑 | 网络、拓扑、路由、交换、负载均衡 | 网络架构图（整套现成） |
| 防火墙/安全 | 防火墙、WAF、堡垒机、加密 | 网络架构图 |
| 云 | 云、DDoS、云搜索 | 网络架构图 |
| 用户/团队 | 用户、人员、团队 | IconPark |
| 文档/办公 | 文档、书、报告 | IconPark / 办公文档 |

> 布局时给这些位置留 40-56px 空位（图标区放卡片右上或序号旁），用户拖入原生贴纸后直接对位。

## 图标尺寸规范（大图标、随内容适配）

| 角色 | 尺寸 | 摆位 |
|---|---|---|
| 管线主节点 | 40-48px | 节点卡内右上或标题左侧，与标题同行 |
| 宫格/组件卡 | 36-40px | 卡片右上角（序号方块对角），距边 16px |
| 场景行/小标签 | 26-28px | 标签左侧 |
| 根焦点节点（如 main Agent） | 48-56px | 居中于节点上方或左侧 |

适配约束：图标高 ≤ 卡高 − 40（上下各 20 padding）；图标宽 + 文字宽 ≤ 卡宽 − 40；放不下先缩图标一档，再缩短文字。
