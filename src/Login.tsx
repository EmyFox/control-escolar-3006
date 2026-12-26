import { useState } from 'react';
import { BookOpen, KeyRound, LogIn, MailCheck } from 'lucide-react';
import { sendPasswordReset, signIn, authMessage } from './auth';
import { Field } from './components';
// Acceso exclusivo de la versión web. La app de escritorio no pasa por aquí.
export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      setBusy(true); setError(''); setNotice('');
      await signIn(email, password);
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };
  const recover = async () => {
    if (!email.trim()) { setError('Escribe primero tu correo y vuelve a pulsar «Olvidé mi contraseña».'); setNotice(''); return; }
    try {
      setBusy(true); setError(''); setNotice('');
      await sendPasswordReset(email);
      setNotice(`Te envié un enlace a ${email.trim()} para crear una contraseña nueva. Revisa también la carpeta de correo no deseado.`);
    } catch (e) {
      setError(authMessage(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="login-page">
      <main className="login-card">
        <div className="login-brand">
          <span className="login-symbol"><BookOpen size={30} /></span>
          <div>
            <strong>OFICINA 3006</strong>
            <small>CONTROL ESCOLAR</small>
          </div>
        </div>
        <div className="eyebrow">VERSIÓN WEB</div>
        <h1>Entra a tu espacio de trabajo</h1>
        <p className="muted">Usa el correo y la contraseña que te dio la oficina. La sesión queda abierta en este equipo hasta que cierres sesión.</p>
        <form onSubmit={submit} autoComplete="on">
          <Field label="Correo electrónico">
            <input type="email" name="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder="nombre@correo.mx" required />
          </Field>
          <Field label="Contraseña">
            <input type="password" name="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} placeholder="Tu contraseña" required />
          </Field>
          {error && <p className="error" role="alert">{error}</p>}
          {notice && <p className="login-notice" role="status"><MailCheck size={16} /> {notice}</p>}
          <button className="button primary login-submit" disabled={busy}>
            {busy ? 'Comprobando…' : <><LogIn size={18} /> Entrar</>}
          </button>
          <button type="button" className="text-button login-recover" disabled={busy} onClick={recover}>
            <KeyRound size={15} /> Olvidé mi contraseña
          </button>
        </form>
        <p className="login-foot">Uso exclusivo del personal de la Oficina 3006. Los datos están protegidos y solo se muestran con una sesión iniciada.</p>
      </main>
    </div>
  );
}
