export function handles() {
  return Object.fromEntries(['editor','apply','example','import','save','state','preview','evidence','controls','view', 'asset'].map(id => [id, document.getElementById(id)]));
}
