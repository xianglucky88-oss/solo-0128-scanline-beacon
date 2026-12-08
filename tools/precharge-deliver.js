import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { evaluatePrecharge, publicDecision } from '../domain/precharge.js';
import { writePng } from './png-write.js';

function tierFileName(level, index) {
  const tag = Number.isInteger(level) ? String(level) : level.toFixed(3).replace(/\.?0+$/, '');
  return `tier-${String(index + 1).padStart(2, '0')}-q${tag}.png`;
}

// 把各区原生裁切图最近邻放大后横向拼成一张“各区拆轨图”总览。
function buildZonesContactSheet(zones, scale = 3, gap = 14) {
  const cellW = zones[0].width * scale;
  const cellH = zones[0].height * scale;
  const width = zones.length * cellW + (zones.length + 1) * gap;
  const height = cellH + gap * 2;
  const sheet = new Uint8Array(width * height * 3).fill(18);
  for (let zi = 0; zi < zones.length; zi += 1) {
    const z = zones[zi];
    const ox = gap + zi * (cellW + gap);
    const oy = gap;
    for (let y = 0; y < z.height; y += 1) {
      for (let x = 0; x < z.width; x += 1) {
        const si = (y * z.width + x) * 3;
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            const di = ((oy + y * scale + dy) * width + (ox + x * scale + dx)) * 3;
            sheet[di] = z.cropRgb[si];
            sheet[di + 1] = z.cropRgb[si + 1];
            sheet[di + 2] = z.cropRgb[si + 2];
          }
        }
      }
    }
  }
  return { width, height, rgb: sheet };
}

function buildReport(order, result) {
  const lines = [];
  lines.push(`# 预充档签发报告 · ${order.id}`);
  lines.push('');
  lines.push(`- 工单：${order.title}`);
  lines.push(`- 固定机位：画面 ${result.width}×${result.height}；相机/扫描/画面沿用工单内置固定实验`);
  lines.push(`- 上电时刻 ${result.powerOn} ms；容量 ${result.capacity}；恒定补给 ${result.supply} /ms；亮组固定负载 ${result.load} /ms`);
  lines.push(`- 各色门槛（R/G/B）：${result.thresholds.join(' / ')}；工单下降量 D=${result.decline}（编码前线性单位）`);
  lines.push('');
  lines.push('## 逐档验收（验收点逐色：拆轨值 − 共轨值 的最大值）');
  lines.push('');
  lines.push('| 档位 | 预充初值 | 最大逐色下降 | 最差位置 | 判定 |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const l of result.levels) {
    const w = l.worst ? `${l.worst.point}·${l.worst.channel}` : '-';
    lines.push(`| 第 ${l.index + 1} 档 | ${l.level} | ${l.maxDelta.toFixed(4)} | ${w}（${l.worst ? l.worst.delta.toFixed(4) : '-'}） | ${l.pass ? '合格' : '超下降量'} |`);
  }
  lines.push('');
  if (result.tieGroups.length) {
    lines.push('## 边界等价读数');
    for (const g of result.tieGroups) lines.push(`- 档 ${g.map(t => `第 ${t.index + 1} 档(q=${t.level})`).join(' 与 ')} 编码后整帧读数完全相同（电量到达同一边界）。`);
    lines.push('');
  }
  if (result.selected) {
    lines.push('## 签发结论');
    lines.push('');
    lines.push(`**签发最低预充档：${result.selectedLabel}。**`);
    lines.push('');
    lines.push(`该档在全部 ${result.acceptance.length} 个验收点、R/G/B 三色上，编码前拆轨值减共轨值均不超过工单下降量 ${result.decline}；更低档位至少有一个验收点/色通道超出。`);
  } else {
    lines.push('## 签发结论');
    lines.push('');
    lines.push('**最高档仍未通过验收：不予签发。** 各档已生成的共轨图保留在 `levels/` 目录，未覆盖任何已开图。');
  }
  lines.push('');
  lines.push('## 交付物');
  lines.push('');
  lines.push('- `work-order.json`：本工单完整输入（固定镜头实验 + 轨参数 + 分区 + 验收点）');
  lines.push('- `decision.json`：逐档逐验收点逐色证据与选择结果');
  if (result.selected) {
    lines.push('- `common-rail.png`：签发档共轨 LED 墙成像（编码后 sRGB）');
    lines.push('- `split-rail.png`：各区独立电源/初值的拆轨对照合成图');
    lines.push('- `zone-*.png`：各区拆轨对照裁切图（按工单分区，原生分辨率）');
    lines.push('- `zones-contact.png`：各区拆轨裁切最近邻放大拼版总览');
  }
  lines.push('- `levels/tier-*.png`：每个离散预充档的共轨图（逐档落盘，最高档失败亦保留）');
  lines.push('');
  lines.push('## 模型口径');
  lines.push('');
  lines.push('- 时间轴与相机触发/读出、面板周期/时隙/相位完全一致；电量自上电时刻起连续仿真到最后一行曝光结束，含开拍前负载。');
  lines.push('- 同轨各组脉冲时隙互不重叠，任意时刻至多一个亮组；固定负载率只在点亮窗口计入，与颜色/色值无关；恒定补给全程计入。');
  lines.push('- 电量饱和钳制在 `[0, 容量]`：停在边界时仅当净供耗反向才离开（`domain/rail.js` 事件分段解析积分）。');
  lines.push('- 色倍率 `m_c(q)=0 (q≤门槛)`、`(q−门槛)/(容量−门槛) (门槛<q<容量)`、`1 (q≥容量)`；每行每色对其所属扫描组曝光窗内的 `m_c(q(t))` 解析积分后除以曝光时长，再乘原非负色值与增益、加底光，最后经 sRGB 编码成图；验收比较发生在编码前。');
  lines.push('- 拆轨对照每个横向区一条独立轨（独立补给/初值），扫描、画面、增益、曝光、底光与共轨完全相同。');
  return `${lines.join('\n')}\n`;
}

// 执行工单并把全部产物写入 outDir。逐档先落盘“已开图”，再写签发档交付图。
export async function deliverPrecharge(order, outDir) {
  await mkdir(outDir, { recursive: true });
  await writeFile(path.join(outDir, 'work-order.json'), `${JSON.stringify(order, null, 2)}\n`, 'utf8');

  const result = evaluatePrecharge(order);

  const levelsDir = path.join(outDir, 'levels');
  await mkdir(levelsDir, { recursive: true });
  for (const level of result.levels) {
    await writePng(path.join(levelsDir, tierFileName(level.level, level.index)), result.width, result.height, level.rgb);
  }

  if (result.selected) {
    const chosen = result.levels[result.selected.index];
    await writePng(path.join(outDir, 'common-rail.png'), result.width, result.height, chosen.rgb);
    await writePng(path.join(outDir, 'split-rail.png'), result.width, result.height, result.split.rgb);
    for (const z of result.split.zones) {
      await writePng(path.join(outDir, `zone-${z.id}.png`), z.width, z.height, z.cropRgb);
    }
    const sheet = buildZonesContactSheet(result.split.zones);
    await writePng(path.join(outDir, 'zones-contact.png'), sheet.width, sheet.height, sheet.rgb);
  }

  await writeFile(path.join(outDir, 'decision.json'), `${JSON.stringify(publicDecision(result), null, 2)}\n`, 'utf8');
  await writeFile(path.join(outDir, '签发报告.md'), buildReport(order, result), 'utf8');
  return result;
}
