export function slot(panel, group) {
  const width = panel.period / panel.groups;
  return { period: panel.period, start: panel.phase + group * width, length: width * panel.duty };
}
