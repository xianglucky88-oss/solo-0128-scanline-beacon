// 底光按底光周期呈一次谐波：a0 + a1*sin(wt) + a2*cos(wt)，w = 2pi/period。
// 黑场逐行读数是曝光窗口内底光积分的均值（增益已计入），与具体像素无关。
const TAU = Math.PI * 2;

export function windowBasis(window, period) {
  const omega = TAU / period;
  const mid = (window.start + window.end) / 2;
  const half = (window.end - window.start) / 2;
  const x = omega * half;
  const sinc = x === 0 ? 1 : Math.sin(x) / x;
  return [1, Math.sin(omega * mid) * sinc, Math.cos(omega * mid) * sinc];
}

export function ambientMean(coeff, basis) {
  return coeff[0] * basis[0] + coeff[1] * basis[1] + coeff[2] * basis[2];
}
