import { directed } from './order.js';
export function exposureWindow(row, height, camera) {
  const start = camera.trigger + camera.readout * directed(row, height, camera.reverse) / (height - 1);
  return { start, end: start + camera.exposure };
}
