# export-vsdx.ps1 — v2.15 原生可编辑 .vsdx（Visio COM 16.0）导出：容器/卡片/角标/连线/母线全部为原生 Shape
# 坐标：layout 为 px（顶左原点、y 向下）；Visio 为英寸（底左原点、y 向上），脚本内统一换算。
# 输入：layout.json（UTF-8）；参数可由 -ConfigJson 指定的临时 JSON 提供，避免中文走命令行编码。
# 参数：
#   -LayoutJson <path>   layout.json 路径
#   -OutVsdx <path>      输出 .vsdx 路径
#   -OutPng <path>       可选，预览 PNG 导出路径
#   -WidthPt <double>    目标版心宽 pt（默认 415）；高度按 layout 宽高比换算
#   -Force               覆盖已存在的 .vsdx / .png
#   -ConfigJson <path>   临时配置 JSON（字段同上，覆盖显式参数）
param(
  [string]$LayoutJson = "",
  [string]$OutVsdx = "",
  [string]$OutPng = "",
  [double]$WidthPt = 415,
  [switch]$Force,
  [string]$ConfigJson = ""
)

$ErrorActionPreference = "Stop"
$warnings = New-Object System.Collections.Generic.List[string]

# 1. 读取临时配置 JSON（UTF-8），覆盖显式参数
if ($ConfigJson -and (Test-Path -LiteralPath $ConfigJson)) {
  $cfg = Get-Content -Raw -Encoding UTF8 $ConfigJson | ConvertFrom-Json
  if ($cfg.layoutPath) { $LayoutJson = [string]$cfg.layoutPath }
  if ($cfg.outVsdx) { $OutVsdx = [string]$cfg.outVsdx }
  if ($cfg.outPng) { $OutPng = [string]$cfg.outPng }
  if ($cfg.widthPt) { $WidthPt = [double]$cfg.widthPt }
  if ($cfg.force -eq $true) { $Force = [switch]$true }
}

if (-not $LayoutJson -or -not (Test-Path -LiteralPath $LayoutJson)) {
  [Console]::Out.WriteLine((@{ ok = $false; reason = "layout.json not found: $LayoutJson" } | ConvertTo-Json -Compress))
  exit 2
}
if (-not $OutVsdx) {
  [Console]::Out.WriteLine((@{ ok = $false; reason = "OutVsdx is required" } | ConvertTo-Json -Compress))
  exit 2
}

# 2. 读取 layout.json（UTF-8，避免中文乱码）
$layout = Get-Content -Raw -Encoding UTF8 $LayoutJson | ConvertFrom-Json

$nodes = @($layout.nodes)
$containers = @($layout.containers)
$edges = @($layout.edges)
$busBars = @($layout.busBars)
$palette = $layout.palette
$zones = @()
if ($palette -and $palette.zones) { $zones = @($palette.zones) }

# 3. 页面尺寸换算：layout px -> pt -> inch（Visio ResultIU 为英寸）
$layoutW = if ($layout.width) { [double]$layout.width } else { 1200 }
$layoutH = if ($layout.height) { [double]$layout.height } else { 800 }
# 若 layout 自带宽高与节点 bbox 不一致，按 bbox 自适应兜底
$bboxX = 1e9; $bboxY = 1e9; $bboxX2 = -1e9; $bboxY2 = -1e9
foreach ($n in $nodes) {
  $bboxX = [Math]::Min($bboxX, [double]$n.x); $bboxY = [Math]::Min($bboxY, [double]$n.y)
  $bboxX2 = [Math]::Max($bboxX2, [double]($n.x + $n.w)); $bboxY2 = [Math]::Max($bboxY2, [double]($n.y + $n.h))
}
foreach ($c in $containers) {
  $bboxX = [Math]::Min($bboxX, [double]$c.x); $bboxY = [Math]::Min($bboxY, [double]$c.y)
  $bboxX2 = [Math]::Max($bboxX2, [double]($c.x + $c.w)); $bboxY2 = [Math]::Max($bboxY2, [double]($c.y + $c.h))
}
$bboxW = [Math]::Max(1, $bboxX2 - $bboxX)
$bboxH = [Math]::Max(1, $bboxY2 - $bboxY)
$usedW = [Math]::Max($layoutW, $bboxW)
$usedH = [Math]::Max($layoutH, $bboxH)
$scalePt = $WidthPt / $usedW
$heightPt = $usedH * $scalePt * 1.06
$pageWInch = $WidthPt / 72.0
$pageHInch = $heightPt / 72.0
# 卡片字号随目标版心宽自适应：word-a4 415pt 对应约 7.5pt（低于 TikZ labelPt 8.5，给 Visio 较宽的中英混排留余量），避免固定 10pt 把两行小注撑出框
$cardPt = [Math]::Max(6.0, [Math]::Min(10.0, $WidthPt * (7.5 / 415.0)))
$zoneTitlePt = [Math]::Min(11.0, $cardPt + 2.0)

