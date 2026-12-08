import { exposureWindow } from './exposure.js';
import { stripPulses, stripOverlap } from './calibration-timing.js';

// 对固定口令，每行的覆盖比 r(s) 是带码起点 s 的分段线性函数，
// 仅当某个发光符号边界穿过行曝光窗口的起点或终点时斜率才变化。
// 收集这些断点，把闭搜索区间切成 r(s) 为线性的若干段。
export function rowGeometry(work, passcode) {
  const { camera, height, timing } = work;
  const lower = timing.origin;
  const upper = timing.origin + timing.searchMs;
  const rows = [];
  for (let row = 0; row < height; row += 1) {
    const window = exposureWindow(row, height, camera);
    const boundaries = [];
    for (let k = 0; k < timing.cycleSymbols; k += 1) {
      if (!passcode.symbols[k]) continue;
      // 高符号发光窗口为 [s + k*T, s + (k+1)*T)，周期 cycleMs 重复。
      // 其起点边与终点边穿过行曝光窗任一端点时都会改变覆盖比斜率，
      // 故对边偏移 e∈{k, k+1} 都生成断点；由 b = edge - e*T - n*cycleMs 反推跨圈 n。
      for (const edgeOffset of [k, k + 1]) {
        for (const edge of [window.start, window.end]) {
          const nMin = Math.floor((edge - edgeOffset * timing.symbolMs - upper) / timing.cycleMs);
          const nMax = Math.ceil((edge - edgeOffset * timing.symbolMs - lower) / timing.cycleMs);
          for (let n = nMin; n <= nMax; n += 1) {
            const b = edge - edgeOffset * timing.symbolMs - n * timing.cycleMs;
            if (b >= lower - 1e-10 && b <= upper + 1e-10) boundaries.push(b);
          }
        }
      }
    }
    rows.push({ row, window, boundaries });
  }
  return rows;
}

// 在统一闭区间 [origin, origin+searchMs] 内收集全部断点并排序，附带段内采样点。
export function startSegments(work, geometry) {
  const { timing } = work;
  const lower = timing.origin;
  const upper = timing.origin + timing.searchMs;
  const points = new Set([lower, upper]);
  for (const geo of geometry) {
    for (const b of geo.boundaries) {
      if (b > lower + 1e-10 && b < upper - 1e-10) points.add(b);
    }
  }
  const sorted = [...points].sort((a, b) => a - b);
  const segments = [];
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (b - a <= 1e-10) continue;
    segments.push({ start: a, end: b, mid: (a + b) / 2 });
  }
  return { lower, upper, breakpoints: sorted, segments };
}

// 计算某口令在给定起点下，每一行的覆盖比与重叠毫秒（含跨圈）。
export function ratiosAt(work, passcode, start) {
  const { camera, height } = work;
  const pulses = stripPulses(passcode, work.timing, start);
  const ratios = new Array(height);
  for (let row = 0; row < height; row += 1) {
    const window = exposureWindow(row, height, camera);
    const { lit, ratio } = stripOverlap(window, pulses);
    ratios[row] = { row, window, lit, ratio };
  }
  return ratios;
}
