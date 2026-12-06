export function encode(value) {
  const t = Math.min(1, Math.max(0, value));
  return Math.round(255 * (t <= 0.0031308 ? t * 12.92 : 1.055 * t ** (1/2.4) - 0.055));
}