function Convert-Hex([string]$hex, [string]$fallback) {
  $h = [string]$hex
  if ($h -match '^#?[0-9a-fA-F]{6}$') { return $h.TrimStart('#') }
  return $fallback
}
function RgbFormula([string]$hex, [string]$fallback) {
  $h = Convert-Hex $hex $fallback
  $r = [Convert]::ToInt32($h.Substring(0, 2), 16)
  $g = [Convert]::ToInt32($h.Substring(2, 2), 16)
  $b = [Convert]::ToInt32($h.Substring(4, 2), 16)
  return "RGB($r,$g,$b)"
}

function Get-CardStyle($n) {
  if ($n.focus) { return @{ fill = "#FBE5D6"; stroke = "#C55A11"; text = "#7C2D12"; note = "#9A3412" } }
  $raw = "$($n.label) $($n.note) $($n.badge)"
  if ($raw -match 'panic|fatal|SIGBUS|崩溃|致命|不可纠正|uncorrectable') { return @{ fill = "#F8E8E4"; stroke = "#B25242"; text = "#4A1B14"; note = "#6B3228" } }
  if ($raw -match 'offlin|isolat|recover|protect|guard|离线|隔离|恢复|保护|修复|规避') { return @{ fill = "#E5F1EB"; stroke = "#3E7B5F"; text = "#163B2B"; note = "#2D5744" } }
  return @{ fill = "#EDF1F5"; stroke = "#28435E"; text = "#1E293B"; note = "#475569" }
}

# px 坐标 -> Visio 英寸（y 翻转）
function To-InchX([double]$px) { return $px * $scalePt / 72.0 }
function To-InchY([double]$py, [double]$phPx) { return $pageHInch - ($py + $phPx) * $scalePt / 72.0 }
# 透明覆盖文本框：无填充、无边框，不遮挡下层卡片文字
function Set-OverlayTransparent($sh) {
  $sh.CellsU("FillPattern").ResultIU = 0
  $sh.CellsU("LinePattern").ResultIU = 0
}

