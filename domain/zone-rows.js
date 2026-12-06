import { analyzeRows } from './rows.js';
export function zoneRows(shot,zones,trigger) {
  return zones.map(zone => analyzeRows({ ...shot,panel:zone.panel,camera:{...shot.camera,trigger} }));
}
