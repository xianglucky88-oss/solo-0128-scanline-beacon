export function rows(rows) {
  return rows.map(r => ({ 行号: r.row, 扫描组: r.group, 曝光起点: r.window.start.toFixed(3), 亮灯毫秒: r.lit.toFixed(4), 曝光亮灯占比: r.ratio.toFixed(4) }));
}
