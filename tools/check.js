import { studyDemo } from '../domain/study-demo.js';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, readFile, rm, access } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { demo } from '../domain/demo.js';
import { run } from '../domain/run.js';
import { readShot } from '../domain/input.js';
import { analyzeRows } from '../domain/rows.js';
import { simulateRail, rowColorWeight, chargeAt } from '../domain/rail.js';
import { officialPrechargeOrder } from '../domain/precharge-order.js';
import { evaluatePrecharge } from '../domain/precharge.js';
import { deliverPrecharge } from './precharge-deliver.js';
import { readPng } from './png-write.js';
const checks = {
  burst_rank() {
    const x=studyDemo(); const o=run(x); assert.equal(o.study.candidates.length,x.study.steps); assert.ok(o.study.candidates.every(c=>c.worst>=o.study.selected.worst)); assert.equal(o.study.selected.frames.length,x.study.count);
    x.camera.trigger=100; const boundary=run(x);
    assert.ok(boundary.study.candidates.every(c=>c.trigger<=100));
    x.camera.trigger=boundary.study.selected.trigger; assert.doesNotThrow(()=>run(x));
  },
  burst_zero() {
    const x=studyDemo(); for(const z of x.study.zones)z.panel.duty=0; const o=run(x); assert.equal(o.study.selected.worst,0); assert.deepEqual(o.rgb,o.reference);
  },
  burst_partition() {
    const x=studyDemo(); x.study.zones[1].end=x.frame.width-1; assert.throws(()=>run(x),/覆盖/);
  },
  burst_period() {
    const x=studyDemo(); for(const z of x.study.zones)z.panel={...x.panel,hz:1000}; x.camera.exposure=10; const o=run(x); assert.ok(o.study.selected.worst<1e-10); assert.deepEqual(o.rgb,o.reference);
  },
  burst_jitter() {
    const x=studyDemo(); const a=run(x); x.study.jitter=0; const b=run(x); assert.ok(a.study.selected.worst>=b.study.selected.worst); assert.ok(b.study.selected.frames.every(f=>f.worstJitter===0));
  },

  flicker() {
    const y=run(demo());
    assert.ok(y.bands.range>.05);
    assert.notDeepEqual(y.rgb,y.reference);
  },
  fullperiod() {
    const x=demo();
    x.camera.exposure=1000/x.panel.hz;
    const y=run(x);
    assert.ok(y.bands.range<1e-9);
    assert.deepEqual(y.rgb,y.reference);
  },
  dark() {
    const x=demo();
    x.panel.duty=0;
    const y=run(x);
    assert.equal(y.bands.dark,y.height);
    assert.deepEqual(y.rgb,y.reference);
  },
  phase() {
    const x=demo();
    const a=run(x);
    x.camera.trigger+=1000/x.panel.hz;
    const b=run(x);
    assert.deepEqual(a.rgb,b.rgb);
  },
  readout() {
    const x=demo();
    const a=run(x);
    x.camera.order='up';
    const b=run(x);
    assert.notDeepEqual(a.rgb,b.rgb);
    assert.ok(+b.rows[0].曝光起点>+b.rows.at(-1).曝光起点);
  },
  global() {
    const x=demo();
    x.camera.readout=0;
    const y=run(x);
    assert.ok(y.rows.every(r=>r.曝光起点===y.rows[0].曝光起点));
  },
  scan() {
    const x=demo();
    x.panel.order='up';
    const y=run(x);
    assert.equal(y.rows[0].扫描组,(y.height-1)%x.panel.groups);
  },
  groups() {
    const x=demo();
    x.frame.height=8;
    x.panel.groups=9;
    assert.throws(()=>run(x),/扫描组数/);
  },
  gain() {
    const x=demo();
    x.camera.gain=0;
    const y=run(x);
    assert.ok(y.rgb.every(v=>v===y.rgb[0]));
  },
  sweep() {
    const x=demo();
    const y=run(x);
    assert.equal(y.phases.length,12);
    assert.equal(y.phases[0].range,y.bands.range);
  },

  async precharge() {
    const order = officialPrechargeOrder();
    const r = evaluatePrecharge(order);
    // 官方工单：最低合格档为第 5 档 q0=80；q0=80 与 q0=100 因到达容量边界读数完全相同。
    assert.equal(r.status, 'issued');
    assert.deepEqual(r.selected, { index: 4, level: 80 });
    assert.deepEqual(r.levels.map(l => l.pass), [false, false, false, false, true, true]);
    assert.ok(r.levels[3].maxDelta > r.decline, '第 4 档应超出工单下降量');
    assert.ok(r.levels[4].maxDelta <= r.decline + 1e-12, '第 5 档应满足下降量');
    assert.equal(Buffer.compare(Buffer.from(r.levels[4].rgb), Buffer.from(r.levels[5].rgb)), 0, '边界等价档编码图像须逐字节相同');
    assert.ok(r.tieGroups.some(g => g.length === 2 && g[0].level === 80 && g[1].level === 100));
    assert.ok(r.levels[r.selected.index].evidence.boundaryEvents.some(e => e.boundary === 'capacity'), '签发档应留下到达容量边界的事件证据');
    for (const l of r.levels) for (const chk of l.checks) assert.ok(chk.delta >= -1e-9, `${l.level} ${chk.point}${chk.channel} 拆轨值不应低于共轨值`);

    // 满电倍率恒为 1 时，新逐行发光积分与旧覆盖率口径一致（含同一曝光窗与扫描组）。
    const shot = readShot(demo());
    const cover = analyzeRows(shot);
    const full = simulateRail(shot.panel, { initial: order.rail.capacity, capacity: order.rail.capacity, supply: 1e9, load: 0 }, order.rail.powerOn, 5);
    for (let y = 0; y < shot.frame.height; y += 1) {
      for (const th of r.thresholds) {
        const w = rowColorWeight(full, shot, y, th, order.rail.capacity);
        assert.ok(Math.abs(w - cover[y].ratio) < 1e-12, `满电权重应等于行覆盖率 row=${y} th=${th}`);
      }
    }

    // 边界停靠与“净供耗反向才离开”：单组 duty=0.5，零边界在净耗点亮段停靠，补给段回升到容量后停靠。
    const panel = { period: 10, groups: 1, phase: 0, duty: 0.5 };
    const hand = simulateRail(panel, { initial: 0, capacity: 10, supply: 3, load: 20 }, 0, 10);
    assert.equal(hand.endCharge, 10);
    assert.ok(hand.events.some(e => e.kind === 'hit' && e.boundary === 'capacity'));
    assert.ok(Math.abs(chargeAt(hand, 7) - 6) < 1e-9);
    assert.ok(Math.abs(chargeAt(hand, 9) - 10) < 1e-9);

    // 强补给下多档在验收前同达容量边界 -> 读数相同，仍签发最低档 q0=0。
    const strong = structuredClone(order);
    strong.rail.supply = 60; strong.rail.load = 20;
    strong.rail.levels = [0, 30, 60, 100]; strong.rail.decline = 0.05;
    strong.split.supply = 60;
    const rs = evaluatePrecharge(strong);
    assert.equal(rs.status, 'issued');
    assert.deepEqual(rs.selected, { index: 0, level: 0 });
    assert.equal(rs.tieGroups[0].length, 4);

    // 最高档失败：交付保留全部逐档已开图与证据，不产出签发共轨图。
    const failing = structuredClone(order);
    failing.rail.supply = 0.5; failing.rail.load = 25; failing.rail.decline = 0.1;
    failing.split.supply = 18; failing.split.load = 20; failing.split.initial = 100;
    const failDir = await mkdtemp(path.join(os.tmpdir(), 'scanline-precharge-fail-'));
    try {
      const fr = await deliverPrecharge(failing, failDir);
      assert.equal(fr.status, 'no-passing-tier');
      const levelFiles = await readdir(path.join(failDir, 'levels'));
      assert.equal(levelFiles.length, failing.rail.levels.length);
      await access(path.join(failDir, 'decision.json'));
      await assert.rejects(access(path.join(failDir, 'common-rail.png')));
      const png = readPng(await readFile(path.join(failDir, 'levels', levelFiles[0])));
      assert.equal(png.width, 140);
      assert.equal(png.height, 92);
    } finally { await rm(failDir, { recursive: true, force: true }); }

    // 正常工单交付链路：共轨图、拆轨合成图、各区裁切图、工单与报告齐全，PNG 可解码且与结果一致。
    const okDir = await mkdtemp(path.join(os.tmpdir(), 'scanline-precharge-ok-'));
    try {
      const out = await deliverPrecharge(order, okDir);
      assert.equal(out.status, 'issued');
      for (const name of ['common-rail.png', 'split-rail.png', 'work-order.json', 'decision.json', '签发报告.md']) {
        await access(path.join(okDir, name));
      }
      for (const z of out.split.zones) await access(path.join(okDir, `zone-${z.id}.png`));
      const commonPng = readPng(await readFile(path.join(okDir, 'common-rail.png')));
      assert.equal(commonPng.width, 140);
      assert.equal(commonPng.height, 92);
      assert.equal(commonPng.rgb.length, out.width * out.height * 3);
    } finally { await rm(okDir, { recursive: true, force: true }); }
  },
};
const chosen = process.argv[2];
if (chosen && !Object.hasOwn(checks, chosen)) throw Error(`未知流程 ${chosen}`);
for (const [id, check] of Object.entries(checks)) {
  if (chosen && id !== chosen) continue;
  await check();
  console.log(`流程通过 ${id}`);
}
