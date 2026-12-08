import { integer, object, within } from './validation.js';
import { readCamera } from './camera.js';
import { scanOrder } from './order.js';

// 校对带工单：原扫描照常，指定窄列按候选口令的循环高低发光符号调制。
// 时间统一毫秒，带码起点、屏时钟与已知触发共用毫秒基准。
export function readCalibration(raw) {
  object(raw, '校对工单');
  if (raw.version !== 1) throw Error('仅支持校对工单版本 1');

  object(raw.camera, '摄像机');
  const camera = readCamera(raw.camera);
  scanOrder(camera, '摄像读出顺序');

  const height = integer(raw.height, 8, 180, '画幅行数');
  const width = integer(raw.width, 8, 240, '图像宽度');

  const strip = readStrip(raw.strip, width);
  const timing = readTiming(raw.timing);
  const passcodes = readPasscodes(raw.passcodes, timing);
  const rows = readRows(raw.rows, height);

  return { width, height, camera, strip, timing, passcodes, rows };
}

function readStrip(raw, width) {
  object(raw, '校对带');
  const start = integer(raw.start, 0, width - 1, '校对带起始列');
  const span = integer(raw.span, 1, width - start, '校对带列宽');
  return { start, end: start + span, span };
}

function readTiming(raw) {
  object(raw, '符号时基');
  const symbolMs = within(raw.symbolMs, 0.01, 1000, '符号时长');
  const cycleSymbols = integer(raw.cycleSymbols, 1, 256, '圈长符号数');
  const origin = within(raw.origin, -1000, 1000, '时基原点毫秒');
  const search = within(raw.searchMs, 0, 1000, '起点搜索区间毫秒');
  return { symbolMs, cycleSymbols, cycleMs: symbolMs * cycleSymbols, origin, searchMs: search };
}

function readPasscodes(raw, timing) {
  if (!Array.isArray(raw) || raw.length < 1 || raw.length > 16) throw Error('候选口令需要一至十六个');
  const seen = new Set();
  return raw.map((entry, index) => {
    object(entry, `候选口令 ${index + 1}`);
    const name = typeof entry.name === 'string' && entry.name ? entry.name : `口令${index + 1}`;
    if (seen.has(name)) throw Error(`候选口令名称重复：${name}`);
    seen.add(name);
    if (!Array.isArray(entry.symbols) || entry.symbols.length !== timing.cycleSymbols) {
      throw Error(`口令 ${name} 的符号数须等于圈长 ${timing.cycleSymbols}`);
    }
    const symbols = entry.symbols.map((bit) => {
      if (bit !== 0 && bit !== 1) throw Error(`口令 ${name} 仅接受 0/1 发光符号`);
      return bit;
    });
    if (!symbols.some(Boolean)) throw Error(`口令 ${name} 全程不亮，无法承担校对带`);
    return { name, symbols };
  });
}

function readRows(raw, height) {
  if (!Array.isArray(raw)) throw Error('逐行读数必须为数组');
  const byIndex = new Map();
  for (const entry of raw) {
    object(entry, '逐行读数');
    const row = integer(entry.row, 0, height - 1, '行号');
    if (byIndex.has(row)) throw Error(`行号 ${row} 重复读数`);
    const kind = entry.kind;
    if (kind !== 'interval' && kind !== 'point' && kind !== 'missing') {
      throw Error(`行 ${row} 的读数类型须为 interval、point 或 missing`);
    }
    if (kind === 'missing') {
      byIndex.set(row, { row, kind });
      continue;
    }
    const low = within(entry.low, 0, 1, `行 ${row} 读数下界`);
    const saturated = entry.saturated === true;
    if (kind === 'point') {
      if (saturated) throw Error(`行 ${row} 单点读数不能标记仅饱和下界`);
      byIndex.set(row, { row, kind, low, high: low, saturated: false });
    } else {
      const high = within(entry.high, low, 1, `行 ${row} 读数上界`);
      byIndex.set(row, { row, kind, low, high, saturated });
    }
  }
  if (byIndex.size !== height) throw Error('工单须给出每一行的读数、下界或缺测记录');
  const rows = Array.from({ length: height }, (_, row) => byIndex.get(row));
  if (!rows.some((entry) => entry.kind !== 'missing')) throw Error('全部行缺测，无法识别口令，须补拍');
  return rows;
}
