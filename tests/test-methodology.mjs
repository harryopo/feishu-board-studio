#!/usr/bin/env node
// test-methodology.mjs — v2.4 布局方法论门禁 / 原子发布保护 / 传递约简保真 红绿测试
// 用法：node tests/test-methodology.mjs [--skip-whiteboard-cli]
import fs from "node:fs";
import os from "node:os";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SK = path.resolve(__dirname, "..");
const { buildDiagram, reduceTransitiveEdges } = await import(pathToFileURL(path.join(SK, "scripts", "build-diagram.mjs")).href);
const { verifySvg } = await import(pathToFileURL(path.join(SK, "scripts", "verify-geometry.mjs")).href);
const { SAMPLE_IRS } = await import(pathToFileURL(path.join(SK, "tests", "test-quality-gates.mjs")).href);

const sha256 = (p) => crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex");

async function main() {
  const args = process.argv.slice(2);
  const skipWb = args.includes("--skip-whiteboard-cli");
  const outRoot = fs.mkdtempSync(path.join(os.tmpdir(), "fbs-method-"));
  let allOk = true;

  // 1. 先产出一张合格好图作为原子发布基线
  const good = await buildDiagram(SAMPLE_IRS["react-flow"], { outDir: path.join(outRoot, "atomic"), skipWhiteboardCli: skipWb, maxAttempts: 2 });
  console.log(`${good.ok ? "PASS" : "FAIL"} 基线好图产出 ok=${good.ok}`);
  if (!good.ok) process.exit(1);

  const dir = path.join(outRoot, "atomic");
  const svgBefore = sha256(path.join(dir, "diagram.svg"));
  const pngBefore = sha256(path.join(dir, "diagram.png"));
  const reportBefore = sha256(path.join(dir, "qa-report.json"));

  // 2. 原子发布红测试：强制提交一个永远文字溢出的 IR，断言构建失败但旧 SVG/PNG/QA 报告哈希完全不变，且生成带修复单的 qa-failure.json
  const badIR = JSON.parse(JSON.stringify(SAMPLE_IRS["react-flow"]));
  badIR.nodes[1].width = 132; // 固定窄卡宽
  badIR.nodes[1].label = "这是一个绝对不可能放进窄卡片里的超长节点名称";
  const failRes = await buildDiagram(badIR, { outDir: dir, skipWhiteboardCli: skipWb, maxAttempts: 2 });
  const svgAfter = sha256(path.join(dir, "diagram.svg"));
  const pngAfter = sha256(path.join(dir, "diagram.png"));
  const reportAfter = sha256(path.join(dir, "qa-report.json"));
  const failFile = path.join(dir, "qa-failure.json");
  const failureJson = fs.existsSync(failFile) ? JSON.parse(fs.readFileSync(failFile, "utf8")) : null;
  const preservedOk = failRes.ok === false && svgBefore === svgAfter && pngBefore === pngAfter && reportBefore === reportAfter && !!failureJson && Array.isArray(failureJson.supportedFixes) && failureJson.supportedFixes.length > 0;
  if (!preservedOk) allOk = false;
  console.log(`${preservedOk ? "PASS" : "FAIL"} 原子发布保护：失败后旧 SVG/PNG/QA 哈希未变、生成带修复单的 qa-failure.json | fixes=${failureJson ? failureJson.supportedFixes.length : 0}`);

  // 3. 传递约简单测：A→B, B→C, A→C（冗余直达） → 删除 A→C，可达性保持，台账记录
  const trIR = {
    nodes: [{ id: "A" }, { id: "B" }, { id: "C" }],
    edges: [{ from: "A", to: "B" }, { from: "B", to: "C" }, { from: "A", to: "C" }, { from: "B", to: "C", label: "次链路" }],
  };
  const tr = reduceTransitiveEdges(trIR);
  const removedAC = tr.removed.some((r) => r.from === "A" && r.to === "C");
  // 第二次 B→C 是平行唯一边（移除后若无其他路径到 C？A→C 已先移除则 B→C 保留一条），验证 C 从 A 仍可达
  const keepBC = tr.ir.edges.some((e) => e.from === "B" && e.to === "C");
  const keepAB = tr.ir.edges.some((e) => e.from === "A" && e.to === "B");
  const spineUntouched = reduceTransitiveEdges({ ...trIR, layout: "spine" }).removed.length === 0;
  const trOk = removedAC && keepBC && keepAB && spineUntouched;
  if (!trOk) allOk = false;
  console.log(`${trOk ? "PASS" : "FAIL"} 传递约简保真：剔除冗余 A→C、保留 A→B 与 B→C、spine 不精简 | removed=${JSON.stringify(tr.removed)}`);

  // 4. 新布局门禁红测试（对真实合格 SVG 定向 mutation，断言命中指定 check）
  const goodSvg = fs.readFileSync(path.join(dir, "diagram.svg"), "utf8");
  const goodLayout = JSON.parse(fs.readFileSync(path.join(dir, "layout.json"), "utf8"));
  // 找一个非决策目标节点 card 及其坐标
  const target = goodLayout.nodes.find((n) => n.kind !== "decision" && n.kind !== "start" && n.kind !== "end");
  const arrowM = goodSvg.match(/<polygon data-arrow-for="[^"]+" points="([\d.,\s]+)"[^>]*>/);
  const firstTip = arrowM ? arrowM[1].trim().split(/\s+/)[0].split(",") : [target.x + 100, target.y];

  const gateCases = [
    {
      name: "N1 角点端口（箭头贴在目标节点左上角）",
      expect: "corner-port",
      mutate: (svg) => {
        // 把第一个箭头的尖点移到目标卡左上角 (n.x+2, n.y+2)，并改写对应连线末点
        const cId = (arrowM && arrowM[0].match(/data-arrow-for="([^"]+)"/)[1]) || "";
        void cId;
        // 直接构造一条独立的短箭头贴角线（会触发角点检查）
        const n = goodLayout.nodes.find((x) => x.kind !== "decision");
        return svg.replace("</svg>", `<polyline data-connector="corner_evil" data-from="nonexist_src" data-to="${n.id}" points="${n.x - 40},${n.y - 40} ${n.x + 3},${n.y + 3}" fill="none" stroke="#3B7BE0" stroke-width="2.5"/><polygon data-arrow-for="corner_evil" points="${n.x + 2},${n.y + 2} ${n.x - 8},${n.y + 2} ${n.x + 2},${n.y - 8}" fill="#3B7BE0"/></svg>`);
      },
    },
    {
      name: "N2 末段直段过短（箭头紧挨 90° 拐角 <20px）",
      expect: "short-terminal-segment",
      mutate: (svg) => svg.replace("</svg>", `<polyline data-connector="short_evil" data-from="nonexist_a" data-to="nonexist_b" points="${target.x - 120},${target.y - 80} ${target.x - 20},${target.y - 80} ${target.x - 20},${target.y - 68}" fill="none" stroke="#3B7BE0" stroke-width="2.5"/><polygon data-arrow-for="short_evil" points="${target.x - 20},${target.y - 68} ${target.x - 26},${target.y - 80} ${target.x - 14},${target.y - 80}" fill="#3B7BE0"/></svg>`),
    },
    {
      name: "N3 贴边平行摩擦（连线贴着非端点节点侧边 3px 平行滑过 100px）",
      expect: "container-border-run",
      mutate: (svg) => {
        const n = goodLayout.nodes.find((x) => x.kind !== "decision");
        return svg.replace("</svg>", `<polyline data-connector="run_evil" data-from="nonexist_x" data-to="nonexist_y" points="${n.x - 3},${n.y - 10} ${n.x - 3},${n.y + n.h + 10}" fill="none" stroke="#3B7BE0" stroke-width="2.5"/><polygon data-arrow-for="run_evil" points="${n.x - 3},${n.y + n.h + 30} ${n.x - 9},${n.y + n.h + 18} ${n.x + 3},${n.y + n.h + 18}" fill="#3B7BE0"/></svg>`);
      },
    },
    {
      name: "N4 平行线贴太近（与第一条连线平行间距 5px）→ warning parallel-lines-too-close",
      expectWarning: "parallel-lines-too-close",
      mutate: (svg) => {
        const m = svg.match(/<polyline data-connector="([^"]+)"[^>]*points="([^"]+)"/);
        // 只取第一段水平或垂直段向下/右偏移 5px 画平行线（避开原线节点）
        const pts = m[2].trim().split(/\s+/).map((s) => s.split(",").map(Number));
        const a = pts[0], b = pts[1];
        let na, nb;
        if (a[0] === b[0]) { na = [a[0] + 5, a[1]]; nb = [b[0] + 5, b[1]]; } else { na = [a[0], a[1] + 5]; nb = [b[0], b[1] + 5]; }
        return svg.replace("</svg>", `<polyline data-connector="par_evil" data-from="none_p" data-to="none_q" points="${na[0]},${na[1]} ${nb[0]},${nb[1]}" fill="none" stroke="#3B7BE0" stroke-width="2"/>\n</svg>`);
      },
    },
  ];

  for (const gc of gateCases) {
    const p = path.join(outRoot, `${gc.name.slice(0, 2)}.svg`);
    fs.writeFileSync(p, gc.mutate(goodSvg));
    const v = await verifySvg(p, { layout: goodLayout, noDom: true }); // 纯几何门禁测试（新门禁都在静态层）
    if (gc.expect) {
      const hit = v.errors.some((e) => e.check === gc.expect) && v.ok === false;
      if (!hit) allOk = false;
      console.log(`${hit ? "PASS (已拦截)" : "FAIL (漏拦)"} ${gc.name} → ${gc.expect}`);
    } else {
      const hitW = v.warnings.some((w) => w.check === gc.expectWarning);
      if (!hitW) allOk = false;
      console.log(`${hitW ? "PASS (已警告)" : "FAIL (漏警)"} ${gc.name} → ${gc.expectWarning}`);
    }
  }

  console.log(`\n======== 布局方法论测试：${allOk ? "ALL PASS" : "SOME FAILED"} ========`);
  process.exit(allOk ? 0 : 1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((e) => { console.error(e); process.exit(1); });
}
