// 预充档签发 CLI：node tools/precharge.js [--order work-order.json] [--out artifacts/precharge]
// 执行工单 -> 逐档模拟/验收 -> 选择最低合格档 -> 写出共轨图、各区拆轨图与证据。
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { officialPrechargeOrder } from '../domain/precharge-order.js';
import { deliverPrecharge } from './precharge-deliver.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const defaultOut = path.resolve(here, '..', 'artifacts', 'precharge');

const args = process.argv.slice(2);
let order = officialPrechargeOrder();
let outDir = defaultOut;
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--order') order = JSON.parse(await readFile(args[++i], 'utf8'));
  else if (args[i] === '--out') outDir = path.resolve(args[++i]);
  else if (args[i] === '--help' || args[i] === '-h') {
    console.log('用法: node tools/precharge.js [--order <工单JSON>] [--out <产物目录>]');
    process.exit(0);
  } else throw Error(`未知参数 ${args[i]}`);
}

const result = await deliverPrecharge(order, outDir);
console.log(`工单 ${result.orderId}：${result.status === 'issued' ? `签发 ${result.selectedLabel}` : '最高档失败，不予签发（已保留各档已开图）'}`);
for (const l of result.levels) {
  console.log(`  第 ${l.index + 1} 档 q0=${l.level}: maxDelta=${l.maxDelta.toFixed(4)} 下降量=${result.decline} ${l.pass ? 'PASS' : 'FAIL'}`);
}
if (result.tieGroups.length) console.log(`边界等价档组: ${result.tieGroups.map(g => g.map(t => `q=${t.level}`).join(' ≡ ')).join('；')}`);
console.log(`产物目录: ${outDir}`);
if (result.status !== 'issued') process.exitCode = 2;
