import { readShot } from './input.js';
import { encode } from './display.js';
import { exposureWindow } from './exposure.js';
import { object, within, integer } from './validation.js';
import { simulateRail, rowColorWeight, chargeAt } from './rail.js';

const EPS = 1e-10;

function readRail(raw, label, capacityBound = 1e6) {
  object(raw, label);
  const powerOn = within(raw.powerOn, -100000, 100000, `${label}上电时刻`);
  const capacity = within(raw.capacity, 1e-9, capacityBound, `${label}容量`);
  const supply = within(raw.supply, 0, 1e9, `${label}恒定补给`);
  const load = within(raw.load, 0, 1e9, `${label}固定负载`);
  if (!Array.isArray(raw.thresholds) || raw.thresholds.length !== 3) throw Error(`${label}门槛须为 R/G/B 三个数值`);
  const thresholds = raw.thresholds.map((t, c) => {
    const value = within(t, 0, capacity, `${label}第 ${c + 1} 色门槛`);
    if (value >= capacity) throw Error(`${label}第 ${c + 1} 色门槛须低于容量（满电倍率为 1）`);
    return value;
  });
  return { powerOn, capacity, supply, load, thresholds };
}

export function readPrechargeOrder(raw) {
  object(raw, '预充工单');
  if (raw.version !== 1) throw Error('仅支持预充工单版本 1');
  const shot = readShot(raw.shot);
  const rail = readRail(raw.rail, '共轨');
  if (!Array.isArray(raw.rail.levels) || raw.rail.levels.length === 0) throw Error('离散预充档不能为空');
  const levels = raw.rail.levels
    .map((q0, i) => within(q0, 0, rail.capacity, `第 ${i + 1} 预充档初值`))
    .sort((a, b) => a - b); // 最低档按预充初值升序签发，与工单书写顺序无关
  const decline = within(raw.rail.decline, 0, 1e6, '工单下降量');

  object(raw.split, '拆轨对照');
  const splitSupply = within(raw.split.supply ?? rail.supply, 0, 1e9, '拆轨恒定补给');
  const splitLoad = within(raw.split.load ?? rail.load, 0, 1e9, '拆轨固定负载');
  const splitInitial = within(raw.split.initial ?? rail.capacity, 0, rail.capacity, '拆轨默认初值');
  if (!Array.isArray(raw.split.zones) || raw.split.zones.length === 0) throw Error('拆轨分区不能为空');
  const width = shot.frame.width;
  const zones = raw.split.zones.map((z, i) => {
    object(z, `拆轨分区 ${i + 1}`);
    const start = integer(z.start, 0, width - 1, `分区 ${i + 1} 起点`);
    const end = integer(z.end, 1, width, `分区 ${i + 1} 终点`);
    if (end <= start) throw Error(`分区 ${i + 1} 宽度须为正`);
    return {
      id: z.id ?? `zone-${i + 1}`,
      label: z.label ?? `第 ${i + 1} 区`,
      start, end,
      initial: within(z.initial ?? splitInitial, 0, rail.capacity, `分区 ${z.id ?? i + 1} 独立初值`),
      supply: within(z.supply ?? splitSupply, 0, 1e9, `分区 ${z.id ?? i + 1} 独立补给`),
      load: within(z.load ?? splitLoad, 0, 1e9, `分区 ${z.id ?? i + 1} 固定负载`),
    };
  }).sort((a, b) => a.start - b.start);
  if (zones[0].start !== 0) throw Error('横向分区必须从画幅起点 0 完整覆盖');
  for (let i = 1; i < zones.length; i += 1) {
    if (zones[i].start !== zones[i - 1].end) throw Error('横向分区必须首尾相接、完整覆盖画幅');
  }
  if (zones.at(-1).end !== width) throw Error('横向分区必须完整覆盖画幅宽度');

  if (!Array.isArray(raw.acceptance) || raw.acceptance.length === 0) throw Error('验收点不能为空');
  const acceptance = raw.acceptance.map((p, i) => {
    object(p, `验收点 ${i + 1}`);
    return {
      id: p.id ?? `AC-${i + 1}`,
      note: p.note ?? '',
      x: integer(p.x, 0, width - 1, `验收点 ${i + 1} x`),
      y: integer(p.y, 0, shot.frame.height - 1, `验收点 ${i + 1} y`),
    };
  });

  return { id: raw.id ?? 'precharge-order', title: raw.title ?? '', date: raw.date ?? '', shot, rail: { ...rail, levels, decline }, split: { zones }, acceptance };
}

