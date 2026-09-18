import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync('CEPA-respaldo-consolidado-excels.json', 'utf8'));
// duplicado exacto: mismo alumno + mismos modulos + misma etapa en 2+ solicitudes
const byK = new Map();
for (const r of s.requests) for (const e of r.entries) {
  const k = e.studentId + '|' + r.stage + '|' + [...e.subjects].sort((a, b) => a - b).join(',');
  if (!byK.has(k)) byK.set(k, []);
  byK.get(k).push({ site: r.site, folio: e.deposit });
}
const exact = [...byK.entries()].filter(([k, v]) => v.length > 1);
console.log('EXACTOS (mismo alumno+etapa+modulos en 2+ solicitudes): ' + exact.length);
for (const [k, v] of exact.slice(0, 20)) {
  const st = s.students.find(x => x.id === k.split('|')[0]);
  console.log(' ' + st.name + ' [' + st.enrollment + '] ' + k.split('|')[1] + ' mods=' + k.split('|')[2] + ' => ' + v.map(x => x.site + '/folio=' + x.folio).join(' VS '));
}
// split: mismo alumno+etapa, distintos modulos
const byKS = new Map();
for (const r of s.requests) for (const e of r.entries) {
  const k = e.studentId + '|' + r.stage;
  if (!byKS.has(k)) byKS.set(k, []);
  byKS.get(k).push({ site: r.site, subs: [...e.subjects].sort((a, b) => a - b).join(','), folio: e.deposit });
}
const splits = [...byKS.entries()].filter(([k, v]) => v.length > 1 && new Set(v.map(x => x.subs)).size > 1);
console.log('SPLITS (mismo alumno+etapa, distintos modulos): ' + splits.length);
for (const [k, v] of splits.slice(0, 15)) {
  const st = s.students.find(x => x.id === k.split('|')[0]);
  console.log(' ' + st.name + ' [' + st.enrollment + '] ' + k.split('|')[1] + ': ' + v.map(x => x.site + '(' + x.subs + ')').join(' VS '));
}
// sedes variantes calzada
console.log('SEDES con calzada/cobos: ' + [...new Set(s.requests.map(r => r.site))].filter(x => /calzada|cobos/i.test(x)).join(' | '));
console.log('SEDES tecnica: ' + [...new Set(s.requests.map(r => r.site))].filter(x => /tec/i.test(x)).join(' | '));
console.log('SEDES miramar: ' + [...new Set(s.requests.map(r => r.site))].filter(x => /miramar/i.test(x)).join(' | '));
