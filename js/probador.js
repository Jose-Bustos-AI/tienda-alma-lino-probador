// Probador en vivo: la cámara del visitante pasa por Lucy (Decart, a través de fal) y vuelve con la prenda puesta.
// Reglas de gasto: solo se conecta al pulsar "Abrir el espejo", se corta a los SEGUNDOS_PRUEBA,
// y se apaga al cerrar, al cambiar de pestaña, al salir de la página o si se pierde la conexión.
import { fal, lucyRealtime } from './vendor/fal-1.11.0.js';
import { MODELO, SEGUNDOS_PRUEBA, ESPERA_MAXIMA, BARRA } from './config.js';

let raiz, actual, alAnadir, buscarProducto;
let sesion = null; // sesión de fal
let camara = null; // MediaStream de la cámara
let reloj = null; // intervalo de la cuenta atrás
let esperaTimer = null;
let quedan = SEGUNDOS_PRUEBA;
let empezo = false;
let listo = false; // la sesión con fal ya está negociada
let errorToken = ''; // mensaje de nuestro servidor si no dio token (tope diario, apagado...)
let ultimaFoto = null;
const refsCache = new Map();

const $ = (s) => raiz.querySelector(s);

function plantilla() {
  return `
  <div class="pr-cortina izq" aria-hidden="true"></div>
  <div class="pr-cortina der" aria-hidden="true"></div>
  <div class="pr-barra-cortina" aria-hidden="true"></div>
  <div class="pr-dentro">
    <button class="pr-cerrar" type="button" aria-label="Salir del probador">&times;</button>

    <section class="pr-paso pr-aviso" data-paso="aviso">
      <div class="pr-aviso-foto"><img alt="" data-foto></div>
      <div class="pr-aviso-texto">
        <p class="etiqueta">Probador en vivo</p>
        <h2 id="pr-titulo">Pruébate <span data-nombre></span> con tu cámara</h2>
        <ul class="pr-consejos">
          <li>Ponte de frente, a un metro del móvil, con buena luz.</li>
          <li>La prueba dura ${SEGUNDOS_PRUEBA} segundos y el espejo se apaga solo.</li>
          <li>Puedes cambiar de prenda sin salir del probador.</li>
        </ul>
        <p class="pr-legal">Para verte con la prenda, la imagen de tu cámara se envía en directo a fal.ai y a Decart,
          que generan el vídeo. No guardamos ni el vídeo ni las fotos: si haces una, se queda en tu dispositivo.
          <a href="privacidad.html" target="_blank" rel="noopener">Privacidad</a></p>
        <label class="pr-acepto"><input type="checkbox" data-acepto> Acepto que se use mi cámara para esta prueba</label>
        <button class="btn btn-lleno" type="button" data-empezar disabled>Abrir el espejo</button>
        <p class="pr-error" data-error role="alert"></p>
      </div>
    </section>

    <section class="pr-paso pr-espejo" data-paso="espejo">
      <div class="pr-marco">
        <video class="pr-local" muted playsinline autoplay></video>
        <video class="pr-salida" muted playsinline autoplay></video>
        <div class="pr-estado" data-estado><span class="pr-punto"></span>Preparando el espejo…</div>
        <div class="pr-reloj" aria-live="polite">
          <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="pr-arco" cx="22" cy="22" r="19"/></svg>
          <span data-segundos>${SEGUNDOS_PRUEBA}</span>
        </div>
        <p class="pr-prenda-actual" data-actual></p>
      </div>
      <div class="pr-mini" role="listbox" aria-label="Cambiar de prenda" data-mini></div>
      <div class="pr-acciones">
        <button class="btn btn-claro" type="button" data-foto-btn>Hacer foto</button>
        <button class="btn btn-lleno" type="button" data-anadir>Añadir a la cesta</button>
      </div>
    </section>

    <section class="pr-paso pr-fin" data-paso="fin">
      <p class="etiqueta">Fin de la prueba</p>
      <h2>¿Qué tal te queda?</h2>
      <img class="pr-foto-final" alt="Tu foto en el probador" data-foto-final hidden>
      <p class="pr-fin-texto" data-fin-texto></p>
      <div class="pr-acciones">
        <button class="btn btn-lleno" type="button" data-anadir-fin>Añadir a la cesta</button>
        <button class="btn btn-claro" type="button" data-volver>Volver a la tienda</button>
      </div>
    </section>
  </div>`;
}

function prenda(id) {
  return BARRA.find((p) => p.id === id);
}

function paso(nombre) {
  raiz.querySelectorAll('.pr-paso').forEach((s) => s.classList.toggle('activo', s.dataset.paso === nombre));
}

