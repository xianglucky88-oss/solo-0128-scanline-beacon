// 校对带口令识别的浏览器入口，复用与 Node 服务相同的 domain 计算（worker 内执行）。
export function calculateCalibration(input) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
    function stop() { clearTimeout(timer); worker.terminate(); }
    const timer = setTimeout(() => { stop(); reject(Error('处理超过时限，请缩小输入规模')); }, 20_000);
    worker.onmessage = ({ data }) => {
      stop();
      if (data.error) reject(Error(data.error));
      else resolve(data.result);
    };
    worker.onerror = () => { stop(); reject(Error('处理程序启动失败')); };
    worker.postMessage({ kind: 'calibration', input });
  });
}
