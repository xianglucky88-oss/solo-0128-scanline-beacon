export function showRows(panel, rows) {
  const table = document.createElement('table');
  if (!rows.length) { panel.textContent = '等待第一条记录'; return; }
  const names = Object.keys(rows[0]);
  const header = table.createTHead().insertRow();
  for (const name of names) {
    const cell = document.createElement('th');
    cell.scope = 'col';
    cell.textContent = name;
    header.append(cell);
  }
  const body = table.createTBody();
  for (const item of rows) {
    const row = body.insertRow();
    for (const name of names) row.insertCell().textContent = item[name] ?? '';
  }
  panel.replaceChildren(table);
}
