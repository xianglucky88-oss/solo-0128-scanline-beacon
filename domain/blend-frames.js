import { zoneRows } from './zone-rows.js';
import { sensor } from './sensor.js';

const channels = 3;

// 逐片按真实亮窗、逐行曝光、原增益及底光产生传感读数；超过满幅（1）的部分先丢掉，
// 读数仍按满幅保留，并记录原片、位置和通道的饱和标记。
export function blendFrames(shot, settings) {
  const { frame, camera } = shot;
  const n = frame.width * frame.height;
  return settings.triggers.map((trigger, index) => {
    const cover = zoneRows(shot, settings.zones, trigger);
    const linear = new Float32Array(n * channels);
    const clipRect = [];
    const clipOutside = [];
    const { rect } = settings;
    let rectClipCount = 0;
    let outsideClipCount = 0;
    for (const zone of settings.zones) {
      for (let y = 0; y < frame.height; y += 1) {
        const ratio = cover[zone.index][y].ratio;
        for (let x = zone.start; x < zone.end; x += 1) {
          const i = y * frame.width + x;
          const inside = x >= rect.x && x < rect.endX && y >= rect.y && y < rect.endY;
          for (let c = 0; c < channels; c += 1) {
            let value = sensor(frame.pixels[i][c], ratio, camera.gain, shot.ambient);
            if (value > 1) {
              value = 1;
              if (inside) {
                rectClipCount += 1;
                clipRect.push({ x, y, channel: c });
              } else {
                outsideClipCount += 1;
                clipOutside.push({ x, y, channel: c });
              }
            }
            linear[i * channels + c] = value;
          }
        }
      }
    }
    return {
      index,
      trigger,
      linear,
      clipRect,
      clipOutside,
      rectClipCount,
      outsideClipCount,
      valid: rectClipCount === 0,
    };
  });
}
