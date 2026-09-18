import fs from 'node:fs';
const dump=JSON.parse(fs.readFileSync('local-data/excel-dump.json','utf8'));
function rowsOf(file){ const out=[]; for(const s of dump){ if(s.file===file) for(const r of (s.rows||[])) out.push({sh:s.sheet,C8:s.C8,E8:s.E8,...r}); } return out; }
const norm=s=>(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().trim();
// 1) CHACUACO 2607-A HOJA UNO contenido
console.log('=== 2607-A CHACUACO HOJA UNO ===');
for(const r of rowsOf('SOLICITUD DE EXAMENES ETAPA 2607-A CHACUACO HOJA UNO.xlsx').slice(0,25)) console.log(r.sh+' f'+r.r+' C8='+r.C8+' E8='+r.E8+' '+r.C+' '+r.E+' '+[r.F,r.G,r.H,r.I].join(','));
console.log('=== 2608--A CHACHUACO (ya visto 18 con 2,4) ===');
console.log('=== 2610 A CHACUACO ===');
for(const r of rowsOf('SOLICITUD DE  ETAPA 2610 A CHACUACO.xlsx').slice(0,22)) console.log(r.sh+' f'+r.r+' C8='+r.C8+' '+r.C+' '+r.E+' '+[r.F,r.G,r.H,r.I].join(','));
// overlap: de CHACUACO names vs other stages
const deChac = rowsOf('SOLICITUD DE EXAMENES de  CHACUACO.xlsx').filter(r=>r.E&&!/MATRICULA|NOTA|TOTAL|FIRMA|REPONSABLE|LUDIVINA/i.test(r.E));
console.log('deCHACUACO alumnos='+deChac.length+' mods='+[...new Set(deChac.map(r=>[r.F,r.G,r.H,r.I].join(',')))].join(' | '));
// donde mas aparecen esos nombres?
const names=new Set(deChac.map(r=>r.E.trim()));
for(const s of dump){ for(const r of (s.rows||[])){ if(names.has((r.E||'').trim()) && s.file!=='SOLICITUD DE EXAMENES de  CHACUACO.xlsx'){ } } }
// por alumno: etapas donde aparece
const all=[]; for(const s of dump){ for(const r of (s.rows||[])){ all.push({f:s.file,C8:s.C8,E8:s.E8,...r}); } }
for(const n of [...names].slice(0,6)){ console.log('--- '+n); for(const r of all.filter(x=>(x.E||'').trim()===n)) console.log('  '+r.f+' C8='+r.C8+' subs='+[r.F,r.G,r.H,r.I].join(',')); }
// 2) ANEXO 11: donde mas aparecen?
console.log('=== ANEXO 11 overlap ===');
const anexo = rowsOf('SOLICITUD DE EXAMENES TECNICA 76 OFICINA 3006.xlsx').filter(r=>r.E&&!/MATRICULA|NOTA|TOTAL|FIRMA|REPONSABLE|LUDIVINA/i.test(r.E));
for(const a of anexo.slice(0,11)){ const n=a.E.trim(); const others=all.filter(x=>(x.E||'').trim()===n && x.f!=='SOLICITUD DE EXAMENES TECNICA 76 OFICINA 3006.xlsx'); console.log('--- '+n+' mat='+a.C+' subs='+[a.F,a.G,a.H,a.I].join(',')); for(const r of others.slice(0,6)) console.log('  '+r.f+' C8='+r.C8+' E8='+r.E8+' subs='+[r.F,r.G,r.H,r.I].join(',')); }
