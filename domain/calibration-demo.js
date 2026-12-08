import { exposureWindow } from './exposure.js';
import { stripPulses, stripOverlap } from './calibration-timing.js';

// 构造一份自洽的校对工单：用已知口令、起点和底光正向生成逐行读数，
// 同时混入缺测行与仅饱和下界行，供识别流程验证。
export function calibrationDemo(options = {}) {
  const height = options.height ?? 24;
  const width = options.width ?? 40;
  const camera = {
    exposure: options.exposure ?? 0.5,
    readout: options.readout ?? 4.2,
    trigger: options.trigger ?? 0.2,
    gain: options.gain ?? 0.8,
    order: options.order ?? 'down',
    reverse: false,
  };
  const timing = {
    symbolMs: options.symbolMs ?? 0.9,
    cycleSymbols: options.cycleSymbols ?? 8,
    cycleMs: (options.symbolMs ?? 0.9) * (options.cycleSymbols ?? 8),
    origin: options.origin ?? 0,
    searchMs: options.searchMs ?? (options.symbolMs ?? 0.9) * (options.cycleSymbols ?? 8),
  };
  const strip = { start: options.stripStart ?? 6, span: options.stripSpan ?? 2, end: (options.stripStart ?? 6) + (options.stripSpan ?? 2) };

  const truth = {
    name: '信标甲',
    symbols: options.symbols ?? [1, 0, 1, 1, 0, 1, 0, 1],
  };
  const decoys = options.decoys ?? [
    { name: '信标乙', symbols: [0, 0, 0, 0, 0, 0, 0, 1] },
    { name: '信标丙', symbols: [1, 1, 1, 1, 1, 1, 1, 0] },
  ];
  const start = options.start ?? 1.3;
  const base = options.base ?? 0.04;

  const pulses = stripPulses(truth, timing, start);
  const forcedSaturated = new Set(options.saturatedRows ?? []);
  const rows = [];
  for (let row = 0; row < height; row += 1) {
    const window = exposureWindow(row, height, camera);
    const { ratio } = stripOverlap(window, pulses);
    const value = base + camera.gain * ratio;
    if (options.missingRows?.includes(row)) {
      rows.push({ row, kind: 'missing' });
    } else if (options.pointRows?.includes(row)) {
      if (value >= 1 - 1e-9) throw Error(`单点行 ${row} 的正向信号已达上界，无法给出精确读数`);
      // 单点读数为精确测量，保留完整浮点精度，避免舍入偏差与区间行约束冲突。
      rows.push({ row, kind: 'point', low: value });
    } else if (value >= 1 - 1e-9 || forcedSaturated.has(row)) {
      // 正向信号达到上界即为真实的仅饱和下界证据；工单只给出下界。
      rows.push({ row, kind: 'interval', low: 1, high: 1, saturated: true });
    } else {
      const half = options.tolerance ?? 0.012;
      const low = Math.max(0, value - half);
      const high = Math.min(1, value + half);
      rows.push({ row, kind: 'interval', low: round(low), high: round(high), saturated: false });
    }
  }

  return {
    version: 1,
    width,
    height,
    camera: { exposure: camera.exposure, readout: camera.readout, trigger: camera.trigger, gain: camera.gain, order: camera.order },
    strip: { start: strip.start, span: strip.span },
    timing: { symbolMs: timing.symbolMs, cycleSymbols: timing.cycleSymbols, origin: timing.origin, searchMs: timing.searchMs },
    passcodes: [truth, ...decoys],
    rows,
    _truth: { name: truth.name, start, base },
  };
}

function round(value) {
  return Math.min(1, Math.max(0, Math.round(value * 1e6) / 1e6));
}
