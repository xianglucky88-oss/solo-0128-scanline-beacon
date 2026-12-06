import { analyzeRows } from './rows.js';
import { bands } from './bands.js';
import { triggerLimit } from './camera.js';
export function phaseSweep(shot) {
  return Array.from({ length: 12 }, (_, i) => {
    const candidate = shot.camera.trigger + i * shot.panel.period / 12;
    const trigger = candidate > triggerLimit ? candidate - shot.panel.period : candidate;
    const value = bands(analyzeRows({ ...shot, camera: { ...shot.camera, trigger } }));
    return { trigger, ...value };
  });
}
