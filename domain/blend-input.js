import { integer, object, within } from './validation.js';
import { readPanel } from './panel.js';
import { scanOrder } from './order.js';

export const triggerCeiling = 100;

// 叠合工单：至多八个触发、选片上限、总权重档数 1..64、验收矩形及线性色差上限
export function readBlend(raw, shot) {
  object(raw, '叠合工单');
  if (!Array.isArray(raw.zones) || !raw.zones.length || raw.zones.length > 6) throw Error('屏体分区需要一至六个');
  let cursor = 0;
  const zones = raw.zones.map((zone, index) => {
    const end = integer(zone.end, cursor + 1, shot.frame.width, '分区右边界');
    const panel = readPanel(zone.panel, shot.frame.height);
    scanOrder(panel, '分区扫描顺序');
    const result = { index, start: cursor, end, panel };
    cursor = end;
    return result;
  });
  if (cursor !== shot.frame.width) throw Error('分区未覆盖全画幅');

  if (!Array.isArray(raw.triggers) || !raw.triggers.length || raw.triggers.length > 8) {
    throw Error('触发数量需要一至八个');
  }
  const triggers = raw.triggers.map((value, index) =>
    within(value, -triggerCeiling, triggerCeiling, `第 ${index + 1} 个触发偏移毫秒`));

  const pick = integer(raw.pick, 1, triggers.length, '选片上限');
  const levels = integer(raw.levels, 1, 64, '总权重档数');

  object(raw.rect, '验收矩形');
  const x = integer(raw.rect.x, 0, shot.frame.width - 1, '验收矩形左边界');
  const y = integer(raw.rect.y, 0, shot.frame.height - 1, '验收矩形上边界');
  const rectWidth = integer(raw.rect.width, 1, shot.frame.width - x, '验收矩形宽度');
  const rectHeight = integer(raw.rect.height, 1, shot.frame.height - y, '验收矩形高度');
  const rect = { x, y, width: rectWidth, height: rectHeight, endX: x + rectWidth, endY: y + rectHeight };

  const tolerance = within(raw.tolerance, 0, 1, '线性色差上限');
  return { zones, triggers, pick, levels, rect, tolerance };
}
