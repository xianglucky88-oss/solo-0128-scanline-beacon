import { sensor } from './sensor.js';
import { encode } from './display.js';
export function zoneCompose(shot,zones,cover) {
  const {frame,camera}=shot;
  const rgb=new Uint8Array(frame.pixels.length*3), reference=new Uint8Array(rgb.length);
  const clips=zones.map(()=>0);
  for (const [index,zone] of zones.entries()) {
    const ideal=zone.panel.duty/zone.panel.groups;
    for (let y=0;y<frame.height;y++) for (let x=zone.start;x<zone.end;x++) {
      const i=y*frame.width+x;
      frame.pixels[i].forEach((value,c) => {
        const measured=sensor(value,cover[index][y].ratio,camera.gain,shot.ambient);
        if (measured>1) clips[index]++;
        rgb[i*3+c]=encode(measured);
        reference[i*3+c]=encode(sensor(value,ideal,camera.gain,shot.ambient));
      });
    }
  }
  return {rgb,reference,clips};
}
