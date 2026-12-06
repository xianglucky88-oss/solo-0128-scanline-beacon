export function burstMetrics(shot,zones,cover) {
  let weight=0, error=0, dark=0, min=1, max=0, discontinuity=0;
  for (const [index,zone] of zones.entries()) {
    const ideal = zone.panel.duty/zone.panel.groups;
    const width = zone.end-zone.start;
    for (let y=0;y<shot.frame.height;y++) {
      const ratio=cover[index][y].ratio;
      error += width*Math.abs(ratio-ideal);
      weight += width;
      if (ratio<1e-8 && ideal>0) dark+=width;
      min=Math.min(min,ratio); max=Math.max(max,ratio);
      if (index) discontinuity=Math.max(discontinuity,Math.abs(ratio-cover[index-1][y].ratio));
    }
  }
  return { min,max,range:max-min,dark,darkFraction:dark/weight,error:error/weight,discontinuity };
}
