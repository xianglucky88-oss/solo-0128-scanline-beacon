import { run } from '../domain/run.js';
import { calibrate } from '../domain/calibration.js';
self.onmessage = ({ data }) => {
  try {
    const result = data.kind === 'calibration' ? calibrate(data.input) : run(data);
    self.postMessage({ result });
  }
  catch (error) { self.postMessage({ error: error.message }); }
};
