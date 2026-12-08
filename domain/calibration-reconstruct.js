import { encode } from './display.js';

// 暗判定阈值：与求解器浮点容差同量级（1e-6 线性亮度），
// 容纳多圈周期重叠的舍入噪声，同时仍代表物理上的暗。
const DARK_THRESHOLD = 1e-6;

// 签认看裁切前：重建完整画幅。
// 带内走原显示转换（线性成像后再做屏幕编码）；带外沿原图与底光（仅底光）。
// 暗带统计排除校对带，仅在带外列上进行。
export function reconstruct(work, solution) {
  const { width, height, camera, strip } = work;
  const gain = camera.gain;
  const base = solution.base;
  const rgb = new Uint8Array(width * height * 3);

  for (let y = 0; y < height; y += 1) {
    const ratio = solution.ratios[y].ratio;
    const inBandLinear = base + gain * ratio;
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      const linear = x >= strip.start && x < strip.end ? inBandLinear : base;
      const channel = encode(linear);
      rgb[i * 3] = channel;
      rgb[i * 3 + 1] = channel;
      rgb[i * 3 + 2] = channel;
    }
  }

  return { rgb, ...darkBands(work, solution) };
}

// 暗带统计排除校对带：暗像素按带外列的线性底光判定。
function darkBands(work, solution) {
  const { width, height, strip } = work;
  const outside = width - strip.span;
  let dark = 0;
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (x >= strip.start && x < strip.end) continue;
      if (solution.base <= DARK_THRESHOLD) dark += 1;
    }
  }
  return { darkBands: { dark, total: outside * height, fraction: outside ? dark / (outside * height) : 0 } };
}
