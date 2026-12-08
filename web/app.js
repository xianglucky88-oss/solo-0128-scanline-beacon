import { mountStudy, paintStudy } from './study-view.js';
import { mountBlend, paintBlend } from './blend-view.js';
import { demo } from '../domain/demo.js';
import { handles } from './handles.js';
import { readEditor, updateEditor, imported } from './editor.js';
import { calculate } from './solver.js';
import { showRows } from './evidence.js';
import { saveInput } from './download.js';
import { state } from './state.js';
import { spec } from './spec.js';
import { mount, paint, saveAsset } from './workbench.js';
const ui = handles();
const session = state();
function status(text, error = false) { ui.state.textContent = text; ui.state.dataset.error = String(error); }
async function submit(proposed, replace = false) {
  const token = session.begin();
  status('处理中…');
  ui.apply.disabled = true;
  try {
    const input = proposed ?? readEditor(ui.editor);
    const value = await calculate(input);
    if (!session.current(token)) return;
    if (replace) updateEditor(ui.editor, input);
    session.accept(value);
    status(paint(ui, value));
    if (value.rows) showRows(ui.evidence, value.rows);
    else showRows(ui.evidence, []);
    paintStudy(value.study);
    paintBlend(value.blend);
    ui.save.disabled = false;
    ui.asset.disabled = false;
  } catch (error) {
    if (session.current(token)) status(error.message, true);
  } finally {
    if (session.current(token)) ui.apply.disabled = false;
  }
}
ui.apply.addEventListener('click', () => submit());
ui.example.addEventListener('click', () => submit(demo(), true));
ui.import.addEventListener('change', async () => {
  try {
    const text = await imported(ui.import);
    if (text !== null) { ui.editor.value = text; await submit(); }
  } catch (error) { status(error.message, true); }
});
ui.save.addEventListener('click', () => saveInput(session.read().input, spec.slug));
ui.asset.addEventListener('click', () => saveAsset(ui, session.read()));
mount(ui, () => session.read(), input => submit(input, true));
mountStudy(input => submit(input, true));
mountBlend(input => submit(input, true));
await submit(demo(), true);
