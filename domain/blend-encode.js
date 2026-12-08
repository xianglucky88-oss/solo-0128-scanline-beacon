import { encode } from './display.js';

const channels = 3;

// 叠合后才编码：先按档数在传感线性域混合，再统一编码到屏幕 RGB。
// 区外按原片、位置和通道标记的饱和信息随结果交付。
export function blendEncode(frames, reference, solution, shot, settings) {
  const { frame } = shot;
  const n = frame.width * frame.height;
  const rgb = new Uint8Array(n * channels);
  const referenceRgb = new Uint8Array(n * channels);
  const weightByFrame = new Map(solution.selected.map((index, p) => [index, solution.weights[p]]));
  const total = solution.weights.reduce((sum, w) => sum + w, 0);

  for (let i = 0; i < n; i += 1) {
    for (let c = 0; c < channels; c += 1) {
      let mixed = 0;
      for (const index of solution.selected) {
        mixed += weightByFrame.get(index) * frames[index].linear[i * channels + c];
      }
      rgb[i * channels + c] = encode(mixed / total);
      referenceRgb[i * channels + c] = encode(reference[i * channels + c]);
    }
  }

  const clips = frames
    .filter(item => item.outsideClipCount > 0)
    .map(item => ({
      frame: item.index + 1,
      count: item.outsideClipCount,
      marks: item.clipOutside.map(mark => ({ ...mark, channel: channelName(mark.channel) })),
    }));

  return { rgb, referenceRgb, clips };
}

export function channelName(channel) {
  return ['红', '绿', '蓝'][channel] ?? String(channel);
}
