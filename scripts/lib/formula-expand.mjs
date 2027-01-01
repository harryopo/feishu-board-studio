// formula-expand.mjs — 公式操作动词 → 图形算子节点自动展开（Formula-to-Operators Expansion）
// 核心思想：公式里的「动词」（Concat、Linear、Conv、Softmax、Pool、Norm、注意力、加减乘除、矩阵乘等）
// 不应该只藏在一行 LaTeX 源码里，而应该画成看得见的图形节点（算子圆块 ⊕/⊗/÷ 或动词模块框）和数据流箭头。
// 采用标准 Tokenizer + 游标递归下降解析，零外部依赖、零模型调用，输入步数有上限绝不死循环。

export function prettyVerbName(raw) {
  let s = String(raw || "").trim();
  s = s.replace(/[{}]/g, "").replace(/\\/g, "").replace(/_/g, " ").trim();
  const known = {
    concat: "Concat", concatenate: "Concat", cat: "Concat",
    linear: "Linear", proj: "Linear", fc: "Linear", dense: "Linear",
    conv: "Conv", conv2d: "Conv", softmax: "Softmax", sigmoid: "Sigmoid",
    pool: "Pool", maxpool: "MaxPool", avgpool: "AvgPool",
    norm: "Norm", layernorm: "LayerNorm", batchnorm: "BatchNorm", ln: "LayerNorm",
    relu: "ReLU", gelu: "GELU", silu: "SiLU", tanh: "tanh",
    attention: "Attention", attn: "Attention",
    matmul: "MatMul", scale: "Scale", dropout: "Dropout", reshape: "Reshape",
    permute: "Permute", flatten: "Flatten", view: "Reshape", squeeze: "Squeeze",
    embed: "Embedding", embedding: "Embedding", patchify: "Patchify",
    upsample: "Upsample", loss: "Loss", ce: "CE Loss", crossentropy: "CE Loss",
    l1: "L1 Loss", l2: "L2 Loss", l2norm: "L2 Norm",
    edac: "EDAC", ecc: "ECC", scrub: "Scrub", classify: "Classifier",
    mul: "Mul", sub: "Sub", add: "Add", div: "Div",
  };
  const key = s.toLowerCase().replace(/\s+/g, "");
  if (known[key]) return known[key];
  if (s.includes(" ")) return s.replace(/\b[a-z]/g, (c) => c.toUpperCase());
  return s.charAt(0).toUpperCase() + s.slice(1);
}

function varLabel(raw) {
  const s = String(raw || "").trim();
  if (!s) return "x";
  if (s.includes("\\") || s.includes("_") || s.includes("^")) return `$${s}$`;
  return s;
}

// Token 类型：{ t: "cmd"|"word"|"num"|"sym", v: string }
function tokenize(tex) {
  const s = String(tex || "").replace(/\$/g, "").replace(/\\left\b/g, "").replace(/\\right\b/g, "");
  const toks = [];
  let i = 0;
  while (i < s.length) {
    const ch = s[i];
    if (/\s/.test(ch)) { i += 1; continue; }
    if (ch === "\\") {
      if (s.slice(i, i + 2) === "\\|") { toks.push({ t: "sym", v: "||" }); i += 2; continue; }
      const m = /^\\[a-zA-Z]+|^\\./.exec(s.slice(i));
      const raw = m ? m[0] : "\\";
      const letters = raw.slice(1);
      toks.push({ t: "cmd", v: letters, raw });
      i += raw.length;
      continue;
    }
    if (s.slice(i, i + 2) === "||") { toks.push({ t: "sym", v: "||" }); i += 2; continue; }
    if ("(){}+-*/^_=,×÷·⊗⊕⊙≤≥<>|".includes(ch)) { toks.push({ t: "sym", v: ch }); i += 1; continue; }
    const mw = /^[A-Za-z][A-Za-z0-9]*(?:_[A-Za-z0-9]+)*|^[A-Za-z]+/.exec(s.slice(i));
    if (mw) { toks.push({ t: "word", v: mw[0] }); i += mw[0].length; continue; }
    const md = /^[0-9.]+/.exec(s.slice(i));
    if (md) { toks.push({ t: "num", v: md[0] }); i += md[0].length; continue; }
    toks.push({ t: "sym", v: ch });
    i += 1;
  }
  // 保护性上限（防止异常超长串）
  return toks.slice(0, 240);
}

