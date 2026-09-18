import {useRef,useState,useEffect} from 'react';
import {ScanLine,Upload,Trash2,ArrowUp,ArrowDown,RotateCcw,RotateCw,FileText,Download,ChevronLeft,ChevronRight,Images,Eraser} from 'lucide-react';
import {invoke} from '@tauri-apps/api/core';
import {open} from '@tauri-apps/plugin-dialog';
import {writeFile} from '@tauri-apps/plugin-fs';
import {join} from '@tauri-apps/api/path';
import {PDFDocument,degrees} from 'pdf-lib';
import {Modal,Empty} from './components';
import {base64Bytes,fileData,native,saveFile} from './storage';
import {validateDocument} from './exports';
import {uid} from './domain';

// Escaneo rápido: libre y desechable. No toca la base de datos ni los expedientes.
// Se escanea o se adjunta, se ordena, se gira y se guarda donde uno quiera.
// Al cerrar la ventana se borra lo que no se guardó, como en cualquier programa
// de escaneo. La idea es que se entienda sin que nadie explique nada.

export type QuickPage = { id: string; name: string; mime: string; data: string; rotation: number };
export type QuickOutput = 'pdf' | 'images';
export type QuickColor = 'color' | 'gray' | 'bw';
export type QuickQuality = 'high' | 'normal' | 'light';

const isPdf = (mime: string) => mime === 'application/pdf';
const QUALITY: Record<QuickQuality, number> = { high: 0.95, normal: 0.85, light: 0.7 };