$shapeCount = 0
$edgeCount = 0
$waypointCount = 0
$app = $null; $doc = $null
try {
  $app = New-Object -ComObject Visio.Application
  $app.Visible = $false
  try { $app.AlertResponse = 7 } catch { $warnings.Add("AlertResponse 抑制失败: $($_.Exception.Message)") }

  $doc = $app.Documents.Add("")
  $page = $doc.Pages.Item(1)
  $page.PageSheet.CellsU("PageWidth").ResultIU = $pageWInch
  $page.PageSheet.CellsU("PageHeight").ResultIU = $pageHInch

  # 标题文本框
  if ($layout.title) {
    $t = $page.DrawRectangle(0.0, $pageHInch - 0.35, [Math]::Min(4.5, $pageWInch), $pageHInch)
    $t.Text = [string]$layout.title
    Set-OverlayTransparent $t
    $t.CellsU("Char.Size").ResultIU = 13 / 72.0
    $t.CellsU("Char.Style").ResultIU = 1
    $t.CellsU("Para.HorzAlign").ResultIU = 0
    $t.CellsU("VerticalAlign").ResultIU = 1
    $shapeCount += 1
  }

  # 容器：虚线淡色分区框
  foreach ($c in $containers) {
    $ci = if ($c.colorIndex) { [int]$c.colorIndex } else { 0 }
    $zone = if ($zones.Count -gt $ci) { $zones[$ci] } elseif ($zones.Count -gt 0) { $zones[0] } else { $null }
    $zFill = if ($zone) { $zone.fill } else { "#FFFFFF" }
    $zStroke = if ($zone) { $zone.stroke } else { "#9AA7BD" }
    $x1 = To-InchX ([double]$c.x)
    $x2 = To-InchX ([double]($c.x + $c.w))
    $y2 = To-InchY ([double]$c.y) ([double]0)
    $y1 = To-InchY ([double]($c.y + $c.h)) ([double]0)
    $box = $page.DrawRectangle($x1, $y1, $x2, $y2)
    $box.CellsU("Rounding").ResultIU = 0.06
    $box.CellsU("FillForegnd").Formula = RgbFormula $zFill "FFFFFF"
    $box.CellsU("LineColor").Formula = RgbFormula $zStroke "9AA7BD"
    $box.CellsU("LinePattern").ResultIU = 2
    $box.CellsU("LineWeight").ResultIU = 0.012
    $box.Text = [string]$c.label
    $box.CellsU("Char.Size").ResultIU = $zoneTitlePt / 72.0
    $box.CellsU("Char.Style").ResultIU = 1
    $box.CellsU("Para.HorzAlign").ResultIU = 0
    $box.CellsU("VerticalAlign").ResultIU = 0
    $box.CellsU("Char.Color").Formula = RgbFormula $(if ($zone) { $zone.bar } else { "#4B5C75" }) "4B5C75"
    $shapeCount += 1
  }

  # 卡片节点
  foreach ($n in $nodes) {
    $style = Get-CardStyle $n
    $x1 = To-InchX ([double]$n.x)
    $x2 = To-InchX ([double]($n.x + $n.w))
    $y2 = To-InchY ([double]$n.y) ([double]$n.h)
    $y1 = To-InchY ([double]($n.y + $n.h)) ([double]$n.h)
    $box = $page.DrawRectangle($x1, $y1, $x2, $y2)
    $box.CellsU("Rounding").ResultIU = 0.06
    $box.CellsU("FillForegnd").Formula = RgbFormula $style.fill "EDF1F5"
    $box.CellsU("LineColor").Formula = RgbFormula $style.stroke "28435E"
    $box.CellsU("Char.Color").Formula = RgbFormula $style.text "1E293B"
    $box.CellsU("Char.Size").ResultIU = $cardPt / 72.0
    $box.CellsU("Para.HorzAlign").ResultIU = 1
    $box.CellsU("VerticalAlign").ResultIU = 1
    $box.CellsU("LeftMargin").ResultIU = 0.035
    $box.CellsU("RightMargin").ResultIU = 0.035
    $box.CellsU("TopMargin").ResultIU = 0.02
    $box.CellsU("BottomMargin").ResultIU = 0.02
    $plainMath = if ($n._plainMath) { [string]$n._plainMath } else { "" }
    $textParts = @([string]$n.label)
    if ($plainMath) { $textParts += $plainMath }
    if ($n.note) { $textParts += [string]$n.note }
    $box.Text = $textParts -join "`n"
    $shapeCount += 1

    # 角标：独立文本框，右上角
    if ($n.badge) {
      $badgeX2 = $x2 - 0.06
      $badgeX1 = $badgeX2 - 0.7
      $badgeY2 = To-InchY ([double]$n.y) ([double]0)
      $badgeY1 = $badgeY2 - 0.22
      $badge = $page.DrawRectangle($badgeX1, $badgeY1, $badgeX2, $badgeY2)
      $badge.Text = [string]$n.badge
      Set-OverlayTransparent $badge
      $badge.CellsU("Char.Size").ResultIU = 8.5 / 72.0
      $badge.CellsU("Char.Style").ResultIU = 1
      $badge.CellsU("Char.Color").Formula = RgbFormula $style.note "475569"
      $badge.CellsU("Para.HorzAlign").ResultIU = 2
      $badge.CellsU("VerticalAlign").ResultIU = 1
      $shapeCount += 1
    }
  }

  # 连线：1D 折线 + 箭头
  foreach ($e in $edges) {
    $pts = @($e.points)
    if ($pts.Count -lt 2) { $warnings.Add("edge $($e.id) 折点不足，跳过"); continue }
    $arr = New-Object System.Collections.Generic.List[double]
    foreach ($p in $pts) {
      $arr.Add([double]$p[0] * $scalePt / 72.0)
      $arr.Add($pageHInch - [double]$p[1] * $scalePt / 72.0)
    }
    $line = $page.DrawPolyline($arr.ToArray(), 8)
    $isAux = ($e.style -eq "aux" -or $e.style -eq "grad")
    $line.CellsU("EndArrow").ResultIU = 4
    $line.CellsU("EndArrowSize").ResultIU = 2
    if ($isAux) {
      $line.CellsU("LineColor").Formula = "RGB(100,116,139)"
      $line.CellsU("LinePattern").ResultIU = 2
    } else {
      $line.CellsU("LineColor").Formula = "RGB(51,65,85)"
      $line.CellsU("LinePattern").ResultIU = 1
    }
    $line.CellsU("LineWeight").ResultIU = 0.014
    $waypointCount += $pts.Count
    $edgeCount += 1

    # 边标签：有 labelBox 用 labelBox，否则取折线中点
    if ($e.label) {
      if ($e.labelBox) {
        $lb = $e.labelBox
        $lx1 = To-InchX ([double]$lb.x)
        $lx2 = To-InchX ([double]($lb.x + $lb.w))
        $ly2 = To-InchY ([double]$lb.y) 0
        $ly1 = $ly2 - 0.22
      } else {
        $mid = $pts[[Math]::Floor($pts.Count / 2)]
        $lx1 = To-InchX ([double]$mid[0] - 0.2)
        $lx2 = To-InchX ([double]$mid[0] + 0.2)
        $ly2 = $pageHInch - [double]$mid[1] * $scalePt / 72.0
        $ly1 = $ly2 - 0.22
      }
      $lbl = $page.DrawRectangle($lx1, $ly1, $lx2, $ly2)
      $lbl.Text = [string]$e.label
      Set-OverlayTransparent $lbl
      $lbl.CellsU("Char.Size").ResultIU = 8.5 / 72.0
      $lbl.CellsU("Char.Color").Formula = "RGB(51,65,85)"
      $lbl.CellsU("Para.HorzAlign").ResultIU = 1
      $lbl.CellsU("VerticalAlign").ResultIU = 1
      $shapeCount += 1
    }
  }

  # 母线：无箭头细折线
  $bi = 0
  foreach ($b in $busBars) {
    $pts = @($b.points)
    if ($pts.Count -lt 2) { continue }
    $arr = New-Object System.Collections.Generic.List[double]
    foreach ($p in $pts) {
      $arr.Add([double]$p[0] * $scalePt / 72.0)
      $arr.Add($pageHInch - [double]$p[1] * $scalePt / 72.0)
    }
    $bus = $page.DrawPolyline($arr.ToArray(), 8)
    $bus.CellsU("EndArrow").ResultIU = 0
    $bus.CellsU("LineColor").Formula = "RGB(124,135,152)"
    $bus.CellsU("LineWeight").ResultIU = 0.012
    $waypointCount += $pts.Count
    $bi += 1
  }

  # 预览 PNG（Page.Export 默认分辨率偏低，如实计入摘要）
  $pngExported = $false
  if ($OutPng) {
    if ((Test-Path -LiteralPath $OutPng) -and $Force) { Remove-Item -LiteralPath $OutPng -Force }
  }

  # 落盘 .vsdx
  if ((Test-Path -LiteralPath $OutVsdx) -and $Force) { Remove-Item -LiteralPath $OutVsdx -Force }
  $doc.SaveAs($OutVsdx)

  if ($OutPng) {
    $page.Export($OutPng)
    $pngExported = Test-Path -LiteralPath $OutPng
  }

  $summary = [ordered]@{
    ok = $true
    outVsdx = $OutVsdx
    outPng = if ($OutPng) { $OutPng } else { $null }
    pngExported = $pngExported
    widthPt = [Math]::Round($WidthPt, 2)
    heightPt = [Math]::Round($heightPt, 2)
    pageWInch = [Math]::Round($pageWInch, 4)
    pageHInch = [Math]::Round($pageHInch, 4)
    shapeCount = $shapeCount
    edgeCount = $edgeCount
    waypointCount = $waypointCount
    warnings = @($warnings)
  }
  [Console]::Out.WriteLine(($summary | ConvertTo-Json -Compress))
} catch {
  $fatal = $_.Exception.Message
  [Console]::Out.WriteLine((@{ ok = $false; reason = $fatal; warnings = @($warnings) } | ConvertTo-Json -Compress))
  exit 1
} finally {
  if ($doc) { try { $doc.Close() } catch {} }
  if ($app) { try { $app.Quit() } catch {} }
  if ($app) { try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($app) | Out-Null } catch {} }
}
