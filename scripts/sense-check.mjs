import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync('CEPA-respaldo-consolidado-excels.json', 'utf8'));
const order = r => r.stage;
const sorted = [...s.requests].sort((a, b) => a.stage.localeCompare(b.stage));
// 1) alumno + misma etapa en 2+ solicitudes (sedes distintas)
const byStuStage = new Map();
for (const r of s.requests) for (const e of r.entries) {
  const k = e.studentId + '|' + r.stage;
  if (!byStuStage.has(k)) byStuStage.set(k, []);
  byStuStage.get(k).push({ site: r.site, subs: e.subjects.join(','), folio: e.deposit });
}
const dupStage = [...byStuStage.entries()].filter(([k, v]) => v.length > 1);
console.log('1) alumno repetido en MISMA etapa: ' + dupStage.length);
for (const [k, v] of dupStage.slice(0, 15)) {
  const st = s.students.find(x => x.id === k.split('|')[0]);
  console.log('  ' + st.name + ' [' + st.enrollment + '] etapa ' + k.split('|')[1] + ': ' + v.map(x => x.site + '(' + x.subs + ')').join(' VS '));
}
// 2) mismo modulo pedido en 2+ etapas por alumno (posible reprobado o duplicado)
let repeatMod = 0; const repeatEx = [];
for (const st of s.students) {
  const mods = [];
  for (const r of sorted) { const e = r.entries.find(e => e.studentId === st.id); if (e) for (const m of e.subjects) mods.push({ stage: r.stage, m }); }
  const seen = new Map();
  for (const x of mods) {
    if (seen.has(x.m)) { repeatMod++; if (repeatEx.length < 12) repeatEx.push(st.name + ' [' + st.enrollment + '] mod ' + x.m + ' en ' + seen.get(x.m) + ' y ' + x.stage); break; }
    seen.set(x.m, x.stage);
  }
}
console.log('2) alumnos que repiten algun modulo en 2+ etapas: ' + repeatMod + ' de ' + s.students.length);
console.log(repeatEx.map(x => '  ' + x).join('\n'));
// 3) progresion de modulos por alumno: maximo modulo por etapa, debe tender a subir?
let nonMono = 0; const nonMonoEx = [];
for (const st of s.students) {
  const seq = [];
  for (const r of sorted) { const e = r.entries.find(e => e.studentId === st.id); if (e) seq.push({ stage: r.stage, max: Math.max(...e.subjects), subs: e.subjects.join(',') }); }
  if (seq.length >= 2) {
    let bad = false;
    for (let i = 1; i < seq.length; i++) if (seq[i].max < seq[0].max && seq[i].max < Math.max(...seq.slice(0, i).map(x => x.max))) { bad = true; break; }
    if (bad) { nonMono++; if (nonMonoEx.length < 10) nonMonoEx.push(st.name + ': ' + seq.map(x => x.stage + '(' + x.subs + ')').join(' -> ')); }
  }
}
console.log('3) alumnos con regresion fuerte de modulos: ' + nonMono);
console.log(nonMonoEx.map(x => '  ' + x).join('\n'));
// 4) sedes distintas por alumno
let multiSite = 0; const multiSiteEx = [];
for (const st of s.students) {
  const sites = new Set();
  for (const r of s.requests) if (r.entries.some(e => e.studentId === st.id)) sites.add(r.site);
  if (sites.size > 1) { multiSite++; if (multiSiteEx.length < 10) multiSiteEx.push(st.name + ': ' + [...sites].join(' / ')); }
}
console.log('4) alumnos en 2+ sedes: ' + multiSite);
console.log(multiSiteEx.map(x => '  ' + x).join('\n'));
// 5) folios: texto generico vs numericos
const folios = s.requests.flatMap(r => r.entries.map(e => e.deposit));
const generic = folios.filter(f => !/\d/.test(f)).length;
console.log('5) folios sin ningun digito (TRANSFERENCIA etc): ' + generic + ' de ' + folios.length);
const numFolios = folios.filter(f => /\d/.test(f) && !/transfer/i.test(f));
const dupFolio = numFolios.length - new Set(numFolios.map(f => f.trim())).size;
console.log('   folios numericos duplicados entre alumnos: ' + dupFolio);
// 6) matricula vs etapa: prefijo anio
let oddEnroll = [];
for (const r of s.requests) for (const e of r.entries) {
  const yy = r.stage.slice(0, 2);
  const em = (e.enrollment || '').replace(/\D/g, '');
  if (em.length === 12 && em.slice(0, 2) !== yy && Math.abs(Number(em.slice(0, 2)) - Number(yy)) > 1) oddEnroll.push(e.name + ' mat ' + e.enrollment + ' en etapa ' + r.stage);
}
console.log('6) matricula cuyo anio difiere 2+ de la etapa: ' + oddEnroll.length);
console.log(oddEnroll.slice(0, 10).map(x => '  ' + x).join('\n'));
// 7) etapas por sede: comparativa
console.log('7) solicitudes por etapa:');
for (const r of sorted) console.log('  ' + r.stage + ' | ' + r.site + ' | ' + r.entries.length + ' alumnos');
