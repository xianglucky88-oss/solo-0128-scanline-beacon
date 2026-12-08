// 三变量（常量、正弦、余弦系数）线性规划。
// 结构变量固定为三个，采用 Seidel 随机增量线性规划：期望时间关于约束数线性，
// 天然规避单纯形在大量窄条约束下的退化。半空间统一为 a·x <= b，变量上下界也写成半空间。
const EPS = 1e-10;

function dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

// 高斯-若尔当解 A x = rhs，允许秩亏；返回一个特解（自由变量取 0）及一致性。
function particular(matrix, rhs) {
  const rows = matrix.map((a, i) => [...a, rhs[i]]);
  const width = 4;
  const pivotColumn = [];
  let row = 0;
  for (let column = 0; column < 3 && row < rows.length; column += 1) {
    let pivot = row;
    while (pivot < rows.length && Math.abs(rows[pivot][column]) <= EPS) pivot += 1;
    if (pivot === rows.length) continue;
    [rows[row], rows[pivot]] = [rows[pivot], rows[row]];
    const divisor = rows[row][column];
    for (let j = 0; j < width; j += 1) rows[row][j] /= divisor;
    for (let i = 0; i < rows.length; i += 1) {
      if (i === row) continue;
      const factor = rows[i][column];
      if (Math.abs(factor) <= EPS) continue;
      for (let j = 0; j < width; j += 1) rows[i][j] -= factor * rows[row][j];
    }
    pivotColumn[column] = row;
    row += 1;
  }
  for (const r of rows) {
    let left = 0;
    for (let j = 0; j < 3; j += 1) left += Math.abs(r[j]);
    if (left <= EPS && Math.abs(r[3]) > EPS) return null;
  }
  const solution = [0, 0, 0];
  for (let column = 0; column < 3; column += 1) {
    if (pivotColumn[column] !== undefined) solution[column] = rows[pivotColumn[column]][3];
  }
  return solution;
}

function shuffled(constraints) {
  const copy = [...constraints];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function boxFacePlanes(bounds) {
  const planes = [];
  for (let j = 0; j < 3; j += 1) {
    const unit = [0, 0, 0];
    unit[j] = 1;
    planes.push({ a: unit, b: bounds[j][0] });
    planes.push({ a: unit, b: bounds[j][1] });
  }
  return planes;
}

// 在 active 个等式平面与边界框交成的（有界）仿射集上最大化 c·x，取其顶点枚举。
function affineOptimum(active, objective, bounds, halfspaces) {
  const equalities = active.map((index) => halfspaces[index]);
  const need = 3 - equalities.length;
  const faces = boxFacePlanes(bounds);
  const candidates = [];
  if (need === 0) {
    candidates.push(particular(equalities.map((p) => p.a), equalities.map((p) => p.b)));
  } else {
    for (const combination of combinations(faces.length, need)) {
      const planes = [...equalities, ...combination.map((i) => faces[i])];
      candidates.push(particular(planes.map((p) => p.a), planes.map((p) => p.b)));
    }
  }
  let best = null;
  for (const point of candidates) {
    if (point === null) continue;
    if (!point.every((value, j) => value >= bounds[j][0] - 1e-9 && value <= bounds[j][1] + 1e-9)) continue;
    if (equalities.some((p) => Math.abs(dot(p.a, point) - p.b) > 1e-8)) continue;
    if (best === null || dot(objective, point) > dot(objective, best)) best = point;
  }
  return best;
}

function combinations(total, choose) {
  const result = [];
  const walk = (start, picked) => {
    if (picked.length === choose) { result.push([...picked]); return; }
    for (let i = start; i < total; i += 1) {
      picked.push(i);
      walk(i + 1, picked);
      picked.pop();
    }
  };
  walk(0, []);
  return result;
}

// 在约束 H[0..prefix) 与强制等式 B（约束下标集合）下最大化 c·x。
function seidel(halfspaces, prefix, objective, active, bounds) {
  if (active.length === 3 || prefix === 0) {
    return affineOptimum(active, objective, bounds, halfspaces);
  }
  const index = prefix - 1;
  const point = seidel(halfspaces, index, objective, active, bounds);
  if (point === null) return null;
  const constraint = halfspaces[index];
  if (dot(constraint.a, point) <= constraint.b + 1e-9) return point;
  return seidel(halfspaces, index, objective, [...active, index], bounds);
}

function allPlanes(constraints, bounds) {
  const planes = constraints.map(({ a, b }) => ({ a, b }));
  for (let j = 0; j < 3; j += 1) {
    const high = [0, 0, 0];
    const low = [0, 0, 0];
    high[j] = 1;
    low[j] = -1;
    planes.push({ a: high, b: bounds[j][1] });
    planes.push({ a: low, b: -bounds[j][0] });
  }
  return planes;
}

export function linearProgram(objective, constraints, bounds) {
  const halfspaces = shuffled(allPlanes(constraints, bounds));
  const solution = seidel(halfspaces, halfspaces.length, objective, [], bounds);
  if (solution === null) return null;
  for (const { a, b } of halfspaces) {
    if (dot(a, solution) > b + 1e-8) return null;
  }
  return { solution, value: dot(objective, solution) };
}

export function objectiveRange(objective, constraints, bounds) {
  const high = linearProgram(objective, constraints, bounds);
  if (high === null) return null;
  const low = linearProgram(objective.map((value) => -value), constraints, bounds);
  if (low === null) return null;
  return [-low.value, high.value];
}
