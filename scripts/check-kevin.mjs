import fs from 'node:fs';
const dump = JSON.parse(fs.readFileSync('local-data/excel-dump.json', 'utf8'));
for (const s of dump) {
  if (s.file === 'SOLICITUD DE EXAMENES  PARA  ETAPA 2604 B CERRO AZUL HOJA DOS.xlsx' && s.sheet === 'CERRO AZUL') {
    console.log('HOJA DOS: C8=[' + s.C8 + '] E8=[' + s.E8 + ']');
    for (const r of (s.rows || [])) console.log('  f' + r.r + ' ' + r.C + ' ' + r.E + ' [' + [r.F, r.G, r.H, r.I].join(',') + '] J=' + r.J + ' K=' + r.K);
  }
  if (s.file === 'SOLICITUD DE EXAMENES  PARA  ETAPA 2604 B CERRO AZUL HOJA DOS (1).xlsx' && s.sheet === 'CERRO AZUL') {
    console.log('(1): C8=[' + s.C8 + '] E8=[' + s.E8 + ']');
    for (const r of (s.rows || [])) console.log('  f' + r.r + ' ' + r.C + ' ' + r.E + ' [' + [r.F, r.G, r.H, r.I].join(',') + '] J=' + r.J + ' K=' + r.K);
  }
}
console.log('### 2605-B CERRO AZUL hojas (todas)');
for (const s of dump) {
  for (const r of (s.rows || [])) {
    if (/kevin/i.test(r.E || '')) continue;
  }
}
