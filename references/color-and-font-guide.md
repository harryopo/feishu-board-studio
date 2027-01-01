# 论文配图配色与字体完全实践指南

本指南是 `feishu-board-studio` 绘制学术论文配图（`style: "paper"`）在**配色风格**与**字体搭配**上的实践手册。
核心原则：
- **配色讲科学、讲克制**：优先选经过验证的顶刊色板、色盲友好色板或同色系明度梯度，不随手拼高饱和彩虹色。
- **字体完全由用户决定**：衬线、无衬线、罗马体、宋体、黑体、楷体都可以随意换，本 skill 提供快捷预设 + 任意字体指定 + 缺失自动回退三重保障，不把某一种字体强加给用户。

---

## 1. 科研配色原理（为什么有的图看起来「学术高级」，有的「土气刺眼」）

以下原则综合自 Nature Communications 高被引论文 Crameri et al. (2020)《The misuse of colour in science communication》、Crameri (2024)《Choosing Suitable Color Palettes for Accessible and Accurate Science Figures》（Current Protocols）、Okabe & Ito (2008) Color Universal Design (CUD) 以及 Machado et al. (2009) 色觉缺陷模拟模型。

### 1.1 Tint / Tone / Shade（加白、加灰、加黑）的正确分工

| 术语 | 调制方式 | 在架构/流程图里的角色 | 明度参考区间 |
|---|---|---|---|
| **Tint（淡色）** | 主色 + 白色 | **卡片/模块底色（fill）**：浅、干净，衬托深色文字，大面积使用不刺眼 | 明度 L 约 83%~96%（加白 80%~88%） |
| **Tone（柔色）** | 主色 + 灰色 | **过渡模块 / 弱化模块底色**：降低饱和度，做中性层级或对比背景 | 饱和度降低 40%~70% |
| **Shade（深色）** | 主色 + 黑色 | **边框线、描边、连接线（stroke）**：深色细线在白色背景上清晰利落 | 明度 L 约 35%~48% |

> 工程细节：本 skill 的色板不使用半透明叠色（alpha 叠加在白底上容易发灰显脏），而是直接把源色与白色按精确比例混合成**不透明的浅 Tint HEX** 做填充，搭配深色描边，保证在 SVG、LaTeX PDF、PPT 和飞书画板里颜色都干净一致。

### 1.2 色相克制与「少即是多」

- **单图色相控制在 3~5 个以内**：架构图不是柱状图，不需要给每个模块一个不同彩虹色。常见做法是：主色 1 个 + 辅助色 1~2 个（区分少量类别）+ **焦点强调色 1 个**（只给核心创新模块）。
- **焦点预算**：`paper` 范式程序强制全图最多 **2 个强焦点模块**（`focus: true`），避免「全是重点等于没有重点」。
- **深浅顺序有序**：单色梯度配色靠**明度单调变化**传达顺序或层级，而不是靠颜色杂多。

### 1.3 色盲友好与黑白打印可读性

- **色觉缺陷（CVD）普遍性**：约 8% 男性和 0.5% 女性存在色觉缺陷，最常见为红绿色盲（Deuteranopia / Protanopia）。
- **避免三大雷区**：
  1. 避免用「同明度的红 vs 绿」直接区分两类重要模块（如「绿色=成功、红色=失败」紧挨着且无文字/图标说明）——红绿色盲看来两者会糊成同一种黄褐色；
  2. 避免彩虹（jet / rainbow）色图——色带明度不均，会制造不存在的视觉边界，且色盲不可读；
  3. 避免浅黄色细线或小字压在白底上（如 Okabe-Ito 里的 `#F0E442` 浅黄，明度太高，只适合做大块填充）。
- **冗余编码（Redundant Encoding）**：颜色之外同时给视觉线索——`paper` 里的 `style: "aux"` 灰色虚线表示辅助/回流、`verdict` 勾叉符号（✓/✗）表示好坏、文字标签直接写明模块名称。做到「把图片打印成黑白灰也能读懂逻辑」。
- **去色测试（Grayscale Test）**：检验配色是否合格的最简单方法，就是把饱和度降到 0 看灰度图——如果转成灰度后模块层次依然分明，这套配色就是稳健、色盲友好的。

---

## 2. 内置学术配色方案（`paperTheme` 共 18 套 + 任意主色自定义）