function rawOf(tok) {
  if (!tok) return "";
  if (tok.t === "cmd") return "\\" + tok.v;
  return tok.v;
}

function joinTokensRaw(arr) {
  return arr.map((t) => rawOf(t)).join(" ");
}

// 递归下降解析 token 数组为 AST
export function parseFormulaTokens(inputTokens) {
  const tokens = inputTokens.slice();
  let pos = 0;
  const cur = () => tokens[pos];
  const advance = () => { if (pos < tokens.length) pos += 1; };

  function parseGroupTokens() {
    skipGroupOpen:
    {
      while (pos < tokens.length && cur().v !== "{") advance();
      if (cur() && cur().v === "{") advance();
      break skipGroupOpen;
    }
    let depth = 1;
    const inner = [];
    while (pos < tokens.length && depth > 0) {
      const tk = tokens[pos];
      if (tk.v === "{") depth += 1;
      else if (tk.v === "}") { depth -= 1; if (depth === 0) { advance(); break; } }
      inner.push(tk);
      advance();
    }
    return inner;
  }

  function parseGroupOrSingleAst() {
    while (pos < tokens.length && cur() == null) advance();
    if (cur() && cur().v === "{") return parseFormulaTokens(parseGroupTokens());
    const one = cur();
    advance();
    if (!one) return { kind: "var", name: "1", label: "1", args: [] };
    return parseFormulaTokens([one]);
  }

  function parseAdd() {
    let left = parseMul();
    while (cur() && (cur().v === "+" || cur().v === "-" || cur().v === "pm")) {
      const opSym = cur().v === "+" ? "+" : "-";
      advance();
      const right = parseMul();
      left = { kind: "bin", name: opSym, symbol: opSym, label: opSym, args: [left, right] };
    }
    return left;
  }

  function startsAtomToken(tk) {
    if (!tk) return false;
    if (tk.v === "(" || tk.v === "{") return true;
    if (tk.t === "word" || tk.t === "num") return true;
    if (tk.t === "cmd" && !["times", "otimes", "odot", "cdot", "div", "pm", "geq", "leq", "gt", "lt"].includes(tk.v)) return true;
    return false;
  }

  function parseMul() {
    let left = parseUnary();
    while (cur()) {
      const tk = cur();
      if (["*", "×", "·", "\\times", "\\cdot"].includes(rawOf(tk)) || tk.v === "times" || tk.v === "cdot" || tk.v === "*") {
        advance();
        left = { kind: "bin", name: "×", symbol: "×", label: "×", args: [left, parseUnary()] };
      } else if (["⊗", "⊕", "⊙"].includes(tk.v) || ["otimes", "oplus", "odot"].includes(tk.v)) {
        advance();
        const sym = (tk.v === "otimes" || tk.v === "⊗") ? "⊗" : (tk.v === "oplus" || tk.v === "⊕") ? "⊕" : "⊙";
        left = { kind: "bin", name: sym, symbol: sym, label: sym, args: [left, parseUnary()] };
      } else if (tk.v === "/" || tk.v === "÷" || tk.v === "div") {
        advance();
        left = { kind: "frac", name: "Div", symbol: "÷", label: "Div", args: [left, parseUnary()] };
      } else if (startsAtomToken(tk)) {
        // 隐式乘法：如 softmax(...)V 或 QK 拆开后的相邻变量
        const before = pos;
        const right = parseUnary();
        left = { kind: "bin", name: "×", symbol: "×", label: "×", args: [left, right] };
        if (pos === before) break; // 兜底防不动点
      } else break;
    }
    return left;
  }

  function parseUnary() {
    if (cur() && cur().v === "-") {
      advance();
      const v = parseUnary();
      return { kind: "var", name: "-" + v.name, label: `$-${v.label.replace(/^\$|\$$/g, "")}$`, args: [] };
    }
    return parseAtom();
  }

  function readSubSup() {
    let sub = "", sup = "", pow2 = false;
    while (cur() && (cur().v === "_" || cur().v === "^")) {
      const sig = cur().v;
      advance();
      let content = "";
      if (cur() && cur().v === "{") {
        content = joinTokensRaw(parseGroupTokens());
      } else if (cur()) {
        content = rawOf(cur());
        advance();
      }
      if (sig === "^" && content === "2") pow2 = true;
      else if (sig === "_") sub += `_{${content}}`;
      else sup += `^{${content}}`;
    }
    return { sub, sup, pow2 };
  }

  function parseAtom() {
    const tk = cur();
    if (!tk) return { kind: "var", name: "x", label: "x", args: [] };

    if (tk.v === "||") {
      advance();
      const inner = [];
      while (pos < tokens.length && cur().v !== "||") { inner.push(cur()); advance(); }
      if (cur() && cur().v === "||") advance();
      let ast = { kind: "fn", name: "Norm", label: "Norm ‖·‖", args: [parseFormulaTokens(inner)] };
      const r = readSubSup();
      if (r.pow2) ast = { kind: "fn", name: "Square", label: "Square (²)", args: [ast] };
      return ast;
    }

    if (tk.v === "(" || tk.v === "{") {
      advance();
      const inner = parseAdd();
      if (cur() && (cur().v === ")" || cur().v === "}")) advance();
      const r = readSubSup();
      let out = inner;
      if (r.pow2) out = { kind: "fn", name: "Square", label: "Square (²)", args: [out] };
      else if (r.sub || r.sup) {
        const innerLabel = inner.label.startsWith("$") ? inner.label.slice(1, -1) : inner.label;
        out = { kind: "var", name: innerLabel + r.sub + r.sup, label: `$${innerLabel}${r.sub}${r.sup}$`, args: [] };
      }
      return out;
    }

    if (tk.t === "cmd" && tk.v === "frac") {
      advance();
      const numT = parseGroupTokens();
      const denT = parseGroupTokens();
      return { kind: "frac", name: "Div", symbol: "÷", label: "Div", args: [parseFormulaTokens(numT), parseFormulaTokens(denT)] };
    }

    if (tk.t === "cmd" && tk.v === "sqrt") {
      advance();
      const inner = parseGroupTokens();
      return { kind: "fn", name: "Sqrt", label: "Sqrt √", args: [parseFormulaTokens(inner)] };
    }

    // \mathrm{...} / \text{...} / \operatorname{...}
    if (tk.t === "cmd" && ["mathrm", "text", "textrm", "operatorname", "mathbf", "mathit", "mathcal"].includes(tk.v)) {
      advance();
      const innerToks = cur() && cur().v === "{" ? parseGroupTokens() : [];
      const rawText = joinTokensRaw(innerToks).trim();
      if (cur() && cur().v === "(") {
        advance();
        const args = [];
        while (pos < tokens.length && cur().v !== ")") {
          const before = pos;
          args.push(parseAdd());
          if (cur() && cur().v === ",") advance(); else break;
          if (pos === before) break;
        }
        if (cur() && cur().v === ")") advance();
        const name = prettyVerbName(rawText);
        return { kind: "fn", name, label: name, args };
      }
      const clean = rawText.replace(/[{}\\]/g, "");
      return { kind: "var", name: clean, label: `$\\mathrm{${clean}}$`, args: [] };
    }

    // 希腊字母或符号命令（如 \lambda、\theta、\alpha）
    if (tk.t === "cmd") {
      advance();
      const r = readSubSup();
      const label = `$\\${tk.v}${r.sub}${r.sup}$`;
      return { kind: "var", name: tk.v + r.sub + r.sup, label, args: [] };
    }

    if (tk.t === "num") {
      advance();
      const r = readSubSup();
      return { kind: "var", name: tk.v + r.sup, label: r.sup ? `${tk.v}${r.sup.replace(/[{}^]/g, "")}` : tk.v, args: [] };
    }

    // 普通单词：先看是不是函数调用（紧跟括号）
    let word = tk.v;
    advance();
    if (cur() && cur().v === "(") {
      advance();
      const args = [];
      while (pos < tokens.length && cur().v !== ")") {
        const before = pos;
        args.push(parseAdd());
        if (cur() && cur().v === ",") advance(); else break;
        if (pos === before) break;
      }
      if (cur() && cur().v === ")") advance();
      const name = prettyVerbName(word);
      if (name === "Add") return { kind: "bin", name: "+", symbol: "+", label: "+", args };
      if (name === "Sub") return { kind: "bin", name: "-", symbol: "-", label: "-", args };
      if (name === "Mul") return { kind: "bin", name: "×", symbol: "×", label: "×", args };
      if (name === "Div") return { kind: "frac", name: "Div", symbol: "÷", label: "Div", args };
      const base = { kind: "fn", name, label: name, args };
      const r = readSubSup();
      return r.pow2 ? { kind: "fn", name: "Square", label: "Square (²)", args: [base] } : base;
    }

    const r = readSubSup();
    // 把标识符自带下标（如 Head_1、x_1）与后续上下标统一整理成 LaTeX 上下标结构
    let baseWord = word;
    let ownSub = "";
    const usIdx = word.indexOf("_");
    if (usIdx >= 0) {
      baseWord = word.slice(0, usIdx);
      ownSub = `_{${word.slice(usIdx + 1)}}`;
    }

    const labelTex = `${baseWord}${ownSub}${r.sub}${r.sup}`;
    const label = /[_^\\]/.test(labelTex) ? `$${labelTex}$` : labelTex;
    const vNode = { kind: "var", name: labelTex, label, args: [] };
    return r.pow2 ? { kind: "fn", name: "Square", label: "Square (²)", args: [vNode] } : vNode;
  }

  return parseAdd();
}

