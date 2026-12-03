// Probador en foto: recibe la foto del cliente y una prenda, y devuelve la foto con la prenda puesta.
// Usa FASHN v1.6 a través de fal (modo "balanced": unos 10 s y 0,075 $ por foto).
// La clave FAL_KEY vive solo aquí, en las variables de entorno de Vercel.
//
// Topes (variables de entorno opcionales):
//   PROBADOR_FOTOS_DIA   fotos generadas al día en toda la tienda (por defecto 60, unos 4,5 $)
//   PROBADOR_FOTOS_IP    fotos generadas al día por visitante (por defecto 12)
//   PROBADOR_APAGADO     "1" para cerrar el probador sin desplegar
//   ORIGENES             dominios que pueden usarlo, separados por comas

const MODELO = 'fal-ai/fashn/tryon/v1.6';
const PRENDAS = {
  camisa: { ref: 'img/ref/camisa.jpg', categoria: 'tops' },
  salvia: { ref: 'img/ref/salvia.jpg', categoria: 'tops' },
  blusa: { ref: 'img/ref/blusa.jpg', categoria: 'tops' },
  top: { ref: 'img/ref/top.jpg', categoria: 'tops' },
  camisero: { ref: 'img/ref/camisero.jpg', categoria: 'one-pieces' },
  'vestido-blanco': { ref: 'img/ref/vestido-blanco.jpg', categoria: 'one-pieces' },
  'vestido-arena': { ref: 'img/ref/vestido-arena.jpg', categoria: 'one-pieces' },
  mono: { ref: 'img/ref/mono.jpg', categoria: 'one-pieces' },
  'shorts-arena': { ref: 'img/ref/shorts-arena.jpg', categoria: 'bottoms' },
  'shorts-salvia': { ref: 'img/ref/shorts-salvia.jpg', categoria: 'bottoms' },
  falda: { ref: 'img/ref/falda.jpg', categoria: 'bottoms' },
  'pantalon-arena': { ref: 'img/ref/pantalon-arena.jpg', categoria: 'bottoms' },
  'pantalon-negro': { ref: 'img/ref/pantalon-negro.jpg', categoria: 'bottoms' },
};
const SITIO = 'https://almalino.dania360.com/';
const MAX_DIA = Number(process.env.PROBADOR_FOTOS_DIA || 60);
const MAX_IP = Number(process.env.PROBADOR_FOTOS_IP || 12);
const ORIGENES = (process.env.ORIGENES || 'https://almalino.dania360.com').split(',').map((s) => s.trim()).filter(Boolean);
const memoria = new Map();

async function sumar(clave) {
  const url = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  const tk = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (url && tk) {
    const r = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tk}`, 'Content-Type': 'application/json' },
      body: JSON.stringify([['INCR', clave], ['EXPIRE', clave, 172800]]),
    });
    if (r.ok) return Number((await r.json())[0].result);
  }
  const n = (memoria.get(clave) || 0) + 1;
  memoria.set(clave, n);
  return n;
}

function origenValido(o) {
  if (!o) return false;
  if (ORIGENES.includes(o)) return true;
  return process.env.PERMITIR_LOCAL === '1' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(o);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') return res.status(405).json({ error: 'metodo' });
  if (!origenValido(req.headers.origin)) return res.status(403).json({ error: 'origen' });
  if (process.env.PROBADOR_APAGADO === '1' || !process.env.FAL_KEY) {
    return res.status(503).json({ error: 'apagado', mensaje: 'El probador no está disponible ahora.' });
  }

  const { foto, prenda } = req.body || {};
  const p = PRENDAS[prenda];
  if (!p) return res.status(400).json({ error: 'prenda' });
  // La foto llega como enlace del almacén de fal (la sube antes api/foto.js)
  if (typeof foto !== 'string' || !/^https:\/\/v3b?\.fal\.media\/files\/[\w\-./]+$/.test(foto)) {
    return res.status(400).json({ error: 'foto', mensaje: 'La foto no es válida. Hazla otra vez.' });
  }

  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'sin-ip';
  const dia = new Date().toISOString().slice(0, 10);
  if ((await sumar(`probador:fotos:ip:${dia}:${ip}`)) > MAX_IP) {
    return res.status(429).json({ error: 'visitante', mensaje: 'Ya has usado tus pruebas de hoy. Vuelve mañana.' });
  }
  if ((await sumar(`probador:fotos:dia:${dia}`)) > MAX_DIA) {
    return res.status(429).json({ error: 'dia', mensaje: 'El probador ha llegado a su límite de hoy. Vuelve mañana.' });
  }

  const t0 = Date.now();
  try {
    const cab = { Authorization: `Key ${process.env.FAL_KEY}`, 'Content-Type': 'application/json' };
    // Por la cola de fal empieza antes que con la llamada directa (fal.run)
    const envio = await fetch(`https://queue.fal.run/${MODELO}`, {
      method: 'POST',
      headers: cab,
      body: JSON.stringify({
        model_image: foto,
        garment_image: SITIO + p.ref,
        category: p.categoria,
        mode: 'balanced',
        garment_photo_type: 'auto',
        output_format: 'jpeg',
        moderation_level: 'permissive',
        num_samples: 1,
      }),
    });
    if (envio.status === 401 || envio.status === 402 || envio.status === 403) {
      console.error('probador foto: fal rechaza', envio.status);
      return res.status(503).json({ error: 'fal-bloqueado', mensaje: 'El probador no está disponible en este momento. Vuelve a probar más tarde.' });
    }
    const cola = await envio.json().catch(() => ({}));
    if (!envio.ok || !cola.status_url) throw new Error(`cola ${envio.status} ${JSON.stringify(cola).slice(0, 200)}`);
    let estado = '';
    while (Date.now() - t0 < 55000) {
      await new Promise((ok) => setTimeout(ok, 350));
      const st = await fetch(cola.status_url, { headers: cab }).then((x) => x.json()).catch(() => ({}));
      estado = st.status;
      if (estado === 'COMPLETED') break;
    }
    if (estado !== 'COMPLETED') throw new Error('tiempo agotado');
    const r = await fetch(cola.response_url, { headers: cab });
    const d = await r.json().catch(() => ({}));
    const url = d && d.images && d.images[0] && d.images[0].url;
    if (!r.ok || !url) throw new Error(`fal ${r.status} ${JSON.stringify(d).slice(0, 300)}`);
    console.log(JSON.stringify({ probador: 'foto', prenda, segundos: (Date.now() - t0) / 1000 }));
    return res.status(200).json({ url, segundos: Math.round((Date.now() - t0) / 100) / 10 });
  } catch (e) {
    console.error('probador foto', e.message);
    return res.status(502).json({ error: 'fal', mensaje: 'No hemos podido ponerte la prenda. Prueba con otra foto, de frente y con buena luz.' });
  }
}
