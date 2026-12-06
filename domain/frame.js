import { object, integer, within } from './validation.js';
import { bars } from './pattern.js';
export function readFrame(raw) {
  object(raw, '墙面画面');
  const width = integer(raw.width, 8, 240, '图像宽度');
  const height = integer(raw.height, 8, 180, '图像高度');
  if (raw.pixels === undefined) return { width, height, pixels: bars(width, height) };
  if (!Array.isArray(raw.pixels) || raw.pixels.length !== width * height) throw Error('画面像素数与尺寸不符');
  const pixels = raw.pixels.map(rgb => {
    if (!Array.isArray(rgb) || rgb.length !== 3) throw Error('每像素须提供三个线性 RGB 分量');
    return rgb.map(value => within(value, 0, 1, '像素亮度'));
  });
  return { width, height, pixels };
}