export function parseFormulaAst(input) {
  return parseFormulaTokens(tokenize(input));
}

// 把 AST 编译为 IR 节点与边；若传 reuseRootNode，则根函数动词直接由原节点承担（不另起重复的结果卡）
export function compileAstToIR(ast, { idPrefix = "fx", container = null, reuseRootNode = null, inlineLeafNotes = false } = {}) {
  const nodes = [];
  const edges = [];
  const varNodeByName = new Map();
  let counter = 0;
  const nextId = () => `${idPrefix}_${(++counter)}`;

  // inlineLeafNotes 模式下，叶子变量不单独建节点，而把参数文本收集为算子小注，保持主干单线不拥挤
  function collectInlineParams(subAst) {
    if (!subAst) return "";
    if (subAst.kind === "var") return String(subAst.label || subAst.name).replace(/^\$|\$$/g, "").replace(/[{}]/g, "");
    if (subAst.kind === "fn" && subAst.label && /Sqrt/.test(subAst.name)) return `√(${subAst.args.map(collectInlineParams).join(", ")})`;
    return subAst.label || subAst.name || "";
  }

  function emit(node, isRoot = false) {
    if (isRoot && reuseRootNode) {
      // 根动词由复用的原节点承担：只编译其子参数算子并连向原节点（根节点本身的小注若为空则写核心算子名提示）
      const nonVarArgs = (node.args || []).filter((c) => !(inlineLeafNotes && c.kind === "var"));
      const leafParams = (node.args || []).filter((c) => inlineLeafNotes && c.kind === "var").map(collectInlineParams).filter(Boolean);
      if (leafParams.length && !reuseRootNode.note) {
        reuseRootNode.note = leafParams.join(", ").slice(0, 20);
      }
      const childIds = nonVarArgs.map((c) => emit(c, false)).filter(Boolean);
      for (const cid of childIds) {
        edges.push({ id: `${idPrefix}_e_${edges.length + 1}`, from: cid, to: String(reuseRootNode.id), style: "main" });
      }
      return String(reuseRootNode.id);
    }
    if (node.kind === "var") {
      if (inlineLeafNotes) return null;
      const key = node.name;
      if (varNodeByName.has(key)) return varNodeByName.get(key);
      const id = nextId();
      nodes.push({ id, label: node.label || "x", kind: "pill", container, colorRole: "input" });
      varNodeByName.set(key, id);
      return id;
    }
    const nonVarArgs = (node.args || []).filter((c) => !(inlineLeafNotes && c.kind === "var"));
    const leafParams = (node.args || []).filter((c) => inlineLeafNotes && c.kind === "var").map(collectInlineParams).filter(Boolean);
    const childIds = nonVarArgs.map((c) => emit(c, false)).filter(Boolean);
    let id;
    if (node.kind === "bin" || node.kind === "frac") {
      id = nextId();
      const symbol = node.symbol || "+";
      nodes.push({
        id, label: symbol, kind: "op", symbol, container,
        ...(leafParams.length ? { note: leafParams.join(", ").slice(0, 20) } : {}),
      });
    } else {
      id = nextId();
      nodes.push({
        id, label: node.label || node.name || "Op", kind: "process", container,
        ...(leafParams.length ? { note: leafParams.join(", ").slice(0, 20) } : {}),
        ...(node.kind === "fn" && /loss/i.test(node.name) ? { colorRole: "loss" } : {}),
      });
    }
    for (const cid of childIds) {
      edges.push({ id: `${idPrefix}_e_${edges.length + 1}`, from: cid, to: id, style: "main" });
    }
    return id;
  }

  const rootId = emit(ast, true);
  return { nodes, edges, rootId };
}

