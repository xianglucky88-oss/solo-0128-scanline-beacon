import { exposureWindow } from './exposure.js';
import { prefix } from './periodic.js';

// 融合快速可行性判定：对给定起点直接逐行计算周期重叠（含跨圈）并即时收窄底光交集，
// 任一行冲突即提前返回，避免生成中间脉冲/覆盖比数组，是求解器的热路径。
// 与 directFeasibleAt 的数学口径完全一致，仅减少对象分配与重复遍历。
export function fastFeasible(work, passcode, s) {
  const { camera, height, timing, rows } = work;
  const gain = camera.gain;
  const { symbolMs, cycleMs } = timing;
  const highSymbols = [];
  for (let k = 0; k < timing.cycleSymbols; k += 1) {
    if (passcode.symbols[k]) highSymbols.push(k);
  }

  let low = 0;
  let high = 1;
  let count = 0;
  for (const entry of rows) {
    if (entry.kind === 'missing') continue;
    count += 1;
    const window = exposureWindow(entry.row, height, camera);
    let lit = 0;
    for (const k of highSymbols) {
      const pulseStart = s + k * symbolMs;
      const litHigh = prefix(window.end - pulseStart, cycleMs, symbolMs);
      const litLow = prefix(window.start - pulseStart, cycleMs, symbolMs);
      lit += Math.max(0, Math.min(window.end - window.start, litHigh - litLow));
    }
    const ratio = lit / camera.exposure;
    const shift = gain * ratio;
    low = Math.max(low, entry.low - shift);
    if (entry.kind === 'point') high = Math.min(high, entry.low - shift);
    else if (!entry.saturated) high = Math.min(high, entry.high - shift);
    if (low > high + 1e-9) return false;
  }
  return count > 0 && high >= -1e-9 && low <= 1 + 1e-9;
}
