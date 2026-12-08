// 共轨电量模型：电量在 [0, capacity] 内连续变化，边界饱和钳制；
// 只有净供耗反向时才离开所停边界。负载与扫描点亮窗口同源（同轨亮组固定负载，与颜色无关）。

import { groupOf } from './group.js';
import { exposureWindow } from './exposure.js';

// 一组周期脉冲窗口（与 slot.js / periodic.js 同一时间约定），返回裁剪到 [lo, hi] 的点亮区间。
export function pulseWindows(panel, group, lo, hi) {
  const width = panel.period / panel.groups;
  const start = panel.phase + group * width;
  const length = width * panel.duty;
  const windows = [];
  const kFirst = Math.floor((lo - start) / panel.period) - 1;
  const kLast = Math.ceil((hi - start) / panel.period) + 1;
  for (let k = kFirst; k <= kLast; k += 1) {
    const a = start + k * panel.period;
    const b = a + length;
    const s = Math.max(a, lo);
    const e = Math.min(b, hi);
    if (e > s) windows.push({ start: s, end: e });
  }
  return windows.sort((p, q) => p.start - q.start);
}

// 整轨所有扫描组点亮窗口的并集：时隙等宽且 duty<=1，各组脉冲互不重叠，
// 因此任意时刻至多一个亮组，负载率在点亮区间为 load，其余为 0。
export function unionLoadSegments(panel, load, tStart, tEnd, supply) {
  const intervals = [];
  for (let g = 0; g < panel.groups; g += 1) {
    for (const w of pulseWindows(panel, g, tStart, tEnd)) intervals.push(w);
  }
  intervals.sort((a, b) => a.start - b.start || a.end - b.end);
  const on = [];
  for (const w of intervals) {
    const last = on.at(-1);
    if (last && w.start <= last.end + 1e-12) last.end = Math.max(last.end, w.end);
    else on.push({ ...w });
  }
  const segments = [];
  let cursor = tStart;
  const pushGap = (a, b) => { if (b > a) segments.push({ start: a, end: b, rate: supply, load: 0 }); };
  for (const w of on) {
    if (w.start > cursor) pushGap(cursor, w.start);
    segments.push({ start: w.start, end: w.end, rate: supply - load, load });
    cursor = Math.max(cursor, w.end);
  }
  if (cursor < tEnd) pushGap(cursor, tEnd);
  return segments;
}

// 颜色倍率：q<=threshold 不发光；threshold..capacity 线性增至 1；满电恒为 1。
export function colorMultiplier(q, threshold, capacity) {
  if (q >= capacity) return 1;
  if (q <= threshold) return 0;
  return (q - threshold) / (capacity - threshold);
}

// 把一个恒定净供耗率区间积分成若干段线性轨迹（含边界停靠与反向离开）。
function integrateRateSegment(q0, capacity, rate, a, b, pieces, events, label) {
  const dt = b - a;
  const hit = (t, boundary) => events.push({ time: t, boundary, rail: label, kind: 'hit' });
  if (q0 <= 0) {
    q0 = 0;
    if (rate > 0) {
      const rise = rate * dt;
      if (rise >= capacity) {
        const tHit = a + capacity / rate;
        pieces.push({ start: a, end: tHit, q0: 0, q1: capacity });
        pieces.push({ start: tHit, end: b, q0: capacity, q1: capacity });
        hit(tHit, 'capacity');
        return capacity;
      }
      pieces.push({ start: a, end: b, q0: 0, q1: rise });
      return rise;
    }
    // 净耗非正：停在零边界，不离开。
    pieces.push({ start: a, end: b, q0: 0, q1: 0 });
    return 0;
  }
  if (q0 >= capacity) {
    q0 = capacity;
    if (rate < 0) {
      const drop = -rate * dt;
      if (drop >= capacity) {
        const tHit = a + capacity / (-rate);
        pieces.push({ start: a, end: tHit, q0: capacity, q1: 0 });
        pieces.push({ start: tHit, end: b, q0: 0, q1: 0 });
        hit(tHit, 'zero');
        return 0;
      }
      pieces.push({ start: a, end: b, q0: capacity, q1: capacity + rate * dt });
      return capacity + rate * dt;
    }
    // 净供非负：停在容量边界，不离开。
    pieces.push({ start: a, end: b, q0: capacity, q1: capacity });
    return capacity;
  }
  const qEnd = q0 + rate * dt;
  if (qEnd <= 0 && rate < 0) {
    const tHit = a + q0 / (-rate);
    pieces.push({ start: a, end: tHit, q0, q1: 0 });
    pieces.push({ start: tHit, end: b, q0: 0, q1: 0 });
    hit(tHit, 'zero');
    return 0;
  }
  if (qEnd >= capacity && rate > 0) {
    const tHit = a + (capacity - q0) / rate;
    pieces.push({ start: a, end: tHit, q0, q1: capacity });
    pieces.push({ start: tHit, end: b, q0: capacity, q1: capacity });
    hit(tHit, 'capacity');
    return capacity;
  }
  pieces.push({ start: a, end: b, q0, q1: qEnd });
  return qEnd;
}

