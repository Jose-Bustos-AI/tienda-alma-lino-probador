// Probador de Alma Lino: entrega un token de fal de corta duración para abrir el espejo en vivo.
// La clave FAL_KEY vive solo aquí, en las variables de entorno de Vercel. Nunca llega al navegador.
//
// Topes (variables de entorno opcionales):
//   PROBADOR_MAX_DIA   sesiones al día en toda la tienda (por defecto 10)
//   PROBADOR_MAX_IP    sesiones al día por visitante (por defecto 2)
//   PROBADOR_APAGADO   "1" para cerrar el probador sin desplegar
//   ORIGENES           dominios que pueden pedir token, separados por comas
// Si existen KV_REST_API_URL y KV_REST_API_TOKEN (Upstash Redis de Vercel), los contadores se guardan ahí.
// Si no, se guardan en la memoria de la función: sirve, pero se reinician cuando Vercel la recicla.

const MODELOS = new Set(['decart/lucy2-vton/realtime', 'decart/lucy-2-6/realtime']);
const DURACION_TOKEN = 30; // segundos para abrir la conexión; el espejo se cierra solo a los 15 s
const MAX_DIA = Number(process.env.PROBADOR_MAX_DIA || 10);
const MAX_IP = Number(process.env.PROBADOR_MAX_IP || 2);
const ORIGENES = (process.env.ORIGENES || 'https://almalino.dania360.com')
  .split(',').map((s) => s.trim()).filter(Boolean);

const memoria = new Map();

function hoy() {
  return new Date().toISOString().slice(0, 10);
}

async function sumar(clave) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const tk = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && tk) {
    const r = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([['INCR', clave], ['EXPIRE', clave, 172800]]),
    });
    if (r.ok) {
      const d = await r.json();
      return Number(d[0].result);
    }
  }
  const n = (memoria.get(clave) || 0) + 1;
  memoria.set(clave, n);
  return n;
}

function origenValido(origen) {
  if (!origen) return false;
  if (ORIGENES.includes(origen)) return true;
  if (process.env.PERMITIR_LOCAL === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origen)) return true;
  return false;
}

async function pedirToken(app) {
  const cab = { Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' };
  // Forma actual de la documentación de fal
  let r = await fetch('https://rest.fal.ai/tokens/realtime', {
    method: 'POST', headers: cab, body: JSON.stringify({ allowed_apps: [app], duration: DURACION_TOKEN }),
  });
  if (!r.ok) {
    // Forma que usa el propio cliente de fal (alias de la app, sin el dueño ni la ruta)
    const alias = app.split('/')[1];
    r = await fetch('https://rest.fal.ai/tokens/', {
      method: 'POST', headers: cab, body: JSON.stringify({ allowed_apps: [alias], token_expiration: DURACION_TOKEN }),
    });
  }
  if (!r.ok) throw new Error(`fal respondió ${r.status}`);
  const d = await r.json();
  if (typeof d === 'string') return d;
  return d.token || d.detail;
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'metodo' });
  if (!origenValido(req.headers.origin)) return res.status(403).json({ error: 'origen' });

  const app = String((req.body && req.body.app) || '');
  if (!MODELOS.has(app)) return res.status(400).json({ error: 'modelo' });
  if (process.env.PROBADOR_APAGADO === '1' || !process.env.FAL_KEY) {
    return res.status(503).json({ error: 'apagado', mensaje: 'El probador no está disponible ahora.' });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'sin-ip';
  const dia = hoy();
  const usosIp = await sumar(`probador:ip:${dia}:${ip}`);
  if (usosIp > MAX_IP) {
    return res.status(429).json({ error: 'visitante', mensaje: 'Ya has usado tus pruebas de hoy. Vuelve mañana.' });
  }
  const usosDia = await sumar(`probador:dia:${dia}`);
  if (usosDia > MAX_DIA) {
    return res.status(429).json({ error: 'dia', mensaje: 'El probador ha llegado a su límite de hoy. Vuelve mañana.' });
  }

  try {
    const token = await pedirToken(app);
    if (!token) throw new Error('sin token');
    console.log(JSON.stringify({ probador: 'sesion', dia, usosDia, usosIp, app }));
    return res.status(200).json({ token, segundos: DURACION_TOKEN });
  } catch (e) {
    console.error('probador token', e.message);
    return res.status(502).json({ error: 'fal', mensaje: 'El probador no está disponible ahora.' });
  }
}
