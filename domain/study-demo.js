import { demo } from './demo.js';
export function studyDemo() {
  const x=demo();
  x.study={ zones:[{end:65,panel:{...x.panel}},{end:x.frame.width,panel:{...x.panel,hz:1370,phase:0.12,order:'up'}}],count:5,interval:1.63,jitter:0.035,steps:21,span:1.4,darkWeight:2,brightnessWeight:1.5 };
  return x;
}
