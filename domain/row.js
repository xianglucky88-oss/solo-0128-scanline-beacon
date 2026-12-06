import { groupOf } from './group.js';
import { slot } from './slot.js';
import { exposureWindow } from './exposure.js';
import { overlap } from './periodic.js';
export function rowEvidence(shot, row) {
  const group = groupOf(row, shot.frame.height, shot.panel);
  const pulse = slot(shot.panel, group);
  const window = exposureWindow(row, shot.frame.height, shot.camera);
  const lit = overlap(window, pulse);
  return { row, group, window, lit, ratio: lit / shot.camera.exposure };
}
