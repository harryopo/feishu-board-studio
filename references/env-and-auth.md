# 环境自检、lark-cli 前置连接与飞书认证（v2.9）

## 0. 前置定位：为什么本 skill 要先连 `lark-cli`

本 skill 的核心交付是把图画进飞书画板并成为**原生可编辑节点**（可双击改字、拖动卡片连线跟随、原生箭头与矢量公式）。飞书画板的读写 OpenAPI（`board/v1/whiteboards/.../nodes`）**只接受用户身份 `user`（`--as user`）**，应用机器人 `bot` 身份不能写入用户个人画板。

官方 [`lark-cli`](https://www.npmjs.com/package/@larksuite/cli)（包名 `@larksuite/cli`）承担了这条前置通道：

1. 管理飞书自建应用凭据（App ID / App Secret）与 `user` 身份 OAuth 登录态，自动处理 `access_token` 刷新；
2. 提供 `whiteboard +update` / `whiteboard +export` 与 `docs +create` / `+update` / `+fetch` 命令，本 skill 的 `scripts/lib/feishu-cli.mjs` 通过它完成画板 token 解析、覆盖 dry-run 探测、幂等写入与读回复核。

因此：**本 skill 把「安装并连接 `lark-cli`」作为前置流程写进了 Phase 0（`SKILL.md`）**。如果用户只想在本地出 PNG/SVG/PDF 预览（暂不上传飞书），本地流水线不强依赖 `lark-cli`，Agent 可以先完成本地预览交付，在 Phase 6 写入飞书前再引导用户连好 `lark-cli`。

## 1. 一键环境自检与安装（推荐新用户使用）

统一入口脚本：`<本skill目录>/scripts/feishu-setup.mjs`（也可以在 `scripts/feishu-publish.mjs` 上用 `--check` 查看认证与画板工具状态）。

| 命令 | 作用 | 是否写云端 |
|---|---|---|
| `node scripts/feishu-setup.mjs` 或 `--doctor` | 检查 Node 版本、本地 npm 依赖、`lark-cli` 安装与 user 登录状态、`whiteboard-cli`、D2、LaTeX，输出 `nextActions` 建议 | 否（只读） |
| `node scripts/feishu-setup.mjs --install-deps` | 在 skill 目录执行 `npm install` 安装 `@icon-park/svg`、`elkjs`、`mathjax-full`、`pptxgenjs`、`playwright-core` | 否 |
| `node scripts/feishu-setup.mjs --install-lark-cli` | 全局安装飞书官方 CLI：`npm install -g @larksuite/cli`（已装则跳过，加 `--force` 重装） | 否（仅本机装包） |
| `node scripts/feishu-setup.mjs --login` | 设备流登录 Step 1：获取 `verificationUrl` 并生成二维码 PNG（约 10 分钟有效） | 仅发起 OAuth 请求，不碰文档/画板 |
| `node scripts/feishu-setup.mjs --complete-login` | 设备流登录 Step 2：用户确认授权后执行 `--device-code` 收口，核对 `user` 身份就绪 | 仅完成 OAuth 请求 |

`--doctor` 输出关键字段：
- `ok`：`lark-cli` 已安装且 Node ≥ 20（`lark-cli` 未安装时退出码为 1）。
- `npmDeps.ok`：本地依赖齐全（若 `false`，执行 `--install-deps`）。
- `feishuAuth.readyForLocal`：本地出图前置就绪。
- `feishuAuth.readyForFeishu` / `userReady`：`lark-cli` 已安装且 user 身份可用（可写入画板）。
- `nextActions`：给出下一步应该执行的具体命令字符串。

## 2. 初始化 `lark-cli` 应用凭据（首次使用且无已有应用时）

`lark-cli` 需要一个飞书自建应用作为 OAuth 客户端。按运行环境选对应方式（所有命令均经 `lark-cli 1.0.100` `--help` 核实）：

### 场景 A：普通终端 / 个人本地环境（未设 `OPENCLAW_HOME` 或 `HERMES_HOME`）

- 浏览器交互创建新应用：
  ```bash
  lark-cli config init --new --brand feishu
  ```
  按提示在浏览器打开链接完成应用创建。**注意**：`--name` 参数在 `lark-cli config init` 里的含义是「创建/更新一个命名配置档（profile）」，不是应用名称，普通用户无需传 `--name`。
- 已有自建应用的 App ID 和 App Secret（非交互，Secret 从标准输入读取避免暴露在进程列表）：
  ```bash
  echo "<APP_SECRET>" | lark-cli config init --app-id "<APP_ID>" --brand feishu --app-secret-stdin
  ```
  Windows PowerShell 可用：`"<APP_SECRET>" | lark-cli config init --app-id "<APP_ID>" --brand feishu --app-secret-stdin`（注意不要在公开文档中明文记录 App Secret）。

### 场景 B：Agent 托管工作区（设置了 `OPENCLAW_HOME` / `HERMES_HOME` / `LARK_CHANNEL`）

`lark-cli config init` 在此类工作区默认**拒绝**创建平行应用，要求复用宿主已有的飞书应用凭据。先向用户说明并取得确认后执行绑定：

```bash
# 画板读写需要 user 身份，必须显式指定 --identity user-default（默认 bot-only 无法访问个人画板）
lark-cli config bind --source openclaw --identity user-default   # --source 通常可自动检测，按需指定
```

- 若只是想调整已绑定应用的权限策略而不换应用，用 `lark-cli config strict-mode`。
- 若用户明确要建独立的新应用，可加 `--force-init` 走场景 A。

## 3. 两步设备流用户授权（画板读写必须走这一步）

> 目标权限：`board:whiteboard:node:create`、`board:whiteboard:node:read`（画板节点读写），以及文档创建/编辑权限。
> 说明：`lark-cli auth login` 的 `--domain` 枚举列表里没有单独的 `board` 域，但 `--scope` 与 `--domain` 是**叠加（additive）**关系。本 skill 的 `startDeviceLogin` 默认执行 `lark-cli auth login --no-wait --json --domain docs,drive --scope "board:whiteboard:node:create board:whiteboard:node:read"`，既覆盖文档承载创建，又显式包含画板读写权限，且比 `--domain all` 全域授权更收敛。**手写命令时不要只写 `--domain docs,drive` 而漏掉 `--scope "board:whiteboard:node:create board:whiteboard:node:read"`**（否则画板写入可能报权限不足）。

### Step 1：生成授权链接与二维码

运行：

```bash
node scripts/feishu-setup.mjs --login
# 可指定二维码落盘路径（默认 ./lark-login-qr.png）：
# node scripts/feishu-setup.mjs --login --qr ./lark-login-qr.png
```

返回 JSON 示例：

```json
{
  "ok": true,
  "verificationUrl": "https://accounts.feishu.cn/oauth/v1/device/verify?flow_id=...&user_code=XXXX-XXXX",
  "qrPath": ".../lark-login-qr.png",
  "qrGenerated": true,
  "expiresIn": 600
}
```

**Agent 交付给用户的硬规则（违反会导致授权失败或体验中断）：**

1. **先展示链接，再展示二维码图片**：在回复正文中原样写出 `verificationUrl`（不要 URL 编码、不要增删字符、不要放在会被转义的代码块里），紧接着展示二维码 PNG 图片（用宿主支持的图片展示方式，如豆包 `RichMediaCard` 或 Agent 图片查看/引用工具展示本地 PNG）。
2. **同一轮结束，不要阻塞等待**：展示完链接和二维码后**立即结束当前轮回复**，告诉用户：「请在约 10 分钟内打开链接或扫码确认授权；完成后回复我『已授权』，我再完成登录收口并继续写入。」**不要**在同一轮里接着跑 `--device-code` 长轮询卡住对话。
3. **过期就重新生成，绝不复用旧 device_code**：`device_code` 约 10 分钟（`expiresIn: 600`）过期；若超时，重新执行 `--login` 生成新链接和新二维码。本 skill 会把最近一次 `deviceCode` 与 `verificationUrl` 缓存在系统临时目录的会话文件 `fbs-lark-device-<uid>.json`（Windows 下为 `fbs-lark-device-win.json`，文件权限设为 `0o600` 仅本人可读）供下一步 `--complete-login` 收口读取，收口执行后会自动删除该缓存文件；`deviceCode` 不会打印在 `--login` 输出里。

### Step 2：用户确认后收口

用户在下一轮回复「已授权 / 已确认」后，运行：

```bash
node scripts/feishu-setup.mjs --complete-login
```

内部执行 `lark-cli auth login --device-code <缓存的 device_code>` 并复查 `auth status`。成功后 `feishuAuth.userReady === true`。也可直接验证：

```bash
lark-cli auth status
# 可选精确核对画板 scope：
lark-cli auth check --scope "board:whiteboard:node:create board:whiteboard:node:read" --json
```

## 4. 身份与 `needs_refresh` 规则

- 画板与承载文档读写一律 `--as user`（`feishu-cli.mjs` 内部所有 `lark-cli` 写画板、读画板、建文档、抓文档调用均已显式带 `--as user`）。
- `lark-cli auth status` 中 `identities.user.status` 为 `"ready"` 或 `"needs_refresh"` 均表示 **user 可用**（`needs_refresh` 只是 access token 到期，调用 API 时 `lark-cli` 会自动用 refresh token 续期）；只有 `missing` / `expired`（refresh token 也过期，CLI 会自动清理失效登录态并返回 `userStatus: "missing"`）才需要重新走 `--login`。
- 新安装或新克隆环境如果 `lark-cli auth status` 显示 `botReady: true` 但 `userReady: false`，必须完成 Step 1/2 的 user 授权，**不能退化成 `--as bot` 写入**。

## 5. 环境坑速查（实测）

| 坑 | 解法 |
|---|---|
| Windows `.cmd` 包装器含 `%dp0%` 或未加引号路径导致 Node 解析失败；含 `&` 的 URL 被 cmd 拆成两条命令 | 本 skill `resolveLarkCliEntry` 自动解析 `lark-cli.cmd` 中 `%dp0%\node_modules\@larksuite\cli\scripts\run.js` 并用 `process.execPath` 直跑 `node.exe`，绕开 cmd 解析；手写脚本同样用 `node "<npm全局目录>/@larksuite/cli/scripts/run.js" ...` |
| Node 22 直接 spawn `.cmd` / `.bat` 报 `spawn EINVAL` | 同上：用 `process.execPath` 调 JS 入口，或调 `lark-cli` 自带的原生二进制入口，不用 shell 拼接 |
| `lark-cli auth qrcode` 拒绝写输出文件 | `-o` 输出路径需在 CLI 允许范围内（如当前工作目录 `./lark-login-qr.png` 或用户目录下）；本 skill 默认输出到 `process.cwd()` 下的 `lark-login-qr.png` 已通过实测 |
| 设备流二维码在最终回复交付的环境中如何显示 | 若 Agent 只在最终消息中交付媒体，应把「URL + 二维码图」作为该轮最终消息交付并结束本轮；用户确认后再发 `--complete-login` |
| 反复 `--device-code` 短 timeout 重试把 code 作废 | Step 1 只用 `--no-wait` 发起一次并展示；Step 2 等用户确认后只跑一次 `--complete-login` |
| `--export raw` 后拿文件回写 `+update` 报无法解析 | 直接输出到终端的结果带 `{ok, identity, data}` 包装；本 skill `exportWhiteboard` 统一用 `--output <file> --overwrite` 落盘，文件内是纯 `{nodes:[...]}` |
