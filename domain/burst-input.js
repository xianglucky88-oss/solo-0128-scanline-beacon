import { integer, object, within } from './validation.js';
import { readPanel } from './panel.js';
import { scanOrder } from './order.js';
export function readBurst(raw, shot) {
  object(raw,'拍摄计划');
  if (!Array.isArray(raw.zones) || !raw.zones.length || raw.zones.length > 6) throw Error('屏体分区需要一至六个');
  let cursor = 0;
  const zones = raw.zones.map((zone,index) => {
    const end = integer(zone.end,cursor+1,shot.frame.width,'分区右边界');
    const panel = readPanel(zone.panel,shot.frame.height);
    scanOrder(panel,'分区扫描顺序');
    const result = { index, start:cursor, end, panel };
    cursor = end;
    return result;
  });
  if (cursor !== shot.frame.width) throw Error('分区未覆盖全画幅');
  const settings = { zones, count: integer(raw.count,2,8,'连拍张数'), interval:within(raw.interval,0.01,100,'帧间隔'), jitter:within(raw.jitter,0,5,'触发抖动'), steps:integer(raw.steps,3,32,'候选数'), span:within(raw.span,0.01,50,'相位搜索范围'), darkWeight:within(raw.darkWeight,0,10,'暗带惩罚'), brightnessWeight:within(raw.brightnessWeight,0,10,'亮度损失惩罚') };
  return settings;
}
