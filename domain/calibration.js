import { readCalibration } from './calibration-input.js';
import { solveCalibration } from './calibration-solver.js';
import { reconstruct } from './calibration-reconstruct.js';
import { ratiosAt } from './calibration-geometry.js';

// 校对带口令识别入口。普通屏摄走原 run 流程，不在此处理。
export function calibrate(raw) {
  const work = readCalibration(raw);
  const result = solveCalibration(work);

  const evidence = {
    timing: {
      symbolMs: work.timing.symbolMs,
      cycleSymbols: work.timing.cycleSymbols,
      cycleMs: work.timing.cycleMs,
      origin: work.timing.origin,
      searchMs: work.timing.searchMs,
    },
    strip: { ...work.strip },
    camera: {
      exposure: work.camera.exposure,
      readout: work.camera.readout,
      trigger: work.camera.trigger,
      gain: work.camera.gain,
      order: work.camera.order,
    },
    rows: rowEvidence(work, result),
  };

  if (result.status !== 'issued') {
    return {
      kind: 'calibration',
      width: work.width,
      height: work.height,
      ...result,
      ...evidence,
      message: verdictText(result),
    };
  }

  const passcode = work.passcodes.find((candidate) => candidate.name === result.issued.name);
  const ratios = ratiosAt(work, passcode, result.issued.start);
  const solution = { base: result.issued.base, ratios };
  const image = reconstruct(work, solution);

  return {
    kind: 'calibration',
    width: work.width,
    height: work.height,
    ...result,
    ...evidence,
    ...image,
    message: verdictText(result),
  };
}

function verdictText(result) {
  if (result.status === 'issued') {
    return `签发口令「${result.issued.name}」，最早可行起点 ${result.issued.start} ms，最低底光 ${result.issued.base}`;
  }
  if (result.status === 'ambiguous') {
    const names = result.candidates.filter((candidate) => candidate.feasible).map((candidate) => candidate.name).join('、');
    return `多个口令可行（${names}），起点与底光不唯一，须补拍`;
  }
  return '存在有效读数但无候选口令可解释，报冲突，须核对工单或补拍';
}

// 统一时基下逐行证据：曝光窗口、与亮窗的实际重叠、读数约束及满足情况。
function rowEvidence(work, result) {
  const issued = result.issued;
  return work.rows.map((entry) => {
    const base = {
      行号: entry.row,
      读数类型: entry.kind === 'missing' ? '缺测' : entry.saturated ? '仅饱和下界' : entry.kind === 'point' ? '单点' : '线性区间',
      下界: entry.kind === 'missing' ? null : Number(entry.low.toFixed(6)),
      上界: entry.kind === 'interval' && !entry.saturated ? Number(entry.high.toFixed(6)) : null,
    };
    if (!issued) return base;
    const passcode = work.passcodes.find((candidate) => candidate.name === issued.name);
    const ratios = ratiosAt(work, passcode, issued.start);
    const r = ratios[entry.row];
    const predicted = result.issued.base + work.camera.gain * r.ratio;
    return {
      ...base,
      曝光起点: Number(r.window.start.toFixed(4)),
      曝光终点: Number(r.window.end.toFixed(4)),
      亮窗重叠毫秒: Number(r.lit.toFixed(4)),
      覆盖比: Number(r.ratio.toFixed(4)),
      重建读数: Number(predicted.toFixed(6)),
    };
  });
}
