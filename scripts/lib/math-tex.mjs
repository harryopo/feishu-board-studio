// math-tex.mjs — LaTeX 数学公式引擎（MathJax 本地矢量轮廓 + $...$ 行内混排 + 安全纯文本降级）
// 设计要点：
//  1. 画板 <text> 对 Unicode 下标（₀₁₂ₙ）与部分数学符号（⊗、∇）无字形，会渲染成豆腐块 □（已实测验证）；
//     而 MathJax 输出的矢量 <path> 字形在飞书 whiteboard-cli 中实测完美渲染且通过 --check 0 error / 0 warning。
//  2. 坐标约定：MathJax SVG viewBox 采用 1000 单位 = 1em，基线位于 viewBox 局部 y=0（内部 scale(1,-1) 翻转）。
//     因此给定像素 em 字号 sizePx，scale = sizePx / 1000，把组平移到 (leftX, baselineY) 即可与 <text> 精确共基线。
//  3. 防重叠铁律：把公式内部所有 <rect>（如 \frac 分数线）转成等价 <polygon>，杜绝画板把分数线当成独立矩形节点与卡片重叠。
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { estWidth, escapeXml } from "./geometry.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(__dirname, "..", "..");
const require = createRequire(import.meta.url);

let mjCache = undefined; // undefined = 未尝试；null = 不可用；object = 已初始化
const metricsCache = new Map();

function tryLoadMathJax() {
  if (mjCache !== undefined) return mjCache;
  const searchPaths = [
    path.join(SKILL_DIR, "node_modules"),
    path.join(os.homedir(), ".workbuddy", "binaries", "node", "workspace", "node_modules"),
    process.cwd(),
  ];
  for (const base of searchPaths) {
    const mjRoot = path.join(base, "mathjax-full");
    if (!fs.existsSync(path.join(mjRoot, "package.json"))) continue;
    try {
      const mjReq = createRequire(path.join(mjRoot, "package.json"));
      const j = (rel) => mjReq(path.join(mjRoot, "js", rel));
      const { mathjax } = j("mathjax.js");
      const { TeX } = j("input/tex.js");
      const { SVG } = j("output/svg.js");
      const { liteAdaptor } = j("adaptors/liteAdaptor.js");
      const { RegisterHTMLHandler } = j("handlers/html.js");
      const { AllPackages } = j("input/tex/AllPackages.js");
      const adaptor = liteAdaptor();
      RegisterHTMLHandler(adaptor);
      const doc = mathjax.document("", {
        InputJax: new TeX({ packages: AllPackages }),
        OutputJax: new SVG({ fontCache: "none" }),
      });
      mjCache = { doc, adaptor };
      return mjCache;
    } catch { /* 尝试下一个路径 */ }
  }
  try {
    const { mathjax } = require("mathjax-full/js/mathjax.js");
    const { TeX } = require("mathjax-full/js/input/tex.js");
    const { SVG } = require("mathjax-full/js/output/svg.js");
    const { liteAdaptor } = require("mathjax-full/js/adaptors/liteAdaptor.js");
    const { RegisterHTMLHandler } = require("mathjax-full/js/handlers/html.js");
    const { AllPackages } = require("mathjax-full/js/input/tex/AllPackages.js");
    const adaptor = liteAdaptor();
    RegisterHTMLHandler(adaptor);
    const doc = mathjax.document("", { InputJax: new TeX({ packages: AllPackages }), OutputJax: new SVG({ fontCache: "none" }) });
    mjCache = { doc, adaptor };
    return mjCache;
  } catch {
    mjCache = null;
    return null;
  }
}

export function hasMathJax() {
  return Boolean(tryLoadMathJax());
}

