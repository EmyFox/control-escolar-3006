import fs from 'node:fs';
const dump = JSON.parse(fs.readFileSync('local-data/excel-dump.json', 'utf8'));
const all = [];
for (const s of dump) for (const r of (s.rows || [])) all.push({ f: s.file, sh: s.sheet, C8: s.C8, E8: s.E8, ...r });
const show = (pred, label) => {
  console.log('=== ' + label + ' ===');
  for (const r of all.filter(pred)) console.log(' ' + r.f + ' | ' + r.sh + ' | C8=' + r.C8 + ' E8=' + r.E8 + ' | f' + r.r + ' mat=' + r.C + ' | ' + r.E + ' | ' + [r.F, r.G, r.H, r.I].join(',') + ' | J=' + r.J + ' | K=' + r.K);
};
show(r => /213001010417/i.test(r.C || ''), 'DIANA GISELA');
show(r => /DALILA GARCES/i.test(r.E || ''), 'DALILA');
show(r => /REYNA BRYSEIDA/i.test(r.E || ''), 'REYNA BRYSEIDA');
show(r => /KEVIN LORENZO/i.test(r.E || ''), 'KEVIN');
show(r => /MARIO DEL .?NGEL BAUTISTA/i.test(r.E || ''), 'MARIO');
console.log('### ETAPA 2602-A TECNICA 76 completa');
for (const s of dump.filter(d => d.file === 'SOLICITUD DE EXAMENES  ETAPA  2602-A TECNICA 76.xlsx'))
  for (const r of (s.rows || [])) console.log(' ' + s.sheet + ' f' + r.r + ' ' + r.C + ' ' + r.E + ' [' + [r.F, r.G, r.H, r.I].join(',') + ']');
