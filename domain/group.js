import { directed } from './order.js';
export function groupOf(row, height, panel) {
  return directed(row, height, panel.reverse) % panel.groups;
}
