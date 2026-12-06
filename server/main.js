import { createServer } from 'node:http';
import { route } from './routes.js';
import { json } from './reply.js';
import { spec } from '../web/spec.js';
const address = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? spec.port);
const server = createServer({ requestTimeout: 12_000 }, (request, response) => {
  route(request, response).catch(error => {
    if (response.destroyed) return;
    if (response.headersSent) { response.destroy(); return; }
    json(response, error.status ?? 500, { error: error.status ? error.message : '服务读取失败' });
  });
});
server.listen(port, address, () => console.log(`http://${address}:${server.address().port}`));
