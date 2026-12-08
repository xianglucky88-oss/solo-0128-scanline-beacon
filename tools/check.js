import { studyDemo } from '../domain/study-demo.js';
import assert from 'node:assert/strict';
import { demo } from '../domain/demo.js';
import { run } from '../domain/run.js';
import { calibrate } from '../domain/calibration.js';
import { calibrationDemo } from '../domain/calibration-demo.js';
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

  calib_issue() {
    const order=calibrationDemo({ missingRows:[3,17], pointRows:[5] });
    const out=calibrate(order);
    assert.equal(out.status,'issued');
    assert.equal(out.issued.name, order._truth.name);
    assert.ok(Math.abs(out.issued.start-order._truth.start)<0.05);
    assert.ok(Math.abs(out.issued.base-order._truth.base)<1e-6);
    assert.equal(out.candidates.filter(c=>c.feasible).length,1);
    assert.equal(out.rgb.length, order.width*order.height*3);
  },
  calib_missing_saturated() {
    const order=calibrationDemo({ gain:1.1, missingRows:[3,17] });
    const out=calibrate(order);
    assert.equal(out.status,'issued');
    assert.ok(out.saturatedRows>0);
    assert.ok(out.usableRows+order.rows.filter(r=>r.kind==='missing').length===order.height);
  },
  calib_all_missing() {
    const order=calibrationDemo({ missingRows:Array.from({length:24},(_,i)=>i) });
    assert.throws(()=>calibrate(order),/缺测|补拍/);
  },
  calib_conflict() {
    const order=calibrationDemo();
    order.rows[11]={ row:11, kind:'interval', low:0.9, high:0.95, saturated:false };
    order.passcodes=order.passcodes.filter(p=>p.name==='信标甲');
    const out=calibrate(order);
    assert.equal(out.status,'conflict');
    assert.equal(out.issued,null);
  },
  calib_ambiguous() {
    const order=calibrationDemo();
    order.passcodes.push({ name:'副本', symbols:[...order.passcodes[0].symbols] });
    const out=calibrate(order);
    assert.equal(out.status,'ambiguous');
    assert.ok(out.candidates.filter(c=>c.feasible).length>=2);
  },
  calib_cross_cycle() {
    // 起点靠近一圈末端，曝光窗跨越圈界仍须正确积分并签发。
    const order=calibrationDemo({ start:6.9, searchMs:7.2 });
    const out=calibrate(order);
    assert.equal(out.status,'issued');
    assert.ok(out.issued.rows.every(r=>Number.isFinite(r.亮窗重叠毫秒??r.lit)));
  },
  calib_dark_excludes_strip() {
    const order=calibrationDemo({ base:0 });
    const out=calibrate(order);
    assert.equal(out.status,'issued');
    assert.ok(out.issued.base<1e-6);
    // 底光近零：带外列全部为暗，且暗带统计排除校对带（不含带内像素）。
    const outside=(order.width-order.strip.span)*order.height;
    assert.equal(out.darkBands.total,outside);
    assert.equal(out.darkBands.dark,outside);
    assert.equal(out.darkBands.fraction,1);
  },
  calib_reverse_readout() {
    const down=calibrate(calibrationDemo({ order:'down' }));
    const up=calibrate(calibrationDemo({ order:'up' }));
    assert.equal(down.status,'issued');
    assert.equal(up.status,'issued');
    assert.notDeepEqual(down.issued.rows.map(r=>r.windowStart), up.issued.rows.map(r=>r.windowStart));
  },
  calib_single_point_feasible() {
    // 单点读数行也能参与约束并得到唯一签发。
    const order=calibrationDemo({ pointRows:[2,10,20] });
    const out=calibrate(order);
    assert.equal(out.status,'issued');
  },
};
const chosen = process.argv[2];
if (chosen && !Object.hasOwn(checks, chosen)) throw Error(`未知流程 ${chosen}`);
for (const [id, check] of Object.entries(checks)) {
  if (chosen && id !== chosen) continue;
  check();
  console.log(`流程通过 ${id}`);
}
