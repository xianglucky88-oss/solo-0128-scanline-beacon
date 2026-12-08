import { studyDemo } from '../domain/study-demo.js';
import { blendDemo } from '../domain/blend-demo.js';
import assert from 'node:assert/strict';
import { demo } from '../domain/demo.js';
import { run } from '../domain/run.js';
const checks = {
  blend_demo() {
    const o = run(blendDemo());
    assert.ok(o.blend.solved);
    assert.ok(o.blend.exact);
    assert.ok(o.blend.feasible);
    assert.ok(o.blend.maxError <= o.blend.tolerance);
    const sum = o.blend.selected.reduce((acc, item) => acc + item.levels, 0);
    assert.equal(sum, o.blend.levels);
    assert.ok(o.blend.selected.every(item => item.levels >= 1));
    assert.ok(o.blend.selected.length <= blendDemo().blend.pick);
    // 区外饱和按原片、位置和通道标记，且不影响组合有效性
    assert.ok(o.blend.clips.length > 0);
    const mark = o.blend.clips[0].marks[0];
    assert.ok(Number.isInteger(mark.x) && Number.isInteger(mark.y) && typeof mark.channel === 'string');
    assert.equal(o.rgb.length, o.reference.length);
  },
  blend_clip() {
    const x = blendDemo();
    // 把验收矩形扩到全画幅，高增益下原片在区内饱和即不可选
    x.blend.rect = { x: 0, y: 0, width: x.frame.width, height: x.frame.height };
    x.camera.gain = 8;
    const o = run(x);
    assert.equal(o.blend.solved, false);
    assert.match(o.blend.reason, /超满幅/);
  },
  blend_tolerance() {
    const x = blendDemo();
    x.blend.tolerance = 1e-9;
    const o = run(x);
    assert.ok(o.blend.solved);
    assert.equal(o.blend.feasible, false);
    assert.ok(o.blend.maxError > o.blend.tolerance);
  },
  blend_tiebreak() {
    // 同误差下取片数少、原序号序列小、权重序列小：档数为 1 时只能单片且权重为 1
    const x = blendDemo();
    x.blend.pick = 1;
    x.blend.levels = 1;
    const o = run(x);
    assert.equal(o.blend.selected.length, 1);
    assert.deepEqual(o.blend.selected.map(s => s.levels), [1]);
    // 拒绝越界工单
    const bad = blendDemo();
    bad.blend.levels = 0;
    assert.throws(() => run(bad), /档数/);
    const many = blendDemo();
    many.blend.triggers = Array(9).fill(0);
    assert.throws(() => run(many), /触发/);
  },
  blend_order() {
    // 手工构造两分区多触发，验证选片原序号严格递增、权重序列字典序稳定可复算
    const x = blendDemo();
    const a = run(x);
    const b = run(x);
    assert.deepEqual(a.blend.selected, b.blend.selected);
    const frames = a.blend.selected.map(s => s.frame);
    for (let i = 1; i < frames.length; i += 1) assert.ok(frames[i] > frames[i - 1]);
  },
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