// 找公式最左侧的主入口算子节点 id（外部输入流入公式计算链的起点，保证流向一致无对冲）
function findLeftmostOperatorId(subNodes, subEdges, reuseRootId, ast) {
  // 外部主链输入应进入「整个公式计算的最上游算子（拓扑序第一个非叶子节点）」，保证顺序流经所有动词再到结果
  const opNodes = subNodes.filter((n) => n.kind !== "pill");
  if (opNodes.length) {
    // 非 pill 之间的子图拓扑排序
    const opIds = opNodes.map((n) => n.id);
    const idSet = new Set(opIds);
    const ordered = [];
    const seen = new Set();
    const visit = (id) => {
      if (seen.has(id)) return;
      seen.add(id);
      for (const e of subEdges) if (e.to === id && idSet.has(e.from)) visit(e.from);
      ordered.push(id);
    };
    for (const id of opIds) visit(id);
    // 若原节点复用为根算子，它在 ordered 末尾，前面还有上游算子则取最上游者；若只有根算子自己则入口返回原节点
    const firstUpstream = ordered.find((id) => id !== reuseRootId);
    if (firstUpstream) return firstUpstream;
    return reuseRootId;
  }
  // 没有内部算子（如 Norm(x) 根由原节点承担且无算子参数）：直接流向原节点本身
  return reuseRootId;
  void ast;
}

