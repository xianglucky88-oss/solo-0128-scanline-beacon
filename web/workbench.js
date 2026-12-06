import { pixels } from './pixels.js';
import { png } from './png.js';
import { choices } from './choice.js';
let mode;
let optimize;
function draw(ui, result) { pixels(ui.preview, result.width, result.height, result[mode.value], 3); }
export function mount(ui, read, submit) {
  mode = choices(ui.controls, { rgb: '实拍预测', reference: '均匀曝光参照' }, () => { const result = read(); if (result) draw(ui, result); }, '取景图层');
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
export function paint(ui, result) {
  draw(ui, result);
  optimize.textContent = result.study ? "以推荐触发为中心重新搜索" : "采用条纹最轻的采样相位";
  const best = result.phases.reduce((a, b) => a.range <= b.range ? a : b);
  ui.view.textContent = result.study ? result.study.summary : `12 个候选相位中最小行曝光差 ${(best.range * 100).toFixed(2)}%`;
  return `当前行曝光差 ${(result.bands.range * 100).toFixed(2)}% · ${result.study ? "暗像素" : "暗行"} ${result.bands.dark}`;
}
export function saveAsset(ui) { png(ui.preview, `scanline-beacon-${mode.value}`); }