// 模拟一条轨在 [tStart,tEnd] 的电量轨迹。
// rail: { initial, capacity, supply, load }；panel 给出固定扫描时序。
export function simulateRail(panel, rail, tStart, tEnd, label = 'rail') {
  const { initial, capacity, supply, load } = rail;
  if (!Number.isFinite(initial) || initial < 0 || initial > capacity) throw Error('预充初值须在容量范围内');
  const segments = unionLoadSegments(panel, load, tStart, tEnd, supply);
  const pieces = [];
  const events = [];
  let q = initial;
  events.push({ time: tStart, boundary: initial === 0 ? 'zero' : initial === capacity ? 'capacity' : null, kind: 'power-on', q });
  for (const seg of segments) {
    q = integrateRateSegment(q, capacity, seg.rate, seg.start, seg.end, pieces, events, label);
  }
  events.push({ time: tEnd, boundary: q <= 0 ? 'zero' : q >= capacity ? 'capacity' : null, kind: 'end', q });
  return { pieces, events, endCharge: q };
}

// 轨迹在时刻 t 的电量（线性段插值）。
export function chargeAt(trace, t) {
  const p = trace.pieces.find(p => t >= p.start - 1e-12 && t <= p.end + 1e-12);
  if (!p) return trace.endCharge;
  const span = p.end - p.start;
  if (span <= 1e-12) return p.q0;
  const k = (t - p.start) / span;
  return p.q0 + (p.q1 - p.q0) * k;
}

// ∫_a^b colorMultiplier(q(t), threshold, capacity) dt，轨迹分段线性、倍率分段线性，解析积分。
export function integrateMultiplier(trace, threshold, capacity, a, b) {
  if (b <= a) return 0;
  let total = 0;
  for (const p of trace.pieces) {
    const u = Math.max(a, p.start);
    const v = Math.min(b, p.end);
    if (v <= u) continue;
    const span = p.end - p.start;
    const qAt = t => (span <= 1e-12 ? p.q0 : p.q0 + (p.q1 - p.q0) * ((t - p.start) / span));
    const cuts = [u, v];
    if (span > 1e-12 && Math.abs(p.q1 - p.q0) > 1e-15) {
      for (const th of [threshold, capacity]) {
        if (th > Math.min(p.q0, p.q1) + 1e-12 && th < Math.max(p.q0, p.q1) - 1e-12) {
          const tHit = p.start + (th - p.q0) / (p.q1 - p.q0) * span;
          if (tHit > u + 1e-12 && tHit < v - 1e-12) cuts.push(tHit);
        }
      }
    }
    cuts.sort((x, y) => x - y);
    for (let i = 0; i + 1 < cuts.length; i += 1) {
      const c0 = cuts[i];
      const c1 = cuts[i + 1];
      if (c1 <= c0) continue;
      const f0 = colorMultiplier(qAt(c0), threshold, capacity);
      const f1 = colorMultiplier(qAt(c1), threshold, capacity);
      total += (c1 - c0) * (f0 + f1) / 2;
    }
  }
  return total;
}

// 某行某色在其曝光窗内、对所属扫描组真实发光的曝光平均权重（无量纲，1 对应满电全覆盖）。
export function rowColorWeight(trace, shot, row, threshold, capacity) {
  const { frame, panel, camera } = shot;
  const group = groupOf(row, frame.height, panel);
  const window = exposureWindow(row, frame.height, camera);
  let litIntegral = 0;
  for (const w of pulseWindows(panel, group, window.start, window.end)) {
    litIntegral += integrateMultiplier(trace, threshold, capacity, w.start, w.end);
  }
  return litIntegral / camera.exposure;
}
