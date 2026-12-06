import { zoneRows } from './zone-rows.js';
import { burstMetrics } from './burst-metrics.js';
export function evaluateCandidate(shot,settings,trigger) {
  const offsets = settings.jitter ? [-settings.jitter,0,settings.jitter] : [0];
  const frames=[];
  let worst=0,total=0,worstFrame=0;
  for (let frame=0;frame<settings.count;frame++) {
    const time=trigger+frame*settings.interval;
    let nominal, worstJitter=0, score=-Infinity;
    for (const jitter of offsets) {
      const metrics=burstMetrics(shot,settings.zones,zoneRows(shot,settings.zones,time+jitter));
      const loss=metrics.range+metrics.discontinuity+settings.darkWeight*metrics.darkFraction+settings.brightnessWeight*metrics.error;
      if (jitter===0) nominal=metrics;
      if (loss>score) { score=loss; worstJitter=jitter; }
    }
    if (score>worst) { worst=score; worstFrame=frame; }
    total+=score;
    frames.push({ frame,time,nominal,score,worstJitter });
  }
  return { trigger,worst,mean:total/settings.count,worstFrame,frames };
}