function horizonEnd(shot) {
  let end = -Infinity;
  for (let y = 0; y < shot.frame.height; y += 1) end = Math.max(end, exposureWindow(y, shot.frame.height, shot.camera).end);
  return end;
}

// 计算一条轨在全部行、全部色上的曝光平均发光权重 W[y][c] 及电量轨迹。
function railWeights(shot, spec, tStart, tEnd, thresholds, capacity, label) {
  const trace = simulateRail(shot.panel, { initial: spec.initial, capacity, supply: spec.supply, load: spec.load }, tStart, tEnd, label);
  const weights = Array.from({ length: shot.frame.height }, (_, y) =>
    thresholds.map(th => rowColorWeight(trace, shot, y, th, capacity)));
  return { trace, weights };
}

function linearAt(shot, weights, x, y, c) {
  const i = y * shot.frame.width + x;
  return shot.frame.pixels[i][c] * weights[y][c] * shot.camera.gain + shot.ambient;
}

function encodeImage(shot, weightFor) {
  const { width, height } = shot.frame;
  const rgb = new Uint8Array(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = y * width + x;
      for (let c = 0; c < 3; c += 1) rgb[i * 3 + c] = encode(linearAt(shot, weightFor(y, x), x, y, c));
    }
  }
  return rgb;
}

function traceEvidence(trace, shot, acceptance) {
  const hits = trace.events.filter(e => e.kind === 'hit');
  return {
    endCharge: Number(trace.endCharge.toFixed(6)),
    boundaryEventCount: hits.length,
    // 周期轨道会反复触边，证据只保留前若干次触边时刻与计数，完整轨迹由 rail.js 分段给出。
    boundaryEvents: hits.slice(0, 10).map(e => ({ time: Number(e.time.toFixed(6)), boundary: e.boundary })),
    chargeAtAcceptance: acceptance.map(p => Number(chargeAt(trace, exposureWindow(p.y, shot.frame.height, shot.camera).start).toFixed(6))),
    segmentCount: trace.pieces.length,
  };
}