// 在 IR 规范化前展开所有声明了 `formula`（或 `expandFormula: true` 且带 `math`）的节点
export function expandFormulaVerbsInIR(rawIR) {
  if (!rawIR || !Array.isArray(rawIR.nodes)) return rawIR;
  const targets = rawIR.nodes.filter((n) => n && (n.formula || (n.expandFormula && n.math)));
  if (!targets.length) return { ...rawIR };

  const allNewNodes = [];
  const allNewEdges = [];
  const edgeRedirect = new Map(); // 原入边目标重定向：targetNodeId -> entryOperatorId

  for (const n of rawIR.nodes) {
    if (!n || !(n.formula || (n.expandFormula && n.math))) {
      if (n) allNewNodes.push(n);
      continue;
    }
    const exprSrc = String(n.formula || n.math || "").trim();
    let lhs = "", rhs = exprSrc;
    let depth = 0;
    for (let i = 0; i < exprSrc.length; i += 1) {
      const ch = exprSrc[i];
      if (ch === "{") depth += 1;
      else if (ch === "}") depth -= 1;
      else if (ch === "=" && depth === 0) { lhs = exprSrc.slice(0, i).trim(); rhs = exprSrc.slice(i + 1).trim(); break; }
    }
    let sub;
    try {
      const ast = parseFormulaAst(rhs);
      // 纯变量/简单等式没有函数动词可展开：自动转入 n.math 以矢量公式渲染显示，保证写在 formula 里的公式不丢失、不露源码
      if (!ast || (!ast.args.length)) {
        const nf = { ...n };
        if (!nf.math) nf.math = rhs;
        allNewNodes.push(nf);
        continue;
      }
      // 仅当原节点没有独立业务名（label 为空或 label 与根动词同名）时才复用原节点承担根动词，避免同名双框；
      // 原节点有自己的业务结果名（如「故障风险评分」）时，根动词（如 Norm）也画成独立算子连向结果卡，保证每个动词都可见。
      const labelClean = String(n.label || "").replace(/\$/g, "").trim().toLowerCase();
      const rootVerbClean = String(ast.label || ast.name || "").replace(/\$/g, "").trim().toLowerCase();
      const canReuseAsRoot = ast.kind === "fn" && n.kind !== "op" && (!labelClean || labelClean === rootVerbClean || labelClean === String(ast.name || "").toLowerCase());
      const prefix = `fx_${String(n.id).replace(/[^A-Za-z0-9_]/g, "_")}`;
      // 若该节点已有外部入边（主链上游数据流入），叶子变量写进算子小注而不另画孤立输入 pill，避免三岔挤端口
      const hasExternalIn = (rawIR.edges || []).some((e) => String(e.to) === String(n.id));
      const workNode = { ...n };
      sub = compileAstToIR(ast, {
        idPrefix: prefix,
        container: n.container || null,
        reuseRootNode: canReuseAsRoot ? workNode : null,
        inlineLeafNotes: hasExternalIn,
      });
      if (workNode.note && workNode.note !== n.note) n = { ...n, note: workNode.note };
      if (!canReuseAsRoot) {
        // 根为二元运算（如 +、÷）：保留子图圆算子连向原输出节点 n，外部入边改接到圆算子前端
        sub.edges.push({ id: `${prefix}_out`, from: sub.rootId, to: String(n.id), style: "main" });
      }
      const entryOpId = findLeftmostOperatorId(sub.nodes, sub.edges, String(n.id), ast);
      edgeRedirect.set(String(n.id), entryOpId);

      allNewNodes.push(...sub.nodes);
      // 原节点作为结果/输出卡（若根动词复用了原节点，原节点 label 保留，note 只保留用户显式 note）
      const outNode = {
        ...n,
        label: String(n.label || (lhs ? varLabel(lhs) : "Output")).trim(),
        note: n.note || "",
        math: null,
        kind: n.kind === "op" ? "process" : (n.kind || "card"),
      };
      delete outNode.formula;
      allNewNodes.push(outNode);
      allNewEdges.push(...sub.edges);
    } catch {
      allNewNodes.push(n);
      continue;
    }
  }

  const nodeIds = new Set(allNewNodes.map((n) => n.id));
  const seen = new Set();
  const mergedEdges = [];
  const pushUnique = (from, to, proto) => {
    if (!nodeIds.has(from) || !nodeIds.has(to) || from === to) return;
    const key = `${from}->${to}`;
    if (seen.has(key)) return;
    seen.add(key);
    mergedEdges.push({ ...proto, from, to, id: proto.id || `fx_edge_${mergedEdges.length + 1}` });
  };
  // 1) 外部原有边：指向被展开节点的入边重定向到公式入口算子，保证数据流方向一致
  for (const e of (rawIR.edges || rawIR.messages || [])) {
    const from = String(e.from);
    const to = edgeRedirect.get(String(e.to)) || String(e.to);
    pushUnique(from, to, e);
  }
  // 2) 子图内部新生成的边：严格原样保留，绝不重定向（否则内部前向边会被折返成回环导致断链）
  for (const e of allNewEdges) {
    pushUnique(String(e.from), String(e.to), e);
  }

  // 若原图使用主干布局（spine 列表或 layout:"spine"），将展开后的算子主干链原位嵌入 spine 序列：
  // 原主链 A -> B(公式节点) -> C 变成 A -> [公式入口算子...] -> B -> C，公式自带的输入 pill 不塞进主干而是作为旁挂输入。
  const wantsSpine = rawIR.layout === "spine" || (Array.isArray(rawIR.spine) && rawIR.spine.length > 0) || rawIR.engine === "spine";
  let outSpine = Array.isArray(rawIR.spine) ? rawIR.spine.slice() : null;
  if (wantsSpine) {
    if (!outSpine || !outSpine.length) {
      // 自动推导主链节点顺序：从给定原始顶层非展开叶子的主链（沿 main 边从上游往下游走）提取节点序列
      const nonLeaf = rawIR.nodes.filter((n) => !allNewNodes.some((sn) => sn !== n && sn.id !== n.id && String(n.id).startsWith("fx_")) && n.kind !== "start" || n.kind === "start");
      void nonLeaf;
      const origIds = new Set(rawIR.nodes.map((n) => String(n.id)));
      const mainEdges = (rawIR.edges || []).filter((e) => (e.style || "main") === "main");
      const hasIn = new Set(mainEdges.map((e) => String(e.to)));
      const startCand = rawIR.nodes.map((n) => String(n.id)).find((id) => origIds.has(id) && !hasIn.has(id)) || String(rawIR.nodes[0]?.id || "");
      const chain = [];
      const visited = new Set();
      let curId = startCand;
      while (curId && !visited.has(curId) && origIds.has(curId)) {
        chain.push(curId);
        visited.add(curId);
        const nextE = mainEdges.find((e) => String(e.from) === curId && origIds.has(String(e.to)) && !visited.has(String(e.to)));
        curId = nextE ? String(nextE.to) : null;
      }
      if (chain.length >= 2) outSpine = chain;
    }
  }

  if (outSpine && outSpine.length) {
    const expandedNewIds = new Set();
    for (const t of targets) {
      // 找到属于该被展开节点的内部算子节点（以 fx_<nid>_ 开头且非原节点 id）
      const prefix = `fx_${String(t.id).replace(/[^A-Za-z0-9_]/g, "_")}_`;
      const opIds = allNewNodes.filter((n) => n.id.startsWith(prefix) && n.kind !== "pill").map((n) => n.id);
      if (!opIds.length) continue;
      for (const oid of opIds) expandedNewIds.add(oid);
      // 主算子链顺序：按拓扑顺序从入口到根排列（根节点是 t.id 本身，非 t.id 的内部算子排在其前面）
      const upstreamOps = opIds.filter((id) => id !== String(t.id));
      // 用子图内连线拓扑排序这些上游算子
      const sorted = topoOrderSubset(upstreamOps, allNewEdges);
      const idx = outSpine.indexOf(String(t.id));
      if (idx >= 0) {
        outSpine.splice(idx, 1, ...sorted, String(t.id));
      } else {
        // 原 spine 没包含该节点但它是主干一员时追加
        outSpine.push(...sorted, String(t.id));
      }
    }
    // 过滤掉 spine 中不存在的 id 与非算子的散点
    outSpine = outSpine.filter((id) => nodeIds.has(id));
  }

  return { ...rawIR, nodes: allNewNodes, edges: mergedEdges, ...(outSpine && outSpine.length ? { spine: outSpine } : {}) };
}

function topoOrderSubset(ids, allEdges) {
  const idSet = new Set(ids);
  const result = [];
  const visited = new Set();
  function visit(id) {
    if (visited.has(id)) return;
    visited.add(id);
    for (const e of allEdges) {
      if (e.to === id && idSet.has(e.from)) visit(e.from);
    }
    result.push(id);
  }
  for (const id of ids) visit(id);
  return result;
}
