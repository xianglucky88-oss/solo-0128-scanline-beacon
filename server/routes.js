import { studyDemo } from '../domain/study-demo.js';
import { staticFile } from './static.js';
import { body } from './body.js';
import { json } from './reply.js';
import { spec } from '../web/spec.js';
import { demo } from '../domain/demo.js';
import { run } from '../domain/run.js';
import { officialPrechargeOrder } from '../domain/precharge-order.js';
import { evaluatePrecharge } from '../domain/precharge.js';
export async function route(request, response) {
  const path = request.url.split('?')[0];
  const base = `/api/${spec.slug}`;
  if (request.method === 'GET' && path === `${base}/study-demo`) return json(response, 200, studyDemo());
  if (request.method === 'GET' && path === `${base}/demo`) return json(response, 200, demo());
  if (request.method === 'GET' && path === `${base}/precharge-order`) return json(response, 200, officialPrechargeOrder());
  if (request.method === 'POST' && path === `${base}/precharge`) {
    const input = await body(request);
    try { return json(response, 200, evaluatePrecharge(input)); }
    catch (error) { return json(response, 422, { error: error.message }); }
  }
  if (request.method === 'POST' && path === `${base}/run`) {
    const input = await body(request);
    try { return json(response, 200, run(input)); }
    catch (error) { return json(response, 422, { error: error.message }); }
  }
  if (request.method === 'GET' && await staticFile(path, response)) return;
  json(response, 404, { error: '找不到请求的页面' });
}