function bytesOf(base64: string) { return Math.round((base64.length * 3) / 4); }
function sizeLabel(bytes: number) { return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`; }

// Deja la página lista para guardar: la gira y ajusta color y calidad.
async function renderPage(page: QuickPage, color: QuickColor, quality: QuickQuality): Promise<{ data: string; mime: string; ext: string }> {
  const rotation = ((page.rotation % 360) + 360) % 360;
  if (isPdf(page.mime)) {
    if (!rotation) return { data: page.data, mime: page.mime, ext: 'pdf' };
    const pdf = await PDFDocument.load(base64Bytes(page.data));
    for (const p of pdf.getPages()) p.setRotation(degrees((p.getRotation().angle + rotation) % 360));
    return { data: bytesToBase64(await pdf.save()), mime: page.mime, ext: 'pdf' };
  }
  const image = new Image();
  image.src = `data:${page.mime};base64,${page.data}`;
  await image.decode();
  const swap = rotation % 180 !== 0;
  const canvas = document.createElement('canvas');
  canvas.width = swap ? image.height : image.width;
  canvas.height = swap ? image.width : image.height;
  const context = canvas.getContext('2d');
  if (!context) throw Error('No se pudo preparar la imagen.');
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.translate(canvas.width / 2, canvas.height / 2);
  context.rotate((rotation * Math.PI) / 180);
  context.drawImage(image, -image.width / 2, -image.height / 2);
  // Color: los documentos se leen mejor y pesan menos en grises o blanco y negro.
  if (color !== 'color') {
    const frame = context.getImageData(0, 0, canvas.width, canvas.height);
    const pixels = frame.data;
    for (let i = 0; i < pixels.length; i += 4) {
      const gray = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      const value = color === 'bw' ? (gray < 165 ? 0 : 255) : gray;
      pixels[i] = pixels[i + 1] = pixels[i + 2] = value;
    }
    context.putImageData(frame, 0, 0);
  }
  return { data: canvas.toDataURL('image/jpeg', QUALITY[quality]).split(',')[1] || '', mime: 'image/jpeg', ext: 'jpg' };
}
function bytesToBase64(bytes: Uint8Array) { let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte); return btoa(binary); }

export default function QuickScan({run,onExit,pages,setPages}:{run:(fn:()=>Promise<void>)=>Promise<void>;onExit:()=>void;pages:QuickPage[];setPages:(update:(current:QuickPage[])=>QuickPage[])=>void}){
 const files=useRef<HTMLInputElement>(null);
 const [scanners,setScanners]=useState<{id:string;name:string}[]>([]);
 const [msg,setMsg]=useState('');
 const [viewer,setViewer]=useState<string|null>(null);
 const [busy,setBusy]=useState('');
 const [baseName,setBaseName]=useState(()=>`Escaneo ${new Date().toISOString().slice(0,10)}`);
 const [output,setOutput]=useState<QuickOutput>('pdf');
 const [color,setColor]=useState<QuickColor>('color');
 const [quality,setQuality]=useState<QuickQuality>('normal');

 const detect=async()=>{if(!native)return;try{setScanners(JSON.parse(await invoke<string>('list_scanners')) as {id:string;name:string}[]);}catch{/* sin escáner conectado */}};
 useEffect(()=>{detect();},[]);

 const total=pages.reduce((sum,page)=>sum+bytesOf(page.data),0);
 const index=pages.findIndex(page=>page.id===viewer);
 const current=index>=0?pages[index]:null;
 const nombre=(page:QuickPage,n:number)=>isPdf(page.mime)?`${baseName.trim()||'Escaneo'} ${String(n).padStart(2,'0')}.pdf`:`${baseName.trim()||'Escaneo'} ${String(n).padStart(2,'0')}.jpg`;

 const move=(from:number,step:number)=>{const to=from+step;if(to<0||to>=pages.length)return;setPages(cur=>{const next=[...cur];[next[from],next[to]]=[next[to],next[from]];return next;});};
 const rotate=(id:string,step:number)=>setPages(cur=>cur.map(page=>page.id===id?{...page,rotation:(((page.rotation+step)%360)+360)%360}:page));
 const remove=(id:string)=>setPages(cur=>cur.filter(page=>page.id!==id));

 const ensureScanner=async()=>{if(scanners.length)return scanners[0].id;if(!native)throw Error('El escáner se usa en la aplicación de escritorio. Aquí usa Adjuntar archivos.');await detect();const list=JSON.parse(await invoke<string>('list_scanners')) as {id:string}[];if(!list.length)throw Error('Windows no detecta un escáner. Revisa el cable USB y enciende la Epson.');setScanners(list as {id:string;name:string}[]);return list[0].id;};
 const doScan=()=>run(async()=>{const id=await ensureScanner();setBusy('Escaneando… no muevas la hoja.');try{const result=JSON.parse(await invoke<string>('scan_document',{deviceId:id})) as {mime:string;data:string};await validateDocument(result.data,result.mime);setPages(cur=>[...cur,{id:uid(),name:`Página ${cur.length+1}`,mime:result.mime,data:result.data,rotation:0}]);setMsg('Página escaneada ✓');}finally{setBusy('');}});
 const doAttach=(picked:File[]|FileList|null)=>{const selected=Array.from(picked||[]);if(!selected.length)return;run(async()=>{setBusy('Leyendo los archivos…');try{const added:QuickPage[]=[];for(const file of selected){if(file.size>20_000_000)throw Error(`${file.name}: máximo 20 MB por archivo.`);const ext=file.name.split('.').pop()?.toLowerCase(),mime=ext==='pdf'?'application/pdf':ext==='png'?'image/png':ext==='jpg'||ext==='jpeg'?'image/jpeg':null;if(!mime)throw Error('Solo se admiten PDF, JPG y PNG.');const content=await fileData(file);try{await validateDocument(content,mime);}catch{throw Error(`${file.name}: archivo dañado o formato no compatible.`);}added.push({id:uid(),name:file.name.replace(/\.[^.]+$/,'').slice(0,70)||'Archivo',mime,data:content,rotation:0});}setPages(cur=>[...cur,...added]);setMsg(`${added.length} archivo${added.length===1?'':'s'} agregado${added.length===1?'':'s'} ✓`);}finally{setBusy('');}});};

 // Guarda según lo que se eligió: un PDF solo, o una imagen por página.
 const save=()=>run(async()=>{if(!pages.length)return;const clean=baseName.trim()||'Escaneo';setBusy(output==='pdf'?'Armando el PDF…':'Guardando las imágenes…');try{
  const prepared:Promise<{data:string;mime:string;ext:string}>[]=pages.map(page=>renderPage(page,color,quality));
  const results=await Promise.all(prepared);
  if(output==='pdf'){
   const pdf=await PDFDocument.create();
   for(const out of results){const bytes=base64Bytes(out.data);if(out.mime==='application/pdf'){const src=await PDFDocument.load(bytes);for(const p of await pdf.copyPages(src,src.getPageIndices()))pdf.addPage(p);}else{const img=out.mime==='image/png'?await pdf.embedPng(bytes):await pdf.embedJpg(bytes);const sheet=pdf.addPage([img.width,img.height]);sheet.drawImage(img,{x:0,y:0,width:img.width,height:img.height});}}
   await saveFile(await pdf.save(),`${clean}.pdf`,'application/pdf');
   setMsg(`PDF guardado ✓ (${pages.length} página${pages.length===1?'':'s'}).`);
  } else {
   const dir=await open({directory:true,title:'Elige la carpeta donde guardar los escaneos'});
   if(!dir||Array.isArray(dir))return;
   let n=0;const used:string[]=[];
   for(const out of results){n++;const file=nombre({...pages[n-1],mime:out.mime},n);used.push(file);await writeFile(await join(dir,file),base64Bytes(out.data));}
   setMsg(`Guardado ✓: ${used.length} imagen${used.length===1?'':'es'} en la carpeta elegida.`);
  }
 }finally{setBusy('');}});

 return <>
 <div className="page-heading"><div><div className="eyebrow">ESCANEO RÁPIDO</div><h1>Escaneo rápido</h1><p>Escanea o adjunta, ordena, gira y guarda donde quieras. Nada se guarda en el programa: al cerrar la ventana se borra lo que no hayas guardado.</p></div><div className="actions"><button className="button" onClick={onExit}>Salir</button></div></div>

 <section className="panel scan-app">
  <div className="scan-app-bar">
   <button className="scan-app-main" onClick={doScan}><span className="scan-app-icon"><ScanLine size={26}/></span><span><strong>Escanear una página</strong><small>Usa la Epson conectada por USB</small></span></button>
   <button className="scan-app-alt" onClick={()=>files.current?.click()}><span className="scan-app-icon"><Upload size={24}/></span><span><strong>Adjuntar archivos</strong><small>PDF, JPG o PNG · puedes elegir varios</small></span></button>
   <input ref={files} hidden type="file" multiple accept=".pdf,.png,.jpg,.jpeg" onChange={e=>{const f=Array.from(e.target.files||[]);e.target.value='';doAttach(f);}}/>
   <div className={`scan-app-device${scanners.length?' ok':''}`}>{native?(scanners.length?<>✓ {scanners[0].name}</>:'Buscando el escáner…'):'Solo en la app de escritorio'}{native&&!scanners.length&&<button onClick={()=>run(detect)}>Buscar otra vez</button>}</div>
  </div>

  {(busy||msg)&&<p className={`scan-app-msg${busy?' busy':''}`} role="status">{busy||msg}</p>}

  {!pages.length?<Empty title="Aquí van a aparecer tus páginas" text="Pulsa Escanear una página, o Adjuntar archivos si ya los tienes en la computadora. Después podrás ordenarlos y girarlos."/>:<>
   <div className="scan-app-options">
    <label className="scan-app-field"><span>Nombre del archivo</span><input value={baseName} maxLength={60} onChange={e=>setBaseName(e.target.value)} placeholder="Escaneo"/></label>
    <label className="scan-app-field"><span>¿Cómo lo quieres?</span><select value={output} onChange={e=>setOutput(e.target.value as QuickOutput)}><option value="pdf">Un solo PDF con todo</option><option value="images">Una imagen por página</option></select></label>
    <label className="scan-app-field"><span>Color</span><select value={color} onChange={e=>setColor(e.target.value as QuickColor)}><option value="color">Color</option><option value="gray">Escala de grises</option><option value="bw">Blanco y negro</option></select></label>
    <label className="scan-app-field"><span>Calidad</span><select value={quality} onChange={e=>setQuality(e.target.value as QuickQuality)}><option value="high">Alta</option><option value="normal">Normal</option><option value="light">Ligera</option></select></label>
   </div>

   <div className="scan-app-summary"><strong>{pages.length} página{pages.length===1?'':'s'}</strong><span>· {sizeLabel(total)} en total</span><button className="scan-app-clear" onClick={()=>setPages(()=>[])}><Eraser size={17}/> Limpiar todo</button></div>

   <div className="scan-app-grid">{pages.map((page,at)=><article className="scan-app-card" key={page.id}>
     <button className="scan-app-thumb" onClick={()=>setViewer(page.id)} aria-label={`Ver página ${at+1}`}>
      {isPdf(page.mime)?<span className="scan-app-pdf"><FileText size={46}/><small>PDF</small></span>:<img src={`data:${page.mime};base64,${page.data}`} alt="" style={{transform:`rotate(${page.rotation}deg)`}}/>}
      <span className="scan-app-number">{String(at+1).padStart(2,'0')}</span>
     </button>
     <p className="scan-app-name" title={page.name}>{page.name}</p>
     <div className="scan-app-tools">
      <button title="Girar a la izquierda" aria-label={`Girar a la izquierda la página ${at+1}`} onClick={()=>rotate(page.id,-90)}><RotateCcw size={19}/></button>
      <button title="Girar a la derecha" aria-label={`Girar a la derecha la página ${at+1}`} onClick={()=>rotate(page.id,90)}><RotateCw size={19}/></button>
      <button title="Mover antes" aria-label={`Mover antes la página ${at+1}`} disabled={at===0} onClick={()=>move(at,-1)}><ArrowUp size={19}/></button>
      <button title="Mover después" aria-label={`Mover después la página ${at+1}`} disabled={at===pages.length-1} onClick={()=>move(at,1)}><ArrowDown size={19}/></button>
      <button className="danger" title="Quitar" aria-label={`Quitar la página ${at+1}`} onClick={()=>remove(page.id)}><Trash2 size={19}/></button>
     </div>
   </article>)}</div>

   <div className="scan-app-save">
    <button className="button primary huge" onClick={save}>{output==='pdf'?<Download size={24}/>:<Images size={24}/>} {output==='pdf'?'Guardar en un PDF':'Guardar las imágenes'}</button>
    <p>Eliges la carpeta o el nombre en el siguiente paso. Lo que no guardes se borra al cerrar el programa.</p>
   </div>
  </>}
 </section>

 {current&&<Modal wide title={`Página ${index+1} de ${pages.length}`} onClose={()=>setViewer(null)}>
   {isPdf(current.mime)?<p className="muted">Es un PDF: se guardará tal cual, ya girado si lo giraste.</p>:<img className="viewer-img" src={`data:${current.mime};base64,${current.data}`} alt="" style={{transform:`rotate(${current.rotation}deg)`}}/>}
   <div className="modal-actions">
    <button className="button" disabled={index===0} onClick={()=>setViewer(pages[index-1].id)}><ChevronLeft size={19}/> Anterior</button>
    <button className="button" disabled={index===pages.length-1} onClick={()=>setViewer(pages[index+1].id)}>Siguiente <ChevronRight size={19}/></button>
    <button className="button" onClick={()=>rotate(current.id,-90)}><RotateCcw size={19}/> Girar izquierda</button>
    <button className="button" onClick={()=>rotate(current.id,90)}><RotateCw size={19}/> Girar derecha</button>
    <button className="button danger-solid" onClick={()=>{remove(current.id);setViewer(null);}}><Trash2 size={19}/> Quitar</button>
    <button className="button primary" onClick={()=>setViewer(null)}>Cerrar</button>
   </div>
 </Modal>}
 </>;
}
