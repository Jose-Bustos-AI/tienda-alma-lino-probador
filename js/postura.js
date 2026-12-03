// Detección de la postura en el propio navegador (MediaPipe Pose Landmarker, Apache-2.0).
// No envía nada a ningún sitio: solo mira si en la imagen se ven los hombros, la cintura y los pies,
// para guiar al cliente y disparar la foto sola cuando el cuerpo entra bien en el encuadre.
const BASE = new URL('./vendor/mediapipe/', import.meta.url).href;
const MODELO = new URL('../modelos/pose_landmarker_lite.task', import.meta.url).href;

let video = null;
let imagen = null;
let cargaVideo = null;
let cargaImagen = null;

async function crear(modo) {
  const { FilesetResolver, PoseLandmarker } = await import('./vendor/mediapipe/vision_bundle.mjs');
  const archivos = await FilesetResolver.forVisionTasks(`${BASE}wasm`);
  const opciones = (delegate) => ({ baseOptions: { modelAssetPath: MODELO, delegate }, runningMode: modo, numPoses: 1 });
  try {
    return await PoseLandmarker.createFromOptions(archivos, opciones('GPU'));
  } catch (e) {
    return PoseLandmarker.createFromOptions(archivos, opciones('CPU'));
  }
}

export function cargarPostura() {
  if (!cargaVideo) cargaVideo = crear('VIDEO').then((d) => { video = d; return d; }).catch(() => null);
  return cargaVideo;
}

// Mira un fotograma del vídeo. Devuelve null si el detector aún no está listo.
export function mirarVideo(v) {
  if (!video || !v.videoWidth) return null;
  const r = video.detectForVideo(v, performance.now());
  return evaluar(r && r.landmarks && r.landmarks[0]);
}

// Mira una foto ya hecha o subida.
export async function mirarImagen(img) {
  if (!cargaImagen) cargaImagen = crear('IMAGE').then((d) => { imagen = d; return d; }).catch(() => null);
  const d = await cargaImagen;
  if (!d) return null;
  const r = d.detect(img);
  return evaluar(r && r.landmarks && r.landmarks[0]);
}

// Puntos de MediaPipe: 0 nariz, 11-12 hombros, 23-24 caderas, 27-28 tobillos.
function evaluar(p) {
  if (!p) return { persona: false, encuadre: 'nadie' };
  const se = (i) => p[i] && (p[i].visibility === undefined || p[i].visibility > 0.5) && p[i].y > 0.01 && p[i].y < 0.99 && p[i].x > 0.01 && p[i].x < 0.99;
  const cara = se(0);
  const hombros = se(11) && se(12);
  const cintura = se(23) || se(24);
  const pies = se(27) || se(28);
  const ys = p.filter((q) => q.visibility === undefined || q.visibility > 0.5).map((q) => q.y);
  const alto = ys.length ? Math.max(...ys) - Math.min(...ys) : 0;
  let encuadre = 'poco';
  if (hombros && cintura && pies) encuadre = 'entero';
  else if (hombros && cintura) encuadre = 'arriba';
  return { persona: true, cara, hombros, cintura, pies, alto, encuadre };
}

// Qué decirle al cliente según lo que necesita la prenda ('arriba' o 'entero').
export function consejo(m, necesita) {
  if (!m) return { ok: false, texto: 'Colócate delante de la cámara' };
  if (!m.persona) return { ok: false, texto: 'Ponte delante de la cámara' };
  if (!m.hombros) return { ok: false, texto: 'Aléjate un poco: tienen que verse los hombros' };
  if (necesita === 'entero') {
    if (!m.cintura) return { ok: false, texto: 'Aléjate más: tiene que verse todo el cuerpo' };
    if (!m.pies) return { ok: false, texto: 'Aléjate un poco más: tienen que verse los pies' };
  } else if (!m.cintura) {
    return { ok: false, texto: 'Aléjate un poco: tiene que verse hasta la cintura' };
  }
  if (m.alto < 0.35) return { ok: false, texto: 'Acércate un poco' };
  return { ok: true, texto: '¡Perfecto! No te muevas' };
}