在 IR 顶层写 `"paperTheme": "<色板名>"` 即可切换整套配色（支持部分中英文别名；SVG/PNG、LaTeX PDF、PPTX 和飞书原生节点全链路自动同步）。

### 2.1 顶刊与科研经典色板

| `paperTheme` | 中文/别名 | 来源与色卡组成（底色由源色加白淡化，边框加深） | 焦点色 | 最适合的场景 |
|---|---|---|---|---|
| `neurips` | 顶会 pastel | NeurIPS 2025 风格指南 Soft Tech Pastels：浅蓝 `#E6F1FD`、米黄 `#FBF4E4`、薄荷 `#E4F5EC`、淡紫 `#F0ECFA`、浅灰 `#F3F5F7` | 琥珀橙 `#C2610C` | 通用顶会 Figure 1、模型结构、默认稳妥款 |
| `office` | `office-pastel` | FigGenie 统计的顶会常见 Office pastel 蓝/黄/绿/紫/桃 | 暖橘 `#C55A11` | 组会、工程汇报、清爽暖色方法图 |
| `state` | `frozen-trainable` | 训练状态编码：蓝 `#DEEBF7`（可训练）、灰 `#E7E6E6`（冻结），配状态雪花/火焰图标 | 杏橙 `#ED7D31`（新增模块） | 微调 / LoRA / 冻结编码器类模型解剖图 |
| `verdict` | `verdict-contrast` | 对比语义：灰（prior/baseline）vs 蓝（ours），配 ✓/✗ 裁决角标 | 蓝 `#2B5CB8` | Baseline vs Ours 对比、消融对比泳道 |
| `grayscale` | `bw` / `黑白灰`（**已升级为纯正零彩色黑白灰**） | 5 档纯中性灰阶底（白 `#FFFFFF` 到浅灰 `#E5E5E7`），深灰描边 `#52525B`，分区虚线纯灰，**不含任何彩色** | **深墨黑粗框**（`#18181B` 描边 + `#E4E4E7` 底 + 近黑文字） | 黑白打印版论文、学位论文硬指标、极简线框学术风 |
| `nature` | `npg` / `自然` | **Nature（NPG）科研配色**，灵感源自 *Nature Reviews Cancer*（开源包 `ggsci` 的 `npg`）：天青源 `#4DBBD5`、翡翠绿 `#00A087`、藏蓝 `#3C5488`、杏粉 `#F39B7F`、沙棕 `#B09C85` | **NPG 标志朱红**（`#E64B35`） | 材料、生医、物理化学、交叉学科顶刊风；清新又高级的蓝绿+朱红点缀 |
| `science` | `aaas` / `Science` | **Science（AAAS）科技配色**，灵感源自 `ggsci` 的 `aaas` 安全子集（已剔除红绿色盲下 ΔE 接近的蓝紫配对）：靛蓝 `#3B4992`、绿 `#008B45`、青 `#008280`、紫 `#631879`、灰 `#808180` | **AAAS 正红**（`#EE0000`） | 计算机、信息科学、工程科技类论文，偏硬朗理性的蓝红科技感 |
| `jama` | `jama` | **JAMA（美国医学会杂志）配色**，色值源自 `ggsci` `jama`：天蓝 `#00A1D5`、豆绿 `#79AF97`、暖橙 `#DF8F44`、紫灰 `#6A6599`、深青灰 `#374E55`。经 Machado 色盲模型模拟，**在绿色盲、红色盲、蓝黄色盲三种模式下均无颜色混淆** | 砖红 `#B24745`（与蓝明度差大） | **想要顶刊质感又要极致色盲安全**时首选；医学、生科、心理、社科实证 |
| `okabe-ito` | `colorblind` / `色盲友好` | **Okabe–Ito 色盲通用设计色板**（Wong 2011 年发表于 *Nature Methods* 推荐）：天蓝 `#56B4E9`、蓝绿 `#009E73`、橙 `#E69F00`、紫红 `#CC79A7`、深蓝 `#0072B2`（避开白底难读的浅黄做文字） | **朱橙**（`#D55E00`，蓝橙互补，红绿色盲最易分辨） | 国际顶会审稿最广泛认可的色盲友好配色，跨学科通用 |

### 2.2 主题色明度纯度梯度（Monochromatic 单色配色）

「一个主题色配不同明度、纯度」是学术架构图中最显干净、最不容易出错的配色法。本 skill 支持两种方式：