// 把 MathJax 内部 <rect> 全部替换为 <polygon>（防止画板与门禁误判为节点矩形），去掉元数据属性精简体积
function sanitizeMathInner(inner, color) {
  // 关键实测结论：飞书 whiteboard 渲染器会忽略 MathJax 的 stroke-width="0" 并按默认笔画宽度给 path 描边，
  // 导致缩小后的 θ / ⊗ / 花体字母内孔被描边填成实心。必须强制 stroke="none"，只保留填充字形。
  let s = inner
    .replace(/\sdata-mml-node="[^"]*"/g, "")
    .replace(/\sdata-mjx-texclass="[^"]*"/g, "")
    .replace(/\sdata-c="[^"]*"/g, "")
    .replace(/stroke="[^"]*"/g, 'stroke="none"')
    .replace(/fill="currentColor"/g, `fill="${color}"`)
    .replace(/currentColor/g, color);
  if (!/fill=/.test(s.slice(0, 80))) s = `<g fill="${color}">${s}</g>`;
  s = s.replace(/<rect\b([^>]*)\/?>/g, (_, rawA) => {
    const get = (k, d = 0) => {
      const m = rawA.match(new RegExp(`\\b${k}="([^"]+)"`));
      return m ? parseFloat(m[1]) : d;
    };
    const x = get("x"), y = get("y"), w = get("width"), h = get("height");
    if (!(w > 0 && h > 0)) return "";
    const fM = rawA.match(/\bfill="([^"]+)"/);
    const fill = fM ? fM[1] : color;
    const stM = rawA.match(/\bstroke="([^"]+)"/);
    const strokeAttr = stM ? ` stroke="${stM[1]}"` : "";
    return `<polygon points="${x},${y} ${x + w},${y} ${x + w},${y + h} ${x},${y + h}" fill="${fill}"${strokeAttr}/>`;
  });
  return s;
}

const GREEK = {
  "\\alpha": "α", "\\beta": "β", "\\gamma": "γ", "\\delta": "δ", "\\epsilon": "ε", "\\varepsilon": "ε",
  "\\zeta": "ζ", "\\eta": "η", "\\theta": "θ", "\\vartheta": "θ", "\\iota": "ι", "\\kappa": "κ",
  "\\lambda": "λ", "\\mu": "μ", "\\nu": "ν", "\\xi": "ξ", "\\pi": "π", "\\rho": "ρ",
  "\\sigma": "σ", "\\tau": "τ", "\\upsilon": "υ", "\\phi": "φ", "\\varphi": "φ", "\\chi": "χ", "\\psi": "ψ", "\\omega": "ω",
  "\\Gamma": "Γ", "\\Delta": "Δ", "\\Theta": "Θ", "\\Lambda": "Λ", "\\Xi": "Ξ", "\\Pi": "Π", "\\Sigma": "Σ", "\\Upsilon": "Υ", "\\Phi": "Φ", "\\Psi": "Ψ", "\\Omega": "Ω",
  "\\oplus": "⊕", "\\odot": "⊙", "\\times": "×", "\\div": "÷", "\\cdot": "·",
  "\\sum": "∑", "\\prod": "∏", "\\int": "∫", "\\infty": "∞", "\\approx": "≈", "\\neq": "≠", "\\ne": "≠",
  "\\leq": "≤", "\\le": "≤", "\\geq": "≥", "\\ge": "≥", "\\pm": "±", "\\sqrt": "√", "\\partial": "∂",
  "\\in": "∈", "\\cup": "∪", "\\cap": "∩", "\\perp": "⊥", "\\rightarrow": "→", "\\to": "→", "\\leftarrow": "←",
};

