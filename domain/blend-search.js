// 在有效原片中搜索整数档权重组合：误差最小，再取片数少、原序号序列小、权重序列小。
// 选片在验收区任一色道超满幅则组合无效；逐片各至少一档且共用全图权重，档数合计为总权重档数。

const channels = 3;

// 验收区内逐像素色道的参照值，以及每片相对参照的偏差表（扁平浮点数组，按点存储）。
function buildTables(frames, settings, frame, reference) {
  const { rect, zones } = settings;
  const pointIndex = [];
  for (const zone of zones) {
    const x0 = Math.max(zone.start, rect.x);
    const x1 = Math.min(zone.end, rect.endX);
    if (x0 >= x1) continue;
    for (let y = rect.y; y < rect.endY; y += 1) {
      for (let x = x0; x < x1; x += 1) pointIndex.push(y * frame.width + x);
    }
  }
  const pointCount = pointIndex.length * channels;
  const deviations = frames.map(() => new Float64Array(pointCount));
  let p = 0;
  for (const index of pointIndex) {
    for (let c = 0; c < channels; c += 1, p += 1) {
      const ref = reference[index * channels + c];
      frames.forEach((frameItem, f) => {
        deviations[f][p] = frameItem.linear[index * channels + c] - ref;
      });
    }
  }
  return { deviations, pointCount };
}

// 组合精确误差：验收区内最大绝对线性色差（权重合计恒为 levels）。
function exactError(selected, weights, tables, levels) {
  let worst = 0;
  for (let p = 0; p < tables.pointCount; p += 1) {
    let delta = 0;
    for (let q = 0; q < selected.length; q += 1) delta += weights[q] * tables.deviations[selected[q]][p];
    const diff = Math.abs(delta) / levels;
    if (diff > worst) worst = diff;
  }
  return worst;
}

// 连续松弛下界（合法、便宜）：把额外档数整体放到该点偏差最极端的片，给出偏差连续区间。
function continuousBound(tables, selected, fixedCount, prefixDelta, fixedSum, free, budget) {
  const total = fixedSum + budget;
  const extra = budget - free;
  let worst = 0;
  for (let p = 0; p < tables.pointCount; p += 1) {
    let base = prefixDelta[p];
    let lo = Infinity;
    let hi = -Infinity;
    for (let q = fixedCount; q < selected.length; q += 1) {
      const d = tables.deviations[selected[q]][p];
      base += d;
      if (d < lo) lo = d;
      if (d > hi) hi = d;
    }
    const low = base + extra * lo;
    const high = base + extra * hi;
    const gap = (high <= 0 ? -high : low >= 0 ? low : 0) / total;
    if (gap > worst) worst = gap;
  }
  return worst;
}

// 精确离散下界（合法）。对剩余 free 个整数槽位、总预算 budget，逐色道用动态规划求剩余片
// 加权偏差的可达最小/最大值，再取到零点的最近距离。每点 O(free·budget)。
function discreteBound(tables, selected, fixedCount, prefixDelta, fixedSum, free, budget) {
  const total = fixedSum + budget;
  let worst = 0;
  for (let p = 0; p < tables.pointCount; p += 1) {
    let minDP = [0];
    let maxDP = [0];
    let processed = 0;
    for (let q = fixedCount; q < selected.length; q += 1) {
      const d = tables.deviations[selected[q]][p];
      const slotsAfter = free - processed - 1;
      const nextMin = new Array(budget + 1).fill(Infinity);
      const nextMax = new Array(budget + 1).fill(-Infinity);
      for (let s = processed; s <= budget - slotsAfter; s += 1) {
        if (!Number.isFinite(minDP[s])) continue;
        for (let w = 1; s + w + slotsAfter <= budget; w += 1) {
          const ns = s + w;
          const lo = minDP[s] + w * d;
          const hi = maxDP[s] + w * d;
          if (lo < nextMin[ns]) nextMin[ns] = lo;
          if (hi > nextMax[ns]) nextMax[ns] = hi;
        }
      }
      minDP = nextMin;
      maxDP = nextMax;
      processed += 1;
    }
    const low = prefixDelta[p] + minDP[budget];
    const high = prefixDelta[p] + maxDP[budget];
    const gap = (high <= 0 ? -high : low >= 0 ? low : 0) / total;
    if (gap > worst) worst = gap;
  }
  return worst;
}

