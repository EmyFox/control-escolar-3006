import fs from 'node:fs';
const dump = JSON.parse(fs.readFileSync('local-data/excel-dump.json', 'utf8'));
const all = [];
for (const s of dump) for (const r of (s.rows || [])) all.push({ f: s.file, sh: s.sheet, C8: s.C8, E8: s.E8, ...r });
const show = (pred, label) => {
  console.log('=== ' + label + ' ===');
  for (const r of all.filter(pred)) console.log(' ' + r.f + ' | ' + r.sh + ' | C8=' + r.C8 + ' E8=' + r.E8 + ' | f' + r.r + ' mat=' + r.C + ' | ' + r.E + ' | ' + [r.F, r.G, r.H, r.I].join(',') + ' | J=' + r.J + ' | K=' + r.K);
};
show(r => /NERY VIANEY/i.test(r.E || ''), 'NERY');
show(r => /ANGIE MICHELLE/i.test(r.E || ''), 'ANGIE');
show(r => /ALONDRA GARCIA/i.test(r.E || ''), 'ALONDRA');
show(r => /EVANGELINA SANTIAGO/i.test(r.E || ''), 'EVANGELINA');
show(r => /LUIS ANGEL ORIZAGA/i.test(r.E || ''), 'LUIS ANGEL ORIZAGA');
show(r => /ROBERTO RAMIREZ DEL ANGEL/i.test(r.E || ''), 'ROBERTO RAMIREZ');
show(r => /BAZAN GONZALEZ/i.test(r.E || ''), 'BAZAN');
show(r => /ANDONEY|DEL NGEL BAUTISTA/i.test(r.E || ''), 'IVAN ANDONEY / MARIO');
show(r => /EVANGELINA SANTIAGO GONZALEZ|MARINA SANTIAGO SANTIAGO|LUCERO ABIGAIL/i.test(r.E || ''), 'HOJA DOS (1) alumnos');
