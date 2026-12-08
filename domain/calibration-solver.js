import { rowGeometry, startSegments, ratiosAt } from './calibration-geometry.js';
import { fastFeasible } from './calibration-fast.js';

const EPS = 1e-9;

// 权威可行性判定：走融合快速路径（与逐行底光交集同口径），含跨圈周期重叠。
function directFeasibleAt(work, passcode, s) {
  return fastFeasible(work, passcode, s);
}

// 在 (bad, good) 中二分：good 可行、bad 不可行，返回最靠近 bad 的严格可行起点。
function bisectEarliest(work, passcode, bad, good, feasible = (s) => directFeasibleAt(work, passcode, s)) {
  let a = bad;
  let b = good;
  for (let i = 0; i < 80; i += 1) {
    const mid = (a + b) / 2;
    if (feasible(mid)) b = mid;
    else a = mid;
    if (b - a <= 1e-9) break;
  }
  return feasible(b) ? b : good;
}

// 在一个覆盖比线性段内求可行起点范围。
// 段内各行覆盖比为 s 的仿射函数，故可行性（底光公共交集非空）在段内连续且分段线性，
// 可行性的每次翻转都可由端点/中点探测配合二分精确定位，无需枚举 O(n²) 条直线交点。
function segmentFeasibleRange(work, passcode, segment, directFeasible) {
  const { rows } = work;
  if (!rows.some((entry) => entry.kind !== 'missing')) return null;

  const a = segment.start;
  const b = segment.end;
  if (b - a <= EPS) return directFeasible(a) ? { lo: a, hi: a, constrained: countConstrained(rows) } : null;

  const fa = directFeasible(a);
  const fb = directFeasible(b);
  if (fa && fb) return { lo: a, hi: b, constrained: countConstrained(rows) };
  // 两端不全可行：补一次中点，发现藏在段内的窄可行岛。
  const mid = (a + b) / 2;
  const fm = directFeasible(mid);

  let lo = null;
  let hi = null;
  const consider = (s) => {
    if (!directFeasible(s)) return;
    if (lo === null || s < lo) lo = s;
    if (hi === null || s > hi) hi = s;
  };
  if (fa) consider(a);
  if (fb) consider(b);
  if (fm) {
    consider(bisectEarliest(work, passcode, a, mid, directFeasible));
    consider(mid);
  }
  // 端点与中点均不可行时，连续函数理论上无可行岛；做等距细探测兜底极端窄峰。
  if (lo === null) {
    for (let k = 1; k < 8; k += 1) {
      const s = a + (b - a) * (k / 8);
      if (directFeasible(s)) { consider(bisectEarliest(work, passcode, a, s, directFeasible)); break; }
    }
  }
  if (lo === null) return null;
  return { lo, hi: hi ?? lo, constrained: countConstrained(rows) };
}

function countConstrained(rows) {
  return rows.filter((entry) => entry.kind !== 'missing').length;
}

// 评估单个口令：线性段按起点有序，首个出现可行点的段即含全局最早可行起点，
// 找到后立即停止，避免对全部段做重复的可行性计算。
export function solvePasscode(work, passcode) {
  const geometry = rowGeometry(work, passcode);
  const { lower, upper, segments } = startSegments(work, geometry);
  // 相邻线性段共享断点，缓存可行性结果，避免重复的逐行覆盖比计算。
  const memo = new Map();
  const directFeasible = (s) => {
    const key = s;
    if (!memo.has(key)) memo.set(key, directFeasibleAt(work, passcode, s));
    return memo.get(key);
  };
  let chosen = null;
  for (const segment of segments) {
    const range = segmentFeasibleRange(work, passcode, segment, directFeasible);
    if (range) { chosen = range; break; }
  }
  if (!chosen) return null;
  let earliest = chosen.lo;
  if (!directFeasible(earliest)) {
    const anchor = directFeasible(chosen.hi) ? chosen.hi : (chosen.lo + chosen.hi) / 2;
    earliest = bisectEarliest(work, passcode, chosen.lo, anchor, directFeasible);
  }
  const constrained = chosen.constrained;

  const ratios = ratiosAt(work, passcode, earliest);
  const base = lowestBase(work, ratios);
  if (base === null) return null;

  return { passcode, lower, upper, start: earliest, base, ratios, constrained };
}

// 给定起点，最低可行底光 = 各行底光下界（含物理下界 0）的最大包络，且不得越过任一上界。
function lowestBase(work, ratios) {
  let low = 0;
  let high = 1;
  let constrained = 0;
  for (const entry of work.rows) {
    if (entry.kind === 'missing') continue;
    const shift = work.camera.gain * ratios[entry.row].ratio;
    constrained += 1;
    low = Math.max(low, entry.low - shift);
    if (entry.kind === 'point') high = Math.min(high, entry.low - shift);
    else if (!entry.saturated) high = Math.min(high, entry.high - shift);
  }
  if (constrained === 0) return null;
  low = Math.max(0, low);
  return low <= high + EPS ? low : null;
}

// 顶层判定：候选须有同一起点和底光解释所有可用行。
// 至少一行有效且仅一个口令可行才签发；多解须补拍；有读数无解报冲突。
export function solveCalibration(work) {
  const perPasscode = work.passcodes.map((passcode) => ({
    passcode,
    solution: solvePasscode(work, passcode),
  }));
  const viable = perPasscode.filter((item) => item.solution !== null);

  const usableRows = work.rows.filter((entry) => entry.kind !== 'missing').length;
  const saturatedRows = work.rows.filter((entry) => entry.saturated).length;

  let status;
  if (viable.length === 0) status = 'conflict';
  else if (viable.length === 1) status = 'issued';
  else status = 'ambiguous';

  const issued = status === 'issued' ? viable[0].solution : null;
  return {
    status,
    usableRows,
    saturatedRows,
    totalRows: work.rows.length,
    issued: issued ? describeSolution(viable[0].passcode, issued) : null,
    candidates: perPasscode.map((item) => ({
      name: item.passcode.name,
      symbols: item.passcode.symbols,
      feasible: item.solution !== null,
      start: item.solution ? item.solution.start : null,
      base: item.solution ? item.solution.base : null,
    })),
  };
}


function describeSolution(passcode, solution) {
  return {
    name: passcode.name,
    symbols: passcode.symbols,
    start: solution.start,
    base: solution.base,
    constrainedRows: solution.constrained,
    rows: solution.ratios.map((r) => ({
      row: r.row,
      lit: Number(r.lit.toFixed(6)),
      ratio: Number(r.ratio.toFixed(6)),
      windowStart: Number(r.window.start.toFixed(6)),
      windowEnd: Number(r.window.end.toFixed(6)),
    })),
  };
}
