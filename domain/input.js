import { object, within } from './validation.js';
import { readPanel } from './panel.js';
import { readCamera } from './camera.js';
import { readFrame } from './frame.js';
import { scanOrder } from './order.js';
export function readShot(raw) {
  object(raw, '摄像实验');
  if (raw.version !== 1) throw Error('仅支持摄像实验版本 1');
  const frame = readFrame(raw.frame);
  const panel = readPanel(raw.panel, frame.height);
  const camera = readCamera(raw.camera);
  scanOrder(panel, '扫描顺序');
  scanOrder(camera, '摄像读出顺序');
  return { frame, panel, camera, ambient: within(raw.ambient, 0, 1, '环境光') };
}
