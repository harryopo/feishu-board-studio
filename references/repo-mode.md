# 仓库模式（把项目架构画到飞书）

触发："把这个项目架构画出来"、"画一下这个 codebase 的架构图"。

## 阶段 A · 仓库梳理（只读，不改代码）

并行读：
1. `README.md`、`CLAUDE.md` / `AGENTS.md`（分层与红线通常已写明）
2. `package.json` / `Cargo.toml` / `pyproject.toml`（scripts + deps 看技术栈）
3. `find src -maxdepth 2 -type d` + 按目录统计文件数（找主干模块）

提炼四件事：
1. 一句话项目身份
2. 分层（表现 / 桥接 / 服务 / 数据 / 外部依赖）
3. 主数据流方向
4. 关键外部依赖（DB / sidecar / 第三方 API）

## 阶段 B · 选图

- 架构 1 张（layered-architecture）+ 主链路/闭环 1-2 张（mainline-improvements / operating-loop）。
- 一张图一个视觉焦点；层级 ≤5，每层卡片 ≤4。
- 图表数量确认：不确定用户要几张时，先给"架构 1 张 + 链路 1 张"的提案。

## 阶段 C · 标准流程

按 SKILL.md Phase 2-7 走（未指定风格时默认 `pure-arch` 纯架构风；路演或海报场景按用户要求选 `editorial` / `style-poster` 等）。

## 注意

- 只读浏览仓库，不改任何代码/配置。
- 源码事实优先于文档声称：文档说有子模块、代码里没有 → 以代码为准，并在"待确认"里提示文档过时。