**方式 A：直接用内置的 3 套单色系色板（`paperTheme`）**

| `paperTheme` | 主色 HEX | 效果 |
|---|---|---|
| `mono-blue` | `#1D4ED8` | 深海蓝明度梯度：极浅蓝、浅蓝、中蓝三档明度交替，深海军蓝焦点框，典雅理性 |
| `mono-teal` | `#0F766E` | 青碧明度梯度：浅青到翡翠青的明度层次，清爽干净，适合生科/环境/工程 |
| `mono-violet` | `#6D28D9` | 紫罗兰明度梯度：浅薰衣草紫到紫罗兰层次，适合模型创新模块或神经网络结构 |

- 单色色板的工作原理（与代码实现一致）：
  1. **沿阅读方向由浅入深递进**：未显式指定 `colorRole` 的普通卡片，根据其在画面主阅读方向上的相对位置（横向图看 `x`、纵向图看 `y`）分配到三档明度底色（极浅底 L=94.5% → 中浅底 L=87.5% → 饱满中调底 L=78.5%），形成「左浅右深」或「上浅下深」的自然层次；深字 `#1E293B` 与最深一档底色对比度仍约 9:1（远超 WCAG AA 4.5），清晰可读；
  2. **焦点采用深主色实心块配白字**：`focus: true` 的核心模块使用同色系最深的**深主色填充（L=31%）+ 纯白标题/小注字**（对比度 ≥7:1），周围环绕浅色调卡片时视觉重心极其突出，转印成黑白灰后依然是醒目的深灰块配白字；
  3. **线型辅助编码**：若图中使用 `grad`（梯度/监督流）线，`grayscale` 黑白灰色板下会自动转为深灰点线（`dash: "2 2.5"`）而非橙色，保证黑白灰图 100% 零彩色。

**方式 B：传入任意主题色 HEX，自动生成整套同色系明度纯度色板（无限配色）**

在 IR 顶层写 `"themeColor": "#你的主色HEX"`，或者**直接把 `paperTheme` 写成一个 HEX 色值**（如 `"paperTheme": "#9F1239"`）：

```json
{
  "style": "paper",
  "themeColor": "#9F1239",
  "title": "Research Framework",
  "nodes": [ "... 正常写节点即可，无需逐个指定颜色 ..." ]
}
```

生成规则（`generateMonochromePalette`）：
- 把输入主色转成 HSL（色相 H 保持不变）；
- 自动生成 **5 档不同明度与纯度的底色 Tint**（L=78.5% 中调 ~ 96% 浅底）、**深一号 Shade 描边色**（L=36%~46% 保证边框锐利）、**深主色实心白字焦点块**（focus 填充 L=31%、白字）以及同色系低饱和虚线容器框；
- 若你给的主色本身是灰色系（饱和度 S < 0.12），自动切换成纯灰阶梯度（含深灰实心焦点块白字），不会硬塞彩色进去；
- 支持中文或英文输入色值大小写均可（如 `"9f1239"`、`"#9F1239"` 都能识别）。

> 补充：4 套多色相学术色板（`nature`、`science`、`jama`、`okabe-ito`）在渲染时带有 `multiHue` 规则——对未显式指定 `colorRole` 的普通卡片，按「同一分区内的兄弟模块阅读顺序」依次分配色板里的天蓝/豆绿/藏蓝/暖杏/柔灰等不同色槽（有秩序的相邻异色搭配），从而让 Nature 等经典多色板在架构图里呈现出多色层次，而不是全图一种颜色。

> 用法灵感：填你**学校的校色**、**课题组的代表色**、或者论文主题色（例如深海蓝 `#1E3A8A`、勃艮第酒红 `#9F1239`、墨绿 `#166534`、赭石橙 `#C2410C`），整张图立刻拥有高度统一的专属 VI 气质。

### 2.3 去 AI 味语义双色色板与「颜色对应含义」（v2.10，PaperDraw 方法吸收）

**为什么这 6 套更「去 AI 味」**：它们遵循「色相极少、明度层次多」——一个主色（深描边/中浅底）或一对低饱和起始色 + 暖灰中性色承载 80% 版面，深艳色只落在焦点和语义点缀上；明确避开 AI 默认「紫+青+橙」彩虹配色与「默认软件蓝」。并且**颜色不再按兄弟序号轮换（已去掉 multiHue 彩虹轮换），而是严格对应节点的语义含义**，自动生成的图例直接写明颜色含义：

