use rusqlite::{Connection, OptionalExtension};
use std::{path::PathBuf, sync::Mutex};
use tauri::Manager;
struct Database(Mutex<Connection>);
fn data_directory(app:&tauri::AppHandle)->Result<PathBuf,String>{
 #[cfg(debug_assertions)]
 if let Some(path)=std::env::var_os("CEPA_TEST_DATA_DIR"){return Ok(PathBuf::from(path));}
 app.path().app_data_dir().map_err(|e|e.to_string())
}

fn open_db(path: &std::path::Path) -> Result<Connection, String> {
 let db=Connection::open(path).map_err(|e|e.to_string())?;
 db.execute_batch("PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS app_state (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL); CREATE TABLE IF NOT EXISTS previous_state (id INTEGER PRIMARY KEY CHECK(id=1), payload TEXT NOT NULL); PRAGMA user_version=1;").map_err(|e|e.to_string())?;
 Ok(db)
}
fn write_snapshot(db:&mut Connection,payload:&str)->Result<(),String>{
 if payload.len()>150_000_000{return Err("El almacenamiento supera 150 MB. Exporta un respaldo antes de continuar.".into())}
 let value:serde_json::Value=serde_json::from_str(payload).map_err(|e|e.to_string())?;
 if value.get("version").and_then(|v|v.as_u64())!=Some(1){return Err("Versión de datos incompatible".into())}
 let tx=db.transaction().map_err(|e|e.to_string())?;
 tx.execute("INSERT OR REPLACE INTO previous_state SELECT id,payload FROM app_state",[]).map_err(|e|e.to_string())?;
 tx.execute("INSERT INTO app_state(id,payload) VALUES(1,?1) ON CONFLICT(id) DO UPDATE SET payload=excluded.payload",[payload]).map_err(|e|e.to_string())?;
 tx.commit().map_err(|e|e.to_string())
}
#[tauri::command]
fn load_state(db:tauri::State<Database>)->Result<Option<String>,String>{read_state(&db.0,"app_state")}
#[tauri::command]
fn load_previous_state(db:tauri::State<Database>)->Result<Option<String>,String>{read_state(&db.0,"previous_state")}
fn read_state(db:&Mutex<Connection>,table:&str)->Result<Option<String>,String>{db.lock().map_err(|e|e.to_string())?.query_row(&format!("SELECT payload FROM {table} WHERE id=1"),[],|r|r.get(0)).optional().map_err(|e|e.to_string())}
#[tauri::command]
fn save_state(payload:String,db:tauri::State<Database>)->Result<(),String>{let mut connection=db.0.lock().map_err(|e|e.to_string())?;write_snapshot(&mut connection,&payload)}
#[tauri::command]
fn storage_location(app:tauri::AppHandle)->Result<String,String>{Ok(data_directory(&app)?.join("cepa.sqlite").to_string_lossy().into())}

#[cfg(windows)]
fn extract_json(raw:&str)->&str{
 // PowerShell puede anteponer a stdout cabeceras no JSON (BOM o flujo
 // de progreso `#< CLIXML`) cuando la salida va redirigida. El JSON de
 // scanner.ps1 es el primer valor de la salida: se recorta todo lo previo.
 let trimmed=raw.trim().trim_start_matches('\u{feff}');
 match trimmed.find(|c| c=='['||c=='{'){Some(i)=>trimmed[i..].trim_end(),None=>trimmed}
}
#[cfg(windows)]
fn wia(action:&str,device_id:&str)->Result<String,String>{
 use std::os::windows::process::CommandExt;
 use base64::Engine;
 let script=include_str!("../scanner.ps1");
 let bytes:Vec<u8>=script.encode_utf16().flat_map(|c|c.to_le_bytes()).collect();
 let encoded=base64::engine::general_purpose::STANDARD.encode(bytes);
 let windir=std::env::var_os("SystemRoot").ok_or("No se encontró Windows")?;
 let mut child=std::process::Command::new(PathBuf::from(windir).join("System32/WindowsPowerShell/v1.0/powershell.exe"))
  .args(["-NoProfile","-NonInteractive","-STA","-EncodedCommand",&encoded])
  .env("CEPA_SCAN_ACTION",action).env("CEPA_DEVICE_ID",device_id).creation_flags(0x08000000)
  .stdout(std::process::Stdio::piped()).stderr(std::process::Stdio::null()).spawn().map_err(|e|e.to_string())?;
 let stdout=child.stdout.take().ok_or("No se pudo leer el escáner")?;
 let reader=std::thread::spawn(move||{use std::io::Read;let mut bytes=Vec::new();stdout.take(40_000_000).read_to_end(&mut bytes).map(|_|bytes)});
 let started=std::time::Instant::now();
 let status=loop{match child.try_wait(){
  Ok(Some(status))=>break status,
  Ok(None) if started.elapsed()<std::time::Duration::from_secs(90)=>std::thread::sleep(std::time::Duration::from_millis(250)),
  _=>{let _=child.kill();let _=child.wait();let _=reader.join();return Err("El escáner no respondió en 90 segundos. Revisa la conexión USB y vuelve a intentarlo.".into());}
 }};
 let output=reader.join().map_err(|_|"Error al leer la imagen".to_string())?.map_err(|e|e.to_string())?;
 if !status.success(){return Err("El escáner no respondió. Revisa el cable USB, enciende la Epson y confirma que esté instalado el controlador de escaneo WIA de Epson.".into())}
  let raw=extract_json(&String::from_utf8_lossy(&output)).to_string();
  serde_json::from_str::<serde_json::Value>(&raw).map_err(|_|"El controlador devolvió una respuesta no válida".to_string())?;
 Ok(raw)
}
#[cfg(not(windows))]
fn wia(_action:&str,_device_id:&str)->Result<String,String>{Err("El escaneo integrado requiere Windows y un controlador WIA.".into())}
#[tauri::command]
async fn list_scanners()->Result<String,String>{tauri::async_runtime::spawn_blocking(||wia("list","")).await.map_err(|e|e.to_string())?}
#[tauri::command]
async fn scan_document(device_id:String)->Result<String,String>{if device_id.is_empty()||device_id.len()>1000{return Err("Selecciona un escáner disponible".into())}tauri::async_runtime::spawn_blocking(move||wia("scan",&device_id)).await.map_err(|e|e.to_string())?}

