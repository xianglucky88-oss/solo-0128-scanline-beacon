import { blendDemo } from '../domain/blend-demo.js';
import { showRows } from './evidence.js';

export function mountBlend(submit) {
  document.getElementById('blend-example').addEventListener('click', () => submit(blendDemo(), true));
}

// 叠合结果面板：逐原片给出可选性、区内/区外饱和计数与入选档数；图层切换由 workbench 统一负责。
export function paintBlend(report) {
  const panel = document.getElementById('blend-report');
  panel.hidden = !report;
  if (!report) return;

  document.getElementById('blend-summary').textContent = report.solved
    ? report.summary
    : `无解：${report.reason}`;

  const rows = report.frames.map(item => ({
    原片: item.frame,
    触发: item.trigger.toFixed(3),
    可选: item.usable ? '是' : '否（区内饱和）',
    区内饱和: item.rectClipCount,
    区外饱和: item.outsideClipCount,
    档数: (report.selected?.find(s => s.frame === item.frame)?.levels) ?? '—',
  }));
  showRows(document.getElementById('blend-evidence'), rows);
}
