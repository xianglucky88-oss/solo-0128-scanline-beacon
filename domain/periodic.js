export function prefix(t, period, length) {
  const cycles = Math.floor(t / period);
  return cycles * length + Math.min(length, Math.max(0, t - cycles * period));
}
export function overlap(window, pulse) {
  const high = prefix(window.end - pulse.start, pulse.period, pulse.length);
  const low = prefix(window.start - pulse.start, pulse.period, pulse.length);
  return Math.max(0, Math.min(window.end - window.start, high - low));
}
