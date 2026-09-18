// Publica una versión nueva de CEPA Control Escolar.
//
// Hace todo el trabajo repetitivo de una release:
//   1. Compila la app y firma el instalador (NSIS) con la clave privada.
//   2. Copia el instalador y el ejecutable portable a ENTREGA/.
//   3. Archiva el paquete y la firma en releases/<versión>/.
//   4. Genera dist/updates/latest.json, el archivo que consultan las apps
//      instaladas para actualizarse solas, y deja ahí el instalador.
//
// Uso:  npm run release -- "notas de la versión"
// Luego: firebase deploy --only hosting
//
// La clave privada vive fuera del proyecto (por omisión ~/.tauri/cepa.key).
// Si se pierde, las apps ya instaladas no podrán recibir actualizaciones.

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const notes = process.argv.slice(2).join(' ').trim();

const conf = JSON.parse(readFileSync(join(root, 'src-tauri', 'tauri.conf.json'), 'utf8'));
const version = conf.version;
const endpoint = conf.plugins?.updater?.endpoints?.[0];
if (!endpoint) throw new Error('Falta plugins.updater.endpoints en src-tauri/tauri.conf.json');
if (!conf.bundle?.createUpdaterArtifacts) throw new Error('Activa bundle.createUpdaterArtifacts en src-tauri/tauri.conf.json');

const baseUrl = endpoint.replace(/latest\.json$/, '');
const publishedName = `cepa-control-escolar_${version}_x64-setup.exe`;

// Tauri lee la clave privada de TAURI_SIGNING_PRIVATE_KEY (puede ser la ruta
// del archivo o su contenido).
const defaultKey = join(homedir(), '.tauri', 'cepa.key');
const signingKey = process.env.TAURI_SIGNING_PRIVATE_KEY || defaultKey;
if (signingKey === defaultKey && !existsSync(defaultKey)) {
  throw new Error(`No se encontró la clave privada en ${defaultKey}.\nGenera una con:  npm run tauri -- signer generate -w "${defaultKey}"`);
}

const cli = join(root, 'node_modules', '@tauri-apps', 'cli', 'tauri.js');
if (!existsSync(cli)) throw new Error(`No se encontró el CLI de Tauri en ${cli}. Ejecuta primero: npm ci`);

console.log(`\nCEPA · publicando versión ${version}\n`);
const env = { ...process.env, TAURI_SIGNING_PRIVATE_KEY: signingKey, CI: process.env.CI || 'true' };

// Se invoca el CLI con Node directamente para evitar problemas de shells
// anidados en Windows (que dejaban el comando esperando sin terminar).
execFileSync(process.execPath, [cli, 'build'], { cwd: root, stdio: 'inherit', env });

// Localiza el instalador y su firma.
const nsisDir = join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
if (!existsSync(nsisDir)) throw new Error(`No se generó la carpeta del instalador: ${nsisDir}`);
// La carpeta conserva instaladores de versiones anteriores: hay que elegir el
// de ESTA versión. Si no, se publica un paquete viejo con la firma vieja y las
// apps instaladas entran en un bucle de actualización.
const setup = readdirSync(nsisDir).find(name => name.endsWith('-setup.exe') && name.includes(`_${version}_`));
if (!setup) throw new Error(`No se encontró el instalador NSIS de la versión ${version} en ${nsisDir}`);
const setupPath = join(nsisDir, setup);
const sigPath = `${setupPath}.sig`;
if (!existsSync(sigPath)) throw new Error(`No se generó la firma ${setup}.sig. Revisa la clave privada.`);
const signature = readFileSync(sigPath, 'utf8').trim();

// Ejecutable portable (el que se puede abrir sin instalar).
const releaseDir = join(root, 'src-tauri', 'target', 'release');
const portable = readdirSync(releaseDir).find(name => name.endsWith('.exe') && !name.endsWith('-setup.exe'));

// 1. Entrega al usuario.
const entrega = join(root, 'ENTREGA');
mkdirSync(entrega, { recursive: true });
copyFileSync(setupPath, join(entrega, 'OFICINA-3006-Control-Escolar-Instalador.exe'));
if (portable) copyFileSync(join(releaseDir, portable), join(entrega, 'OFICINA-3006-Control-Escolar.exe'));
console.log(`· Instalador copiado a ENTREGA/CEPA-Control-Escolar-Instalador.exe`);
if (portable) console.log(`· Portable copiado a ENTREGA/CEPA-Control-Escolar.exe`);

// 2. Archivo histórico.
const archive = join(root, 'releases', version);
mkdirSync(archive, { recursive: true });
copyFileSync(setupPath, join(archive, publishedName));
copyFileSync(sigPath, join(archive, `${publishedName}.sig`));

// 3. Manifiesto de actualización.
const manifest = {
  version,
  notes: notes || `Versión ${version} de CEPA Control Escolar`,
  pub_date: new Date().toISOString(),
  platforms: {
    'windows-x86_64': { signature, url: `${baseUrl}${publishedName}` }
  }
};
const manifestText = `${JSON.stringify(manifest, null, 2)}\n`;
writeFileSync(join(archive, 'latest.json'), manifestText);

const updatesDir = join(root, 'dist', 'updates');
if (!existsSync(join(root, 'dist'))) throw new Error('No existe dist/. Vuelve a ejecutar npm run release.');
mkdirSync(updatesDir, { recursive: true });
copyFileSync(setupPath, join(updatesDir, publishedName));
writeFileSync(join(updatesDir, 'latest.json'), manifestText);
console.log(`· Manifiesto y paquete listos en dist/updates/`);

console.log(`\nListo. Instalador firmado de la versión ${version}.`);
console.log(`Ahora publica con:  firebase deploy --only hosting\n`);
