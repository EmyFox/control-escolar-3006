import fs from 'node:fs';
const dump=JSON.parse(fs.readFileSync('local-data/excel-dump.json','utf8'));
function rowsOf(file,sheet){
  const out=[];
  for(const s of dump){
    if(s.file===file&&(!sheet||s.sheet===sheet)){
      for(const r of (s.rows||[])) out.push({file:s.file,sheet:s.sheet,C8:s.C8,E8:s.E8,...r});
    }
  }
  return out;
}
const isReal=r=>r.E&&!/^MATRICULA$|^NOMBRE$|^NOTA:|^TOTAL|^FIRMA|LUDIVINA|REPONSABLE/i.test(r.E.trim())&&!/MATERIAS SOLICITADAS/.test([r.F,r.G,r.H,r.I].join());
// ANEXO 11
const anexo=rowsOf('SOLICITUD DE EXAMENES TECNICA 76 OFICINA 3006.xlsx','CERRO AZUL').filter(isReal);
console.log('ANEXO 11 reales='+anexo.length);
for(const a of anexo) console.log(' '+a.C+' | '+a.E+' | '+[a.F,a.G,a.H,a.I].join(','));
// otros ANEXO 2605-A
for(const f of ['SOLICITUD DE EXAMENES  PARA  ETAPA 2605-A HOJA DOS.xlsx','SOLICITUD DE EXAMENES  PARA  ETAPA 2605-A.xlsx']){
  const o=rowsOf(f,'CERRO AZUL').filter(isReal);
  console.log('--- '+f+' CERRO AZUL reales='+o.length+' E8=['+o[0]?.E8+']');
  for(const r of o) console.log(' '+r.C+' | '+r.E+' | '+[r.F,r.G,r.H,r.I].join(','));
}
// solape por matricula
const anexoMats=new Set(anexo.map(r=>(r.C||'').trim()));
for(const f of ['SOLICITUD DE EXAMENES  PARA  ETAPA 2605-A HOJA DOS.xlsx','SOLICITUD DE EXAMENES  PARA  ETAPA 2605-A.xlsx']){
  const o=rowsOf(f,'CERRO AZUL').filter(isReal);
  const over=o.filter(r=>anexoMats.has((r.C||'').trim()));
  console.log('solape '+f+' x CERRO AZUL: '+over.length+(over.length?' -> '+over.map(r=>r.E).join('; '):''));
}
