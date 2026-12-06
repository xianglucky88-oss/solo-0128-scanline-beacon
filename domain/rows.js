import { rowEvidence } from './row.js';
export function analyzeRows(shot) {
  return Array.from({ length: shot.frame.height }, (_, y) => rowEvidence(shot, y));
}
