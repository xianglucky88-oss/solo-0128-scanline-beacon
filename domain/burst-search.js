import { evaluateCandidate } from './burst-candidate.js';
import { triggerLimit } from './camera.js';
export function burstSearch(shot,settings) {
  const lower = Math.max(-triggerLimit, shot.camera.trigger - settings.span / 2);
  const upper = Math.min(triggerLimit, shot.camera.trigger + settings.span / 2);
  const candidates = Array.from({ length: settings.steps }, (_, i) => {
    const trigger = lower + i * (upper - lower) / (settings.steps - 1);
    return evaluateCandidate(shot, settings, trigger);
  });
  candidates.sort((a,b) => a.worst-b.worst || a.mean-b.mean || Math.abs(a.trigger-shot.camera.trigger)-Math.abs(b.trigger-shot.camera.trigger));
  return { selected:candidates[0], candidates };
}
