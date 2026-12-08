import { readBlend } from './blend-input.js';
import { blendFrames } from './blend-frames.js';
import { blendReference } from './blend-reference.js';
import { blendSearch } from './blend-search.js';
import { blendEncode, channelName } from './blend-encode.js';
import { encode } from './display.js';

const channels = 3;

// 分区连拍整数档叠合主流程：校验工单、产生原片、求参照、搜索组合、线性叠合后编码。
export function blend(raw, shot) {
  const settings = readBlend(raw, shot);
  const frames = blendFrames(shot, settings);
  const { reference } = blendReference(shot, settings);
  const search = blendSearch(frames, reference, settings, shot.frame);

  const report = frames.map(item => ({
    frame: item.index + 1,
    trigger: item.trigger,
    rectClipCount: item.rectClipCount,
    outsideClipCount: item.outsideClipCount,
    usable: item.valid,
    rectClips: item.clipRect.map(mark => ({ ...mark, channel: channelName(mark.channel) })),
  }));

  if (search.reason !== undefined) {
    return {
      blend: {
        settings,
        frames: report,
        solved: false,
        reason: search.reason,
      },
    };
  }

  const { rgb, referenceRgb, clips } = blendEncode(frames, reference, search, shot, settings);
  const selected = search.selected.map((index, p) => ({
    frame: index + 1,
    trigger: frames[index].trigger,
    levels: search.weights[p],
  }));
  const totalLevels = search.weights.reduce((sum, w) => sum + w, 0);

  // 可查原片：每片叠合前的线性读数经显示编码后的预览（编码不参与叠合计算）。
  const previews = frames.map(item => {
    const data = new Uint8Array(shot.frame.width * shot.frame.height * channels);
    for (let i = 0; i < data.length; i += 1) data[i] = encode(item.linear[i]);
    return data;
  });

  return {
    rgb,
    reference: referenceRgb,
    blend: {
      settings,
      frames: report,
      previews,
      solved: true,
      feasible: search.feasible,
      exact: search.exact,
      selected,
      levels: totalLevels,
      maxError: search.error,
      tolerance: settings.tolerance,
      clips,
      summary:
        `选片 ${selected.length} 张、共 ${totalLevels} 档，验收区最大绝对线性色差 ` +
        `${search.error.toFixed(5)}（上限 ${settings.tolerance}）` +
        (search.exact ? '' : '；达到搜索时限，返回当前最优可行组合'),
    },
  };
}
