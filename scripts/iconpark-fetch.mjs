#!/usr/bin/env node
/**
 * iconpark-fetch.mjs — 按语义关键词获取 IconPark 图标并输出画板兼容 SVG
 *
 * 用法：
 *   node iconpark-fetch.mjs <关键词...> [--theme outline|filled|two-tone|multi-color]
 *                           [--size 48] [--stroke 3] [--color #4E78D6] [--list]
 *   多个关键词时取第一个匹配成功的；--list 列出全部图标名与分类。
 *
 * 输出：清洗后的 <g> 片段（viewBox 归一 48x48 局部坐标），stdout。
 * 嵌入：复制 <g> 子元素包 translate(X,Y) 放进主 SVG；或整个 <g> 作为 svg 节点写入。
 *
 * 依赖：NODE_PATH 指向装有 @icon-park/svg 的 node_modules（托管工作区）。
 */
import { createRequire } from 'node:module';


const args = process.argv.slice(2);
const opt = { theme: 'outline', size: 48, stroke: 3, color: '#4E78D6', list: false, kws: [] };
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--theme') opt.theme = args[++i];
  else if (args[i] === '--size') opt.size = +args[++i];
  else if (args[i] === '--stroke') opt.stroke = +args[++i];
  else if (args[i] === '--color') opt.color = args[++i];
  else if (args[i] === '--list') opt.list = true;
  else opt.kws.push(args[i].toLowerCase());
}

const require = createRequire(import.meta.url);
const pkgPath = require.resolve('@icon-park/svg/package.json');
const pkgDir = pkgPath.replace(/package\.json$/, '');
const iconsMeta = require(pkgDir + '/icons.json');
// es/ 构建含无扩展名 ESM import（仅打包器可用），node 下走 CJS lib/
const park = require(pkgDir + '/lib/index.js');

// (kebab 已不需要)
const allNames = iconsMeta.map((m) => ({ name: m.name, category: m.category, labels: (m.labels || []).join(',') }));

if (opt.list) {
  for (const n of allNames) console.log(`${n.name}\t${n.category}\t${n.labels}`);
  process.exit(0);
}

if (!opt.kws.length) {
  console.error('用法: node iconpark-fetch.mjs <关键词...> [--theme outline] [--size 48] [--stroke 3] [--color #hex] [--list]');
  process.exit(1);
}

// 语义匹配：精确名 > 名包含 > 分类/标签包含
const pascal = (s) => s.replace(/(^|-)([a-z0-9])/g, (_, __, c) => c.toUpperCase());
const exact = allNames.find((n) => opt.kws.includes(n.name));
const hit = exact
  || allNames.find((n) => opt.kws.some((k) => n.name.includes(k)))
  || allNames.find((n) => {
    const hay = `${n.category} ${n.labels}`.toLowerCase();
    return opt.kws.some((k) => hay.includes(k));
  });
if (!hit) {
  console.error(`未匹配到图标，试试 --list 查看全部，或换关键词（英文，如 computer/server/brain/robot/network）`);
  process.exit(2);
}

const Comp = park[pascal(hit.name)];
if (typeof Comp !== 'function') {
  console.error(`图标 ${hit.name} 存在于元数据但无导出函数`);
  process.exit(3);
}

let svg = Comp({
  theme: opt.theme,
  size: opt.size,
  strokeWidth: opt.stroke,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
  colors: [opt.color],
});

// 清洗：去 svg 壳/注释/title/clipPath（画板不支持 clipPath，必须剥掉），stroke 颜色统一为目标色
const inner = svg
  .replace(/<title[\s\S]*?<\/title>/gi, '')
  .replace(/<!--[\s\S]*?-->/g, '')
  .replace(/<defs>[\s\S]*?<\/defs>/gi, '')
  .replace(/ clip-path="[^"]*"/gi, '')
  .replace(/^[\s\S]*?<svg[^>]*>/i, '')
  .replace(/<\/svg>[\s\S]*$/i, '')
  .replace(/#000/gi, opt.color)
  .replace(/currentColor/gi, opt.color)
  .replace(/\s*\n\s*/g, '');

console.log(`<!-- IconPark: ${hit.name} (${opt.theme}, ${opt.size}px) 语义: ${opt.kws.join(',')} -->`);
console.log(`<g transform="translate(0,0)" fill="none">${inner}</g>`);
console.error(`[ok] ${hit.name} · 分类 ${hit.category} · 嵌入时把 translate(0,0) 改为目标坐标，颜色 ${opt.color}`);
