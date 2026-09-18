import ExcelJS from 'exceljs';
import JSZip from 'jszip';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';
import { type ExamRequest, type Student, type StudentDocument, totals, pages, validateExport, money } from './domain';
import { base64Bytes } from './storage';
export type AssetLoader=(path:string)=>Promise<Uint8Array>;
const loadAsset:AssetLoader=async(path)=>{const r=await fetch(path);if(!r.ok)throw Error('No se pudo cargar el formato base.');return new Uint8Array(await r.arrayBuffer());};
export async function requestExcel(request:ExamRequest,assets:AssetLoader=loadAsset,responsible=''){
 validateExport(request);
 const template=new ExcelJS.Workbook();await template.xlsx.load(await assets('/solicitud-base.xlsx') as never);
 const workbook=new ExcelJS.Workbook();workbook.creator='CEPA';workbook.calcProperties.fullCalcOnLoad=true;
 const chunks=pages(request.entries), all=totals(request.entries);
 for(const [index,entries] of chunks.entries()){
  const sheet=workbook.addWorksheet(`Solicitud ${index+1}`);sheet.model=structuredClone({...template.worksheets[0].model,id:sheet.id,name:sheet.name,media:[]});
  sheet.getCell('C8').value=`ETAPA ${request.stage}`;sheet.getCell('E8').value=request.site;
  sheet.getCell('E8').alignment={wrapText:true,vertical:'middle',horizontal:'center'};
  sheet.getRow(8).height=27;
  sheet.mergeCells('F8:L8');sheet.getCell('F8').value=`HOJA ${index+1} DE ${chunks.length}`;
  sheet.getCell('F8').alignment={horizontal:'right',vertical:'middle'};
  sheet.getCell('E6').value=request.center;
  for(let i=0;i<18;i++){
   const row=12+i,entry=entries[i];sheet.getRow(row).height=23;
   for(let col=2;col<=12;col++){const cell=sheet.getCell(row,col);cell.value=null;cell.font={name:'Arial',size:9,color:{argb:'FF000000'}};cell.alignment={vertical:'middle',horizontal:col===5||col===11?'left':'center',wrapText:true};}
   if(!entry)continue;
   sheet.getCell(row,2).value=index*18+i+1;sheet.getCell(row,3).value=entry.enrollment;sheet.getCell(row,3).numFmt='@';
   sheet.getCell(row,4).value=entry.firstRequest?'X':'';sheet.getCell(row,5).value=entry.name.toUpperCase();
    // Un módulo por celda (cuatro celdas fijas) con dos dígitos: 01, 02, 03.
    // Como texto, igual que la matrícula y el folio, para no perder el cero.
    for(let subjectSlot=0;subjectSlot<4;subjectSlot++)sheet.getCell(row,6+subjectSlot).value=entry.subjects[subjectSlot]?String(entry.subjects[subjectSlot]).padStart(2,'0'):null;
   sheet.getCell(row,10).value={formula:`COUNTA(F${row}:I${row})`,result:entry.subjects.length};
   sheet.getCell(row,11).value=entry.deposit;sheet.getCell(row,11).numFmt='@';
  }
  sheet.getCell('D34').value={formula:'COUNTA(C12:C29)',result:entries.length};
  sheet.getCell('F34').value={formula:'SUM(J12:J29)',result:totals(entries).exams};
  sheet.getCell('E37').value=responsible||null;
  sheet.mergeCells('K37:L37');sheet.getCell('K37').value=totals(entries).payment;sheet.getCell('K37').numFmt='"$"#,##0.00';
  sheet.mergeCells('K39:L39');sheet.getCell('K39').value=request.receipt;sheet.getCell('K39').alignment={wrapText:true,horizontal:'right'};
  sheet.getCell('B40').value=`TOTAL DE LA SOLICITUD: ${all.students} estudiantes · ${all.exams} exámenes · ${money(all.payment)}`;
  sheet.getCell('B40').font={name:'Arial',size:9,bold:true};
  sheet.pageSetup={orientation:'landscape',paperSize:5,fitToPage:true,fitToWidth:1,fitToHeight:1,printArea:'B1:L40',margins:{left:.24,right:.24,top:.3,bottom:.3,header:.1,footer:.1}};
 }
 const zip=await JSZip.loadAsync(await workbook.xlsx.writeBuffer());
 const decoder=new TextDecoder();const drawing=decoder.decode(await assets('/template-assets/drawing.xml'));const rel=decoder.decode(await assets('/template-assets/drawing.xml.rels'));
 for(const n of [1,2])zip.file(`xl/media/image${n}.jpeg`,await assets(`/brand/image${n}.jpeg`));
 let content=await zip.file('[Content_Types].xml')!.async('string');
 if(!content.includes('Extension="jpeg"'))content=content.replace('</Types>','<Default Extension="jpeg" ContentType="image/jpeg"/></Types>');
 for(let n=1;n<=chunks.length;n++){
  const path=`xl/worksheets/sheet${n}.xml`;let xml=await zip.file(path)!.async('string');
  xml=xml.replace(/<drawing[^>]*\/>/g,'').replace('</worksheet>','<drawing r:id="cepaDrawing"/></worksheet>');zip.file(path,xml);
  const relpath=`xl/worksheets/_rels/sheet${n}.xml.rels`;
  const sheetRels=zip.file(relpath)?await zip.file(relpath)!.async('string'):'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>';
  zip.file(relpath,sheetRels.replace('</Relationships>',`<Relationship Id="cepaDrawing" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/cepa${n}.xml"/></Relationships>`));
  zip.file(`xl/drawings/cepa${n}.xml`,drawing);zip.file(`xl/drawings/_rels/cepa${n}.xml.rels`,rel);
  content=content.replace('</Types>',`<Override PartName="/xl/drawings/cepa${n}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/></Types>`);
 }
 zip.file('[Content_Types].xml',content);return zip.generateAsync({type:'uint8array'});
}
const ink=rgb(.12,.15,.15), gray=rgb(.45,.47,.47);
function printable(value:string){return value.replace(/[\u2010-\u2015]/g,'-').replace(/[^\x20-\x7e\xa0-\xff\n]/g,'?');}
function fitText(page:PDFPage,font:PDFFont,value:string,x:number,y:number,width:number,size=9,height=24,center=false){
 const text=printable(value);let fs=size;
 const wrap=(s:number)=>{const lines:string[]=[];for(const paragraph of text.split('\n')){let line='';for(const word of paragraph.split(' ')){const next=line?`${line} ${word}`:word;if(font.widthOfTextAtSize(next,s)>width&&line){lines.push(line);line=word;}else line=next;}lines.push(line);}return lines;};
 let lines=wrap(fs);while((lines.length*fs*1.16>height||lines.some(l=>font.widthOfTextAtSize(l,fs)>width))&&fs>5){fs-=.25;lines=wrap(fs);}
 if(lines.length*fs*1.16>height||lines.some(l=>font.widthOfTextAtSize(l,fs)>width))throw Error('Un texto es demasiado largo para el formato PDF. Abrevia la sede o referencia de depósito.');
 const top=y+(height+lines.length*fs*1.16)/2-fs;
 lines.forEach((line,i)=>page.drawText(line,{x:center?x+(width-font.widthOfTextAtSize(line,fs))/2:x,y:top-i*fs*1.16,size:fs,font,color:ink}));
}
export async function requestPdf(request:ExamRequest,assets:AssetLoader=loadAsset,responsible=''){
 validateExport(request);const pdf=await PDFDocument.create();pdf.setTitle(`Solicitud ${request.stage} - ${request.site}`);pdf.setAuthor(responsible||'OFICINA 3006 CONTROL ESCOLAR');
 const font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold),logo=await pdf.embedJpg(await assets('/brand/image1.jpeg'));
 const chunks=pages(request.entries),total=totals(request.entries);
 for(const [index,entries]of chunks.entries()){
  const p=pdf.addPage([1008,612]);p.drawImage(logo,{x:26,y:536,width:650,height:650*logo.height/logo.width});
  fitText(p,bold,'PREPARATORIA ABIERTA',707,555,275,13,22,true);fitText(p,font,'PLAN MODULAR NUPLES 22',707,535,275,9,20,true);
  fitText(p,bold,'RELACIÓN DE SOLICITUDES DE EXÁMENES',26,502,956,13,26,true);
  fitText(p,bold,request.center,26,480,956,10,22,true);
  fitText(p,bold,`ETAPA ${request.stage}`,26,452,160,10,26);fitText(p,font,request.site,202,452,590,10,26,true);fitText(p,font,`HOJA ${index+1} DE ${chunks.length}`,820,452,160,9,26,false);
  const widths=[27,117,57,339,100,44,143,129],labels=['No.','MATRÍCULA','1a. SOLICITUD\nNUEVO INGRESO','NOMBRE','MATERIAS\nSOLICITADAS','TOTAL','FOLIO DE\nDEPÓSITO','FIRMA DEL\nESTUDIANTE'];
  let x=26;const top=446,header=30,rowH=16;
  widths.forEach((w,i)=>{p.drawRectangle({x,y:top-header,width:w,height:header,color:rgb(.93,.94,.93),borderColor:gray,borderWidth:.5});fitText(p,bold,labels[i],x+3,top-header+2,w-6,8,header-4,true);x+=w;});
  for(let row=0;row<18;row++){
   const e=entries[row],values=e?[String(index*18+row+1),e.enrollment,e.firstRequest?'X':'',e.name.toUpperCase(),'',String(e.subjects.length),e.deposit,'']:Array(8).fill('');
   // Materias: la columna se divide en cuatro celdas, un módulo por celda (01, 02…).
   const slots=e?[0,1,2,3].map(k=>e.subjects[k]?String(e.subjects[k]).padStart(2,'0'):''):['','','',''];
   x=26;const y=top-header-(row+1)*rowH;
   widths.forEach((w,col)=>{
    if(col===4){const sub=w/4;for(let k=0;k<4;k++){p.drawRectangle({x:x+k*sub,y,width:sub,height:rowH,borderColor:gray,borderWidth:.4});fitText(p,font,slots[k],x+k*sub+1,y+1,sub-2,7.5,rowH-2,true);}}
    else{p.drawRectangle({x,y,width:w,height:rowH,borderColor:gray,borderWidth:.4});fitText(p,font,values[col],x+3,y+1,w-6,col===3?8:7.5,rowH-2,col!==3&&col!==6);}
    x+=w;
   });
  }
  const note='NOTA: LOS ESTUDIANTES QUE SOLICITEN EXÁMENES POR PRIMERA VEZ PODRÁN SOLICITAR COMO MÁXIMO DOS MÓDULOS DEL PLAN MODULAR, O DOS ASIGNATURAS DEL PRIMER O SEGUNDO SEMESTRE DEL PLAN 33. EN CASO DE NO SER ASÍ, SE LE CANCELARÁN LAS DEMÁS ASIGNATURAS.';
  fitText(p,font,note,26,100,956,7,22);
  const t=totals(entries);fitText(p,bold,`TOTAL DE ESTUDIANTES: ${t.students}     TOTAL DE EXÁMENES SOLICITADOS: ${t.exams}`,26,77,610,9,22);
  fitText(p,bold,`TOTAL PAGADO: ${money(t.payment)}`,708,77,274,9,22);
  p.drawLine({start:{x:150,y:48},end:{x:500,y:48},thickness:.5,color:gray});fitText(p,bold,responsible,150,48,350,9,20,true);
  fitText(p,font,'NOMBRE Y FIRMA DEL RESPONSABLE DE SOLICITUD',150,31,350,7,18,true);
  fitText(p,font,`No. RECIBO BANCARIO: ${request.receipt||'________________'}`,650,34,332,8,28);
  fitText(p,font,`TOTAL DE LA SOLICITUD: ${total.students} estudiantes · ${total.exams} exámenes · ${money(total.payment)}`,26,10,956,8,18,true);
 }
 return pdf.save();
}
export async function validateDocument(data:string,mime:string){const bytes=base64Bytes(data);if(mime==='application/pdf'){const pdf=await PDFDocument.load(bytes);if(!pdf.getPageCount())throw Error('El PDF no contiene páginas.');}else{const p=await PDFDocument.create();if(mime==='image/png')await p.embedPng(bytes);else await p.embedJpg(bytes);}}
export async function dossierPdf(student:Student,documents:StudentDocument[],assets:AssetLoader=loadAsset){
 if(!documents.length)throw Error('Agrega al menos un documento al expediente.');
 const pdf=await PDFDocument.create();pdf.setTitle(`Expediente - ${student.name}`);pdf.setAuthor('OFICINA 3006 CONTROL ESCOLAR');
 const font=await pdf.embedFont(StandardFonts.Helvetica),bold=await pdf.embedFont(StandardFonts.HelveticaBold);
 const logo=await pdf.embedJpg(await assets('/brand/image1.jpeg'));const cover=pdf.addPage([612,792]);cover.drawImage(logo,{x:36,y:690,width:540,height:540*logo.height/logo.width});
 fitText(cover,bold,'EXPEDIENTE DEL ESTUDIANTE PARA INSCRIPCIÓN',36,616,540,19,35);fitText(cover,bold,student.name,36,565,540,16,45);
 fitText(cover,font,`Matrícula: ${student.enrollment||'Pendiente'}\nCURP: ${student.curp||'Pendiente'}\nSede: ${student.site||'Pendiente'}`,36,480,540,11,70);
 fitText(cover,font,`Incluye ${documents.length} página${documents.length===1?'':'s'} escaneada${documents.length===1?'':'s'} del expediente.`,36,437,540,11,25);
 for(const d of documents){
  const bytes=base64Bytes(d.data);
  if(d.mime==='application/pdf'){const source=await PDFDocument.load(bytes);for(const page of await pdf.copyPages(source,source.getPageIndices()))pdf.addPage(page);}
  else {const img=d.mime==='image/png'?await pdf.embedPng(bytes):await pdf.embedJpg(bytes);const p=pdf.addPage([612,792]);const ratio=Math.min(564/img.width,726/img.height);p.drawImage(img,{x:(612-img.width*ratio)/2,y:(792-img.height*ratio)/2,width:img.width*ratio,height:img.height*ratio});}
 }
 return pdf.save();
}