// 节点下界：预算小（近叶）时用精确离散 DP；预算大且剩余片多时用便宜的连续放松。
// 离散 DP 成本随 free·budget 增长，超过阈值后连续放松更划算。
function nodeBound(tables, selected, fixedCount, prefixDelta, fixedSum, free, budget) {
  if (free * budget <= 48) return discreteBound(tables, selected, fixedCount, prefixDelta, fixedSum, free, budget);
  return continuousBound(tables, selected, fixedCount, prefixDelta, fixedSum, free, budget);
}

// 强初始上界：用多组比例（均衡、按平均偏差倒数、以及每个片集中）生成可行整数档分配，
// 取其中误差最小者，使后续分支定界尽快收紧、避免误剪真实最优支。
function continuousWarm(selected, levels, tables) {
  const k = selected.length;
  const candidates = [];

  const pushRounded = ratios => {
    const weights = new Array(k).fill(1);
    let extra = levels - k;
    const fractions = ratios.map(r => r - Math.floor(r));
    const order = fractions.map((_, i) => i).sort((a, b) => fractions[b] - fractions[a]);
    for (let q = 0; q < k; q += 1) weights[q] = Math.max(1, Math.floor(ratios[q]));
    let used = weights.reduce((a, b) => a + b, 0);
    let q = 0;
    while (used < levels) { weights[order[q % k]] += 1; used += 1; q += 1; }
    if (weights.reduce((a, b) => a + b, 0) === levels && weights.every(w => w >= 1)) candidates.push(weights);
  };

  // 均衡比例
  pushRounded(new Array(k).fill(levels / k));
  // 按平均绝对偏差的倒数分配（偏差小的片拿更多档）
  const score = selected.map(frameIndex => {
    let sum = 0;
    const d = tables.deviations[frameIndex];
    for (let p = 0; p < tables.pointCount; p += 1) sum += Math.abs(d[p]);
    return 1 / (sum / tables.pointCount + 1e-9);
  });
  const scoreSum = score.reduce((a, b) => a + b, 0);
  pushRounded(score.map(v => levels * v / scoreSum));
  // 每个片集中的极端分配，覆盖偏向性解
  for (let focus = 0; focus < k; focus += 1) {
    const weights = new Array(k).fill(1);
    weights[focus] = levels - (k - 1);
    candidates.push(weights);
  }

  let bestTuple = candidates[0];
  let bestError = exactError(selected, bestTuple, tables, levels);
  for (let t = 1; t < candidates.length; t += 1) {
    const error = exactError(selected, candidates[t], tables, levels);
    if (error < bestError) { bestError = error; bestTuple = candidates[t]; }
  }
  return { tuple: bestTuple, error: bestError };
}

// 深度优先枚举一个子集的整数档权重，节点下界剪枝；onLeaf 回传更新后的最小误差。
// state 记录墙钟时限与节点计数，触发时限后停止深入（已得到的上界仍为可行解），并置 state.capped。
function enumerateWeights(selected, levels, tables, bestError, onLeaf, EPS, state) {
  const k = selected.length;
  const weights = new Array(k).fill(0);
  // 每点的前缀加权偏差，按当前 weights[0..pos) 即时重建，避免跨分支累积误差。
  const prefixDelta = new Float64Array(tables.pointCount);
  const recompute = pos => {
    prefixDelta.fill(0);
    for (let q = 0; q < pos; q += 1) {
      const d = tables.deviations[selected[q]];
      const w = weights[q];
      for (let p = 0; p < tables.pointCount; p += 1) prefixDelta[p] += w * d[p];
    }
  };
  const dive = (pos, budget, fixedSum) => {
    const free = k - pos;
    if (free === 0) {
      if (budget === 0) bestError = onLeaf(weights.slice(), bestError);
      return;
    }
    if (budget < free) return;
    const upper = budget - (free - 1);
    for (let w = 1; w <= upper; w += 1) {
      if (state.capped) return;
      weights[pos] = w;
      const nextFree = free - 1;
      const nextBudget = budget - w;
      if (nextFree === 0) {
        dive(pos + 1, nextBudget, fixedSum + w);
      } else {
        recompute(pos + 1);
        state.tick();
        if (state.capped) return;
        const bound = nodeBound(tables, selected, pos + 1, prefixDelta, fixedSum + w, nextFree, nextBudget);
        if (bound < bestError + EPS) dive(pos + 1, nextBudget, fixedSum + w);
      }
    }
  };
  dive(0, levels, 0);
  return bestError;
}

