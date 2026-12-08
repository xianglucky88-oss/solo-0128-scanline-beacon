import { exposureWindow } from './exposure.js';
import { rowEvidence } from './row.js';
import { windowBasis } from './ambient-harmonic.js';
import { objectiveRange } from './linear-program.js';
import { encode } from './display.js';

const IDENTIFIABLE_DETERMINANT = 1e-9;
const COLORS = ['红', '绿', '蓝'];

function determinant(rows) {
  const [a, b, c] = rows;
  return a[0] * (b[1] * c[2] - b[2] * c[1])
    - a[1] * (b[0] * c[2] - b[2] * c[0])
    + a[2] * (b[0] * c[1] - b[1] * c[0]);
}

function identifiable(samples) {
  for (let i = 0; i < samples.length; i += 1) {
    for (let j = i + 1; j < samples.length; j += 1) {
      for (let k = j + 1; k < samples.length; k += 1) {
        if (Math.abs(determinant([samples[i], samples[j], samples[k]])) >= IDENTIFIABLE_DETERMINANT) return true;
      }
    }
  }
  return false;
}

function blackEvidence(work, black) {
  return black.map((capture) => ({
    gain: capture.camera.gain,
    basis: Array.from({ length: work.height }, (_, y) =>
      windowBasis(exposureWindow(y, work.height, capture.camera), work.period)),
    rows: capture.rows,
  }));
}

function shotEvidence(work, shot) {
  const cover = Array.from({ length: work.height }, (_, y) => rowEvidence(
    { frame: { height: work.height }, panel: shot.panel, camera: shot.camera }, y,
  ));
  return {
    gain: shot.camera.gain,
    litRows: cover.map((row) => row.ratio > 1e-12),
    ratios: cover.map((row) => row.ratio),
    basis: cover.map((row) => windowBasis(row.window, work.period)),
    rows: shot.rows,
  };
}

function blackConstraints(black, color, tolerance) {
  const constraints = [];
  const samples = [];
  for (const capture of black) {
    capture.rows.forEach((row, y) => {
      if (row.crop) return;
      const reading = row.values[color];
      // 读数 = 增益 * (基向量·系数)，故半空间法向量按增益缩放。
      const basis = capture.basis[y].map((value) => value * capture.gain);
      constraints.push({ a: basis, b: reading + tolerance });
      constraints.push({ a: basis.map((v) => -v), b: tolerance - reading });
      samples.push(capture.basis[y]);
    });
  }
  return { constraints, samples };
}

function recoverChannel(work, zone, color, black, shots) {
  const { constraints, samples } = blackConstraints(black, color, work.readTolerance);
  if (samples.length < 3 || !identifiable(samples)) {
    return { color: COLORS[color], status: 'indistinguishable', valid: 0, perShot: [] };
  }
  const perShot = shots.map((shot) => {
    let low = -Infinity;
    let high = Infinity;
    let lit = 0;
    let empty = false;
    for (let y = 0; y < work.height; y += 1) {
      const row = shot.rows[y];
      if (row.crop || !shot.litRows[y] || shot.gain <= 0) continue;
      const ambient = objectiveRange(shot.basis[y], constraints, zone.ranges);
      if (ambient === null) { empty = true; continue; }
      lit += 1;
      const factor = shot.ratios[y] * shot.gain;
      const reading = row.values[zone.index][color];
      low = Math.max(low, (reading - work.readTolerance - ambient[1]) / factor);
      high = Math.min(high, (reading + work.readTolerance - ambient[0]) / factor);
    }
    if (low > high + 1e-12) empty = true;
    return { low, high, lit, empty };
  });
  const valid = perShot.filter((entry) => !entry.empty && entry.lit > 0);
  if (valid.length < 2) {
    return { color: COLORS[color], status: 'insufficient', valid: valid.length, perShot };
  }
  const low = Math.max(...valid.map((entry) => entry.low));
  const high = Math.min(...valid.map((entry) => entry.high));
  if (!Number.isFinite(low) || !Number.isFinite(high) || low > high + 1e-12) {
    return { color: COLORS[color], status: 'no_common', valid: valid.length, perShot };
  }
  const scale = work.idealDuty * work.referenceGain;
  const referenceLow = low * scale;
  const referenceHigh = high * scale;
  const breadth = referenceHigh - referenceLow;
  if (breadth > work.handoffTolerance + 1e-12) {
    return {
      color: COLORS[color], status: 'too_wide', valid: valid.length, breadth,
      interval: [low, high], reference: [referenceLow, referenceHigh], perShot,
    };
  }
  return {
    color: COLORS[color], status: 'recovered', valid: valid.length, breadth,
    interval: [low, high], reference: [referenceLow, referenceHigh],
    value: (referenceLow + referenceHigh) / 2, perShot,
  };
}

export function recover(raw, frame, order) {
  const work = { ...order, height: frame.height };
  const black = blackEvidence(work, work.black);
  const shots = work.shots.map((shot) => shotEvidence(work, shot));

  const recovered = new Uint8Array(frame.pixels.length * 3);
  const original = new Uint8Array(frame.pixels.length * 3);
  for (let i = 0; i < frame.pixels.length; i += 1) {
    frame.pixels[i].forEach((value, c) => {
      const encoded = encode(value);
      recovered[i * 3 + c] = encoded;
      original[i * 3 + c] = encoded;
    });
  }

  const zones = work.zones.map((zone) => {
    const channels = [0, 1, 2].map((color) =>
      recoverChannel(work, zone, color, black, shots));
    channels.forEach((channel, color) => {
      if (channel.status !== 'recovered') return;
      for (let y = 0; y < work.height; y += 1) {
        for (let x = zone.start; x < zone.end; x += 1) {
          recovered[(y * frame.width + x) * 3 + color] = encode(channel.value);
        }
      }
    });
    return { zone: [zone.start, zone.end], channels };
  });

  return {
    input: raw,
    width: frame.width,
    height: frame.height,
    recovered,
    original,
    recovery: {
      statuses: zones.flatMap((entry) => entry.channels.map((channel) => ({
        zone: entry.zone, color: channel.color, status: channel.status, valid: channel.valid,
      }))),
      zones,
    },
  };
}
