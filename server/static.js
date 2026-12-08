import { readFile } from 'node:fs/promises';
const types = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8' };
const root = new URL('../', import.meta.url);
export async function staticFile(path, response) {
  const name = path === '/' ? 'web/index.html' : path.slice(1);
  const htmlAllowed = name === 'web/index.html' || name === 'web/precharge.html';
  if (!/^(?:(?:web|domain)\/[a-z][a-z0-9-]*\.(?:js|css))$/.test(name) && !htmlAllowed) return false;
  let file;
  try { file = await readFile(new URL(name, root)); }
  catch (error) { if (error.code === 'ENOENT') return false; throw error; }
  const type = types[name.split('.').at(-1)];
  response.writeHead(200, { 'content-type': type, 'x-content-type-options': 'nosniff', 'cache-control': 'no-cache' });
  response.end(file);
  return true;
}
