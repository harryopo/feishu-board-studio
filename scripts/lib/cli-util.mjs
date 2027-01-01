// cli-util.mjs — 轻量 CLI 参数工具（避免把 --flag value 中的 value 误当成位置参数）

// 常见带值选项集合（与 scripts/ 下各 CLI 参数保持一致）
export const VALUE_FLAGS = new Set([
  "--out", "--out-dir", "--engine", "--venue", "--column", "--width-pt", "--font-pt", "--max-attempts", "--max-candidates",
  "--typography-preset", "--evidence-policy", "--requirements", "--baseline", "--revision-log", "--drift-threshold",
  "--whiteboard-token", "--doc-url", "--doc-id", "--create-doc-title", "--idempotent-token", "--source", "--input-format",
  "--export", "--query", "--output", "--layout", "--font-family", "--academic-preset", "--font-latin", "--font-cjk", "--json",
]);

export function positionalArgs(args, extraValueFlags = []) {
  const vf = new Set([...VALUE_FLAGS, ...extraValueFlags]);
  const pos = [];
  const arr = Array.isArray(args) ? args : [];
  for (let i = 0; i < arr.length; i += 1) {
    const a = arr[i];
    if (a.startsWith("--")) {
      // 支持 --flag=value 形式
      if (!a.includes("=") && vf.has(a) && i + 1 < arr.length) i += 1;
      continue;
    }
    if (a.startsWith("-") && a.length > 1) continue;
    pos.push(a);
  }
  return pos;
}

export function firstJsonPositional(args, extraValueFlags = []) {
  return positionalArgs(args, extraValueFlags).find((a) => a.endsWith(".json")) || null;
}
