import { object, integer, within } from './validation.js';
export function readPanel(raw, height) {
  object(raw, '屏体');
  const hz = within(raw.hz, 30, 20000, '刷新频率');
  const groups = integer(raw.groups, 1, Math.min(48, height), '扫描组数');
  return { hz, period: 1000 / hz, groups, duty: within(raw.duty, 0, 1, '时隙亮灯占比'), phase: within(raw.phase, -50, 50, '显示相位'), reverse: raw.order === 'up', order: raw.order };
}
