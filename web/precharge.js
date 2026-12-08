import { pixels } from './pixels.js';
import { png } from './png.js';

const BASE = '/api/scanline-beacon';
const $ = id => document.getElementById(id);
const state = { order: null, result: null };

function setStatus(text, error = false) {
  $('state').textContent = text;
  $('state').dataset.error = String(error);
}

function table(columns, rows) {
  const table = document.createElement('table');
  const head = document.createElement('thead');
  const tr = document.createElement('tr');
  for (const col of columns) {
    const th = document.createElement('th');
    th.textContent = col;
    tr.append(th);
  }
  head.append(tr);
  table.append(head);
  const body = document.createElement('tbody');
  for (const row of rows) {
    const trb = document.createElement('tr');
    for (const value of row) {
      const td = document.createElement('td');
      td.textContent = value;
      trb.append(td);
    }
    body.append(trb);
  }
  table.append(body);
  return table;
}

function paint(order, result) {
  state.order = order;
  state.result = result;
  const chosen = result.selected ? result.levels[result.selected.index] : null;

  if (result.status === 'issued') {
    $('verdict').innerHTML = `工单 ${result.orderId}：<strong>签发 ${result.selectedLabel}</strong>。`
      + `验收点 ${result.acceptance.length} 个 × R/G/B，编码前拆轨−共轨最大下降 ${chosen.maxDelta.toFixed(4)}，`
      + `工单下降量 D=${result.decline}；更低档均有通道超限。`;
  } else {
    $('verdict').innerHTML = `工单 ${result.orderId}：<span class="badge no">最高档失败</span> 不予签发；各档已生成图像保留在产物目录 levels/。`;
  }

  if (chosen) pixels($('common-canvas'), result.width, result.height, chosen.rgb, 3);
  pixels($('split-canvas'), result.width, result.height, result.split.rgb, 3);
  $('common-cap').textContent = chosen
    ? `签发档：第 ${chosen.index + 1} 档，预充初值 ${chosen.level} / 容量 ${result.capacity}；最大逐色下降 ${chosen.maxDelta.toFixed(4)}`
    : '无合格档';
  const cam = order.shot.camera;
  $('split-cap').textContent = `${result.split.zones.length} 个横向区独立电源与初值；沿用原非负色值、增益 ${cam.gain}、曝光 ${cam.exposure} ms、底光 ${order.shot.ambient}`;

  const tierRow = $('tier-row');
  tierRow.replaceChildren();
  for (const level of result.levels) {
    const cell = document.createElement('div');
    cell.className = 'tier-cell';
    const canvas = document.createElement('canvas');
    canvas.width = result.width;
    canvas.height = result.height;
    canvas.classList.add('raster');
    cell.append(canvas);
    const cap = document.createElement('div');
    cap.className = 'cap';
    const label = document.createElement('span');
    label.textContent = `第 ${level.index + 1} 档 · q=${level.level}`;
    const badge = document.createElement('span');
    badge.className = `badge ${level.pass ? 'ok' : 'no'}`;
    badge.textContent = level.pass ? '合格' : '超量';
    cap.append(label, badge);
    cell.append(cap);
    tierRow.append(cell);
    pixels(canvas, result.width, result.height, level.rgb, 3);
  }

  const zoneRow = $('zone-row');
  zoneRow.replaceChildren();
  for (const z of result.split.zones) {
    const figure = document.createElement('figure');
    figure.className = 'zone-figure';
    const canvas = document.createElement('canvas');
    canvas.width = z.width;
    canvas.height = z.height;
    canvas.classList.add('raster');
    figure.append(canvas);
    const caption = document.createElement('figcaption');
    caption.textContent = `${z.label}｜x ${z.start}–${z.end}｜独立初值 ${z.initial}｜补给 ${z.supply}`;
    figure.append(caption);
    zoneRow.append(figure);
    pixels(canvas, z.width, z.height, z.cropRgb, 3);
  }

  const evidence = $('evidence');
  evidence.replaceChildren();
  evidence.append(table(
    ['档位', '预充初值', '最大逐色下降', '最差验收点/色', '判定'],
    result.levels.map(l => [
      `第 ${l.index + 1} 档`, String(l.level), l.maxDelta.toFixed(4),
      l.worst ? `${l.worst.point} · ${l.worst.channel}（${l.worst.delta.toFixed(4)}）` : '-',
      l.pass ? '合格' : '超下降量',
    ]),
  ));
  if (chosen) {
    const heading = document.createElement('h2');
    heading.style.fontSize = '.95rem';
    heading.style.margin = '16px 0 8px';
    heading.textContent = `签发档（第 ${chosen.index + 1} 档）验收点逐色编码前数值`;
    evidence.append(heading);
    evidence.append(table(
      ['验收点', 'x,y', '色', '拆轨值', '共轨值', '拆−共'],
      chosen.checks.map(c => [c.point, `${c.x},${c.y}`, c.channel, c.split.toFixed(4), c.common.toFixed(4), c.delta.toFixed(4)]),
    ));
  }

  $('export-common').disabled = !chosen;
  $('export-split').disabled = false;
  setStatus(`完成：${result.status === 'issued' ? result.selectedLabel : '无合格档'}`);
}

async function runOrder(order) {
  setStatus('正在逐档模拟电量轨迹与逐行曝光积分…');
  $('run-order').disabled = true;
  try {
    const response = await fetch(`${BASE}/precharge`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(order),
    });
    const data = await response.json();
    if (!response.ok) throw Error(data.error || `服务返回 ${response.status}`);
    paint(order, data);
  } catch (error) {
    setStatus(error.message, true);
  } finally {
    $('run-order').disabled = false;
  }
}

$('run-order').addEventListener('click', async () => {
  try {
    const response = await fetch(`${BASE}/precharge-order`);
    if (!response.ok) throw Error('内置工单获取失败');
    await runOrder(await response.json());
  } catch (error) { setStatus(error.message, true); }
});

$('order-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try { await runOrder(JSON.parse(await file.text())); }
  catch (error) { setStatus(`工单 JSON 无法解析：${error.message}`, true); }
});

$('export-common').addEventListener('click', () => {
  if (state.result?.selected) png($('common-canvas'), `precharge-common-tier-${state.result.selected.level}`);
});
$('export-split').addEventListener('click', () => png($('split-canvas'), 'precharge-split-rail'));

await (async () => {
  try {
    const response = await fetch(`${BASE}/precharge-order`);
    const order = await response.json();
    await runOrder(order);
  } catch (error) { setStatus(`无法连接计算服务：${error.message}`, true); }
})();
