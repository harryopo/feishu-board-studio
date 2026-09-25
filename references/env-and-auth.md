# 环境与认证

## 1. 安装（一次性）

```bash
npm install -g @larksuite/cli        # 用托管/隔离 node，别污染宿主机
lark-cli --version                   # ≥1.0.90
npx -y @larksuite/whiteboard-cli@^0.2.13 -v   # 渲染/检查工具，验证可用
```

## 2. 认证（两步设备流，均需用户在浏览器操作）

**Step 1 — 建应用（后台跑，等待浏览器授权）：**

```bash
lark-cli config init --new --brand feishu --name "你的应用名"
```

打印 `open.feishu.cn/page/cli?user_code=...` 链接 → 发给用户 → 授权后进程退出，拿到 App ID。

**Step 2 — 用户登录：**

```bash
# 2a 拿 verification_url + device_code（不阻塞）
lark-cli auth login --recommend --no-wait --json --domain docs,drive > login.json
# 2b 生成二维码（URL 含 & 必须走 node 直跑入口）
node "$(npm root -g)/@larksuite/cli/scripts/run.js" auth qrcode "$VERIFICATION_URL" -o login-qr.png --size 320
#    URL 和 login-qr.png 一起展示给用户
# 2c 用户批准后收口（fg 跑，授权后秒回）
lark-cli auth login --device-code "$DEVICE_CODE"
```

**验证**：`lark-cli auth status` → `identities.user.status == "ready"`。
画板需要 **user 身份**；scopes 需含 `board:whiteboard:node:create`、`docs:document:*`（recommend 域已含）。

## 3. 身份规则

- 画板/文档读写一律 `--as user`；`--as bot` 只能访问应用自己的资源（查用户资源会返回空成功而非报错，危险）。
- `needs_refresh` 状态可直接调 user API，自动刷新；`refreshExpiresAt` 过期才需重新走设备流。

## 4. 环境坑

| 坑 | 解法 |
|---|---|
| Windows `.cmd` 包装器把含 `&` 的参数拆成两条命令 | 用 node 直跑入口：`node "$(npm root -g)/@larksuite/cli/scripts/run.js" auth qrcode "$URL" -o qr.png` |
| 设备码/verification_url 约 10 分钟时效 | 过期重跑 2a 拿新码；不要反复短 timeout 重试（每次重启作废上一轮 code） |
| JSON 判成功 | `--format json`（默认）下看 `ok == true` 或退出码 0；成功信封**没有** `code` 字段 |
| 授权类 URL 必须配二维码 | URL 原样转发（不编码不重拼），二维码在前链接在后，优先生成 PNG |
