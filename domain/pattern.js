export function bars(width, height) {
  const colors = [[1,0.86,0.48],[0.77,0.27,0.14],[0.15,0.75,0.68],[0.18,0.41,0.96]];
  return Array.from({ length: width * height }, (_, i) => {
    const x = i % width;
    const y = Math.floor(i / width);
    return colors[Math.floor(x * colors.length / width)].map(v => v * (0.56 + y / height * 0.44));
  });
}
