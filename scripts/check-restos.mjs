import fs from 'node:fs';
const dump = JSON.parse(fs.readFileSync('local-data/excel-dump.json', 'utf8'));
const all = [];
for (const s of dump) for (const r of (s.rows || [])) all.push({ f: s.file, sh: s.sheet, C8: s.C8, E8: s.E8, ...r });
const show = (pred, label) => {
  console.log('=== ' + label + ' ===');
  for (const r of all.filter(pred)) console.log(' ' + r.f + ' | ' + r.sh + ' | C8=' + r.C8 + ' E8=' + r.E8 + ' | f' + r.r + ' mat=' + r.C + ' | ' + r.E + ' | ' + [r.F, r.G, r.H, r.I].join(',') + ' | J=' + r.J + ' | K=' + r.K);
};
show(r => /MARELY ALMUDENA/i.test(r.E || ''), 'MARELY');
show(r => /OLGA LIDIA HERNANDEZ/i.test(r.E || ''), 'OLGA LIDIA');
console.log('### hojas MIRAMAR con C8 2602/2604/2605/2609');
for (const s of dump) {
  const c8 = (s.C8 || '');
  if (/2602|2604[^bB]?|2605[^bB]?|2609[^bB]?/.test(c8) && /miramar/i.test(s.sheet + s.file) && !/tec|cerro|calzada|chac|tancoco|escondida/i.test(s.E8 || '')) {
    console.log('### ' + s.file + ' | ' + s.sheet + ' C8=[' + s.C8 + '] E8=[' + s.E8 + ']');
    for (const r of (s.rows || []).filter(r => r.E && !/MATRICULA|^NOMBRE|NOTA:|TOTAL|FIRMA|LUDIVINA|REPONSABLE/i.test(r.E)).slice(0, 8))
      console.log('  f' + r.r + ' ' + r.C + ' ' + r.E + ' [' + [r.F, r.G, r.H, r.I].join(',') + ']');
  }
}
