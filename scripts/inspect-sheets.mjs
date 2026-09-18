import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const d=JSON.parse(fs.readFileSync(path.join(root,'local-data','excel-dump.json'),'utf8'));
for(const s of d){
  if(!s.file.includes('2605 B CERRO  corregido')&&!s.file.includes('2606-A TECNICA 76 TUXPAN  HOJA DOS')&&!s.file.includes('2601B TECNICA'))continue;
  console.log('FILE='+s.file+' SHEET='+s.sheet+' C8=['+s.C8+'] E8=['+s.E8+'] E6=['+s.E6+'] rows='+(s.rows?s.rows.length:0));
}
console.log('==== LUZ MARIA POSADAS ====');
for(const s of d){for(const r of (s.rows||[])){if((r.E||'').includes('LUZ MARIA POSADAS'))console.log(s.file+' f'+r.r+' C8='+s.C8+' E8='+s.E8+' mat='+r.C+' subs='+[r.F,r.G,r.H,r.I].join(',')+' folio='+r.K);}}
console.log('==== MARCO ROJAS detalle ====');
for(const s of d){for(const r of (s.rows||[])){if((r.E||'').includes('MARCO ANTONIO ROJAS'))console.log(s.file+' f'+r.r+' C8='+s.C8+' E8='+s.E8+' mat='+r.C+' subs='+[r.F,r.G,r.H,r.I].join(','));}}
console.log('==== JUAN LEANDRO ====');
for(const s of d){for(const r of (s.rows||[])){if((r.E||'').includes('JUAN LEANDRO'))console.log(s.file+' f'+r.r+' C8='+s.C8+' E8='+s.E8+' mat='+r.C+' subs='+[r.F,r.G,r.H,r.I].join(','));}}