| `paperTheme`（别名示例） | 起始色对 | 适合的气质与场景 |
|---|---|---|
| `ink-carmine`（`墨黑胭脂` / `ink-carmine`） | 墨黑/暖灰 + 胭脂红 `#B23A48` | 克制冷峻、纸感强，经典计算机系统/硬件架构首图 |
| `midnight-copper`（`午夜蓝铜`） | 午夜蓝 `#28435E` + 铜色 `#B5672D` | 沉稳工程感，容错/网络/芯片/系统流水线首选（本轮实测图同款） |
| `forest-ochre`（`森林赭石`） | 森林绿 `#2F5B47` + 赭石 `#AE7E2B` | 自然温厚，生物医学、生态、材料与交叉学科 |
| `slate-ultramarine`（`板岩群青`） | 板岩蓝 + 群青 `#3D57A6` + 一点柔黄 `#B8942E` | 干净学术蓝，模型方法结构图（不艳俗） |
| `earth-wine`（`土棕酒红`） | 土棕 `#6B5447` + 酒红 `#8E2D43` | 人文社科、管理科学、社科实证框架 |
| `charcoal-vermilion`（`炭灰朱砂`） | 炭灰 `#3F4644` + 朱砂 `#C45034` | 高对比黑白灰点缀朱砂，国风/工业设计/批判性对比 |

**语义色与颜色含义对应表**（写 `paperTheme: "midnight-copper"` 等 6 套或 `nature` / `science` / `jama` / `okabe-ito` 时自动生效）：

| 语义角色 `colorRole` | 自动识别的典型模块关键词 | 颜色倾向 | 图例文字（中文标题/中文节点时） |
|---|---|---|---|
| `focus` | `focus: true`、核心创新模块 | 色板强调色浅底+深边 | 核心贡献模块 |
| `fault` | `Panic`、`Crash`、`Fatal`、不可纠正、崩溃、异常状态 | 柔和砖红底 `#F8E8E4` | 异常 / 故障状态 |
| `recovery` | `Offlining`、`隔离`、`离线`、`恢复`、`保护`、`修复`（**动作优先于故障名词**，如 `SIGBUS 隔离` 归此类） | 柔和灰绿底 `#E5F1EB` | 恢复 / 保护动作 |
| `loss` | `Loss`、`损失`、`监督`、`BCE`、`KL div` | 柔和暖杏底 | 损失 / 监督信号 |
| `baseline` | `Baseline`、`Prior`、`frozen`、基线、冻结、传统方法 | 中性暖灰 | 基线 / 已有方法 |
| `input` | `Input`、`输入`、`原始`、`source` | 中性米灰 | 输入 / 原始数据 |
| `process`（默认） | 分类器/检测/监控等常规模块（即使名字含 `Fault` 如 `Fault Classifier` 也不会误判为故障红） | 色板主色浅底（一个主色！） | （不单独占图例，由主流程实线图例说明） |

### 2.4 按场景快速选色速查

- 想最稳妥、像经典 CS 顶会图 → `neurips` 或 `mono-blue`
- 想要黑白灰极简、打印绝对安全 → `grayscale`（纯正黑白灰，深墨黑焦点）
- 想要 Nature 那种清新高级的科研味 → `nature`（天青/翡翠/藏蓝 + 朱红焦点）
- 想要硬朗科技感、蓝红对比 → `science`
- 担心色盲审稿人看不清、或者跨医学生科 → `jama`（三色盲全通过）或 `okabe-ito`（最经典色盲安全）
- 学校/项目有指定主题色 → `themeColor: "<你的HEX>"` 或 `mono-*`
- 注意：`grayscale`（`paperTheme`）是黑白灰配色，**不要**和 `paperTheme` 之外的通用 `palette: "graphite"` 混淆；通用图（非 paper）的黑白灰需求用 `style: "paper", paperTheme: "grayscale"` 效果最纯粹。

---

## 3. 字体完全由用户决定：三种实践方式

本 skill 对字体**不设审美强制**——你喜欢无衬线黑体就用黑体，喜欢宋体/Times 就用宋体/Times，喜欢楷体也可以配楷体。有三种方式任选：

