import { readBurst } from './burst-input.js';
import { burstSearch } from './burst-search.js';
import { zoneRows } from './zone-rows.js';
import { burstMetrics } from './burst-metrics.js';
import { zoneCompose } from './zone-compose.js';
export function study(raw,shot) {
  const settings=readBurst(raw,shot);
  const {selected,candidates}=burstSearch(shot,settings);
  const frame=selected.frames[selected.worstFrame];
  const cover=zoneRows(shot,settings.zones,frame.time+frame.worstJitter);
  const {clips,...image}=zoneCompose(shot,settings.zones,cover);
  const rows=selected.frames.map(f=>({ 帧:f.frame+1, 触发:f.time.toFixed(4), 采样最大损失:f.score.toFixed(4), 最坏抖动:f.worstJitter.toFixed(4), 暗带比例:f.nominal.darkFraction.toFixed(4) }));
  return { ...image,bands:burstMetrics(shot,settings.zones,cover),phases:candidates.map(c=>({trigger:c.trigger,...c.frames[c.worstFrame].nominal})),rows,study:{ summary:`${settings.zones.length} 个分区，推荐触发 ${selected.trigger.toFixed(4)} ms；预览第 ${frame.frame+1} 帧的最差抖动采样点`,selected,candidates,clips,rows } };
}
