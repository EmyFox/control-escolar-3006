import fs from 'node:fs';
const s = JSON.parse(fs.readFileSync('CEPA-respaldo-consolidado-excels.json', 'utf8'));
const sites = [...new Set(s.requests.map(r => r.site))].sort();
console.log('SEDES (' + sites.length + '):');
for (const site of sites) {
  const rs = s.requests.filter(r => r.site === site);
  const alu = new Set(rs.flatMap(r => r.entries.map(e => e.studentId))).size;
  console.log(' ' + site + ' | solicitudes=' + rs.length + ' | alumnosunicos=' + alu + ' | etapas=' + rs.map(r => r.stage).join(','));
}
