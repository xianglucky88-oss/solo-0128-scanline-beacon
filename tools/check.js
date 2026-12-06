import assert from 'node:assert/strict';
import { demo } from '../domain/demo.js';
import { run } from '../domain/run.js';
const checks = {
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
