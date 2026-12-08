import { demo } from './demo.js';

// 叠合工单示例：两分区、八个触发、选片上限 4、8 个权重档、中部验收矩形。
// 较高增益使验收区外出现按原片、位置和通道记录的饱和标记，区外饱和不影响组合有效性。
export function blendDemo() {
  const x = demo();
  x.camera = { ...x.camera, gain: 2.8 };
  x.blend = {
    zones: [
      { end: 65, panel: { ...x.panel } },
      { end: x.frame.width, panel: { ...x.panel, hz: 1370, phase: 0.12, order: 'up' } },
    ],
    triggers: [0, 0.31, 0.62, 0.93, 1.24, 1.55, 1.86, 2.17],
    pick: 4,
    levels: 8,
    rect: { x: 28, y: 22, width: 84, height: 48 },
    tolerance: 0.16,
  };
  return x;
}
