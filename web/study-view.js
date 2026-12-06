import { studyDemo } from '../domain/study-demo.js';
import { showRows } from './evidence.js';
export function mountStudy(submit) {
  document.getElementById('study-example').addEventListener('click', () => submit(studyDemo()));
}
export function paintStudy(report) {
  const panel = document.getElementById('study-report');
  panel.hidden = !report;
  if (!report) return;
  document.getElementById('study-summary').textContent = report.summary;
  showRows(document.getElementById('study-evidence'), report.rows);
}