### 方式 1：图跟随论文正文模板字体（LaTeX 投稿最推荐，零配置）

直接使用本 skill 生成的 **`figure.tex`**，在论文里 `\input{figure.tex}`：

- `figure.tex` 是一个纯 `\begin{tikzpicture}...\end{tikzpicture}` 片段，**内部没有任何 `\setmainfont` / `\usepackage{helvet}` 字体硬编码**；
- 因此你在论文 preamble 里设置什么字体（无论是期刊模板的 Times、学校模板的宋体+TNR，还是你自己装的字体），图里的文字就自动用什么字体；公式全部是原生 `$...$`，跟随论文的数学字体；
- 适合「希望插图与正文 100% 同字体」的投稿场景。

### 方式 2：快捷预设（`fontFamily` 写预设名）

作用于独立编译出的 `figure.pdf` 和 `figure-300dpi.png`。在 IR 写 `"fontFamily": "<预设名>"` 或 CLI 传 `--font-family <预设名>`：

| `fontFamily` | 西文/数字 | 中文 | 公式 |
|---|---|---|---|
| `"sans"` | Arial（无则回退 Helvetica / TeX Gyre Heros） | 微软雅黑 `Microsoft YaHei`（无则回退 Noto Sans CJK） | LaTeX 原生衬线斜体数学 |
| `"campus"` | Times New Roman（无则回退 TeX Gyre Termes） | 微软雅黑 `Microsoft YaHei` | LaTeX 原生数学 |
| `"academic"` | XITS（无则回退 Times New Roman） | 宋体 `SimSun` | XITS Math（`unicode-math`） |
| `"times"` | Times New Roman（无则回退 TeX Gyre Termes） | 宋体 `SimSun` | LaTeX 原生数学 |
| `"lexend"` / `"Lexend"`（v2.10 自带） | **Lexend**（现代人文几何无衬线，专为阅读清晰度设计，顶会配图干净清爽） | 微软雅黑 `Microsoft YaHei`（也可写对象指定宋体） | LaTeX 原生衬线数学（或 `math` 指定） |
| `"roboto-serif"` / `"Roboto Serif"`（v2.10 自带） | **Roboto Serif**（现代编辑衬线，笔画利落） | 宋体 `SimSun` 或 `Noto Serif CJK SC` | LaTeX 原生衬线数学 |

> **自带开源字体优势**：`Lexend` 与 `Roboto Serif` 的 TTF 文件已随本 skill 打包在 `assets/fonts/paperdraw/`（SIL OFL 1.1 许可），LaTeX 编译用 fontspec 按文件路径直接加载，**即使本机 Windows 系统没装这两个字体也能直接编译出 PDF**（这一点比写系统字体名更稳！跨机器拷到别的电脑跑本 skill 同样出同款字）；字体为西文字体，中文按对象 `fontFamily: { "latin": "Lexend", "cjk": "Microsoft YaHei" }` 搭配你最顺眼的中文。

另外也保留了打包色板+字体的快捷套餐 `academicPreset`（`neurips-sans` / `campus-tnr-hei` / `academic-serif` / `classic-times`，见 `SKILL.md`），懒得单独选色板和字体时可直接用；一旦用户单独指定了 `paperTheme` 或 `fontFamily`，始终以用户指定为准。

### 方式 3：任意字体自由搭配（`fontFamily` 传对象，或 CLI 指定中西文字体名）

当预设不满足你的审美时，**直接指定你想用的字体名**：

- **在 IR 里写对象**（键名支持 `latin`/`en`、`cjk`/`zh`）：

  ```json
  {
    "style": "paper",
    "themeColor": "#1D4ED8",
    "fontFamily": { "latin": "Times New Roman", "cjk": "KaiTi", "math": "default" }
  }
  ```

  - `math` 可选 `"default"`（标准 LaTeX 数学字体，兼容性最好）或 `"xits"`（XITS Math 数学字体）。
- **在命令行里直接传参**（无需改 IR）：

  ```bash
  node scripts/build-diagram.mjs ir.json --out-dir ./out --font-latin "Times New Roman" --font-cjk "KaiTi"
  # 或换无衬线组合：
  node scripts/build-diagram.mjs ir.json --out-dir ./out --font-latin "Arial" --font-cjk "Microsoft YaHei"
  ```

**常用字体英文名对照（`fontspec` 请用英文内部名或文件名，识别最稳）**：

