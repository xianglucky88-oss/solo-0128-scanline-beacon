import { study } from './study.js';
import { blend } from './blend.js';
import { readShot } from './input.js';
import { analyzeRows } from './rows.js';
import { compose } from './compose.js';
import { bands } from './bands.js';
import { rows } from './summary.js';
import { phaseSweep } from './phase-sweep.js';
export function run(raw) {
  const shot = readShot(raw);
  if (raw.blend !== undefined) return { input: raw, width: shot.frame.width, height: shot.frame.height, ...blend(raw.blend, shot) };
  if (raw.study !== undefined) return { input: raw, width: shot.frame.width, height: shot.frame.height, ...study(raw.study, shot) };
  const cover = analyzeRows(shot);
  const { width, height } = shot.frame;
  return { input: raw, width, height, ...compose(shot, cover), bands: bands(cover), phases: phaseSweep(shot), rows: rows(cover) };
}