export function evaluatePrecharge(rawOrder) {
  const order = readPrechargeOrder(rawOrder);
  const { shot, rail, acceptance, split } = order;
  const { capacity, thresholds, decline, powerOn } = rail;
  const tEnd = horizonEnd(shot);

  // 拆轨对照：每个横向区一条独立电源/初值的轨。
  const zoneRails = split.zones.map((z, zi) => {
    const rw = railWeights(shot, z, powerOn, tEnd, thresholds, capacity, z.id);
    const cropRgb = new Uint8Array((z.end - z.start) * shot.frame.height * 3);
    for (let y = 0; y < shot.frame.height; y += 1) {
      for (let x = z.start; x < z.end; x += 1) {
        const si = y * shot.frame.width + x;
        const di = y * (z.end - z.start) + (x - z.start);
        for (let c = 0; c < 3; c += 1) cropRgb[di * 3 + c] = encode(linearAt(shot, rw.weights, x, y, c));
      }
    }
    return { ...z, ...rw, cropRgb, evidence: traceEvidence(rw.trace, shot, acceptance.filter(p => p.x >= z.start && p.x < z.end)) };
  });
  const zoneAtX = x => zoneRails.findIndex(z => x >= z.start && x < z.end);

  const splitRgb = encodeImage(shot, (y, x) => zoneRails[zoneAtX(x)].weights);

  // 逐档（升序）模拟共轨并在验收点逐色比对编码前数值。
  const levels = rail.levels.map((level, index) => {
    const rw = railWeights(shot, { initial: level, supply: rail.supply, load: rail.load }, powerOn, tEnd, thresholds, capacity, `common-${index}`);
    const checks = [];
    let maxDelta = -Infinity;
    let worst = null;
    for (const p of acceptance) {
      const zi = zoneAtX(p.x);
      for (let c = 0; c < 3; c += 1) {
        const common = linearAt(shot, rw.weights, p.x, p.y, c);
        const splitValue = linearAt(shot, zoneRails[zi].weights, p.x, p.y, c);
        const delta = splitValue - common;
        checks.push({ point: p.id, x: p.x, y: p.y, channel: ['R', 'G', 'B'][c], split: Number(splitValue.toFixed(8)), common: Number(common.toFixed(8)), delta: Number(delta.toFixed(8)) });
        if (delta > maxDelta) { maxDelta = delta; worst = checks.at(-1); }
      }
    }
    const pass = maxDelta <= decline + EPS;
    return {
      index, level, pass, maxDelta: Number(maxDelta.toFixed(8)),
      worst: worst ? { point: worst.point, channel: worst.channel, delta: worst.delta } : null,
      checks, rgb: encodeImage(shot, () => rw.weights),
      evidence: traceEvidence(rw.trace, shot, acceptance),
    };
  });

  // 最低合格档；不同档可能因电量到达同一边界而读数完全相同（并列合格时仍取最低档）。
  const selectedIndex = levels.findIndex(l => l.pass);
  const selected = selectedIndex >= 0 ? { index: selectedIndex, level: levels[selectedIndex].level } : null;

  // 读数相同的档组（编码后整帧字节一致），用于说明边界等价。
  const tieGroups = [];
  for (let i = 0; i < levels.length; i += 1) {
    for (let j = i + 1; j < levels.length; j += 1) {
      if (levels[i].rgb.length === levels[j].rgb.length && levels[i].rgb.every((v, k) => v === levels[j].rgb[k])) {
        const group = tieGroups.find(g => g.includes(i));
        if (group) { if (!group.includes(j)) group.push(j); } else tieGroups.push([i, j]);
      }
    }
  }

  return {
    orderId: order.id,
    title: order.title,
    date: order.date,
    width: shot.frame.width,
    height: shot.frame.height,
    decline,
    thresholds,
    powerOn,
    capacity,
    supply: rail.supply,
    load: rail.load,
    status: selected ? 'issued' : 'no-passing-tier',
    selected,
    selectedLabel: selected ? `第 ${selected.index + 1} 档（预充 ${selected.level} / 容量 ${capacity}）` : null,
    levels: levels.map(l => ({ ...l, rgb: l.rgb })),
    tieGroups: tieGroups.map(g => g.map(i => ({ index: i, level: levels[i].level }))),
    split: {
      rgb: splitRgb,
      zones: zoneRails.map(z => ({ id: z.id, label: z.label, start: z.start, end: z.end, width: z.end - z.start, height: shot.frame.height, initial: z.initial, supply: z.supply, load: z.load, cropRgb: z.cropRgb, evidence: z.evidence })),
    },
    acceptance,
  };
}

// 去掉 Uint8Array 等不可直接 JSON 序列化的大字段，供 decision.json 使用。
export function publicDecision(result) {
  return {
    orderId: result.orderId, title: result.title, date: result.date,
    width: result.width, height: result.height, decline: result.decline,
    thresholds: result.thresholds, powerOn: result.powerOn, capacity: result.capacity,
    supply: result.supply, load: result.load,
    status: result.status, selected: result.selected, selectedLabel: result.selectedLabel,
    tieGroups: result.tieGroups,
    acceptance: result.acceptance,
    levels: result.levels.map(l => ({ index: l.index, level: l.level, pass: l.pass, maxDelta: l.maxDelta, worst: l.worst, checks: l.checks, evidence: l.evidence })),
    split: { zones: result.split.zones.map(z => ({ id: z.id, label: z.label, start: z.start, end: z.end, width: z.width, height: z.height, initial: z.initial, supply: z.supply, load: z.load, evidence: z.evidence })) },
  };
}
