import fs from 'node:fs';
const dump=JSON.parse(fs.readFileSync('local-data/excel-dump.json','utf8'));
function show(file){
  for(const s of dump){
    if(s.file===file){
      console.log('HOJA='+s.sheet+' C8=['+s.C8+'] E8=['+s.E8+'] E6=['+s.E6+'] K39=['+s.K39+'] rows='+(s.rows||[]).length);
      for(const r of (s.rows||[]).slice(0,25)) console.log(' f'+r.r+' C='+r.C+' E='+r.E+' subs='+[r.F,r.G,r.H,r.I].join(',')+' J='+r.J+' K='+r.K);
      console.log('---');
    }
  }
}
show('SOLICITUD DE EXAMENES de  CHACUACO.xlsx');
show('SOLICITUD DE EXAMENES TECNICA 76 OFICINA 3006.xlsx');
console.log('=== MARCO ROJAS todas ===');
for(const s of dump){ for(const r of (s.rows||[])){ if((r.E||'').includes('MARCO ANTONIO ROJAS')) console.log(s.file+' | '+s.sheet+' | C8='+s.C8+' E8='+s.E8+' f'+r.r+' mat='+r.C+' subs='+[r.F,r.G,r.H,r.I].join(',')); } }
console.log('=== LUZ MARIA detalle ===');
for(const s of dump){ for(const r of (s.rows||[])){ if((r.E||'').includes('LUZ MARIA POSADAS')) console.log(s.file+' | '+s.sheet+' | C8='+s.C8+' E8='+s.E8+' f'+r.r+' mat='+r.C+' subs='+[r.F,r.G,r.H,r.I].join(',')); } }
console.log('=== JUAN LEANDRO detalle ===');
for(const s of dump){ for(const r of (s.rows||[])){ if((r.E||'').includes('JUAN LEANDRO')) console.log(s.file+' | '+s.sheet+' | C8='+s.C8+' E8='+s.E8+' f'+r.r+' mat='+r.C+' subs='+[r.F,r.G,r.H,r.I].join(',')); } }
