// Sube UNA vez la foto del cliente al almacén de fal y devuelve su enlace.
// Así las prendas se piden con un enlace en vez de reenviar la foto entera cada vez (fal tarda mucho más con fotos incrustadas).
// La foto caduca en fal a la hora; nosotros no la guardamos.
const ORIGENES = (process.env.ORIGENES || 'https://almalino.dania360.com').split(',').map((s) => s.trim()).filter(Boolean);
const memoria = new Map();
const MAX_IP = 20; // subidas de foto al día por visitante

function origenValido(o) {
  if (!o) return false;
  if (ORIGENES.includes(o)) return true;
  return process.env.PERMITIR_LOCAL === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
}

async function iniciar(cab, conCaducidad) {
  const h = { ...cab };
  if (conCaducidad) h['X-Fal-Object-Lifecycle-Preference'] = JSON.stringify({ expiration_duration_seconds: 3600 });
  return fetch('https://rest.fal.ai/storage/upload/initiate?storage_type=fal-cdn-v3', {
    method: 'POST', headers: h, body: JSON.stringify({ file_name: 'probador.jpg', content_type: 'image/jpeg' }),
  });
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'metodo' });
  if (!origenValido(req.headers.origin)) return res.status(403).json({ error: 'origen' });
  if (process.env.PROBADOR_APAGADO === '1' || !process.env.FAL_KEY) {
    return res.status(503).json({ error: 'apagado', mensaje: 'El probador no está disponible ahora.' });
  }
  const foto = req.body && req.body.foto;
  const m = typeof foto === 'string' && foto.match(/^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/);
  if (!m || foto.length > 3_000_000) return res.status(400).json({ error: 'foto', mensaje: 'La foto no es válida. Hazla otra vez.' });

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'sin-ip';
  const clave = `${new Date().toISOString().slice(0, 10)}:${ip}`;
  const n = (memoria.get(clave) || 0) + 1;
  memoria.set(clave, n);
  if (n > MAX_IP) return res.status(429).json({ error: 'visitante', mensaje: 'Ya has usado tus pruebas de hoy. Vuelve mañana.' });

  const cab = { Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' };
  try {
    let r = await iniciar(cab, true);
    if (!r.ok) r = await iniciar(cab, false);
    if (r.status === 401 || r.status === 402 || r.status === 403) {
      // Sin saldo o sin permiso en fal: no depende del cliente, no tiene sentido que lo repita
      console.error('probador subir foto: fal rechaza', r.status);
      return res.status(503).json({ error: 'fal-bloqueado', mensaje: 'El probador no está disponible en este momento. Vuelve a probar más tarde.' });
    }
    if (!r.ok) throw new Error(`initiate ${r.status}`);
    const { upload_url: subir, file_url: url } = await r.json();
    const p = await fetch(subir, { method: 'PUT', headers: { 'Content-Type': 'image/jpeg' }, body: Buffer.from(m[1], 'base64') });
    if (!p.ok) throw new Error(`put ${p.status}`);
    return res.status(200).json({ url });
  } catch (e) {
    console.error('probador subir foto', e.message);
    return res.status(502).json({ error: 'fal', mensaje: 'No hemos podido subir la foto. Inténtalo otra vez.' });
  }
}
