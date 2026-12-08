import { studyDemo } from '../domain/study-demo.js';
import assert from 'node:assert/strict';
import { demo } from '../domain/demo.js';
import { run } from '../domain/run.js';
import * as recoveryChecks from './recovery-checks.js';
const checks = {
  ...Object.fromEntries(Object.entries(recoveryChecks).map(([name, fn]) => [name, fn])),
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
};
const chosen = process.argv[2];
if (chosen && !Object.hasOwn(checks, chosen)) throw Error(`未知流程 ${chosen}`);
for (const [id, check] of Object.entries(checks)) {
  if (chosen && id !== chosen) continue;
  check();
  console.log(`流程通过 ${id}`);
}
