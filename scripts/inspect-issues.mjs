import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const d=JSON.parse(fs.readFileSync(path.join(root,'local-data','excel-dump.json'),'utf8'));
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const BLACK=['nombre','li. ludivina meza gamboa','nombre y firma','del reponsable de solicitud','total de examenes solicitados','total de estudiantes','total pagado $','responsable'];
function isBlack(name){const n=norm(name);return !n||n==='nombre'||n.startsWith('nota:')||BLACK.includes(n)||n.startsWith('total de')||n.startsWith('li. ludivina');}
const okSub=x=>{x=String(x||'').trim();return !x||/^(0?[1-9]|1[0-9]|2[0-2])$/.test(x);};
function stageOf(file,C8){const m=((C8||'')+' '+file).match(/(\d{2})(0[1-9]|1[0-2])\s*[. -]?\s*([AB])/i);return m?`${m[1]}${m[2]}-${m[3].toUpperCase()}`:'POR CONFIRMAR';}
const rows=d.flatMap(s=>(s.rows||[]).map(r=>({f:s.file,sh:s.sheet,C8:s.C8,E8:s.E8,E6:s.E6,K39:s.K39,...r}))).filter(r=>!isBlack(r.E)).filter(r=>[r.F,r.G,r.H,r.I].some(x=>String(x||'').trim()&&okSub(x)));
console.log('=== POR CONFIRMAR ===');
const pc=rows.filter(r=>stageOf(r.f,r.C8)==='POR CONFIRMAR');
const pcFiles={};for(const r of pc){const k=r.f+' | C8='+r.C8+' | E8='+r.E8+' | sheet='+r.sh;pcFiles[k]=(pcFiles[k]||0)+1;}
console.log(Object.entries(pcFiles).map(([k,v])=>v+'x '+k).join('\n'));
console.log('=== 2707-B ===');
console.log(rows.filter(r=>stageOf(r.f,r.C8)==='2707-B').map(r=>r.f+' f'+r.r+' C8='+r.C8+' '+r.E).slice(0,10).join('\n'));
console.log('=== J mismatch detalle ===');
for(const r of rows.filter(r=>String(r.J||'').trim()&&Number(r.J)!==[r.F,r.G,r.H,r.I].filter(x=>okSub(x)&&String(x).trim()).length)){console.log(r.f+' f'+r.r+' '+r.E+' J='+r.J+' subs='+[r.F,r.G,r.H,r.I].join(','));}
console.log('=== MATRICULAS no 12 digitos (detalle) ===');
const seen=new Set();
for(const r of rows){const digits=(r.C||'').trim().replace(/\D/g,'');if(digits.length!==12){const k=r.E+'='+r.C;if(!seen.has(k)){seen.add(k);console.log(r.f+' f'+r.r+' '+r.E+' => ['+r.C+'] dig='+digits.length);}}}
console.log('=== E8 distintos ===');
const e8={};for(const r of rows){const k='['+(r.E8||'').trim()+']';e8[k]=(e8[k]||0)+1;}
console.log(Object.entries(e8).sort((a,b)=>b[1]-a[1]).map(([k,v])=>v+'x '+k).join('\n'));