// 字典序比较：误差严格小者胜；误差相同时片数少、原序号序列小、权重序列小者胜。
// 返回负值表示候选 a 优于 b。
function compareSolution(aError, aSelected, aWeights, bError, bSelected, bWeights, EPS) {
  if (aError < bError - EPS) return -1;
  if (aError > bError + EPS) return 1;
  if (aSelected.length !== bSelected.length) return aSelected.length - bSelected.length;
  for (let i = 0; i < aSelected.length; i += 1) {
    if (aSelected[i] !== bSelected[i]) return aSelected[i] - bSelected[i];
  }
  for (let i = 0; i < aWeights.length; i += 1) {
    if (aWeights[i] !== bWeights[i]) return aWeights[i] - bWeights[i];
  }
  return 0;
}

export function blendSearch(frames, reference, settings, frame) {
  const count = frames.length;
  const valid = frames.map(item => item.valid);
  const maxPick = Math.min(settings.pick, settings.levels, count);
  const tables = buildTables(frames, settings, frame, reference);

  let best = null;
  let bestError = Infinity;
  const EPS = 1e-12;
  // 时限配额：节点成本随验收区像素数增长，用墙钟时限保证最坏情况下也能在界面时限内终止。
  // 常规工单远在时限内完成精确搜索；触发上限时退回当前最优可行解并标记 capped。
  const deadline = performance.now() + 16_000;
  const state = { nodes: 0, capped: false, tick() { this.nodes += 1; if ((this.nodes & 1023) === 0 && performance.now() >= deadline) this.capped = true; } };

  // 扁平枚举全部有效子集，按片数升序、原序号字典序排列，保证并列时取小。
  const subsets = [];
  {
    const picked = [];
    const grow = start => {
      if (picked.length && picked.every(index => valid[index])) subsets.push(picked.slice());
      if (picked.length === maxPick) return;
      for (let i = start; i < count; i += 1) {
        picked.push(i);
        grow(i + 1);
        picked.pop();
      }
    };
    grow(0);
  }
  subsets.sort((a, b) => {
    if (a.length !== b.length) return a.length - b.length;
    for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return a[i] - b[i];
    return 0;
  });

  const emptyPrefix = new Float64Array(tables.pointCount);
  for (const selected of subsets) {
    if (state.capped) break;
    // 子集层连续放松下界：整支最优也无法改进当前上界时直接跳过。
    if (best !== null) {
      const rootBound = continuousBound(tables, selected, 0, emptyPrefix, 0, selected.length, settings.levels);
      if (rootBound >= bestError + EPS) continue;
    }
    const warm = continuousWarm(selected, settings.levels, tables);
    if (best === null || compareSolution(warm.error, selected, warm.tuple, bestError, best.selected, best.weights, EPS) < 0) {
      bestError = warm.error;
      best = { selected: selected.slice(), weights: warm.tuple.slice(), error: warm.error };
    }
    bestError = enumerateWeights(selected, settings.levels, tables, bestError, (tuple, current) => {
      const error = exactError(selected, tuple, tables, settings.levels);
      if (compareSolution(error, selected, tuple, current, best.selected, best.weights, EPS) < 0) {
        best = { selected: selected.slice(), weights: tuple, error };
        return error;
      }
      return current;
    }, EPS, state);
  }

  if (!best) return { reason: noSolutionReason(frames, settings) };
  return {
    selected: best.selected,
    weights: best.weights,
    error: best.error,
    feasible: best.error <= settings.tolerance + EPS,
    exact: !state.capped,
  };
}

function noSolutionReason(frames, settings) {
  const usable = frames.filter(item => item.valid).length;
  if (usable === 0) return '全部原片在验收区均有色道超满幅，没有可用选片';
  if (settings.levels < Math.min(settings.pick, usable)) {
    return `总权重档数 ${settings.levels} 不足以让每张选片各占至少一档`;
  }
  return '无组合可将验收区最大绝对线性色差压到工单上限内';
}
