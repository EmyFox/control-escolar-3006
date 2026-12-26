import { z } from 'zod';
z.config(z.locales.es());
export const DEFAULT_CENTER = 'CENTRO DE SERVICIOS 3006 TUXPAN';
export const SUBJECTS = [
 'De la información al conocimiento','El lenguaje en la relación del hombre con el mundo','Representaciones simbólicas y algoritmos','Ser social y sociedad','Mi mundo en otra lengua','Tecnología de información y comunicación','Textos y visiones del mundo','Matemáticas y representaciones del sistema natural','Universo natural','Sociedad mexicana contemporánea','Transformaciones en el mundo contemporáneo','Mi vida en otra lengua','Argumentación','Variación en procesos sociales','Cálculo en fenómenos naturales y procesos sociales','Hacia un desarrollo sustentable','Evolución y sus repercusiones sociales','Estadística en fenómenos naturales y procesos sociales','Dinámica en la naturaleza: el movimiento','Optimización en sistemas naturales y sociales','Impacto de la ciencia y la tecnología','Componente profesional (confirmar denominación)'
];
export const DOC_TYPES = ['Acta de nacimiento (original)','Acta de nacimiento (fotocopia)','Certificado de secundaria','CURP','Fotografía infantil 1','Fotografía infantil 2','Identificación oficial (mayor de 18)'];
export const PHOTO_KINDS = ['Identificación oficial (mayor de 18)','Fotografía infantil 1','Fotografía infantil 2','Foto de identificación','Fotografía'];
const text = z.string().max(500);
const id = z.string().min(1).max(100);
// Solo el nombre es obligatorio. La matrícula acepta cualquier texto, sin
// formato, mínimo ni máximo, y puede repetirse; CURP, teléfono y correo son
// datos opcionales que nunca bloquean el alta del alumno.
export const studentSchema = z.object({id,name:z.string().trim().min(1).max(100),enrollment:z.string().trim(),curp:z.string().trim(),phone:text,email:text,site:text,notes:z.string().max(5000),face:z.array(z.number().min(-2).max(2)).length(128).optional(),createdAt:text,updatedAt:text});
// Un borrador puede guardarse a medias: los módulos se exigen al exportar,
// no al escribir. Así nunca te atrapa una captura incompleta.
export const entrySchema = z.object({id,studentId:id,name:z.string().min(1).max(100),enrollment:z.string(),firstRequest:z.boolean(),subjects:z.array(z.number().int().min(1).max(22)).max(4),deposit:z.string().max(100),payment:z.number().min(0).max(1000000),results:z.record(z.string(),z.enum(['Pendiente','Aprobado','No aprobado','No presentado']))}).superRefine((r,ctx)=>{if(new Set(r.subjects).size!==r.subjects.length)ctx.addIssue({code:'custom',message:'Hay módulos repetidos.'});if(r.firstRequest&&r.subjects.length>2)ctx.addIssue({code:'custom',message:'Primera solicitud: máximo dos módulos.'});});
export const requestSchema = z.object({id,stage:z.string().trim().min(1).max(30),center:z.string().trim().max(100),site:z.string().trim().max(100),receipt:z.string().max(100),status:z.enum(['Borrador','Solicitada','Cerrada']),unsaved:z.boolean().optional(),entries:z.array(entrySchema),removed:z.array(z.string()).default([]),createdAt:text,updatedAt:text}).superRefine((r,c)=>{if(new Set(r.entries.map(e=>e.studentId)).size!==r.entries.length)c.addIssue({code:'custom',message:'Un alumno solo puede aparecer una vez en una solicitud.'});if(r.removed.some(x=>r.entries.some(e=>e.studentId===x)))c.addIssue({code:'custom',message:'Una fila no puede estar presente y quitada a la vez.'});});
export const documentSchema = z.object({id,studentId:id,name:text,kind:text,mime:z.enum(['application/pdf','image/jpeg','image/png']),data:z.string().max(30000000),createdAt:text});
// `deleted` son las lápidas: los identificadores que este equipo borró a
// propósito. La fusión con la nube las respeta para no resucitar alumnos,
// solicitudes ni documentos. Es opcional para abrir respaldos anteriores.
const tombstones = z.object({students:z.array(z.string()),requests:z.array(z.string()),documents:z.array(z.string())}).default({students:[],requests:[],documents:[]});
const documentMeta = z.object({id,studentId:id,name:text,kind:text,mime:z.enum(['application/pdf','image/jpeg','image/png']),createdAt:text,path:text});
// Papelera: lo borrado se guarda 30 días con su contenido completo. Los
// documentos guardan su ruta en Cloud Storage: el archivo se conserva hasta que
// la papelera caduca, y al restaurar el alumno se vuelve a descargar.
const trash = z.object({
 students:z.array(z.object({at:text,data:studentSchema})).default([]),
 requests:z.array(z.object({at:text,data:requestSchema})).default([]),
 documents:z.array(z.object({at:text,data:documentMeta})).default([]),
}).default({students:[],requests:[],documents:[]});
// Conflictos: cuando dos equipos capturaron cosas distintas del mismo registro,
// se conservan las dos versiones. Nada se pierde aunque el reloj esté mal.
const conflicts = z.object({
 students:z.array(z.object({at:text,id,winner:studentSchema,loser:studentSchema,fields:z.array(z.string())})).default([]),
 requests:z.array(z.object({at:text,id,winner:requestSchema,loser:requestSchema,fields:z.array(z.string())})).default([]),
}).default({students:[],requests:[]});
export const stateSchema = z.object({version:z.literal(1),students:z.array(studentSchema),requests:z.array(requestSchema),documents:z.array(documentSchema),deleted:tombstones,trash,conflicts,settings:z.object({center:z.string().min(1).max(100),site:text,responsible:z.string().trim().max(100).default(''),subjects:z.array(z.string().min(1).max(150)).length(22)}),updatedAt:text}).superRefine((s,c)=>{
 const students=new Set(s.students.map(x=>x.id));
 for(const collection of [s.students,s.requests,s.documents])if(new Set(collection.map(x=>x.id)).size!==collection.length)c.addIssue({code:'custom',message:'Identificadores duplicados.'});
 if(s.documents.some(d=>!students.has(d.studentId))||s.requests.some(r=>r.entries.some(e=>!students.has(e.studentId))))c.addIssue({code:'custom',message:'Existe una referencia a un alumno inexistente.'});
});
export type Student=z.infer<typeof studentSchema>;
export type Entry=z.infer<typeof entrySchema>;
export type ExamRequest=z.infer<typeof requestSchema>;
export type StudentDocument=z.infer<typeof documentSchema>;
export type AppState=z.infer<typeof stateSchema>;
export const uid=()=>typeof crypto!=='undefined'&&typeof crypto.randomUUID==='function'?crypto.randomUUID():'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g,c=>{const r=Math.random()*16|0;return (c==='x'?r:(r&0x3|0x8)).toString(16);});
export const now=()=>new Date().toISOString();
export const normalize=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
// Búsqueda inteligente: primero coincidencia exacta de matrícula, luego
// matrícula por inicio, nombre por inicio, todas las palabras del nombre,
// CURP y por último quién no tiene matrícula. Estable entre iguales.
export function searchStudents(students:Student[],query:string,limit=30){
 const q=normalize(query);if(!q)return [];
 const words=q.split(' ').filter(Boolean);
 const scored:{student:Student;score:number}[]=[];
 for(const s of students){
  const name=normalize(s.name),enr=normalize(s.enrollment),curp=normalize(s.curp);
  if(!words.every(w=>`${name} ${enr} ${curp}`.includes(w)))continue;
  let score=0;
  if(enr&&enr===q)score+=100;
  else if(enr&&enr.startsWith(q))score+=80;
  if(name.startsWith(q))score+=60;
  if(words.length&&words.every(w=>name.split(' ').some(part=>part.startsWith(w))))score+=40;
  if(curp&&curp.startsWith(q))score+=30;
  if(!s.enrollment)score-=5;
  scored.push({student:s,score});
 }
 return scored.sort((a,b)=>b.score-a.score).slice(0,limit).map(x=>x.student);
}
export function findStudents(students:Student[],query:string){const q=normalize(query);return q?searchStudents(students,query,30):students.slice(0,30);}
// La foto del alumno: primero la marcada con un tipo de fotografía; si no hay
// ninguna marcada (porque ahora solo se escanea y se adjunta), la primera imagen.
export function photoOf(documents:StudentDocument[],studentId:string){const mine=documents.filter(d=>d.studentId===studentId&&d.mime.startsWith('image/'));for(const k of PHOTO_KINDS){const found=mine.find(d=>d.kind===k);if(found)return found;}return mine[0];}
export function isPhotoKind(kind:string){return PHOTO_KINDS.includes(kind);}
// Edad desde la CURP (posiciones 4-9: AAMMDD). Null si no hay CURP válida.
export function ageFromCurp(curp:string):number|null{const m=/^[A-Z][AEIOUX][A-Z]{2}(\d{2})(\d{2})(\d{2})[HM]/.exec((curp||'').trim().toUpperCase());if(!m)return null;const yy=Number(m[1]),mm=Number(m[2]),dd=Number(m[3]);const full=yy<=new Date().getFullYear()%100?2000+yy:1900+yy;if(mm<1||mm>12||dd<1||dd>31)return null;const birth=new Date(full,mm-1,dd);if(birth.getFullYear()!==full||birth.getMonth()!==mm-1||birth.getDate()!==dd)return null;const t=new Date();let age=t.getFullYear()-full;if((t.getMonth()+1)*100+t.getDate()<mm*100+dd)age--;return age<0?null:age;}
export type DocCheck={kind:string;count:number;done:boolean;optional:boolean};
// Estado del expediente contra los documentos oficiales. La identificación
// solo es obligatoria con 18 años cumplidos (o si no hay CURP para saberlo).
export function docCheck(documents:StudentDocument[],studentId:string,age:number|null):DocCheck[]{return DOC_TYPES.map(kind=>({kind,count:documents.filter(d=>d.studentId===studentId&&d.kind===kind).length,done:documents.some(d=>d.studentId===studentId&&d.kind===kind),optional:kind.startsWith('Identificación')&&age!==null&&age<18}));}
export type FaceLevel='muy probable'|'posible'|'poco probable';
export function faceDistance(a:number[],b:number[]){if(!a.length||a.length!==b.length)return Number.POSITIVE_INFINITY;let sum=0;for(let i=0;i<a.length;i++){const d=a[i]-b[i];sum+=d*d;}return Math.sqrt(sum);}
export function faceLevel(distance:number):FaceLevel{return distance<0.45?'muy probable':distance<0.6?'posible':'poco probable';}
export function rankFaces(students:Student[],probe:number[],limit=5){return students.filter(s=>s.face?.length===probe.length).map(s=>({student:s,distance:faceDistance(probe,s.face as number[]),level:faceLevel(faceDistance(probe,s.face as number[]))})).sort((x,y)=>x.distance-y.distance).slice(0,limit);}
// La etapa codifica el año (dos dígitos) y el mes: 2610-A = octubre de 2026.
export function stageDate(stage:string){const m=/^(\d{2})(\d{2})-[AB]$/.exec((stage||'').trim().toUpperCase());if(!m)return null;const month=Number(m[2]);if(month<1||month>12)return null;return {year:2000+Number(m[1]),month};}
// ¿Ya pasó la fecha de la etapa (o es la actual)? Entonces el examen se presentó.
export function stagePassed(stage:string,ref=new Date()){const d=stageDate(stage);if(!d)return false;return d.year<ref.getFullYear()||(d.year===ref.getFullYear()&&d.month<=ref.getMonth()+1);}
export function stageCode(year:number,month:number,phase:string){if(!Number.isInteger(year)||year<2000||year>2099||!Number.isInteger(month)||month<1||month>12||!['A','B'].includes(phase))throw Error('Etapa inválida');return `${String(year).slice(-2)}${String(month).padStart(2,'0')}-${phase}`;}
export function totals(entries:Entry[]){return {students:new Set(entries.map(e=>e.studentId)).size,exams:entries.reduce((n,e)=>n+e.subjects.length,0),payment:Math.round(entries.reduce((n,e)=>n+e.payment,0)*100)/100};}
export function pages<T>(entries:T[],size=18):T[][] {return Array.from({length:Math.max(1,Math.ceil(entries.length/size))},(_,i)=>entries.slice(i*size,(i+1)*size));}
export function emptyState():AppState{return {version:1,students:[],requests:[],documents:[],deleted:{students:[],requests:[],documents:[]},trash:{students:[],requests:[],documents:[]},conflicts:{students:[],requests:[]},settings:{center:DEFAULT_CENTER,site:'',responsible:'',subjects:[...SUBJECTS]},updatedAt:now()};}
export function newRequest(s:AppState):ExamRequest {const date=new Date();return {id:uid(),stage:stageCode(date.getFullYear(),date.getMonth()+1,'A'),center:s.settings.center,site:s.settings.site,receipt:'',status:'Borrador',entries:[],removed:[],createdAt:now(),updatedAt:now()};}
export function newStudent(name=''):Student{return {id:uid(),name,enrollment:'',curp:'',phone:'',email:'',site:'',notes:'',createdAt:now(),updatedAt:now()};}
// La matrícula nunca bloquea: si falta, la celda sale vacía. Solo se exige
// sede, centro y al menos un módulo por alumno.
export function validateExport(r:ExamRequest){requestSchema.parse(r);if(!r.entries.length)throw Error('Agrega al menos un alumno.');if(!r.site.trim())throw Error('Escribe la sede antes de exportar.');if(!r.center.trim())throw Error('Escribe el centro de servicios antes de exportar.');if(r.entries.some(e=>!e.subjects.length))throw Error('Cada alumno necesita al menos un módulo antes de exportar.');}
export const money=(n:number)=>n.toLocaleString('es-MX',{style:'currency',currency:'MXN'});
export const EXAM_PRICE = 101;
// Número para wa.me desde el teléfono capturado. En México se marca 52 +
// los 10 dígitos (se tolera el 521 inicial anterior). Sin dígitos válidos: null.
export function waNumber(phone:string):string|null{let d=(phone||'').replace(/\D/g,'');if(d.startsWith('521')&&d.length===13)d='52'+d.slice(3);else if(d.length===10)d='52'+d;if(d.length<11||d.length>15)return null;return d;}
// El estado se muestra como «Borrador»; «(saliste sin guardar)» solo cuando el
// autoguardado al salir guardó cambios que no se pulsaron Guardar.
export const requestStatusLabel=(request:Pick<ExamRequest,'status'|'unsaved'>)=>request.status==='Borrador'?(request.unsaved?'(saliste sin guardar)':'Borrador'):request.status==='Solicitada'?'Enviada':'Cerrada';
// Importe sugerido al cambiar los módulos: sigue a la tarifa solo si el
// importe actual coincide con el automático (si lo escribiste a mano, se respeta).
export function suggestPayment(currentPayment:number,prevSubjects:number[],nextSubjects:number[]){const auto=(list:number[])=>Math.round(EXAM_PRICE*list.length*100)/100;return currentPayment===auto(prevSubjects)?auto(nextSubjects):currentPayment;}
