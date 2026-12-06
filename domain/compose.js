import { sensor } from './sensor.js';
import { encode } from './display.js';
export function compose(shot, rows) {
  const { frame, camera } = shot;
  const rgb = new Uint8Array(frame.pixels.length * 3);
  const reference = new Uint8Array(frame.pixels.length * 3);
  const ideal = shot.panel.duty / shot.panel.groups;
  for (let i = 0; i < frame.pixels.length; i += 1) {
    const row = Math.floor(i / frame.width);
    frame.pixels[i].forEach((value, c) => {
      rgb[i * 3 + c] = encode(sensor(value, rows[row].ratio, camera.gain, shot.ambient));
      reference[i * 3 + c] = encode(sensor(value, ideal, camera.gain, shot.ambient));
    });
  }
  return { rgb, reference };
}
