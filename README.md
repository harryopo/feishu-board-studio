# feishu-board-studio

飞书画板终极工坊 —— 把一段逻辑 / 一个架构 / 一份讲稿变成一张「先讲清楚、再好看」的飞书画板。

WorkBuddy 技能，覆盖从环境认证到出图的全流程：环境认证 → 内容提炼 → 构图 → 风格 → SVG 创作 → 校验 → 预览确认 → 写入飞书 → 导出复核。

## 三风格体系

- **纯架构图风（默认）**：白底 + 淡彩分区 + 数字徽章 + 图标节点，零解释文字。架构图 / 流程图 / 时序图默认走这风格。
- **信息图海报风**：编号徽章 + UI 图标 + 分区知识卡，适合大赛路演 / 科普。
- **低饱和商务风**：浅色容器 + 语义色卡片 + 图例，适合汇报。

## 10 种构图原型

timeline · swimlane · layered-architecture · operating-loop · branching-paths · mainline-improvements · poster-infographic · network-topology · sequence（时序图）· flowchart（流程图）。

## 模板

`assets/templates/` 内含可直接改内容的骨架：

- `architecture.svg` —— 分层架构（纯架构风首选）
- `bus-topology.svg` —— 总线 / hub 拓扑
- `sequence.svg` —— 时序图（实测 0/0 示例）
- `flowchart.svg` —— 流程图（药丸起止 + 判断菱形 + 回环，实测 0/0 示例）
- `poster.svg` / `flow.svg` 等

## 规范与脚本

- `references/` —— 构图、风格、图标库、环境认证等规范
- `scripts/validate-diagram.mjs` —— 静态语义校验（0 error 才能继续）
- `scripts/iconpark-fetch.mjs` —— IconPark 图标程序化嵌入

## 快速开始

```bash
lark-cli --version        # ≥1.0.90
lark-cli auth status      # 确认已认证
# 然后按 SKILL.md 七步流程出图
```

> 写入飞书需要 `lark-cli` 及用户授权；本仓库不包含任何密钥，token 由使用者自行提供。
