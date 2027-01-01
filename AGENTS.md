# AGENTS.md — feishu-board-studio AI 开发规范

本文件是仓库内所有 AI Agent（Claude Code / Codex / 其他编码助手）与人类协作者的硬性开发约定。开始任何修改前先读完本文件、`SKILL.md` 与对应 `references/` 文档。

## 1. 项目定位与目录

- 本仓库是 `feishu-board-studio`：飞书画板与架构图/流程图/时序图/论文配图一条龙 Skill（IR 声明式输入 + 自动布局 + 四重门禁 + 多端导出）。
- 核心入口：`SKILL.md`（任务路由与操作手册）、`references/ir-schema.md`（IR 规范）、`references/routing-matrix.md`（能力边界）、`references/layout-catalog.md`（14 条版式路径）。
- 代码在 `scripts/`（CLI 与布局/渲染库在 `scripts/lib/`），测试在 `tests/`，样例在 `evals/samples/`，字体等资产在 `assets/`。
- `references/` 的编辑必须以真实代码能力为准，不得承诺不存在的导出能力或格式。

## 2. 开工前

1. 读 `SKILL.md` 与你将改动模块对应的 `references/` 文档；查看 `CHANGELOG.md` 顶部近期版本与 `.dev-memory.md`（本地忽略文件，存在时）中的已知坑。
2. 代码改动先跑基线：`npm run test:fast`，确认起始状态。
3. 涉及画图需求时，先按 `SKILL.md` Phase 0.5 / `references/routing-matrix.md` 确认：架构划分 → 风格族（F1 论文 / F2 屏幕飞书）→ 导出端；不做“开盲盒”式的全家桶输出。
4. 改 bug 先写可复现用例或断言，再改实现；不允许只改文档掩盖失败测试。

## 3. 编码规范

- Node.js ESM（`.mjs`），尽量纯函数、可独立测试；不随意增加依赖。
- 精准最小改动：不重构无关代码，不“顺手优化”相邻模块；删除仅因本次改动失效的导入/变量。
- 代码、CLI 输出、日志、注释、测试断言、模板中**禁止 emoji**；状态标记用 `[OK]` / `[WARN]` / `[ERROR]` / `[INFO]`。
- 产品文件（`SKILL.md`、`references/`、`scripts/`、`tests/`）不得硬编码本机绝对路径、用户名、盘符；测试需要样例时在仓库内建自包含夹具（参考 `tests/fixtures/v215-lanes-h.mjs`）。
- 不得写入真实密钥、Token、私有邮箱或登录二维码；`.dev-memory.md`、`node_modules/`、`diagram-output/`、`out/`、`*.log`、`_dbg-*.mjs`、`lark-login-qr.png` 均为本地文件，不提交。
- 生成物与渲染结果需确定性、可复现；禁止伪造测试结果、指标或“已实测”表述。

## 4. 测试与验收

- 日常改动最低要求：`npm run test:fast` 全绿，并跑与改动直接相关的专项测试。
- 发版/提交前：至少 `npm run test:fast` + `npm run test:portability`；涉及论文/画板导出时补跑 `npm run test:paper`、`npm run test:feishu-native` 或 `npm run test:v215` 中受影响项；大版本/发布前跑 `npm run test:all`（需要 xelatex/Visio 的测试在无环境时应优雅 skip）。
- 改了布局几何/箭头/标签：必须真实重建样例并检查产物与 `qa-report.json`（交叉、弯折、遮挡、字号、门禁 0 error / 0 warning），不能只看单元测试。
- 改了飞书原生编译：除本地 openapi 断言外，真实云端 publish 前需用户确认；发布后必须读回复核并给出结果，不得只写不验。
- 新功能/修复：新增或更新测试，并挂入 `package.json` 的对应 `test:*` 与 `test:fast` / `test:all` 链条。

## 5. 文档与版本发布

每次影响用户可见行为或文档契约的改动，按以下清单同步：

1. 版本号：`package.json`、`SKILL.md`（frontmatter 的 `version` 与顶部版本说明）、`README.md` / `README.en.md` 徽章。
2. `CHANGELOG.md` 顶部新增该版本条目：日期、用户反馈/起因、核心改动、验证命令与结果、已知限制。
3. 相关 `references/*.md`（`ir-schema.md`、`layout-catalog.md`、`routing-matrix.md`、`quality-gates.md` 等）与新行为保持一致。
4. `.dev-memory.md` 追加本轮迭代记录（日期、版本、改了什么、踩坑、未决项）。
5. 历史迭代原则：旧版本描述如被新决策推翻，保留历史记录同时明确“自 vX 起改为…”，避免文档中出现互相矛盾的主推荐。

## 6. Git 规范

- 本目录是独立 git 仓库（`origin` 为 GitHub，主分支 `main`）；只提交本仓库改动，不触碰其他仓库。
- 提交信息使用约定式前缀：`feat:` / `fix:` / `docs:` / `test:` / `chore:` / `refactor:`，正文写清版本号与验证结果。
- 一次提交只包含一个主题；提交前检查 `git status --short` 与 `git diff --stat`，确认没有把 `node_modules/`、输出目录、日志、`.dev-memory.md`、`lark-login-qr.png`、`_dbg-*.mjs` 等本地文件带入。
- **默认只做本地 commit**；`git push`、创建/推送 tag、强推或重写历史必须得到用户明确授权。
- 涉及推送公开远端时，先做全树与本机敏感信息自审（Token、密钥、绝对路径、私有邮箱），再执行推送。
- 不提交大体积临时产物；仓库资产只保留产品运行所需字体与许可证（`assets/fonts/paperdraw/` 附 OFL 文本，来源写入 `THIRD_PARTY_NOTICES.md`）。

## 7. 记忆与知识沉淀

- 公开事实记录在 `CHANGELOG.md` 与 `references/`；本机迭代过程/踩坑记录在 `.dev-memory.md`（不公开）。
- 结束时把“可复用的经验/失败教训”写到本地 `.learnings` 或长期记忆，至少包含：版本、根因、修复、验证证据、未决项。
- 不要只写“已完成”；必须写清“已验证 / 未验证 / 待用户确认”的边界。

## 8. 常用命令

```powershell
# 在 feishu-board-studio 仓库根目录下执行
npm run test:fast
npm run test:v215
npm run test:portability
npm run test:all
```

（在新机器上请先定位实际仓库根目录；产品文档与脚本必须保持路径可移植。）