| 类型 | 字体中文名 | 填写的英文名字符串 | 说明 |
|---|---|---|---|
| 中文 | 宋体 | `SimSun` | Windows 自带，正式文档经典正文宋体 |
| 中文 | 黑体 | `SimHei` | Windows 自带，传统黑体标题 |
| 中文 | 微软雅黑 | `Microsoft YaHei` | Windows 自带，现代屏幕黑体，笔画清晰 |
| 中文 | 楷体 | `KaiTi` | Windows 自带，手写楷体风格（已实测编译可用） |
| 中文 | 仿宋 | `FangSong` | Windows 自带，公文/部分学报常用 |
| 中文 | 华文宋体 | `STSong` | Windows 常见，字面较宽的宋体 |
| 西文 | Times New Roman | `Times New Roman` | 经典罗马体 |
| 西文 | Arial | `Arial` | Windows 自带经典无衬线 |
| 西文 | Calibri / Cambria / Georgia | `Calibri` / `Cambria` / `Georgia` | Office 常见字体 |
| 跨平台开源（TeX 树自带，**Overleaf 也直接可用**） | TeX Gyre Termes（Times 克隆） | `TeX Gyre Termes` | 换电脑/传 Overleaf 不会因缺字体回退 |
| 跨平台开源（TeX 树自带） | TeX Gyre Heros（Helvetica 克隆） | `TeX Gyre Heros` | 跨平台无衬线首选之一 |
| 跨平台开源（TeX 树自带） | XITS / XITS Math | `XITS` | Times 风格开源衬线及配套数学字体 |

**字体找不到怎么办（自动回退 + 真实字体名回报，绝不硬报错中断出图）**：
- 所有字体设置都用 LaTeX 内置 `\IfFontExistsTF` 检测：**如果你指定的字体在当前电脑上没安装，程序不会报错崩溃，而是自动回退到安全字体**（西文回退 Times New Roman / Latin Modern Roman，中文回退宋体）继续把图出完；
- 编译返回结果里的 **`pdf.resolvedMainFont`** 字段会如实报告本次编译实际生效的西文字体（例如 `"Arial/OT:..."` 或 `"Times New Roman/OT:..."`）——Agent 和你都能据此一眼核对指定字体有没有真的生效；
- 出图后也可看 `figure-preview.png` 或 `figure-300dpi.png` 目检字形。

### 飞书协同时的字体边界（务必知悉）

把图转换写入飞书画板时，普通文字在飞书后端固定使用 Noto Sans SC 黑体（飞书 OpenAPI 不支持 `font-family`），只有独立的矢量 `math` 公式保持矢量衬线轮廓。因此：
- **注重字体美观的最终稿**：用本地 `figure.pdf`、`\input{figure.tex}` 或 `diagram.pptx`（PPT 里文字自由改字体）；
- **飞书画板**：用于团队在线拖动改结构、改文案的协同草稿板。

---

## 4. 参考的开源项目、文献与实用工具（拓展阅读与互补工具）

以下资源均来自公开论文或开源社区，本 skill 吸收其配色色值事实、设计原则或方法思路：

1. **`ggsci`（R 包，GitHub: `nanxstats/ggsci`）**
   - 地址：`https://github.com/nanxstats/ggsci`；色值表 `R/palettes.R`；文档 `https://nanx.me/ggsci/`（作者 Nan Xiao，GPL-3.0 许可）。
   - 说明：收录了 NPG（Nature 系）、AAAS（Science 系）、Lancet、NEJM、JAMA、JCO、UCSCGB 等顶刊离散色板。本 skill 的 `nature`、`science`、`jama` 参考了其公开色值数据（HEX 色值属于事实数据，本 skill 自行实现 tint 淡化与卡片映射代码，未复制其 GPL 代码）。
2. **Okabe & Ito (2008) Color Universal Design (CUD) 与 Bang Wong (2011)**
   - Bang Wong (2011), *Points of view: Color blindness*, **Nature Methods** 8, 441：`https://www.nature.com/articles/nmeth.1618`（Wong 提出的色盲安全 8 色组合与 Okabe-Ito 色板同源）。
   - Okabe-Ito 官方色值页：`https://jfly.uni-koeln.de/color/`（色板也可在 `https://www.labcanvas.com/zh/tools/palettes` 查看色盲与灰度模拟效果）。
