import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
for (const directory of ['domain', 'server', 'web', 'tools']) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.js')) continue;
    const result = spawnSync(process.execPath, ['--check', `${directory}/${entry.name}`], { stdio: 'inherit' });
    if (result.error) throw result.error;
    if (result.status !== 0) process.exit(result.status ?? 1);
  }
}
const { run } = await import('../domain/run.js');
const { demo } = await import('../domain/demo.js');
run(demo());
const { studyDemo } = await import('../domain/study-demo.js');
run(studyDemo());
const { calibrate } = await import('../domain/calibration.js');
const { calibrationDemo } = await import('../domain/calibration-demo.js');
calibrate(calibrationDemo());
console.log('构建检查通过，示例输入可执行');
