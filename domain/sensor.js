export function sensor(value, fraction, gain, ambient) {
  return value * fraction * gain + ambient;
}
