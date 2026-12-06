export function json(response, status, data) {
  const body = JSON.stringify(data, (_, value) => ArrayBuffer.isView(value) ? Array.from(value) : value);
  response.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  response.end(body);
}
