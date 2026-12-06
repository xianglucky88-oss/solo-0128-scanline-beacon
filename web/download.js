export function download(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1200);
}
export function saveInput(input, name) {
  download(new Blob([JSON.stringify(input, null, 2)], { type: 'application/json' }), `${name}.json`);
}
