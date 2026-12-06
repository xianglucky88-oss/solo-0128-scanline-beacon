export function pixels(canvas, width, height, data, stride) {
  canvas.width = width;
  canvas.height = height;
  canvas.classList.add('raster');
  const ctx = canvas.getContext('2d');
  const frame = ctx.createImageData(width, height);
  for (let n = 0; n < width * height; n += 1) {
    for (let c = 0; c < 3; c += 1) frame.data[n * 4 + c] = data[n * stride + (stride === 3 ? c : 0)];
    frame.data[n * 4 + 3] = 255;
  }
  ctx.putImageData(frame, 0, 0);
}