// MathJax 不可用时的安全降级（绝不输出豆腐字符，绝不泄露 LaTeX 宏源码：用递归花括号解析而非不支持嵌套的正则）
const EXTRA_TEX_SYMBOLS = {
  "\\otimes": "⊗", "\\oplus": "⊕", "\\odot": "⊙", "\\div": "÷", "\\nabla": "∇",
  "\\to": "→", "\\rightarrow": "→", "\\Rightarrow": "⇒", "\\leftarrow": "←", "\\Leftarrow": "⇐", "\\leftrightarrow": "↔",
  "\\propto": "∝", "\\sim": "∼", "\\simeq": "≃", "\\equiv": "≡", "\\ll": "≪", "\\gg": "≫",
  "\\cup": "∪", "\\cap": "∩", "\\subset": "⊂", "\\supset": "⊃", "\\subseteq": "⊆", "\\emptyset": "∅",
  "\\forall": "∀", "\\exists": "∃", "\\neg": "¬", "\\land": "∧", "\\lor": "∨",
  "\\circ": "∘", "\\bullet": "•", "\\ast": "∗", "\\star": "⋆", "\\dagger": "†", "\\ell": "ℓ", "\\hbar": "ℏ",
  "\\max": "max", "\\min": "min", "\\argmax": "argmax", "\\argmin": "argmin", "\\log": "log", "\\ln": "ln", "\\exp": "exp",
  "\\sin": "sin", "\\cos": "cos", "\\tan": "tan", "\\lim": "lim", "\\deg": "deg", "\\det": "det",
};
const IGNORE_TEX_CMDS = new Set(["left", "right", "big", "Big", "bigg", "Bigg", "limits", "nolimits", "displaystyle", "textstyle", "quad", "qquad", "thinspace", "hspace"]);
const COMB_ACCENTS = { hat: "\u0302", widehat: "\u0302", bar: "\u0304", overline: "\u0305", tilde: "\u0303", vec: "\u20D7", dot: "\u0307", ddot: "\u0308" };
const SUB_DIGIT_MAP = { "0": "₀", "1": "₁", "2": "₂", "3": "₃", "4": "₄", "5": "₅", "6": "₆", "7": "₇", "8": "₈", "9": "₉", "+": "₊", "-": "₋", "=": "₌", "(": "₍", ")": "₎", "a": "ₐ", "e": "ₑ", "h": "ₕ", "i": "ᵢ", "j": "ⱼ", "k": "ₖ", "l": "ₗ", "m": "ₘ", "n": "ₙ", "o": "ₒ", "p": "ₚ", "r": "ᵣ", "s": "ₛ", "t": "ₜ", "u": "ᵤ", "v": "ᵥ", "x": "ₓ" };
const SUP_MAP = { "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "+": "⁺", "-": "⁻", "=": "⁼", "(": "⁽", ")": "⁾", "T": "ᵀ", "n": "ⁿ", "i": "ⁱ" };


function readGroup(str, pos) {
  while (str[pos] === " ") pos += 1;
  if (str[pos] !== "{") {
    const m = /^\\[a-zA-Z]+|^./.exec(str.slice(pos));
    const raw = m ? m[0] : "";
    return { inner: raw, next: pos + raw.length };
  }
  let depth = 0;
  for (let j = pos; j < str.length; j += 1) {
    if (str[j] === "{") depth += 1;
    else if (str[j] === "}" && --depth === 0) return { inner: str.slice(pos + 1, j), next: j + 1 };
  }
  return { inner: str.slice(pos + 1), next: str.length };
}

export function texToPlain(tex) {
  const src = sanitizeTexInput(String(tex || "").replace(/^\$+|\$+$/g, ""));

  function parseSeq(str, pos = 0, stopAtBrace = false) {
    let out = "";
    let i = pos;
    while (i < str.length) {
      const ch = str[i];
      if (ch === "}" && stopAtBrace) return { text: out, next: i + 1 };
      if (ch === "{") {
        const r = parseSeq(str, i + 1, true);
        out += r.text; i = r.next; continue;
      }
      if (ch === "}" && !stopAtBrace) { i += 1; continue; }
      if (ch === "_" || ch === "^") {
        const r = readGroup(str, i + 1);
        const inner = parseSeq(r.inner, 0, false).text;
        const map = ch === "_" ? SUB_DIGIT_MAP : SUP_MAP;
        const canMap = Array.from(inner).every((c) => map[c] || (ch === "^" && /[a-zA-Z]/.test(c)));
        if (canMap && inner) {
          out += Array.from(inner).map((c) => map[c] || c).join("");
        } else {
          // 无法单字映射的复合上下标（如 min、CE）：紧凑连接在括号外，绝不暴露 _ ^ { } 源码
          out += inner;
        }
        i = r.next; continue;
      }
      if (ch === "\\") {
        const m = /^\\([a-zA-Z]+|.)/.exec(str.slice(i));
        const cmd = m ? m[1] : "";
        if (cmd === "frac" || cmd === "dfrac" || cmd === "tfrac") {
          const g1 = readGroup(str, i + 1 + cmd.length);
          const g2 = readGroup(str, g1.next);
          const num = parseSeq(g1.inner, 0, false).text.trim();
          const den = parseSeq(g2.inner, 0, false).text.trim();
          const simple = (s) => s.length <= 3 && !/[+\-×÷\s]/.test(s);
          out += (simple(num) && simple(den)) ? `${num}/${den}` : `(${num})/(${den})`;
          i = g2.next; continue;
        }
        if (cmd === "sqrt") {
          let after = i + 5;
          while (/\s/.test(str[after] || "")) after += 1;
          let rootPrefix = "";
          if (str[after] === "[") {
            const close = str.indexOf("]", after + 1);
            if (close > after) { rootPrefix = str.slice(after + 1, close); after = close + 1; }
          }
          const g = readGroup(str, after);
          const inner = parseSeq(g.inner, 0, false).text;
          out += `${rootPrefix ? rootPrefix : ""}√(${inner})`;
          i = g.next; continue;
        }
        if (COMB_ACCENTS[cmd]) {
          const g = readGroup(str, i + 1 + cmd.length);
          const inner = parseSeq(g.inner, 0, false).text;
          // 将组合音调符附加到最后一个可见字符之后（保证 XITS/普通字体组合显示）
          const chars = Array.from(inner);
          if (chars.length) chars[chars.length - 1] = chars[chars.length - 1] + COMB_ACCENTS[cmd];
          out += chars.join("");
          i = g.next; continue;
        }
        if (["mathrm", "mathbf", "mathit", "mathsf", "text", "textbf", "textrm", "operatorname", "mathcal", "mathbb", "boldsymbol", "bm"].includes(cmd)) {
          const g = readGroup(str, i + 1 + cmd.length);
          out += parseSeq(g.inner, 0, false).text;
          i = g.next; continue;
        }
        if (IGNORE_TEX_CMDS.has(cmd)) {
          i += 1 + cmd.length;
          // 跳过可能跟随的 {尺寸} 参数（如 \hspace{1em}）
          if (str[i] === "{") { const g = readGroup(str, i); i = g.next; }
          continue;
        }
        const symKey = "\\" + cmd;
        if (GREEK[symKey]) { out += GREEK[symKey]; i += 1 + cmd.length; continue; }
        if (EXTRA_TEX_SYMBOLS[symKey]) { out += EXTRA_TEX_SYMBOLS[symKey]; i += 1 + cmd.length; continue; }
        // 未识别的字母宏：绝不把英文宏名当正文写出来；若带花括号参数则保留参数内容
        let after = i + 1 + cmd.length;
        while (str[after] === " ") after += 1;
        if (str[after] === "{") {
          const g = readGroup(str, after);
          out += parseSeq(g.inner, 0, false).text;
          after = g.next;
        }
        i = after;
        continue;
      }
      // 普通字符（忽略 LaTeX 对齐符 &）
      if (ch !== "&") out += ch;
      i += 1;
    }
    return { text: out, next: i };
  }

  const raw = parseSeq(src, 0, false).text;
  return raw
    .replace(/([√πΣαβγθλμσφω])+\s*\1/g, "$1") // 防双写保护（宽松无副作用）
    .replace(/\s+/g, " ")
    .replace(/[{}\\$]/g, "")
    .trim() || "f(x)";
}

// 检测普通文本中是否残留 LaTeX 源码（供门禁与回归测试断言）
export function hasLatexSourceLeak(text) {
  const s = String(text || "");
  if (!s) return false;
  if (/\\[a-zA-Z]{2,}/.test(s)) return true;                        // 反斜杠宏
  if (/[_^]\{[^{}]*\}/.test(s) || /\$[^$]*\$/.test(s)) return true;   // 源码上下标花括号或未剥离的 $ 公式
  if (/\^[A-Za-z0-9]/.test(s)) return true;                         // 裸上标源码（如 QK^T）
  if (/(?:^|[^a-zA-Z])(frac|dfrac|tfrac|sqrt|tilde|hat|overline|mathcal|mathrm)(?=[A-Z({\d])/.test(s)) return true; // 粘连大写/括号的裸宏名（fracQK、sqrt(dk)）
  if (/[a-z]_[a-z0-9]/.test(s)) return true;                        // 变量下标源码（d_min、x_1 等）
  if (/\b(frac|dfrac|tfrac|sqrt|leftarrow|rightarrow|Rightarrow|mathcal|mathrm|mathbf|tilde|overline|widehat|operatorname|begin\s*pmatrix)\b/.test(s)) return true;
  return false;
}

// 解析 $...$ 行内公式与纯文本混排；未配对 $ 原样保留为文本
export function parseRich(input) {
  const s = String(input ?? "");
  if (!s.includes("$")) return [{ type: "text", text: s }];
  const runs = [];
  const re = /\$([^$]+)\$/g;
  let last = 0, m;
  while ((m = re.exec(s)) !== null) {
    if (m.index > last) runs.push({ type: "text", text: s.slice(last, m.index) });
    runs.push({ type: "math", tex: m[1].trim() });
    last = re.lastIndex;
  }
  if (last < s.length) runs.push({ type: "text", text: s.slice(last) });
  // 清理纯文本 run 首尾多余空白，转为 run 间固定视觉间距
  const cleaned = runs.filter((r) => r.type !== "text" || r.text.trim().length > 0).map((r) => r.type === "text" ? { ...r, text: r.text.replace(/\s+/g, " ").trim() } : r);
  return cleaned.length ? cleaned : [{ type: "text", text: s.replace(/\$/g, "") }];
}

function texMetrics(rawTex) {
  const tex = sanitizeTexInput(rawTex);
  if (metricsCache.has(tex)) return metricsCache.get(tex);
  const mj = tryLoadMathJax();
  if (!mj) {
    const plain = texToPlain(tex);
    const r = { fallback: true, plain, wEm: estWidth(plain, 1000) / 1000, ascEm: 0.75, descEm: 0.22, inner: "" };
    metricsCache.set(tex, r);
    return r;
  }
  try {
    const node = mj.doc.convert(tex, { display: false });
    const outer = mj.adaptor.outerHTML(node);
    const sIdx = outer.indexOf("<svg"), eIdx = outer.lastIndexOf("</svg>");
    const svgStr = sIdx >= 0 && eIdx > sIdx ? outer.slice(sIdx, eIdx + 6) : "";
    const vbM = svgStr.match(/viewBox="([^"]+)"/);
    const vb = vbM ? vbM[1].split(/[\s,]+/).map(Number) : [0, -750, 1000, 1000];
    const innerOpenEnd = svgStr.indexOf(">", svgStr.indexOf("<svg")) + 1;
    const innerRaw = svgStr.slice(innerOpenEnd, svgStr.lastIndexOf("</svg>"));
    const r = {
      fallback: false,
      wEm: vb[2] / 1000,
      ascEm: -vb[1] / 1000,
      descEm: (vb[1] + vb[3]) / 1000,
      innerRaw,
    };
    metricsCache.set(tex, r);
    return r;
  } catch {
    const plain = texToPlain(tex);
    const r = { fallback: true, plain, wEm: estWidth(plain, 1000) / 1000, ascEm: 0.75, descEm: 0.22, innerRaw: "" };
    metricsCache.set(tex, r);
    return r;
  }
}

// 容错修复：JS/JSON 字符串里误写单反斜杠会把 \t \n \b \f \r 变成控制字符、或把 \m 吞掉成 "mathcal{...}"
// 自动还原控制符前缀与带花括号/明确命令名的缺反斜杠命令，避免渲染出 "mathcalL" 之类伪公式
export function sanitizeTexInput(raw) {
  let s = String(raw || "");
  s = s.replace(/\u0009/g, "\\t").replace(/\u0008/g, "\\b").replace(/\u000c/g, "\\f").replace(/\u000a/g, "\\n").replace(/\u000d/g, "\\r");
  // 带 { 的结构性命令若缺前导反斜杠则补回
  s = s.replace(/(^|[^\\a-zA-Z])(mathcal|mathrm|mathbf|mathit|mathbb|mathsf|text|textbf|operatorname|sqrt|frac)\s*(?=\{)/g, "$1\\$2");
  return s;
}

// 测量单条公式在给定像素字号下的尺寸（像素与 em 均给出）
export function measureMath(tex, sizePx = 16) {
  const m = texMetrics(tex);
  const w = m.wEm * sizePx;
  const h = (m.ascEm + m.descEm) * sizePx;
  return { w, h, asc: m.ascEm * sizePx, desc: m.descEm * sizePx, top: baselineOffsetTop(m, sizePx), bottom: m.descEm * sizePx, wEm: m.wEm, fallback: Boolean(m.fallback), plain: m.plain || "" };
}
function baselineOffsetTop(m, sizePx) { return -m.ascEm * sizePx; }

// 渲染单条公式（基线精确落在 baselineY），返回 SVG 片段与精确外接矩形
export function renderMath(tex, { x, baselineY, sizePx = 16, align = "left", color = "#1E293B", dataAttrs = "" }) {
  const m = texMetrics(tex);
  if (m.fallback) {
    const w = estWidth(m.plain, sizePx);
    const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
    const fw = Math.max(12, Number(dataAttrs.match(/data-math-w="([\d.]+)"/)?.[1] || w));
    void fw;
    return {
      svg: `<text ${dataAttrs} x="${round2(left)}" y="${round2(baselineY)}" font-size="${sizePx}" font-style="italic" fill="${color}">${escapeXml(m.plain)}</text>`,
      box: { x: left, y: baselineY - m.ascEm * sizePx, w, h: (m.ascEm + m.descEm) * sizePx },
      width: w,
    };
  }
  const w = m.wEm * sizePx;
  const left = align === "center" ? x - w / 2 : align === "right" ? x - w : x;
  const scale = sizePx / 1000;
  const inner = sanitizeMathInner(m.innerRaw, color);
  const vbW = Math.max(1, Math.round(m.wEm * 1000));
  const vbY = -Math.round(m.ascEm * 1000);
  const vbH = Math.max(1, Math.round((m.ascEm + m.descEm) * 1000));
  const svg = `<g data-math="1" data-vb="0 ${vbY} ${vbW} ${vbH}" ${dataAttrs} stroke="none" fill="${color}" transform="translate(${round2(left)},${round2(baselineY)}) scale(${scale.toFixed(6)})">${inner}</g>`;
  return {
    svg,
    box: { x: left, y: baselineY - m.ascEm * sizePx, w, h: (m.ascEm + m.descEm) * sizePx },
    width: w,
  };
}

// 光学字步进（用于混排 run 间推进，贴近 Noto Sans 实际字宽，避免 estWidth 保守估值造成括号/公式间空隙偏大）
function estAdvance(text, sizePx, bold = false) {
  let units = 0;
  for (const ch of String(text || "")) {
    const code = ch.codePointAt(0);
    if (/\s/.test(ch)) units += 0.28;
    else if (code >= 0x2e80 && code <= 0x9fff) units += 1.0;
    else if (/[A-Z]/.test(ch)) units += 0.64;
    else if (/[0-9]/.test(ch)) units += 0.57;
    else if (/[(){}\[\]iljI.,'`:;|!]/.test(ch)) units += (ch === "(" || ch === ")" || ch === "[" || ch === "]") ? 0.31 : 0.26;
    else if (/[a-z]/.test(ch)) units += 0.51;
    else units += 0.56;
  }
  return units * sizePx * (bold ? 1.03 : 1);
}

export function richWidth(input, sizePx = 16, bold = false) {
  const runs = parseRich(input);
  let w = 0;
  runs.forEach((r, i) => {
    if (i > 0) w += 3;
    if (r.type === "math") w += measureMath(r.tex, sizePx).w;
    else w += estWidth(r.text, sizePx) * (bold ? 1.03 : 1);
  });
  return Math.ceil(w);
}

// 混排渲染（$...$ 与文字共基线；textAlign 支持左/中/右对齐）
// textAttrs / mathAttrs：附加属性（如 data-for="id" 或 data-edge-label="eid"）；分组属性用 groupAttrs 单独给
export function renderRich(input, { x, baselineY, sizePx = 16, color = "#1E293B", bold = false, weight = null, align = "left", textAttrs = "", mathAttrs = "" }) {
  const runs = parseRich(input);
  const isBold = weight != null ? Number(weight) >= 600 : bold;
  const totalW = Math.ceil(runs.reduce((acc, r, i) => acc + (i > 0 ? 2 : 0) + (r.type === "math" ? measureMath(r.tex, sizePx).w : estAdvance(r.text, sizePx, isBold)), 0));
  const left = align === "center" ? x - totalW / 2 : align === "right" ? x - totalW : x;
  let cx = left;
  const parts = [];
  const placedRuns = [];
  const fw = weight != null ? weight : (bold ? 700 : null);
  runs.forEach((r, i) => {
    if (i > 0) cx += 2;
    const rx = cx;
    if (r.type === "math") {
      const g = renderMath(r.tex, { x: cx, baselineY, sizePx, align: "left", color, dataAttrs: mathAttrs });
      parts.push(g.svg);
      cx += g.width;
      placedRuns.push({ type: "math", tex: r.tex, x: rx, width: g.width, box: g.box });
    } else {
      parts.push(`<text ${textAttrs} x="${round2(cx)}" y="${round2(baselineY)}" font-size="${sizePx}"${fw ? ` font-weight="${fw}"` : ""} fill="${color}">${escapeXml(r.text)}</text>`);
      cx += estAdvance(r.text, sizePx, isBold);
      placedRuns.push({ type: "text", text: r.text, x: rx, width: estAdvance(r.text, sizePx, isBold) });
    }
  });
  return { svg: parts.join(""), width: totalW, left, right: left + totalW, runs: placedRuns, baselineY, sizePx, color };
}

// TikZ 导出用：把 Unicode 常用数学符号映射为 LaTeX 命令，并保证数学段包在 $...$ 中
export function symbolToLatex(sym) {
  const map = {
    "+": "+", "⊕": "\\oplus", "⊗": "\\otimes", "⊙": "\\odot", "×": "\\times", "÷": "\\div", "·": "\\cdot",
    "C": "\\mathrm{C}", "cat": "\\mathrm{cat}",
  };
  return map[sym] || (String(sym || "+").startsWith("\\") ? String(sym) : String(sym || "+"));
}

function round2(v) { return Math.round(v * 100) / 100; }