function pintarPrenda() {
  const p = prenda(actual);
  const prod = buscarProducto(p.producto);
  $('[data-nombre]').textContent = `la ${p.corto}`.replace('la Top', 'el Top').replace('la Kimono', 'el Kimono').replace('la Vestido', 'el Vestido');
  $('[data-foto]').src = p.percha;
  $('[data-actual]').textContent = `${prod.nombre}${p.color ? ' · ' + p.color : ''}`;
  raiz.querySelectorAll('.pr-mini button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.id === actual)));
}

async function aDataUri(url) {
  if (refsCache.has(url)) return refsCache.get(url);
  const blob = await (await fetch(url)).blob();
  const uri = await new Promise((ok, mal) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = mal;
    r.readAsDataURL(blob);
  });
  refsCache.set(url, uri);
  return uri;
}

async function pedirToken(app) {
  const r = await fetch('/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ app }),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok || !d.token) {
    errorToken = d.mensaje || 'El probador no está disponible ahora.';
    throw new Error(errorToken);
  }
  return d.token;
}

function estado(texto, visible = true) {
  const el = $('[data-estado]');
  el.lastChild.textContent = texto;
  el.classList.toggle('oculto', !visible);
}

function pararReloj() {
  clearInterval(reloj);
  clearTimeout(esperaTimer);
  reloj = null;
  esperaTimer = null;
}

function arrancarReloj() {
  if (reloj) return;
  quedan = SEGUNDOS_PRUEBA;
  const arco = $('.pr-arco');
  const total = 2 * Math.PI * 19;
  arco.style.strokeDasharray = total;
  const pintar = () => {
    $('[data-segundos]').textContent = quedan;
    arco.style.strokeDashoffset = String(total * (1 - quedan / SEGUNDOS_PRUEBA));
  };
  pintar();
  reloj = setInterval(() => {
    quedan -= 1;
    pintar();
    if (quedan <= 0) terminar('tiempo');
  }, 1000);
}

// Apaga todo: conexión con fal y cámara. Se puede llamar varias veces.
async function apagar() {
  pararReloj();
  const s = sesion;
  sesion = null;
  if (s) {
    try { await s.close(); } catch (e) { /* ya cerrada */ }
  }
  if (camara) {
    camara.getTracks().forEach((t) => t.stop());
    camara = null;
  }
  const loc = $('.pr-local');
  const sal = $('.pr-salida');
  if (loc) loc.srcObject = null;
  if (sal) sal.srcObject = null;
  raiz.classList.remove('en-vivo');
}

async function terminar(motivo) {
  if (!sesion && !camara && motivo !== 'error') return;
  capturar(false);
  await apagar();
  const textos = {
    tiempo: 'Se acabaron los segundos de prueba. Si te gusta, elige tu talla y llévatela.',
    conexion: 'Se ha cortado la conexión con el espejo. Puedes intentarlo otra vez más tarde.',
    espera: 'El espejo ha tardado demasiado en responder y lo hemos apagado para no hacerte esperar.',
    salida: 'Has salido de la página y hemos apagado el espejo y la cámara.',
  };
  $('[data-fin-texto]').textContent = textos[motivo] || '';
  const img = $('[data-foto-final]');
  if (ultimaFoto) {
    img.src = ultimaFoto;
    img.hidden = false;
  } else {
    img.hidden = true;
  }
  paso('fin');
}

async function empezar() {
  const err = $('[data-error]');
  err.textContent = '';
  $('[data-empezar]').disabled = true;
  empezo = false;
  listo = false;
  errorToken = '';
  ultimaFoto = null;
  try {
    camara = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
  } catch (e) {
    err.textContent = 'No hemos podido abrir la cámara. Revisa el permiso del navegador y vuelve a intentarlo.';
    $('[data-empezar]').disabled = false;
    return;
  }
  paso('espejo');
  raiz.classList.add('en-vivo');
  $('.pr-local').srcObject = camara;
  $('.pr-salida').classList.remove('visible');
  $('[data-segundos]').textContent = SEGUNDOS_PRUEBA;
  estado('Preparando el espejo…');

  // Si en ESPERA_MAXIMA segundos no llega imagen, se corta para no pagar una sesión sin vídeo.
  esperaTimer = setTimeout(() => {
    if (!empezo) terminar('espera');
  }, ESPERA_MAXIMA * 1000);

  try {
    const p = prenda(actual);
    const ref = await aDataUri(p.ref);
    if (!camara) return; // se cerró mientras tanto
    sesion = fal.realtime.open(lucyRealtime({ endpoints: [MODELO] }), {
      endpointId: MODELO,
      input: { prompt: p.prompt, reference_image_url: ref },
      localStream: camara,
      tokenProvider: pedirToken,
      negotiationTimeoutMs: ESPERA_MAXIMA * 1000,
      onMedia: (stream) => {
        const v = $('.pr-salida');
        v.srcObject = stream;
        v.play().catch(() => {});
      },
      onState: (st) => {
        // Antes de negociar, los fallos los recoge el catch de abajo
        if ((st === 'failed' || st === 'closed') && sesion && listo) terminar(empezo ? 'conexion' : 'espera');
      },
      onError: (e) => console.warn('probador', e),
    });
    await sesion.ready;
    listo = true;
  } catch (e) {
    if (!camara && !sesion) return; // lo cerró el visitante o el tiempo de espera
    const ocupado = /concurrent|limit/i.test(String(e && e.message));
    const mensaje = errorToken || (ocupado
      ? 'El probador está ocupado ahora mismo. Prueba otra vez en un minuto.'
      : 'El probador no está disponible ahora. Inténtalo más tarde.');
    await apagar();
    paso('aviso');
    err.textContent = mensaje;
    $('[data-empezar]').disabled = !$('[data-acepto]').checked;
  }
}

