import fs from 'node:fs';
const dump = JSON.parse(fs.readFileSync('local-data/excel-dump.json', 'utf8'));
function rowsOf(file, sheet) {
  for (const s of dump) if (s.file === file && s.sheet === sheet) return s;
  return null;
}
for (const f of ['SOLICITUD DE EXAMENES  ETAPA  2601B TECNICA 76.xlsx']) {
  for (const s of dump.filter(d => d.file === f)) {
    console.log('### hoja=' + s.sheet + ' C8=[' + s.C8 + '] E8=[' + s.E8 + ']');
    for (const r of (s.rows || []).filter(r => r.E && !/MATRICULA|^NOMBRE|NOTA:|TOTAL|FIRMA|LUDIVINA|REPONSABLE/i.test(r.E)).slice(0, 20))
      console.log('  f' + r.r + ' ' + r.C + ' ' + r.E + ' [' + [r.F, r.G, r.H, r.I].join(',') + '] J=' + r.J + ' K=' + r.K);
  }
}
