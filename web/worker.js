import { run } from '../domain/run.js';
self.onmessage = ({ data }) => {
  try { self.postMessage({ result: run(data) }); }
  catch (error) { self.postMessage({ error: error.message }); }
};
