import ExcelJS from 'exceljs';
import fs from 'node:fs';
import path from 'node:path';
const root=process.cwd();
const files=fs.readdirSync(root).filter(f=>f.toLowerCase().endsWith('.xlsx'));
const norm=s=>(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
function val(sh,addr){try{const c=sh.getCell(addr);const v=c.value;if(v==null)return '';if(typeof v==='object'){if(Array.isArray(v.richText))return v.richText.map(t=>t.text).join('').trim();if('text' in v&&v.text!=null){if(typeof v.text==='string')return v.text.trim();if(typeof v.text==='object'&&v.text.richText)return v.text.richText.map(t=>t.text).join('').trim();}if('result' in v&&v.result!=null)return String(v.result).trim();if('richText' in v&&Array.isArray(v.richText))return v.richText.map(t=>t.text).join('').trim();return '';}return String(v).trim();}catch{return '';}}
function colVal(sh,row,col){return val(sh,String.fromCharCode(64+col)+row);}
const out=[];
for(const f of files){
  const wb=new ExcelJS.Workbook();
  try{await wb.xlsx.readFile(path.join(root,f));}catch(e){out.push({file:f,error:String(e).slice(0,200)});continue;}
  for(const sh of wb.worksheets){
    let header=-1;
    for(let r=1;r<=15;r++){
      const rowTxt=[];for(let c=1;c<=12;c++)rowTxt.push(norm(colVal(sh,r,c)));
      const joined=rowTxt.join('|');
      if(joined.includes('nombre')&&joined.includes('matricula')){header=r;break;}
    }
    const snap={file:f,sheet:sh.name,dims:String(sh.dimensions),header,C8:val(sh,'C8'),E8:val(sh,'E8'),E6:val(sh,'E6'),K39:val(sh,'K39'),rows:[]};
    if(header>0){
      for(let r=header+1;r<=40;r++){
        const B=colVal(sh,r,2),C=colVal(sh,r,3),D=colVal(sh,r,4),E=colVal(sh,r,5),F=colVal(sh,r,6),G=colVal(sh,r,7),H=colVal(sh,r,8),I=colVal(sh,r,9),J=colVal(sh,r,10),K=colVal(sh,r,11),L=colVal(sh,r,12);
        if(E||C)snap.rows.push({r,B,C,D,E,F,G,H,I,J,K,L});
      }
    }
    out.push(snap);
  }
}
fs.writeFileSync(path.join(root,'local-data','excel-dump.json'),JSON.stringify(out,null,1));
console.log('files='+files.length+' sheets='+out.length);
let noHeader=out.filter(o=>!o.header&&!o.error);
console.log('sin header:',noHeader.map(o=>o.file+'/'+o.sheet).join(' ; ').slice(0,500));
let totalRows=out.reduce((n,o)=>n+(o.rows?o.rows.length:0),0);
console.log('total filas con nombre o matricula='+totalRows);
