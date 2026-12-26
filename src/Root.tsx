import { useEffect, useState } from 'react';
import { BookOpen } from 'lucide-react';
import App from './App';
import Login from './Login';
import { native } from './storage';
import { watchAuth } from './auth';
// En la aplicación de escritorio se abre directo, como siempre.
// En el navegador se exige una sesión antes de cargar un solo dato.
// La excepción es solo para desarrollo (`import.meta.env.DEV`): las pruebas
// automáticas necesitan entrar sin Firebase Auth. En la versión publicada esta
// condición desaparece al compilar.
function devAccess() {
  if (!import.meta.env.DEV) return false;
  try { return localStorage.getItem('cepa-sin-login') === '1'; } catch { return false; }
}
export default function Root() {
  return native || devAccess() ? <App /> : <WebAccess />;
}
function WebAccess() {
  const [session, setSession] = useState<'loading' | 'out' | 'in'>('loading');
  useEffect(() => {
    let alive = true;
    const stop = watchAuth((user) => { if (alive) setSession(user ? 'in' : 'out'); });
    return () => { alive = false; stop(); };
  }, []);
  if (session === 'loading') return <div className="startup"><BookOpen size={36} /><p>Abriendo CEPA · Control escolar…</p></div>;
  if (session === 'out') return <Login />;
  return <App />;
}
