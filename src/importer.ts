import ExcelJS from 'exceljs';
import {type AppState,type ExamRequest,type Student,newStudent,newRequest,normalize,uid,now} from './domain';
export interface ImportReview {state:AppState;addedStudents:number;addedRequests:number;warnings:string[]}
export async function importWorkbooks(files:{name:string;bytes:ArrayBuffer}[],base:AppState):Promise<ImportReview>{
 const state=structuredClone(base),warnings:string[]=[];let addedStudents=0,addedRequests=0;
 for(const file of files){
  const wb=new ExcelJS.Workbook();await wb.xlsx.load(file.bytes);
  for(const sheet of wb.worksheets){
   if(!normalize(sheet.getCell('E10').text).includes('nombre')||!normalize(sheet.getCell('C10').text).includes('matricula')){warnings.push(`${file.name}: hoja ${sheet.name} omitida; no corresponde al formato de solicitudes.`);continue;}
   const get=(r:string)=>{try{return String(sheet.getCell(r).text??'').trim();}catch{return '';}};
   const stage=(get('C8')+' '+file.name).match(/(\d{2})(0[1-9]|1[0-2])\s*[. -]?\s*([AB])/i);
   const request:ExamRequest={...newRequest(state),stage:stage?`${stage[1]}${stage[2]}-${stage[3].toUpperCase()}`:'POR CONFIRMAR',site:get('E8')||file.name.replace(/\.xlsx$/i,''),center:get('E6')||state.settings.center,receipt:get('K39'),status:'Borrador'};
   if(!stage)warnings.push(`${file.name}: confirma la etapa.`);
   for(let r=12;r<=29;r++){
    const name=get(`E${r}`);if(!name)continue;
    const enrollment=get(`C${r}`);let student:Student|undefined=enrollment?state.students.find(s=>normalize(s.enrollment)===normalize(enrollment)):state.students.find(s=>!s.enrollment&&normalize(s.name)===normalize(name));
    if(student&&normalize(student.name)!==normalize(name))warnings.push(`${file.name}, fila ${r}: la matrícula ya tiene otro nombre registrado; revisa el alumno.`);
    if(!student){student={...newStudent(name),enrollment,site:request.site};state.students.push(student);addedStudents++;}
    const subjects=[6,7,8,9].map(c=>Number(sheet.getCell(r,c).text)).filter(n=>Number.isInteger(n)&&n>=1&&n<=22);
    const unique=[...new Set(subjects)],firstRequest=Boolean(get(`D${r}`));
    if(!unique.length){warnings.push(`${file.name}, fila ${r}: alumno importado sin solicitud; faltan módulos válidos.`);continue;}
    if(firstRequest&&unique.length>2){warnings.push(`${file.name}, fila ${r}: solicitud omitida; primera solicitud con más de dos módulos.`);continue;}
    if(request.entries.some(e=>e.studentId===student!.id)){warnings.push(`${file.name}, fila ${r}: fila duplicada omitida; revisa los módulos en el original.`);continue;}
    const deposit=get(`K${r}`);if(get(`L${r}`))warnings.push(`${file.name}, fila ${r}: hay contenido en FIRMA; revisa si pertenece al folio. No se movió automáticamente.`);
    if(!enrollment||!deposit)warnings.push(`${file.name}, fila ${r}: ${!enrollment?'sin matrícula; se exportará con la celda vacía':'sin folio de depósito (es opcional)'}.`);
    request.entries.push({id:uid(),studentId:student.id,name,enrollment,firstRequest,subjects:unique,deposit,payment:0,results:{}});
   }
   if(request.entries.length){
    const signature=(r:ExamRequest)=>JSON.stringify([normalize(r.stage),normalize(r.site),r.entries.map(e=>[e.studentId,e.subjects,e.deposit])]);
    if(state.requests.some(r=>signature(r)===signature(request)))warnings.push(`${file.name}: solicitud idéntica ya importada; se omitió.`);
    else{state.requests.push(request);addedRequests++;warnings.push(`${file.name}: importada como borrador; importes pagados pendientes de captura.`);}
   }
  }
 }
 state.updatedAt=now();return {state,addedStudents,addedRequests,warnings};
}
