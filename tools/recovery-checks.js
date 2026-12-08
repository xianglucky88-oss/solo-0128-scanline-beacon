import assert from 'node:assert/strict';
import { run } from '../domain/run.js';
import { recoveryDemo, ZONE_VALUE } from '../domain/recovery-demo.js';
import { encode } from '../domain/display.js';

const COLOR_INDEX = { 红: 0, 绿: 1, 蓝: 2 };

function channel(result, zoneIndex, colorName) {
  return result.recovery.zones[zoneIndex].channels[COLOR_INDEX[colorName]];
}

function clone() {
  return structuredClone(recoveryDemo());
}

// 基线：两区三色全部恢复，且恢复中点等于按参考增益与理想占空比折算的真值。
export function recovery_baseline() {
  const result = run(clone());
  assert.equal(result.recovery.statuses.length, 6);
  assert.ok(result.recovery.statuses.every((status) => status.status === 'recovered'));
  const scale = result.input.recovery.referenceGain * result.input.recovery.idealDuty;
  result.recovery.zones.forEach((zone, zoneIndex) => {
    zone.channels.forEach((channel) => {
      const truth = ZONE_VALUE[zoneIndex][COLOR_INDEX[channel.color]] * scale;
      assert.ok(Math.abs(channel.value - truth) < 1e-9);
      assert.ok(channel.breadth <= result.input.recovery.handoffTolerance + 1e-12);
      assert.equal(channel.valid, 2);
    });
  });
  // 恢复图对应像素已替换；原图保留。
  const x = 5;
  const y = 4;
  const recoveredRed = result.recovered[(y * result.width + x) * 3];
  const expected = encode(ZONE_VALUE[0][0] * scale);
  assert.equal(recoveredRed, expected);
  assert.notDeepEqual(result.recovered, result.original);
}

// 无亮灯与零增益拍摄不计有效带图；若有效张数不足两次则保留原图读数。
export function recovery_insufficient() {
  const input = clone();
  // 只保留一张有效带图，其余两张有效拍摄改为全暗。
  input.recovery.shots[1].panel.duty = 0;
  input.recovery.shots[1].rows.forEach((row) => {
    row.values = row.values.map((triple) => triple.map(() => 0));
  });
  const result = run(input);
  assert.ok(result.recovery.statuses.every((status) => status.status === 'insufficient'));
  assert.ok(result.recovery.statuses.every((status) => status.valid === 1));
  assert.deepEqual(result.recovered, result.original);
}

// 底光三分量不可辨（黑场窗口基向量共线）时该区该色留原。
export function recovery_indistinguishable() {
  const input = clone();
  // 全局快门且两次黑场窗口一致：所有行基向量相同，三个系数无法区分。
  input.recovery.black.forEach((capture) => {
    capture.camera.readout = 0;
    capture.camera.trigger = 0.1;
  });
  const result = run(input);
  assert.ok(result.recovery.statuses.every((status) => status.status === 'indistinguishable'));
  assert.deepEqual(result.recovered, result.original);
}

// 共同值域过宽时标 too_wide，并保留原图。
export function recovery_too_wide() {
  const input = clone();
  input.recovery.handoffTolerance = 0;
  const result = run(input);
  assert.ok(result.recovery.statuses.some((status) => status.status === 'too_wide'));
  const wide = result.recovery.zones.flatMap((zone) => zone.channels).find((c) => c.status === 'too_wide');
  assert.ok(wide.breadth > 0);
}

// 带图读数彼此矛盾时找不到共同值域，标 no_common；该色保留原图，其它色仍可恢复。
export function recovery_no_common() {
  const input = clone();
  // 把第一张带图的红色读数抬高到与第二张无法同时解释。
  const first = input.recovery.shots[0];
  first.rows.forEach((row) => {
    row.values.forEach((triple) => { triple[0] += 5; });
  });
  const result = run(input);
  const reds = result.recovery.statuses.filter((status) => status.color === '红');
  assert.ok(reds.every((status) => status.status === 'no_common'));
  // 红分量在两区都保留原图。
  for (let y = 0; y < result.height; y += 1) {
    for (let x = 0; x < result.width; x += 1) {
      const index = (y * result.width + x) * 3;
      assert.equal(result.recovered[index], result.original[index]);
    }
  }
  // 绿分量仍可恢复。
  assert.ok(result.recovery.statuses.filter((s) => s.color === '绿').every((s) => s.status === 'recovered'));
}

// 裁切行不参与：即便裁掉大量行，剩余行仍可恢复。
export function recovery_crop_ignored() {
  const input = clone();
  const height = input.frame.height;
  input.recovery.shots[0].rows.forEach((row, y) => { if (y % 2 === 0) row.crop = true; });
  input.recovery.shots[1].rows.forEach((row, y) => { if (y % 2 === 1) row.crop = true; });
  const result = run(input);
  const red = channel(result, 0, '红');
  assert.equal(red.status, 'recovered');
  // 每张有效拍摄的参与行数约为一半。
  assert.ok(red.perShot.slice(0, 2).every((shot) => shot.lit > 0 && shot.lit < height));
}

// 校准区不得重叠；框外列（无校准区覆盖）保留原图。
export function recovery_validation() {
  const overlaps = clone();
  overlaps.recovery.zones[0] = { ...overlaps.recovery.zones[0], end: overlaps.recovery.zones[1].start + 4 };
  assert.throws(() => run(overlaps), /互不重叠/);

  const gapped = clone();
  const width = gapped.frame.width;
  const firstEnd = gapped.recovery.zones[0].end;
  gapped.recovery.zones = [{ start: 0, end: firstEnd }];
  gapped.recovery.shots.forEach((shot) => {
    shot.rows.forEach((row) => { row.values = row.values.slice(0, 1); });
  });
  const result = run(gapped);
  assert.equal(result.recovery.statuses.length, 3);
  // 框外列保持原图。
  const outside = result.original[(2 * width + firstEnd + 2) * 3];
  const kept = result.recovered[(2 * width + firstEnd + 2) * 3];
  assert.equal(kept, outside);
  // 区内列被替换。
  assert.notEqual(result.recovered[(2 * width + 2) * 3], result.original[(2 * width + 2) * 3]);
}
