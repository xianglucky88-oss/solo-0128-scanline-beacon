export function scanOrder(raw, label) {
  if (raw.order !== 'up' && raw.order !== 'down') throw Error(`${label}必须选择 up 或 down`);
}
export function directed(row, height, reverse) { return reverse ? height - 1 - row : row; }
