// Mini-modelo facial local (sin internet una vez instalado).
// Se carga solo cuando se usa, para no hacer pesada la aplicación.
// Modelos en public/models: detector tiny + puntos de referencia + descriptores.
let loading: Promise<void> | null = null;
async function ensureModels() {
  if (!loading) {
    loading = (async () => {
      const faceapi = await import('@vladmandic/face-api');
      await faceapi.nets.tinyFaceDetector.loadFromUri('/models');
      await faceapi.nets.faceLandmark68TinyNet.loadFromUri('/models');
      await faceapi.nets.faceRecognitionNet.loadFromUri('/models');
    })();
  }
  return loading;
}
function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(Error('No se pudo leer la imagen.'));
    img.src = url;
  });
}
// Geometría pura del recorte tipo expediente: cuadrado centrado en la cara,
// con margen alrededor, sin salirse de la imagen. Testeable sin modelo.
export function squareCrop(
  box: { x: number; y: number; width: number; height: number },
  imgW: number,
  imgH: number,
  margin = 0.4,
) {
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  const side = Math.min(Math.max(box.width, box.height) * (1 + margin * 2), imgW, imgH);
  const x = Math.min(Math.max(cx - side / 2, 0), imgW - side);
  const y = Math.min(Math.max(cy - side / 2, 0), imgH - side);
  return { x, y, side };
}
export type FaceCrop = { image: string; descriptor: number[] };
// Detecta la cara más visible, la recorta cuadrada y centrada a tamaño
// estándar (foto de expediente) y devuelve esa imagen más su descriptor.
// Null cuando no hay una cara clara.
export async function cropFacePhoto(dataUrl: string, size = 480): Promise<FaceCrop | null> {
  await ensureModels();
  const faceapi = await import('@vladmandic/face-api');
  const img = await loadImage(dataUrl);
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  const detection = await faceapi.detectSingleFace(
    img,
    new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.4 }),
  );
  if (!detection) return null;
  const { x, y, side } = squareCrop(detection.box, w, h);
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw Error('No se pudo procesar la imagen.');
  ctx.drawImage(img, x, y, side, side, 0, 0, size, size);
  const described = await faceapi
    .detectSingleFace(canvas, new faceapi.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.4 }))
    .withFaceLandmarks(true)
    .withFaceDescriptor();
  if (!described) return null;
  return { image: canvas.toDataURL('image/jpeg', 0.92), descriptor: Array.from(described.descriptor) };
}
