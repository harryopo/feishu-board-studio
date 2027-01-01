// tests/fixtures/v215-lanes-h.mjs — 自包含 v2.15 测试夹具（不依赖仓库外的本机绝对路径）
// 用与 test-v213 相同的 RAS lanes-h IR 现场布局并渲染 SVG，供 drawio / vsdx / html 导出测试共用。
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const skillRoot = path.resolve(__dirname, "..", "..");
const load = (rel) => import(pathToFileURL(path.join(skillRoot, rel)).href);

export function makeV215IR() {
  return {
    style: "paper", paperTheme: "midnight-copper", venue: "word-a4", layout: "lanes-h", direction: "RIGHT",
    title: "Linux RAS 容错与纠错闭环架构", spine: ["c1", "c2", "c3"],
    containers: [
      { id: "c1", label: "1 监测与纠错", colorIndex: 0 },
      { id: "c2", label: "2 汇聚与研判", colorIndex: 1 },
      { id: "c3", label: "3 分级处置", colorIndex: 2 },
    ],
    nodes: [
      { id: "ecc", label: "ECC SECDED", math: "d_{\\min} = 3", container: "c1" },
      { id: "edac", label: "EDAC 事件捕获", note: "内核 RAS 监控", container: "c1" },
      { id: "dram", label: "DRAM 比特翻转", note: "物理位翻转脉冲", container: "c1" },
      { id: "feat", label: "特征拼接", note: "CE, MCE", container: "c2" },
      { id: "score", label: "故障风险评分", note: "多特征综合评估", focus: true, container: "c2" },
      { id: "off", label: "Page Offlining", note: "CE 超阈值离线保护", container: "c3", badge: "低危" },
      { id: "sigbus", label: "SIGBUS 隔离", note: "隔离用户坏页", container: "c3", badge: "中危" },
      { id: "panic", label: "Kernel Panic", note: "致命异常转储 vmcore", container: "c3", badge: "高危" },
    ],
    edges: [
      { from: "dram", to: "ecc" }, { from: "ecc", to: "edac", label: "校验" },
      { from: "edac", to: "feat", label: "事件" }, { from: "feat", to: "score" },
      { from: "score", to: "off" }, { from: "score", to: "sigbus" },
      { from: "score", to: "panic", style: "aux" },
      { from: "off", to: "ecc", label: "巡检反馈", style: "aux" },
    ],
  };
}

export async function buildV215LanesH() {
  const { layoutIR } = await load("scripts/layout-diagram.mjs");
  const { renderIR } = await load("scripts/render-ir.mjs");
  const layout = await layoutIR(makeV215IR(), { engine: "lanes-h" });
  return { layout, svgText: renderIR(layout) };
}
