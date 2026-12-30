#!/usr/bin/env node
// test-spine.mjs — 主干总线布局（Spine-Bus）专项测试 + 新门禁（叠线/箭头遮挡/母线连接）红测试
// 用法：node tests/test-spine.mjs [--skip-whiteboard-cli] [--out-dir <dir>]
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const { buildDiagram } = await import(pathToFileURL(path.join(SK, "scripts", "build-diagram.mjs")).href);
const { verifySvg } = await import(pathToFileURL(path.join(SK, "scripts", "verify-geometry.mjs")).href);

async function main() {
  const args = process.argv.slice(2);
  const skipWb = args.includes("--skip-whiteboard-cli");
  const oi = args.indexOf("--out-dir");
  const outDir = oi >= 0 ? path.resolve(args[oi + 1]) : path.join(os.tmpdir(), `fbs-spine-tests-${Date.now()}`);
  fs.mkdirSync(outDir, { recursive: true });

  let allOk = true;
  const greenReports = [];

  // 1. 绿测试：README 工作原理中英文 IR 在 spine-bus 下四重门禁全过、主轴零偏移、零交叉
  for (const name of ["how-it-works", "how-it-works-en"]) {
    const ir = JSON.parse(fs.readFileSync(path.join(SK, "docs", "examples", `${name}.ir.json`), "utf8"));
    const sub = path.join(outDir, name);
    const res = await buildDiagram(ir, { outDir: sub, skipWhiteboardCli: skipWb, maxAttempts: 3 });
    const L = JSON.parse(fs.readFileSync(path.join(sub, "layout.json"), "utf8"));
    const dev = L.spineMeta ? L.spineMeta.maxDeviation : -1;
    const cross = res.layoutMetrics ? res.layoutMetrics.crossings : -1;
    const gWarn = res.gates ? res.gates.geometry.warnings : -1;
    const ok = res.ok && dev === 0 && cross === 0 && gWarn === 0;
    if (!ok) allOk = false;
    greenReports.push({ name, svgPath: path.join(sub, "diagram.svg"), layout: L, ok });
    console.log(`${ok ? "PASS" : "FAIL"} spine ${name} | ok=${res.ok} maxDeviation=${dev} crossings=${cross} warnings=${gWarn} engine=${res.engine}`);
  }

  // 2. 新门禁红测试：构造必须被拦截的坏样本
  const baseSvg = fs.readFileSync(greenReports[0].svgPath, "utf8");
  const baseLayout = greenReports[0].layout;
  const redCases = [
    {
      name: "R-S1 箭头被后绘制的不透明胶囊块遮住",
      expect: "dom-arrow-occluded",
      mutate: (svg) => {
        // 找一个箭头中心，在其上方（后绘制）放一个不透明大矩形盖住它
        const m = svg.match(/<polygon data-arrow-for="([^"]+)" points="([^"]+)"/);
        const pts = m[2].trim().split(/\s+/).map((s) => s.split(",").map(Number));
        const cx = (pts[0][0] + pts[1][0] + pts[2][0]) / 3, cy = (pts[0][1] + pts[1][1] + pts[2][1]) / 3;
        return svg.replace("</svg>", `  <rect x="${cx - 30}" y="${cy - 20}" width="60" height="40" fill="#FFFFFF" stroke="#CBD5E1"/>\n</svg>`);
      },
    },
    {
      name: "R-S2 两条连线重叠一段（画板叠线）",
      expect: "overlapping-segments",
      mutate: (svg) => {
        // 复制第一条连线并平移 0px（完全重合）
        const m = svg.match(/<polyline data-connector="([^"]+)"[^>]*points="([^"]+)"[^>]*>/);
        const clone = `<polyline data-connector="evil_overlap" data-from="none_a" data-to="none_b" points="${m[2]}" fill="none" stroke="#3B7BE0" stroke-width="2.5"/>\n  <polygon data-arrow-for="evil_overlap" points="1,1 2,2 3,1" fill="#3B7BE0"/>`;
        return svg.replace("</svg>", `  ${clone}\n</svg>`);
      },
    },
    {
      name: "R-S3 分配支线起点悬空未接母线",
      expect: "bus-branch-off-bus",
      mutate: (svg) => svg.replace('data-from-bus="1" points="', 'data-from-bus="1" points="999,999 '), // 首点移到 999,999 且长度断掉 → 改为整体平移首点
    },
  ];
  // R-S3 精确：把分配支线首点沿垂直方向拉离母线 50px（保持垂直正交，但不再接触母线 y 坐标）
  redCases[2].mutate = (svg) => {
    return svg.replace(/(<polyline data-connector="[^"]+"[^>]*data-from-bus="1" points=")([\d.]+),([\d.]+) ([\d.]+),([\d.]+)([^"]*")/, (m, pre, x1, y1, x2, y2, rest) => {
      const ny = Number(y2) - 60;
      return `${pre}${x2},${ny} ${x2},${y2}${rest}`;
    });
  };

  for (const rc of redCases) {
    const svg = rc.mutate(baseSvg);
    const p = path.join(outDir, `red-${rc.expect}.svg`);
    fs.writeFileSync(p, svg);
    const v = await verifySvg(p, { layout: baseLayout });
    const checks = new Set(v.errors.map((e) => e.check));
    const pass = v.ok === false && checks.has(rc.expect);
    if (!pass) allOk = false;
    console.log(`${pass ? "PASS (已拦截)" : "FAIL (漏拦)"} ${rc.name} → 期望 ${rc.expect} | 实际 [${[...checks].join(", ")}]`);
  }

  console.log(`\n======== Spine-Bus 测试：${allOk ? "ALL PASS" : "SOME FAILED"} ========`);
  fs.writeFileSync(path.join(outDir, "spine-test-report.json"), JSON.stringify({ ok: allOk, greenReports, outDir }, null, 2));
  process.exit(allOk ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
