export function choices(container, options, change, label) {
  const select = document.createElement('select');
  select.setAttribute('aria-label', label);
  for (const [value, name] of Object.entries(options)) select.add(new Option(name, value));
  select.addEventListener('change', () => change(select.value));
  container.append(select);
  return select;
}
