# 写入飞书与导出复核（v2.8 原生可编辑优先）

## 核心原则：保住飞书画板的「可编辑」

飞书画板最大的价值是节点可在画板里直接改结构、改文字、拖连线。把 SVG 作为视觉快照导入虽然能对齐外观，但会丢掉语义：实测 `whiteboard-cli -f svg -t openapi -F data` 解析一张 6 节点论文图得到 98 个扁平节点，其中仅 16 个 `text_shape`、29 个 `svg` 静态块、32 条 `connector` 的箭头样式全部变成 `none`，连线与卡片没有绑定关系。

v2.8 主路径改为**从 `layout.json` 直接编译飞书 OpenAPI 原生节点**（`diagram.openapi.json`，`--input_format raw`）：

| 基础能力 | 飞书原生节点 | 可编辑性 |
|---|---|---|
| 卡片 / 分区 | `composite_shape`（`round_rect` / `diamond` / `trapezoid` / `cube` / `ellipse` 等），带原生 `text` | 双击改文字、拖动形状、改填充描边 |
| 标题 / 小注 / 连线文字 / 图例 | `text_shape` / `connector.captions.data` | 原生文本可编辑 |
| 连线 | `connector`：`shape:"right_angled_polyline"`、`turning_point`、`end.arrow_style:"triangle_arrow"` | **原生箭头**，不再手绘 polygon |
| 端点绑定 | `start/end.attached_object: {id, snap_to, position}` | **拖动卡片时连线自动跟随**（官方契约：`position` 与 `attached_object` 二选一） |
| 图标 / 公式 | 图标为独立 `svg` 节点（`svg.svg_code`）；公式在原生文本中落为飞书安全纯文本 | 可选中/替换/删除，公式可直接改字 |

## 排版预设（飞书不支持 font-family）

飞书画板硬编码唯一字体 **Noto Sans SC**，OpenAPI `Text` 无 `font_family` 字段且不支持文本混排。可用原生字段只有 `font_weight` / `italic` / `font_size` / `underline` / `line_through` / 对齐 / 旋转 / 主题色。为此提供 4 套原生排版预设（`--typography-preset`）：

| 预设 | 标题 | 小注 | 公式/变量 | 容器标题 |
|---|---|---|---|---|
| `classic`（默认） | bold 17 | regular 14 | italic 16 | bold 16 |
| `academic` | bold 16 | regular 14 | edge/math italic 14~16 | bold 15 |
| `compact` | bold 14 | regular 14 | italic 14 | bold 14 |
| `presentation` | bold 20 | regular 16 | italic 18 | bold 18 |

字号硬下限 14px；严格只输出原生 Text 字段，不臆造 `font-family`。

## 完整发布闭环（`scripts/feishu-publish.mjs`）

```bash
# 1. 检查认证与工具（画板读写必须 user 身份）
node scripts/feishu-publish.mjs --check

# 2. 生成原生节点 + dry-run 探测（不写入）
node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out \
  --svg ./out/diagram.svg --whiteboard-token wbcnXXX --typography-preset academic

# 3. 经确认后写入（--overwrite 整板重建须显式指定 --yes，且已完成第 2 步影响探测）
node scripts/feishu-publish.mjs --publish ./out/layout.json --out-dir ./out \
  --svg ./out/diagram.svg --whiteboard-token wbcnXXX --overwrite --yes --preview
```

`--publish` 会自动：认证检测 → token 解析 → 编译 `diagram.openapi.json` → `--overwrite --dry-run` 探测 → 幂等写入（复用 `--idempotent-token`）→ `+export --output-type raw --output feishu-readback.raw.json` 读回复核（写 `feishu-readback.json`：节点数、端点绑定数、三角箭头数、关键文案）→ `--preview` 导出 `feishu-board-final.jpg`。

没给 `--whiteboard-token` 时可用 `--doc-url` 自动查找已有画板，或 `--create-doc-title` 追加空白画板（需显式授权）。单独调用子能力：`--openapi`、`--from-svg-openapi`、`--probe`、`--write`、`--export raw|svg|source|preview`、`--query raw|svg|code|image`、`--readback`。

## 安全与合规契约

- **认证**：`user` 身份过期时如实返回两步设备流指引（`lark-cli auth login --recommend --no-wait --json --domain docs,drive` → `lark-cli auth login --device-code <code>`），不静默降级到 bot 身份。
- **覆盖确认**：未传 `--yes` 绝不执行 `--overwrite`；`writeWhiteboard({overwrite:true, yes:false})` 直接拒绝。
- **幂等**：同一次逻辑更新复用同一个 `--idempotent-token`（≥10 字符），重试不换新。
- **敏感信息**：日志与报告里 token 一律遮蔽为 `wbcnTE****7890`。
- **Windows 坑**：Node 22 直接 spawn `.cmd` 报 `EINVAL`，脚本自动解析 `lark-cli.cmd` 指向的 `@larksuite/cli/scripts/run.js` 并用 `process.execPath` 直跑，规避 `&` 拆参。

## 常见错误速查

| 症状 | 原因 / 解法 |
|---|---|
| 写入 403 / 空 | 用了 bot 身份或缺 scope → `--as user`，检查 `board:whiteboard:node:create` |
| `user identity missing` | refresh token 过期 → 执行两步设备流重新授权 |
| 导出 raw 后 `+update` 无法解析 | 终端输出带 `{ok,identity,data}` 包装 → 必须 `--output <file>` 落盘 |
| 覆盖更新后 preview 仍是旧图 | preview 缓存 → 换文件名重新导出 |
| SVG 回写后连线不断开但拖卡片不跟随 | SVG 是视觉快照，无 `attached_object` → 改用 `--input_format raw` 原生节点 |
| 画板中文字/公式出现缺字（tofu） | 飞书字库缺字 → 使用 `$...$` / `math` 矢量公式，原生节点路径自动转换为兼容纯文本 |
