import { demo } from './demo.js';

// 官方工单（固定机位）：相机、扫描与画面全部锁定为内置示例，
// 工单只新增共轨电量/预充档与拆轨对照、验收点和下降量。
// 时间单位 ms；电量单位为工单容量刻度（0..capacity）。
export function officialPrechargeOrder() {
  return {
    version: 1,
    id: 'WO-RAIL-PRECHARGE-0128',
    title: '固定机位共轨 LED 墙最低预充档签发',
    date: '2026-12-08',
    shot: demo(),
    rail: {
      powerOn: -20, // 上电时刻（相对相机触发时间轴，ms），早于首行曝光，必须计入开拍前负载
      capacity: 100, // 容量 C（电量刻度）
      supply: 17, // 恒定补给率（电量/ms）
      load: 20, // 同轨每个亮组在点亮区间的固定负载率（电量/ms），与颜色无关
      thresholds: [20, 40, 60], // R/G/B 各自发光门槛；q<=门槛不发光，门槛->容量倍率线性到 1
      levels: [0, 20, 40, 60, 80, 100], // 离散预充档（上电初值 q0，升序）
      decline: 0.25, // 工单下降量：验收点逐色“编码前拆轨值-共轨值”上限（线性传感器单位）
    },
    split: {
      // 拆轨对照：横向连续分区，各区独立电源与独立初值；
      // 色值、增益、曝光、底光全部沿用固定 shot。
      supply: 17,
      load: 20,
      initial: 100, // 各区独立预充初值（满容量，健康对照）
      zones: [
        { id: 'zone-1', label: '第 1 区 · 暖黄带', start: 0, end: 35, initial: 100 },
        { id: 'zone-2', label: '第 2 区 · 朱红带', start: 35, end: 70, initial: 100 },
        { id: 'zone-3', label: '第 3 区 · 青碧带', start: 70, end: 105, initial: 100 },
        { id: 'zone-4', label: '第 4 区 · 靛蓝带', start: 105, end: 140, initial: 100 },
      ],
    },
    acceptance: [
      { id: 'AC-1', x: 17, y: 17, note: '暖黄带强 R 行组全亮重合' },
      { id: 'AC-2', x: 52, y: 29, note: '朱红带强 R 行组全亮重合' },
      { id: 'AC-3', x: 87, y: 42, note: '青碧带强 G 行组全亮重合' },
      { id: 'AC-4', x: 122, y: 67, note: '靛蓝带强 B 行组全亮重合' },
    ],
  };
}
