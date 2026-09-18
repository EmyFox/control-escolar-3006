import fs from 'node:fs';
import path from 'node:path';
import { stateSchema } from '../src/domain.ts';
const root = process.cwd();
const state = JSON.parse(fs.readFileSync(path.join(root, 'CEPA-respaldo-consolidado-excels.json'), 'utf8'));
const r = stateSchema.safeParse(state);
if (!r.success) {
  console.log('SCHEMA FAIL');
  console.log(JSON.stringify(r.error.issues.slice(0, 10), null, 1));
  process.exit(1);
}
console.log('SCHEMA OK: alumnos=' + state.students.length + ' solicitudes=' + state.requests.length);