3. **色盲与顶刊配色在线核查工具 SciFig Journal Palettes**
   - 地址：`https://scifig.org/zh/figure-color-palettes/journal-styles`
   - 价值：汇总 Nature(NPG)、Science(AAAS)、Lancet、JAMA、JCO、BMJ、Frontiers 的 HEX 色值，并附基于 Machado et al. (2009) 模型的色盲色差 ΔE 检测与「更安全子集」筛选（JAMA 在三种色盲模拟下全部通过这一结论即来自该类色盲核查）。
4. **Scientific colour maps 与 `scico`（Fabio Crameri 等）**
   - 论文：Crameri et al. (2020), *The misuse of colour in science communication*, **Nature Communications** 11, 5444：`https://www.nature.com/articles/s41467-020-19160-7`
   - Crameri (2024), *Choosing Suitable Color Palettes for Accessible and Accurate Science Figures*, **Current Protocols** 4, e1126：`https://currentprotocols.onlinelibrary.wiley.com/doi/full/10.1002/cpz1.1126`
   - 色图工具：`https://www.fabiocrameri.ch/colourmaps/` 及 R 包 `scico`（`https://github.com/thomasp85/scico`）。特别适合数值顺序型热力图、连续数值映射参考（viridis、cividis、batlow 等感知均匀色图）。
5. **ColorBrewer 2.0（Cynthia Brewer）**
   - 地址：`https://colorbrewer2.org/`。经典离散/顺序/发散分类配色工具，支持勾选「色盲安全（colorblind safe）」「仅黑白打印可用（print friendly）」筛选。适合论文多分类图例配色参考。
6. **`lcpmgh/colors`（中文开源「科研绘图配色推荐器」）**
   - GitHub：`https://github.com/lcpmgh/colors`。MIT 许可的 R Shiny 配色推荐小工具，内置多篇「跟着顶刊学科研绘图」教程配色（含 RGB 与 HEX），带中文预览界面，适合人工挑选色卡。
7. **`SciencePlots`（Python matplotlib 期刊样式开源库）**
   - GitHub：`https://github.com/garrettj403/SciencePlots`。专为论文**数据图**（实验折线图、消融柱状图、误差棒图、散点图）设计的 IEEE / Nature / Science 排版样式包。
   - 与本 skill 的分工：**模型架构图、方法流程图、技术路线图用本 skill（`paper` 范式）**；**实验数值折线图/柱状图建议用 `SciencePlots`**，两者在论文中搭配使用时，可以从本文档第 2 节选同一套色板 HEX 填进 matplotlib 的 `color` 参数，保证整篇论文插图配色统一！


### 工程级可读性保障（经真实四重门禁实测打磨）

- **任意主色的白字焦点对比度自适应（重要）**：HSL 的明度 L 不等于人眼感知的 WCAG 相对亮度——例如青绿 `#0F766E` 在 `L=0.31` 时白字对比度仅 3.46。`generateMonochromePalette` 内置 `ensureDarkFocusFill`，保持色相 H 不变自动下调明度，确保焦点深主色块对白字的 WCAG 对比度 **≥6.2:1**（实测蓝、酒红、青绿、紫、灰、亮黄、亮绿、红、青、粉 10 组主色，焦点字对比度均在 6.2~12.1:1）。
- **中调底色小注色对比度保障**：单色色板中调底色（`mint` L=78.5%）上的小注使用深墨蓝灰 `#273549` 而非普通浅灰，使其在所有色相下对比度均 ≥5.89:1（远超 WCAG AA 4.5 和本地四重门禁 ≥4.2 的标准）。
- **严格 R=G=B 纯中性灰**：`grayscale` 的底色、描边、容器框线全部使用严格 R=G=B 的中性灰（不用 Tailwind zinc 中带蓝偏的 `#52525B`），全图包括 `grad` 梯度/反馈线在内 100% 零彩色，黑白打印与色盲审阅绝对安全。
- **所有色板分配逻辑会同步到全链路**：本地 SVG/PNG、LaTeX 矢量 PDF（`figure.pdf`）、原生 PPTX（`diagram.pptx`）、飞书原生可编辑节点（`diagram.openapi.json`）均读取同一份色板配置（`customPalette` 会持久化到 `layout.json`，后续换会场重导出 `export-publication.mjs` 也自动继承配色）。