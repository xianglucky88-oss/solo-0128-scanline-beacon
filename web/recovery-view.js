import { recoveryDemo } from '../domain/recovery-demo.js';
import { showRows } from './evidence.js';

const STATUS_NAME = {
  recovered: '已恢复',
  indistinguishable: '三分量不可辨',
  insufficient: '有效观测不足',
  no_common: '无共同值域',
  too_wide: '共同值域过宽',
};

export function mountRecovery(submit) {
  document.getElementById('recovery-example').addEventListener('click', () => submit(recoveryDemo(), true));
}

export function paintRecovery(ui, result) {
  const panel = document.getElementById('recovery-report');
  panel.hidden = !result.recovery;
  if (!result.recovery) return null;
  const counts = {};
  for (const status of result.recovery.statuses) counts[status.status] = (counts[status.status] ?? 0) + 1;
  const summary = result.recovery.statuses
    .map((status) => `区[${status.zone[0]}-${status.zone[1]}] ${status.color}：${STATUS_NAME[status.status]}（有效 ${status.valid}）`)
    .join('　');
  document.getElementById('recovery-summary').textContent = summary;
  const rows = result.recovery.zones.flatMap((zone) => zone.channels.map((channel) => ({
    校准区: `[${zone.zone[0]},${zone.zone[1]})`,
    色: channel.color,
    状态: STATUS_NAME[channel.status] ?? channel.status,
    有效拍摄: channel.valid,
    参考中点: channel.value === undefined ? '—' : channel.value.toFixed(4),
    值域宽度: channel.breadth === undefined ? '—' : channel.breadth.toFixed(4),
  })));
  showRows(document.getElementById('recovery-evidence'), rows);
  return counts;
}
