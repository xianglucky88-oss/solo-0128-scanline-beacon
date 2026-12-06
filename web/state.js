export function state() {
  let active = 0;
  let result;
  return { begin: () => ++active, current: token => token === active, read: () => result, accept(value) { result = value; } };
}
