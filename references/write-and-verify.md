# 写入飞书与导出复核

## 目标判定

| 用户给了什么 | 动作 |
|---|---|
| whiteboard token（`wbcn` 开头 block_token） | 直接 Phase 6 C 路写入 |
| 文档 URL / doc_id，要追加 | B 路：追加 blank 画板块再写入 |
| 没给目标 | 新建文档（A 路，推荐多图）；不要自行写进私人文档，拿不准就问一句 |

## A. 新建文档承载（多图推荐）

写 doc.xml（XML 文本文件），每个图一个块，可穿插 `<title>`/`<p>` 说明：

```xml
<title>图的标题</title>
<p>一句话说明。</p>
<whiteboard type="svg">
<![CDATA[ 这里不放 CDATA，直接放 SVG 原文亦可；实践推荐 svg 走 B+C 两步，xml 内联用 mermaid 更稳 ]]>
</whiteboard>
```

```bash
lark-cli docs +create --as user --doc-format xml --content @./doc.xml
# 响应 data.document.url = 文档链接；new_blocks[] 每个画板一个 block_token
```

- mermaid 块多行节点用字面 `\n`（create 通道有效）；XML 内避免裸 `&` `<` `>`（`&` 写 `&amp;`）。
- SVG 大图推荐 B+C 两步（blank + svg update），比 xml 内联 svg 更稳。

## B. 追加到已有文档

```bash
lark-cli docs +update --doc <doc_id> --command append \
  --content '<whiteboard type="blank"></whiteboard>' --as user
# 取 data.new_blocks[] 中 block_type=="whiteboard" 的 block_token
```

## C. 写入画板

```bash
lark-cli whiteboard +update --as user --whiteboard-token <token> \
  --input_format svg --source @./diagram.svg \
  --idempotent-token "<≥10字符唯一串>"
```

- 不带 `--overwrite` = 增量追加（空画板首次写入就正常用）；带 `--overwrite` = 整板重建（清空重写，对非空画板必须先向用户确认）。
- 幂等 token 同一次逻辑更新复用；重试不换新。
- `--input_format` 可选 `raw`（OpenAPI 原生节点）/ `plantuml` / `mermaid` / `svg`。DSL/raw 仅在需要原生 image 节点（真实照片插图）时用，需先上传拿 media token。

## 编辑已有画板（用户要求"改一下画板"）

1. `+export --output-type source` 探测：返回单一 mermaid/plantuml → 源码改，overwrite 重建（非严格无损，先确认）。
2. 只改文字/颜色 → raw 导出改字段（有损风险，未确认不执行）。
3. 原图保留只新增 → append（不加 overwrite），按原图坐标空位放新节点。
4. 几何变动/结构调整 → SVG 重绘 overwrite（有损，必须先确认）。
- 止损：一条路径最多 2 轮，不行换路径再试一次，仍不行如实报告卡点。

## 导出复核

```bash
lark-cli whiteboard +export --as user --whiteboard-token <token> \
  --output-type preview --output ./board-final.jpg
```

- `preview` 必须扩展名 `.jpg` 且相对路径；矢量源用 `--output-type svg`；源码用 `--output-type source`。
- **缓存坑**：覆盖更新后导出可能是旧缓存——换文件名重新导出。
- 核对：文字溢出/连线断裂/图标丢失/边界裁切；有问题修 diagram.svg → 重写 → 重导。

## 常见错误速查

| 症状 | 原因/解法 |
|---|---|
| `user_code 不是内部或外部命令` | URL 含 `&` 被 cmd 拆参 → node 直跑入口 |
| 写入 403/空 | 用了 bot 身份或缺 scope → `--as user`，检查 `board:whiteboard:node:create` |
| 画板渲染后文字重叠 | SVG 里字号 <14 或容器宽度没按 CJK 1em 估宽 → 缩短文案 |
| 图标变位图不可编辑 | 用了不支持特性降级（pattern/mask/userSpaceOnUse 渐变）→ 改基础形状 |
