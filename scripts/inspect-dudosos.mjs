import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const d=JSON.parse(fs.readFileSync(path.join(root,'local-data','excel-dump.json'),'utf8'));
function show(file,sheet){
  for(const s of d){
    if(s.file===file&&(!sheet||s.sheet===sheet)){
      console.log('FILE='+s.file+' SHEET='+s.sheet+' C8=['+s.C8+'] E8=['+s.E8+'] K39=['+s.K39+']');
      for(const r of (s.rows||[]).slice(0,30))console.log(' f'+r.r+' ['+r.C+'|'+r.E+'|'+r.F+','+r.G+','+r.H+','+r.I+'|J='+r.J+'|K='+r.K+']');
    }
  }
}
show('SOLICITUD DE EXAMENES TECNICA 76 OFICINA 3006.xlsx','CERRO AZUL');
console.log('########');
show('SOLICITUD DE EXAMENES de  CHACUACO.xlsx');
console.log('########');
show('SOLICITUD DE EXAMENES ETAPA 2608--A CHACHUACO HOJA UNO.xlsx');
