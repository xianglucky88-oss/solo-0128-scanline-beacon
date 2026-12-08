import { pixels } from './pixels.js';
import { png } from './png.js';
import { choices } from './choice.js';
let select;
let optimize;
function draw(ui, result) { pixels(ui.preview, result.width, result.height, result[select.value], 3); }
export function mount(ui, read, submit) {
  select = choices(ui.controls, { rgb: '实拍预测', reference: '均匀曝光参照' }, () => { const result = read(); if (result) draw(ui, result); }, '取景图层');
  optimize = document.createElement('button');
  optimize.textContent = '采用条纹最轻的采样相位';
  optimize.addEventListener('click', () => {
    const value = read();
    if (!value) return;
    const best = value.phases.reduce((a,b) => a.range <= b.range ? a : b);
    const next = structuredClone(value.input);
    next.camera.trigger = value.study?.selected.trigger ?? best.trigger;
    submit(next);
  });
  ui.controls.append(optimize);
}
const SIMULATION_LAYERS = { rgb: '实拍预测', reference: '均匀曝光参照' };
const RECOVERY_LAYERS = { recovered: '无底光恢复图', original: '原图读数' };
export function paint(ui, result) {
  if (result.recovery) {
    optimize.hidden = true;
    select.replaceChildren();
    for (const [value, name] of Object.entries(RECOVERY_LAYERS)) select.add(new Option(name, value));
    select.value = 'recovered';
    draw(ui, result);
    const counts = {};
    for (const status of result.recovery.statuses) counts[status.status] = (counts[status.status] ?? 0) + 1;
    ui.view.textContent = `逐区逐色恢复状态：${Object.entries(counts).map(([status, count]) => `${status} ${count}`).join('，')}`;
    return `无底光恢复完成 · ${result.recovery.statuses.length} 个区色组合`;
  }
  optimize.hidden = false;
  select.replaceChildren();
  for (const [value, name] of Object.entries(SIMULATION_LAYERS)) select.add(new Option(name, value));
  select.value = 'rgb';
  draw(ui, result);
  optimize.textContent = result.study ? "以推荐触发为中心重新搜索" : "采用条纹最轻的采样相位";
  const best = result.phases.reduce((a, b) => a.range <= b.range ? a : b);
  ui.view.textContent = result.study ? result.study.summary : `12 个候选相位中最小行曝光差 ${(best.range * 100).toFixed(2)}%`;
  return `当前行曝光差 ${(result.bands.range * 100).toFixed(2)}% · ${result.study ? "暗像素" : "暗行"} ${result.bands.dark}`;
}
export function saveAsset(ui) { png(ui.preview, `scanline-beacon-${select.value}`); }
