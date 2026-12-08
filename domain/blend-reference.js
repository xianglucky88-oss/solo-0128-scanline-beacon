import { sensor } from './sensor.js';

const channels = 3;

// 参考用相同图案、相机和传感限幅，灯取理想平均（各分区 duty / groups）。
export function blendReference(shot, settings) {
  const { frame, camera } = shot;
  const n = frame.width * frame.height;
  const reference = new Float32Array(n * channels);
  const clipped = new Uint8Array(n * channels);
  for (const zone of settings.zones) {
    const ideal = zone.panel.duty / zone.panel.groups;
    for (let y = 0; y < frame.height; y += 1) {
      for (let x = zone.start; x < zone.end; x += 1) {
        const i = y * frame.width + x;
        for (let c = 0; c < channels; c += 1) {
          let value = sensor(frame.pixels[i][c], ideal, camera.gain, shot.ambient);
          if (value > 1) {
            value = 1;
            clipped[i * channels + c] = 1;
          }
          reference[i * channels + c] = value;
        }
      }
    }
  }
  return { reference, clipped };
}