function cambiarPrenda(id) {
  if (id === actual) return;
  actual = id;
  pintarPrenda();
  const p = prenda(id);
  if (sesion) {
    // Misma conexión y mismo reloj: solo cambia la referencia.
    estado('Cambiando de prenda…');
    aDataUri(p.ref).then((ref) => {
      if (sesion) sesion.send({ prompt: p.prompt, reference_image_url: ref });
      setTimeout(() => estado('', false), 1800);
    });
  }
}

// Saca un fotograma del espejo. Si descargar es true, lo guarda en el dispositivo.
function capturar(descargar) {
  const v = $('.pr-salida');
  if (!v || !v.videoWidth) return null;
  const c = document.createElement('canvas');
  c.width = v.videoWidth;
  c.height = v.videoHeight;
  const g = c.getContext('2d');
  g.translate(c.width, 0);
  g.scale(-1, 1);
  g.drawImage(v, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = 'rgba(255,255,255,.85)';
  g.font = `${Math.round(c.height / 26)}px Georgia, serif`;
  g.fillText('ALMA LINO · probador', Math.round(c.width / 30), c.height - Math.round(c.height / 30));
  ultimaFoto = c.toDataURL('image/jpeg', 0.9);
  if (descargar) {
    const a = document.createElement('a');
    a.href = ultimaFoto;
    a.download = `alma-lino-${actual}.jpg`;
    a.click();
  }
  return ultimaFoto;
}

function anadir() {
  const p = prenda(actual);
  alAnadir(p.producto, p.color);
}

export async function cerrarProbador() {
  if (!raiz || raiz.hidden) return;
  await apagar();
  raiz.classList.remove('abierto');
  document.documentElement.classList.remove('sin-scroll');
  setTimeout(() => { raiz.hidden = true; }, 700);
}

export function abrirProbador(id) {
  actual = id || BARRA[0].id;
  pintarPrenda();
  paso('aviso');
  $('[data-error]').textContent = '';
  $('[data-empezar]').disabled = !$('[data-acepto]').checked;
  raiz.hidden = false;
  document.documentElement.classList.add('sin-scroll');
  requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.add('abierto')));
  setTimeout(() => $('[data-acepto]').focus(), 900);
}

export function iniciarProbador(opciones) {
  alAnadir = opciones.alAnadir;
  buscarProducto = opciones.buscarProducto;
  raiz = document.getElementById('probador');
  raiz.innerHTML = plantilla();

  $('[data-mini]').innerHTML = BARRA.map((p) => `
    <button type="button" role="option" data-id="${p.id}" aria-label="${p.corto}, ${p.tono}">
      <img src="${p.percha}" alt="" loading="lazy">
    </button>`).join('');

  $('[data-acepto]').addEventListener('change', (e) => { $('[data-empezar]').disabled = !e.target.checked; });
  $('[data-empezar]').addEventListener('click', empezar);
  $('[data-mini]').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) cambiarPrenda(b.dataset.id);
  });
  $('[data-foto-btn]').addEventListener('click', () => {
    if (capturar(true)) {
      const m = $('.pr-marco');
      m.classList.remove('flash');
      void m.offsetWidth;
      m.classList.add('flash');
    }
  });
  $('[data-anadir]').addEventListener('click', anadir);
  $('[data-anadir-fin]').addEventListener('click', async () => { anadir(); await cerrarProbador(); });
  $('[data-volver]').addEventListener('click', cerrarProbador);
  $('.pr-cerrar').addEventListener('click', cerrarProbador);

  $('.pr-salida').addEventListener('playing', () => {
    if (empezo || !sesion) return;
    empezo = true;
    clearTimeout(esperaTimer);
    $('.pr-salida').classList.add('visible');
    estado('', false);
    arrancarReloj();
  });

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !raiz.hidden) cerrarProbador(); });
  // Apagado inmediato si el visitante se va: no se paga ni un segundo de más.
  document.addEventListener('visibilitychange', () => { if (document.hidden && (sesion || camara)) terminar('salida'); });
  window.addEventListener('pagehide', () => { apagar(); });
  window.addEventListener('beforeunload', () => { apagar(); });
}
