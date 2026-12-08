import { integer, object, within } from './validation.js';
import { readPanel } from './panel.js';
import { readCamera } from './camera.js';
import { scanOrder } from './order.js';

export function readCoefficientRanges(raw, label) {
  object(raw, label);
  const names = [['constant', '常量'], ['sine', '正弦'], ['cosine', '余弦']];
  return names.map(([key, name]) => {
    const edge = raw[key];
    if (!Array.isArray(edge) || edge.length !== 2) throw Error(`${label}${name}系数范围须含两个端点`);
    const low = within(edge[0], -100, 100, `${label}${name}系数下限`);
    const high = within(edge[1], -100, 100, `${label}${name}系数上限`);
    if (high < low) throw Error(`${label}${name}系数范围上下限颠倒`);
    return [low, high];
  });
}

function readTriple(line, label) {
  if (!Array.isArray(line) || line.length !== 3) throw Error(`${label}须有三个分量`);
  return line.map((value) => within(value, -10, 10, `${label}读数`));
}

function readBlackRows(raw, height, label) {
  if (!Array.isArray(raw) || raw.length !== height) throw Error(`${label}须逐行给出 ${height} 行读数`);
  return raw.map((line, y) => {
    if (Array.isArray(line)) return { values: readTriple(line, `${label}第 ${y + 1} 行`), crop: false };
    object(line, `${label}第 ${y + 1} 行`);
    return { values: readTriple(line.values, `${label}第 ${y + 1} 行`), crop: line.crop === true };
  });
}

// 带图拍摄逐行按校准区给出三色读数：rows[y].values[zoneIndex][color]。
function readShotRows(raw, height, zoneCount, label) {
  if (!Array.isArray(raw) || raw.length !== height) throw Error(`${label}须逐行给出 ${height} 行读数`);
  return raw.map((line, y) => {
    const source = Array.isArray(line) ? { values: line } : line;
    if (!Array.isArray(source.values) || source.values.length !== zoneCount) {
      throw Error(`${label}第 ${y + 1} 行须按 ${zoneCount} 个校准区给出读数`);
    }
    const values = source.values.map((zone, z) => readTriple(zone, `${label}第 ${y + 1} 行校准区 ${z + 1}`));
    return { values, crop: source.crop === true };
  });
}

function readBlack(raw, height, label) {
  object(raw, label);
  const camera = readCamera(raw.camera);
  scanOrder(camera, '黑场摄像读出顺序');
  const rows = readBlackRows(raw.rows, height, `${label}逐行读数`);
  return { camera, rows };
}

function readShot(raw, height, zoneCount, label) {
  object(raw, label);
  const panel = readPanel(raw.panel, height);
  scanOrder(panel, `${label}扫描顺序`);
  const camera = readCamera(raw.camera);
  scanOrder(camera, `${label}摄像读出顺序`);
  const rows = readShotRows(raw.rows, height, zoneCount, `${label}逐行读数`);
  return { panel, camera, rows };
}

export function readRecovery(raw, frame) {
  object(raw, '无底光恢复工单');
  const height = frame.height;
  const period = within(raw.period, 1e-4, 1e6, '底光周期毫秒');
  const referenceGain = within(raw.referenceGain, 1e-6, 1e6, '参考增益');
  const idealDuty = within(raw.idealDuty, 1e-9, 1, '原理想占空比');
  const readTolerance = within(raw.readTolerance, 0, 10, '读数容差');
  const handoffTolerance = within(raw.handoffTolerance, 0, 10, '交片容差');
  const base = readCoefficientRanges(raw.ranges ?? {}, '共用系数');
  if (!Array.isArray(raw.zones) || !raw.zones.length || raw.zones.length > 8) throw Error('校准区需要一至八个');
  let cursor = 0;
  const zones = raw.zones.map((zone, index) => {
    object(zone, `校准区 ${index + 1}`);
    const start = integer(zone.start, 0, frame.width - 1, `校准区 ${index + 1} 左边界`);
    const end = integer(zone.end, start + 1, frame.width, `校准区 ${index + 1} 右边界`);
    if (start !== cursor) throw Error('校准区必须互不重叠且按序排列');
    const ranges = zone.ranges ? readCoefficientRanges(zone.ranges, `校准区 ${index + 1}`) : base;
    cursor = end;
    return { index, start, end, ranges };
  });
  if (!Array.isArray(raw.black) || raw.black.length < 1) throw Error('至少需要一次关屏黑场拍摄');
  const black = raw.black.map((entry, index) => readBlack(entry, height, `黑场 ${index + 1}`));
  if (!Array.isArray(raw.shots) || raw.shots.length < 1) throw Error('至少需要一次带图拍摄');
  const shots = raw.shots.map((entry, index) => readShot(entry, height, zones.length, `带图拍摄 ${index + 1}`));
  return { period, referenceGain, idealDuty, readTolerance, handoffTolerance, zones, black, shots };
}
