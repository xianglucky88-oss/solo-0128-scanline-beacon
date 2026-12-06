import { object, within } from './validation.js';
export const triggerLimit = 100;
export function readCamera(raw) {
  object(raw, '摄像机');
  return { exposure: within(raw.exposure, 0.01, 100, '曝光毫秒'), readout: within(raw.readout, 0, 100, '读出毫秒'), trigger: within(raw.trigger, -triggerLimit, triggerLimit, '触发偏移毫秒'), gain: within(raw.gain, 0, 30, '相机增益'), reverse: raw.order === 'up', order: raw.order };
}
