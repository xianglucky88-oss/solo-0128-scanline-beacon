import { download } from './download.js';
export function png(canvas, filename) {
  canvas.toBlob(blob => { if (blob) download(blob, `${filename}.png`); }, 'image/png');
}
