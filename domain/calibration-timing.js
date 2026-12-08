import { overlap } from './periodic.js';

// 某口令在给定起点下的周期性发光脉冲集合。
// 每个高符号在一圈内对应一个发光窗口，圈长 cycleMs 周期性重复（含跨圈）。
// 仅高符号发光；窗口起点相对带码起点对齐到符号边界。
export function stripPulses(passcode, timing, start) {
  const { symbolMs, cycleSymbols, cycleMs } = timing;
  const pulses = [];
  for (let k = 0; k < cycleSymbols; k += 1) {
    if (!passcode.symbols[k]) continue;
    pulses.push({ period: cycleMs, start: start + k * symbolMs, length: symbolMs });
  }
  return pulses;
}

// 行曝光窗口与某口令亮窗的实际重叠毫秒数（跨圈由 periodic.overlap 处理）。
export function stripOverlap(window, pulses) {
  let lit = 0;
  for (const pulse of pulses) lit += overlap(window, pulse);
  const exposure = window.end - window.start;
  return { lit, ratio: exposure > 0 ? lit / exposure : 0 };
}
