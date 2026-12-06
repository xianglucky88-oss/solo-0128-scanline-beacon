export function readEditor(editor) {
  const text = editor.value;
  if (new TextEncoder().encode(text).length > 4_000_000) throw Error('JSON 文件不能超过 4 MB');
  try { return JSON.parse(text); }
  catch { throw Error('请先修正 JSON 格式'); }
}
export function updateEditor(editor, value) { editor.value = JSON.stringify(value, null, 2); }
export async function imported(input) {
  const file = input.files[0];
  input.value = '';
  if (!file) return null;
  if (file.size > 4_000_000) throw Error('JSON 文件不能超过 4 MB');
  return await file.text();
}
