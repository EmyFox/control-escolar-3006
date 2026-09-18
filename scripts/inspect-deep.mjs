import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const d=JSON.parse(fs.readFileSync(path.join(root,'local-data','excel-dump.json'),'utf8'));
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const BLACK=['nombre','li. ludivina meza gamboa','nombre y firma','del reponsable de solicitud','total de examenes solicitados','total de estudiantes','total pagado $','responsable'];
function isBlack(name){const n=norm(name);return !n||n==='nombre'||n.startsWith('nota:')||BLACK.includes(n)||n.startsWith('total de')||n.startsWith('li. ludivina');}
const ex=d.flatMap(s=>(s.rows||[]).map(r=>({f:s.file,sh:s.sheet,hdr:s.header,C8:s.C8,E8:s.E8,...r})));
console.log('filas crudas='+ex.length);
const filt=ex.filter(r=>!isBlack(r.E));
console.log('tras quitar encabezados/notas/firmas='+filt.length);
const okSub=x=>{x=String(x||'').trim();return !x||/^(0?[1-9]|1[0-9]|2[0-2])$/.test(x);};
const withSub=filt.filter(r=>[r.F,r.G,r.H,r.I].some(x=>String(x||'').trim()&&okSub(x)));
console.log('con al menos un modulo valido 1-22='+withSub.length);
const noSub=filt.filter(r=>![r.F,r.G,r.H,r.I].some(x=>String(x||'').trim()&&okSub(x)));
console.log('sin modulo valido='+noSub.length+' ej: '+noSub.slice(0,15).map(r=>r.f+' f'+r.r+' ['+r.E+'|'+r.C+'|'+r.F+'|'+r.G+'|'+r.H+'|'+r.I+']').join(' || ').slice(0,1500));
console.log('---D valores---');
const dvals={};for(const r of withSub){const k=(r.D||'').trim()||'(vacio)';dvals[k]=(dvals[k]||0)+1;}
console.log(JSON.stringify(dvals,null,1).slice(0,800));
console.log('---J vs subs---');
let mismatch=withSub.filter(r=>String(r.J||'').trim()&&Number(r.J)!==[r.F,r.G,r.H,r.I].filter(x=>okSub(x)&&String(x).trim()).length);
console.log('TOTAL col J distinto a cuenta de modulos='+mismatch.length+' ej:'+mismatch.slice(0,10).map(r=>r.f+' f'+r.r+' '+r.E+' J='+r.J+' subs='+[r.F,r.G,r.H,r.I].join(',')).join(' || ').slice(0,1200));
console.log('---STAGE---');
function stageOf(file,C8){const m=((C8||'')+' '+file).match(/(\d{2})(0[1-9]|1[0-2])\s*[. -]?\s*([AB])/i);return m?`${m[1]}${m[2]}-${m[3].toUpperCase()}`:'POR CONFIRMAR';}
const stages={};for(const r of withSub){const s=stageOf(r.f,r.C8);stages[s]=(stages[s]||0)+1;}
console.log(JSON.stringify(stages,null,1));
console.log('---SITES---');
const sites={};for(const r of withSub){const s=(r.E8||'').trim()||'(vacio)';sites[r.f+' // '+s]=(sites[r.f+' // '+s]||0)+1;}
console.log(Object.entries(sites).map(([k,v])=>v+'x '+k).join('\n').slice(0,2500));
console.log('---FOLIOS vacios entre verdaderos---');
console.log('sin folio='+withSub.filter(r=>!(r.K||'').trim()).length+' de '+withSub.length);
console.log('ej sin folio: '+withSub.filter(r=>!(r.K||'').trim()).slice(0,8).map(r=>r.f+' f'+r.r+' '+r.E).join(' || ').slice(0,900));
console.log('---MATRICULAS formato---');
const mats=withSub.map(r=>(r.C||'').trim());
const digits=mats.map(m=>m.replace(/\D/g,''));
const lenCount={};for(const x of digits){lenCount[x.length]=(lenCount[x.length]||0)+1;}
console.log('longitud digitos: '+JSON.stringify(lenCount));
console.log('ej no-12-digitos: '+withSub.filter(r=>r.C.trim().replace(/\D/g,'').length!==12).slice(0,15).map(r=>r.E+'='+r.C).join(' || ').slice(0,1000));
