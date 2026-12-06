export function bands(rows) {
  const ratios = rows.map(r => r.ratio);
  const min = Math.min(...ratios);
  const max = Math.max(...ratios);
  return { min, max, range: max - min, dark: ratios.filter(x => x <= 1e-8).length };
}
