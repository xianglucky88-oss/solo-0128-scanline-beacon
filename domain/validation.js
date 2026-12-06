export function object(value, label) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) throw Error(`${label}必须是对象`);
}
export function within(value, low, high, label) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < low || value > high) throw Error(`${label}须在 ${low} 到 ${high} 之间`);
  return value;
}
export function integer(value, low, high, label) {
  within(value, low, high, label);
  if (!Number.isInteger(value)) throw Error(`${label}须为整数`);
  return value;
}