pub fn run(){
 tauri::Builder::default()
  .plugin(tauri_plugin_single_instance::init(|app,_,_|{if let Some(w)=app.get_webview_window("main"){let _=w.set_focus();}}))
  .plugin(tauri_plugin_dialog::init()).plugin(tauri_plugin_fs::init()).plugin(tauri_plugin_opener::init())
  .plugin(tauri_plugin_updater::Builder::new().build())
  .setup(|app|{let path=data_directory(app.handle()).map_err(std::io::Error::other)?;std::fs::create_dir_all(&path)?;let db=open_db(&path.join("cepa.sqlite")).map_err(std::io::Error::other)?;app.manage(Database(Mutex::new(db)));Ok(())})
  .invoke_handler(tauri::generate_handler![load_state,load_previous_state,save_state,storage_location,list_scanners,scan_document])
  .run(tauri::generate_context!()).expect("No se pudo iniciar CEPA Control Escolar");
}
#[cfg(test)]
mod tests{
 use super::*;
 #[test] fn sqlite_persists_and_keeps_previous_snapshot(){let mut db=open_db(std::path::Path::new(":memory:")).unwrap();write_snapshot(&mut db,r#"{"version":1,"students":[]}"#).unwrap();write_snapshot(&mut db,r#"{"version":1,"students":["test"]}"#).unwrap();let old:String=db.query_row("SELECT payload FROM previous_state",[],|r|r.get(0)).unwrap();assert!(old.contains("\"students\":[]"));assert!(write_snapshot(&mut db,"invalid").is_err());let current:String=db.query_row("SELECT payload FROM app_state",[],|r|r.get(0)).unwrap();assert!(current.contains("test"));}
 #[test] fn previous_state_can_be_recovered(){let mut db=open_db(std::path::Path::new(":memory:")).unwrap();write_snapshot(&mut db,r#"{"version":1,"students":["antes"]}"#).unwrap();write_snapshot(&mut db,r#"{"version":1,"students":["despues"]}"#).unwrap();let guard=std::sync::Mutex::new(db);assert!(read_state(&guard,"app_state").unwrap().unwrap().contains("despues"));assert!(read_state(&guard,"previous_state").unwrap().unwrap().contains("antes"));let empty=std::sync::Mutex::new(open_db(std::path::Path::new(":memory:")).unwrap());assert!(read_state(&empty,"previous_state").unwrap().is_none());}
 #[cfg(windows)]
 #[test] fn scanner_output_ignores_powershell_preamble(){assert_eq!(extract_json("[{\"id\":\"x\"}]\r\n"),"[{\"id\":\"x\"}]");assert_eq!(extract_json("\u{feff}[{\"id\":\"x\"}]"),"[{\"id\":\"x\"}]");let clixml="#< CLIXML\n<Objs><Obj>ruido</Obj></Objs>[{\"id\":\"x\",\"name\":\"EPSON\"}]";assert_eq!(extract_json(clixml),"[{\"id\":\"x\",\"name\":\"EPSON\"}]");let scan="aviso previo\n{\"mime\":\"image/jpeg\",\"data\":\"QUJD\"}  ";assert_eq!(extract_json(scan),"{\"mime\":\"image/jpeg\",\"data\":\"QUJD\"}");assert!(serde_json::from_str::<serde_json::Value>(extract_json(clixml)).is_ok());}
}
