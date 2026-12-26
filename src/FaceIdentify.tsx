import { useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { Upload, ScanLine, Search, UserCheck } from 'lucide-react';
import { type AppState, photoOf, rankFaces } from './domain';
import { fileData, native } from './storage';
import { validateDocument } from './exports';
import { cropFacePhoto } from './face';import { Modal, Empty } from './components';
const LEVEL_TEXT = { 'muy probable': 'Se parece mucho', posible: 'Se parece', 'poco probable': 'Poco parecido' } as const;
export default function FaceIdentify({ data, run, onClose, onOpen }: { data: AppState; run: (fn: () => Promise<void>) => Promise<void>; onClose: () => void; onOpen: (studentId: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const [probe, setProbe] = useState('');
  const [results, setResults] = useState<ReturnType<typeof rankFaces> | null>(null);
  const [localError, setLocalError] = useState('');
  const known = data.students.filter(s => s.face?.length === 128).length;
  const takeFile = (file: File) => run(async () => {
    setLocalError(''); setResults(null);
    if (file.size > 20_000_000) throw Error('La foto debe pesar menos de 20 MB.');
    const ext = file.name.split('.').pop()?.toLowerCase();
    const mime = ext === 'png' ? 'image/png' : ext === 'jpg' || ext === 'jpeg' ? 'image/jpeg' : null;
    if (!mime) throw Error('Usa una foto JPG o PNG.');
    const content = await fileData(file);
    await validateDocument(content, mime);
    setProbe(`data:${mime};base64,${content}`);
  });
  const takeScan = () => run(async () => {
    setLocalError(''); setResults(null);
    if (!native) { setLocalError('En esta vista previa usa Adjuntar foto. El escáner está en la aplicación de escritorio.'); return; }
    const list = JSON.parse(await invoke<string>('list_scanners')) as { id: string }[];
    if (!list.length) throw Error('Windows no detecta un escáner. Revisa la conexión USB y enciende la Epson.');
    const scanned = JSON.parse(await invoke<string>('scan_document', { deviceId: list[0].id })) as { mime: string; data: string };
    setProbe(`data:${scanned.mime};base64,${scanned.data}`);
  });
  const search = () => run(async () => {
    setLocalError('');
    const cut = await cropFacePhoto(probe);
    if (!cut) { setResults(null); setLocalError('No veo una cara clara en esa foto. Prueba con una de frente, con buena luz y más de cerca.'); return; }
    setProbe(cut.image);
    setResults(rankFaces(data.students, cut.descriptor, 3));
  });
  return <Modal wide title="Identificar por foto" onClose={onClose}>
    <div className="identify-steps">
      <section><h3><span className="step">1</span> Pon la foto de la persona</h3>
        <p className="muted">La recorto sola, centrada en su cara, como foto de expediente.</p>
        {probe && <img className="identify-preview" src={probe} alt="Foto para identificar" />}
        <div className="actions"><button className="button" onClick={() => picker.current?.click()}><Upload size={16} /> Adjuntar foto</button>{native&&<button className="button" onClick={takeScan}><ScanLine size={16} /> Escanear foto</button>}</div>
        <input ref={picker} hidden type="file" accept=".jpg,.jpeg,.png" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) takeFile(f); }} />
      </section>
      <section><h3><span className="step">2</span> Busca a quién se parece</h3>
        {!known
          ? <p className="muted">Aún no hay caras guardadas. Abre el expediente de un alumno y adjunta o escanea su <strong>fotografía infantil</strong>. Su cara se registra automáticamente; después vuelve aquí.</p>
          : <><p className="muted">Comparo con {known} {known === 1 ? 'alumno con cara guardada' : 'alumnos con cara guardada'}.</p><button className="button primary big" disabled={!probe} onClick={search}><Search size={17} /> Buscar parecidos</button></>}
      </section>
      <section><h3><span className="step">3</span> Confirma la persona</h3>
        {!results
          ? <p className="muted">Aquí aparecerán los más parecidos, con su foto y su nombre.</p>
          : results.length === 0
            ? <Empty title="Sin coincidencias" text="Ningún alumno con cara guardada se parece a esta foto. Revisa que la foto sea de frente o guarda primero su cara desde su expediente." />
            : <div className="identify-results">{results.map(r => { const photo = photoOf(data.documents, r.student.id); return <div className="identify-card" key={r.student.id}>{photo ? <img src={`data:${photo.mime};base64,${photo.data}`} alt="" /> : <span className="avatar">{r.student.name[0]}</span>}<div><strong>{r.student.name}</strong><small>{r.student.enrollment || 'Matrícula pendiente'} · {r.student.site || 'Sin sede'}</small><span className={`badge ${r.level === 'muy probable' ? '' : 'amber'}`}>{LEVEL_TEXT[r.level]}</span></div><button className="button" onClick={() => onOpen(r.student.id)}><UserCheck size={16} /> Abrir</button></div>; })}</div>}
      </section>
    </div>
    {localError && <p className="error" role="alert">{localError}</p>}
    <div className="modal-actions"><button className="button" onClick={onClose}>Cerrar</button></div>
  </Modal>;
}
