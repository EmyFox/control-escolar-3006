import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync('CEPA-respaldo-consolidado-excels.json', 'utf8'));
const techSites = [...new Set(s.requests.map(r => r.site))].filter(x => /tec/i.test(x));
console.log('sites TEC: ' + techSites.join(' | '));
for (const site of techSites) {
  const stus = new Set();
  for (const r of s.requests.filter(r => r.site === site)) for (const e of r.entries) stus.add(e.studentId);
  console.log(site + ': ' + stus.size + ' alumnos unicos');
}
const a = new Set(); const b = new Set();
for (const r of s.requests.filter(r => r.site === 'TÉCNICA 76')) for (const e of r.entries) a.add(e.studentId);
for (const r of s.requests.filter(r => r.site === 'TÉCNICA 76 TUXPAN')) for (const e of r.entries) b.add(e.studentId);
const inter = [...a].filter(x => b.has(x));
console.log('solape TECNICA76 vs TUXPAN: ' + inter.length + ' de ' + a.size + '/' + b.size);
for (const id of inter.slice(0, 10)) console.log('  ' + s.students.find(x => x.id === id).name);
// calzada overlap
const c1 = new Set(); const c2 = new Set(); const c3 = new Set();
for (const r of s.requests.filter(r => r.site === 'LA CALZADA Y COBOS')) for (const e of r.entries) c1.add(e.studentId);
for (const r of s.requests.filter(r => r.site === 'LA CALZADA')) for (const e of r.entries) c2.add(e.studentId);
for (const r of s.requests.filter(r => r.site === 'CALZADA Y COBOS')) for (const e of r.entries) c3.add(e.studentId);
console.log('CALZADA sizes: ' + c1.size + '/' + c2.size + '/' + c3.size);
console.log('solape LCYC vs LC: ' + [...c1].filter(x => c2.has(x)).length + ' solape LCYC vs CC: ' + [...c1].filter(x => c3.has(x)).length + ' solape LC vs CC: ' + [...c2].filter(x => c3.has(x)).length);
