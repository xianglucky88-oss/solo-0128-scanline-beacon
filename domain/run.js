import { study } from './study.js';
import { readShot } from './input.js';
import { analyzeRows } from './rows.js';
import { compose } from './compose.js';
import { bands } from './bands.js';
import { rows } from './summary.js';
import { phaseSweep } from './phase-sweep.js';
import { readFrame } from './frame.js';
import { readRecovery } from './recovery-input.js';
import { recover } from './recovery.js';
export function run(raw) {
  if (raw.recovery !== undefined) {
    const frame = readFrame(raw.frame);
    const order = readRecovery(raw.recovery, frame);
    return recover(raw, frame, order);
  }
  const shot = readShot(raw);
  if (raw.study !== undefined) return { input: raw, width: shot.frame.width, height: shot.frame.height, ...study(raw.study, shot) };
  const cover = analyzeRows(shot);
  const { width, height } = shot.frame;
  return { input: raw, width, height, ...compose(shot, cover), bands: bands(cover), phases: phaseSweep(shot), rows: rows(cover) };
}
