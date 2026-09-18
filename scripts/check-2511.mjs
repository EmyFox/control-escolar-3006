import fs from 'node:fs';
const dump = JSON.parse(fs.readFileSync('local-data/excel-dump.json', 'utf8'));
function rowsOf(file, sheet) {
  const out = [];
  for (const s of dump) if (s.file === file && (!sheet || s.sheet === sheet)) for (const r of (s.rows || [])) out.push({ sheet: s.sheet, C8: s.C8, E8: s.E8, E6: s.E6, ...r });
  return out;
}
// 2511-A: ver los 4 archivos/hojas
for (const f of ['SOLICITUD DE EXAMENES  PARA  ETAPA 2511 -A  MIRAMAR.xlsx', 'SOLICITUD DE EXAMENES  PARA  ETAPA 2511 -A TECNICA 76.xlsx']) {
  for (const s of dump.filter(d => d.file === f)) {
    console.log('### ' + f + ' | hoja=' + s.sheet + ' C8=[' + s.C8 + '] E8=[' + s.E8 + '] E6=[' + s.E6 + ']');
    for (const r of (s.rows || []).filter(r => r.E && !/MATRICULA|^NOMBRE|NOTA:|TOTAL|FIRMA|LUDIVINA|REPONSABLE/i.test(r.E)).slice(0, 20))
      console.log('  f' + r.r + ' ' + r.C + ' ' + r.E + ' [' + [r.F, r.G, r.H, r.I].join(',') + '] J=' + r.J + ' K=' + r.K);
  }
}
