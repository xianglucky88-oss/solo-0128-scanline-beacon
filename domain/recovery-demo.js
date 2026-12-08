import { exposureWindow } from './exposure.js';
import { rowEvidence } from './row.js';
import { windowBasis, ambientMean } from './ambient-harmonic.js';

const WIDTH = 96;
const HEIGHT = 64;
// 每区每色一个共用屏发光值；两区数值不同以验证逐区独立恢复。
const ZONE_VALUE = [
  [0.9, 0.5, 0.2],
  [0.3, 0.85, 0.25],
];

function frame() {
  const pixels = Array.from({ length: WIDTH * HEIGHT }, (_, i) => {
    const zone = i % WIDTH < WIDTH / 2 ? 0 : 1;
    return [...ZONE_VALUE[zone]];
  });
  return { width: WIDTH, height: HEIGHT, pixels };
}

function camera(partial) {
  return { exposure: 2.5, readout: 2.5, trigger: 0, gain: 4, order: 'down', ...partial };
}

function panel(partial) {
  const base = { hz: 1200, groups: 8, duty: 0.8, phase: 0, order: 'down', reverse: false };
  const merged = { ...base, ...partial };
  return { ...merged, period: 1000 / merged.hz };
}

// 每色真实底光系数（常量、正弦、余弦），所有校准区共用，各区范围均包含真值。
const COLOR_NAMES = ['红', '绿', '蓝'];
const TRUE_COEFF = {
  红: [0.08, 0.03, -0.02],
  绿: [0.06, -0.025, 0.018],
  蓝: [0.09, 0.015, 0.024],
};

function blackRows(period, cameraSetting, height) {
  return Array.from({ length: height }, (_, y) => {
    const basis = windowBasis(exposureWindow(y, height, cameraSetting), period);
    // 黑场读数 = 底光曝光均值经该拍相机增益计入后的结果。
    return {
      values: COLOR_NAMES.map((name) => ambientMean(TRUE_COEFF[name], basis) * cameraSetting.gain),
    };
  });
}

function buildShot(spec, frameData, period, height, zones, options = {}) {
  const cover = Array.from({ length: height }, (_, y) =>
    rowEvidence({ frame: { height }, panel: spec.panel, camera: spec.camera }, y));
  const rows = cover.map((row, y) => {
    const basis = windowBasis(row.window, period);
    const crop = options.cropRows?.includes(y) ?? false;
    const values = zones.map((zone) => COLOR_NAMES.map((name, c) => {
      const screen = ZONE_VALUE[zone][c];
      const screenLight = options.screenOff ? 0 : screen * row.ratio * spec.camera.gain;
      return screenLight + ambientMean(TRUE_COEFF[name], basis);
    }));
    return { values, crop };
  });
  return { panel: spec.panel, camera: spec.camera, rows };
}

export function recoveryDemo() {
  const frameData = frame();
  const period = 10;
  const black = [
    { camera: camera({ trigger: 0.1, gain: 4 }), rows: blackRows(period, camera({ trigger: 0.1, gain: 4 }), HEIGHT) },
    { camera: camera({ trigger: 1.7, gain: 3 }), rows: blackRows(period, camera({ trigger: 1.7, gain: 3 }), HEIGHT) },
  ];

  const zones = [
    { start: 0, end: WIDTH / 2 },
    { start: WIDTH / 2, end: WIDTH },
  ];
  const zoneIndex = [0, 1];

  const shots = [
    buildShot({ panel: panel({ phase: 0.02 }), camera: camera({ trigger: 0.2, gain: 4 }) }, frameData, period, HEIGHT, zoneIndex),
    buildShot({ panel: panel({ hz: 1350, phase: -0.04 }), camera: camera({ trigger: 1.1, gain: 5.5 }) },
      frameData, period, HEIGHT, zoneIndex, { cropRows: [3, 4] }),
    // 全暗（无亮灯），不计有效带图拍摄。
    buildShot({ panel: panel({ duty: 0 }), camera: camera({ trigger: 0.4, gain: 4 }) },
      frameData, period, HEIGHT, zoneIndex, { screenOff: true }),
    // 零增益，不计有效带图拍摄。
    buildShot({ panel: panel(), camera: camera({ trigger: 0.6, gain: 0 }) }, frameData, period, HEIGHT, zoneIndex),
  ];

  return {
    version: 1,
    frame: frameData,
    recovery: {
      period,
      referenceGain: 4,
      idealDuty: 0.125,
      readTolerance: 0.01,
      handoffTolerance: 0.04,
      ranges: { constant: [-0.2, 0.2], sine: [-0.08, 0.08], cosine: [-0.08, 0.08] },
      zones,
      black,
      shots,
    },
  };
}

export { ZONE_VALUE, COLOR_NAMES };
