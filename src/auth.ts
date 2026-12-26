// Acceso a la versión web. Solo se usa en el navegador: la aplicación de
// escritorio abre como siempre, sin pedir contraseña.
// Firebase Auth con correo y contraseña; la sesión queda recordada en el equipo.
import { getApp } from './firebase';
export type SessionUser = { uid: string; email: string };
const MESSAGES: Record<string, string> = {
  'auth/invalid-email': 'Escribe un correo electrónico válido.',
  'auth/missing-password': 'Escribe la contraseña.',
  'auth/invalid-credential': 'Correo o contraseña incorrectos.',
  'auth/user-not-found': 'Correo o contraseña incorrectos.',
  'auth/wrong-password': 'Correo o contraseña incorrectos.',
  'auth/too-many-requests': 'Demasiados intentos seguidos. Espera unos minutos y vuelve a intentarlo.',
  'auth/network-request-failed': 'Sin conexión a internet. Revisa la red e inténtalo de nuevo.',
  'auth/user-disabled': 'Esta cuenta está desactivada. Avisa a la oficina.',
  'auth/operation-not-allowed': 'El acceso con correo y contraseña aún no está activado. Avisa a la oficina.',
  'auth/configuration-not-found': 'El acceso todavía no está activado en Firebase. La oficina debe activarlo una sola vez en la consola: Authentication → Comenzar → Correo electrónico/Contraseña.',
  'configuration-not-found': 'El acceso todavía no está activado en Firebase. La oficina debe activarlo una sola vez en la consola: Authentication → Comenzar → Correo electrónico/Contraseña.',
  'auth/unauthorized-domain': 'Este sitio no está autorizado para iniciar sesión. Avisa a la oficina.',
  'auth/missing-email': 'Escribe tu correo para enviarte el enlace.',
  'auth/internal-error': 'No se pudo completar el acceso. Inténtalo de nuevo.',
};
/** Mensaje en español llano: nunca se muestra un código técnico al usuario. */
export const authMessage = (error: unknown) => MESSAGES[(error as { code?: string } | null)?.code || ''] || 'No se pudo completar el acceso. Inténtalo de nuevo.';
async function auth() {
  const { getAuth } = await import('firebase/auth');
  return getAuth(await getApp());
}
export async function signIn(email: string, password: string): Promise<SessionUser> {
  const { signInWithEmailAndPassword } = await import('firebase/auth');
  const result = await signInWithEmailAndPassword(await auth(), email.trim(), password);
  return { uid: result.user.uid, email: result.user.email || email.trim() };
}
export async function signOut(): Promise<void> {
  const { signOut: firebaseSignOut } = await import('firebase/auth');
  await firebaseSignOut(await auth());
}
export async function sendPasswordReset(email: string): Promise<void> {
  const { sendPasswordResetEmail } = await import('firebase/auth');
  await sendPasswordResetEmail(await auth(), email.trim());
}
/** Avisa cuando hay sesión o cuando se cierra. Devuelve la función para dejar de escuchar. */
export function watchAuth(onChange: (user: SessionUser | null) => void) {
  let stop: (() => void) | undefined;
  let cancelled = false;
  (async () => {
    try {
      const { onAuthStateChanged } = await import('firebase/auth');
      const unsubscribe = onAuthStateChanged(await auth(), (user) => onChange(user ? { uid: user.uid, email: user.email || '' } : null));
      if (cancelled) unsubscribe(); else stop = unsubscribe;
    } catch {
      // Sin configuración o sin internet: se muestra la pantalla de acceso.
      onChange(null);
    }
  })();
  return () => { cancelled = true; stop?.(); };
}
