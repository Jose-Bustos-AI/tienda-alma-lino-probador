// Probador de Alma Lino.
// Modo foto (principal): el cliente se hace UNA foto y se ve con cada prenda. Al hacer la foto se piden
// a la vez todas las prendas a /api/probar, así la primera tarda unos 10 s y las demás salen al momento.
// Modo en vivo (extra, VIVO_ACTIVO en config.js): vídeo en directo con Lucy a través de fal.
import { VIVO_ACTIVO, MODELO, SEGUNDOS_PRUEBA, ESPERA_MAXIMA, BARRA } from './config.js';
import { cargarPostura, mirarVideo, mirarImagen, consejo } from './postura.js';

let raiz, actual, alAnadir, buscarProducto;
let camara = null; // MediaStream de la cámara
let fotoCliente = null; // dataURL de la foto del cliente (solo en memoria)
let resultados = {}; // id de prenda -> { estado: 'cargando' | 'listo' | 'error', url, mensaje, t0 }
let barraTimer = null;
let ronda = 0; // para descartar respuestas de una foto anterior
let fotoEncuadre = null; // 'entero', 'arriba', 'poco' o null si no se ha podido mirar
let frontal = true; // cámara delantera (selfi) o trasera
let automatico = true; // disparo automático cuando el cuerpo encaja
let bucle = null;
let okDesde = 0;
let contando = null;

const $ = (s) => raiz.querySelector(s);
const prenda = (id) => BARRA.find((p) => p.id === id);
const enFoto = BARRA.filter((p) => p.foto);
const SEG_ESPERADOS = 11;
// Qué encuadre necesita cada prenda: las camisas, de cintura para arriba; el resto, cuerpo entero
const necesita = (id) => (prenda(id).zona === 'camisas' ? 'arriba' : 'entero');
const TEXTO_NECESITA = { arriba: 'de la cintura para arriba', entero: 'de cuerpo entero, con los pies' };

function articulo(p) {
  return /^(Top|Kimono|Vestido)/.test(p.corto) ? `el ${p.corto}` : `la ${p.corto}`;
}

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
        <p class="etiqueta">Probador con IA</p>
        <h2 id="pr-titulo">Pruébate <span data-nombre></span></h2>
        <p class="pr-necesita">Para esta prenda necesitamos una foto <b data-necesita></b>.</p>
        <ul class="pr-consejos">
          <li><b>Apoya el móvil</b> en una mesa o una estantería, a la altura del pecho, y aléjate: la cámara te avisa y dispara sola cuando entras en el encuadre.</li>
          <li>También vale <b>una foto en el espejo</b> o una que te haga otra persona: súbela con "Subir una foto".</li>
          <li>De frente, con buena luz y con ropa ajustada o fina, para que se vea bien tu figura.</li>
        </ul>
        <p class="pr-legal">Para ponerte la prenda, tu foto se envía a fal.ai y a FASHN, que generan la imagen.
          Nosotros no guardamos ni tu foto ni el resultado: se quedan en tu dispositivo.
          <a href="privacidad.html" target="_blank" rel="noopener">Privacidad</a></p>
        <label class="pr-acepto"><input type="checkbox" data-acepto> Acepto que se use mi foto para esta prueba</label>
        <div class="pr-botones">
          <button class="btn btn-lleno" type="button" data-camara disabled>Abrir la cámara</button>
          <label class="btn btn-claro pr-subir" data-subir-label aria-disabled="true">Subir una foto
            <input type="file" accept="image/*" data-subir disabled hidden></label>
        </div>
        ${VIVO_ACTIVO ? '<button class="enlace pr-vivo-btn" type="button" data-vivo disabled>Probar en vídeo en vivo (beta)</button>' : ''}
        <p class="pr-error" data-error role="alert"></p>
      </div>
    </section>

    <section class="pr-paso pr-camara" data-paso="camara">
      <div class="pr-marco pr-marco-camara">
        <video class="pr-local" muted playsinline autoplay></video>
        <div class="pr-guia" data-guia aria-live="polite">Preparando la cámara…</div>
        <div class="pr-cuenta" data-cuenta aria-live="assertive"></div>
        <p class="pr-prenda-actual" data-pide></p>
      </div>
      <div class="pr-opciones-camara">
        <label class="pr-interruptor"><input type="checkbox" data-auto checked> Disparo automático</label>
        <button class="enlace" type="button" data-girar>Usar la cámara trasera</button>
      </div>
      <div class="pr-acciones">
        <button class="btn btn-lleno" type="button" data-disparar>Hacer foto</button>
        <button class="btn btn-claro" type="button" data-temporizador>Foto en 10 s</button>
        <button class="btn btn-claro" type="button" data-volver-aviso>Atrás</button>
      </div>
    </section>

    <section class="pr-paso pr-espejo" data-paso="espejo">
      <div class="pr-marco pr-marco-foto">
        <img class="pr-base" alt="" data-base>
        <img class="pr-resultado" alt="" data-resultado>
        <div class="pr-cargando" data-cargando>
          <div class="pr-brillo" aria-hidden="true"></div>
          <div class="pr-estado"><span class="pr-punto"></span><span data-texto-carga>Poniéndote la prenda…</span></div>
          <div class="pr-progreso" aria-hidden="true"><span data-progreso></span></div>
        </div>
        <button class="pr-antes" type="button" data-antes aria-label="Mantén pulsado para ver tu foto original">Antes</button>
        <p class="pr-aviso-encuadre" data-aviso-encuadre hidden></p>
        <p class="pr-prenda-actual" data-actual></p>
      </div>
      <div class="pr-mini" role="listbox" aria-label="Cambiar de prenda" data-mini></div>
      <div class="pr-acciones">
        <button class="btn btn-lleno" type="button" data-anadir>Añadir a la cesta</button>
        <button class="btn btn-claro" type="button" data-guardar>Guardar foto</button>
        <button class="btn btn-claro" type="button" data-repetir>Repetir foto</button>
      </div>
      <p class="pr-error" data-error-espejo role="alert"></p>
    </section>

    <section class="pr-paso pr-vivo" data-paso="vivo">
      <div class="pr-marco">
        <video class="pr-local" muted playsinline autoplay data-local-vivo></video>
        <video class="pr-salida" muted playsinline autoplay></video>
        <div class="pr-estado" data-estado-vivo><span class="pr-punto"></span><span>Preparando el espejo…</span></div>
        <div class="pr-reloj" aria-live="polite">
          <svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="pr-arco" cx="22" cy="22" r="19"/></svg>
          <span data-segundos>${SEGUNDOS_PRUEBA}</span>
        </div>
      </div>
      <div class="pr-acciones"><button class="btn btn-claro" type="button" data-salir-vivo>Salir del vídeo</button></div>
    </section>
  </div>`;
}

function paso(nombre) {
  raiz.querySelectorAll('.pr-paso').forEach((s) => s.classList.toggle('activo', s.dataset.paso === nombre));
}

// ---------- Cámara ----------
async function abrirCamara() {
  try {
    camara = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: frontal ? 'user' : 'environment', width: { ideal: 1920 }, height: { ideal: 1920 } },
      audio: false,
    });
    return true;
  } catch (e) {
    return false;
  }
}

function cerrarCamara() {
  pararBucle();
  if (camara) camara.getTracks().forEach((t) => t.stop());
  camara = null;
  raiz.querySelectorAll('video').forEach((v) => { v.srcObject = null; });
}

// Foto entera, sin recortar (así no se pierden ni la cabeza ni los pies), con el lado largo a 1024 como mucho.
function aFoto(fuente, ancho, alto, espejo) {
  const escala = Math.min(1, 1024 / Math.max(ancho, alto));
  const c = document.createElement('canvas');
  c.width = Math.round(ancho * escala);
  c.height = Math.round(alto * escala);
  const g = c.getContext('2d');
  if (espejo) { g.translate(c.width, 0); g.scale(-1, 1); }
  g.drawImage(fuente, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.86);
}

function guia(texto, ok) {
  const el = $('[data-guia]');
  el.textContent = texto;
  el.classList.toggle('ok', !!ok);
}

async function irACamara() {
  const err = $('[data-error]');
  err.textContent = '';
  if (!(await abrirCamara())) {
    err.textContent = 'No hemos podido abrir la cámara. Revisa el permiso del navegador o sube una foto.';
    return;
  }
  paso('camara');
  const v = $('.pr-camara .pr-local');
  v.srcObject = camara;
  v.classList.toggle('sin-espejo', !frontal);
  $('[data-girar]').textContent = frontal ? 'Usar la cámara trasera' : 'Usar la cámara delantera';
  $('[data-pide]').textContent = `Necesitamos verte ${TEXTO_NECESITA[necesita(actual)]}`;
  v.onloadedmetadata = () => {
    $('.pr-marco-camara').style.aspectRatio = `${v.videoWidth} / ${v.videoHeight}`;
  };
  guia('Preparando la cámara…');
  // El detector de postura se carga aparte: si tarda o falla, se puede hacer la foto a mano
  cargarPostura().then((d) => {
    if (!d) { guia('Colócate y pulsa "Hacer foto"'); return; }
    arrancarBucle();
  });
}

function pararBucle() {
  clearInterval(bucle);
  bucle = null;
  cancelarCuenta();
}

function arrancarBucle() {
  pararBucle();
  okDesde = 0;
  bucle = setInterval(() => {
    const v = $('.pr-camara .pr-local');
    if (!camara || !v || !v.videoWidth) return;
    const m = mirarVideo(v);
    if (!m) return;
    const c = consejo(m, necesita(actual));
    if (contando && contando.auto && !c.ok) { cancelarCuenta(); }
    if (!contando) guia(c.texto, c.ok);
    if (c.ok) {
      if (!okDesde) okDesde = Date.now();
      if (automatico && !contando && Date.now() - okDesde > 700) cuentaAtras(3, true);
    } else {
      okDesde = 0;
    }
  }, 180);
}

function cancelarCuenta() {
  if (!contando) return;
  clearInterval(contando.t);
  contando = null;
  const cuenta = raiz && raiz.querySelector('[data-cuenta]');
  if (cuenta) cuenta.classList.remove('visible');
}

function cuentaAtras(segundos, auto) {
  if (contando) return;
  const cuenta = $('[data-cuenta]');
  let n = segundos;
  cuenta.textContent = n;
  cuenta.classList.add('visible');
  contando = { auto, t: setInterval(() => {
    n -= 1;
    if (n > 0) { cuenta.textContent = n; return; }
    cancelarCuenta();
    disparar();
  }, 1000) };
}

async function disparar() {
  const v = $('.pr-camara .pr-local');
  if (!v.videoWidth) return;
  const m = $('.pr-camara .pr-marco');
  m.classList.remove('flash'); void m.offsetWidth; m.classList.add('flash');
  // Con la cámara delantera se guarda como en un espejo, que es como la persona se reconoce
  const dato = aFoto(v, v.videoWidth, v.videoHeight, frontal);
  fotoEncuadre = null;
  const r = mirarVideo(v);
  if (r) fotoEncuadre = r.encuadre;
  cerrarCamara();
  empezarFotos(dato);
}

function subirFoto(e) {
  const f = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!f) return;
  const img = new Image();
  img.onload = async () => {
    const dato = aFoto(img, img.naturalWidth, img.naturalHeight, false);
    fotoEncuadre = null;
    // Se empieza ya; la postura se mira a la vez y, si falta cuerpo para la prenda, se avisa después
    empezarFotos(dato);
    try {
      const r = await mirarImagen(img);
      if (r) { fotoEncuadre = r.encuadre; pintarEspejo(); }
    } catch (er) { /* sin detector */ }
    URL.revokeObjectURL(img.src);
  };
  img.onerror = () => { $('[data-error]').textContent = 'No hemos podido leer esa foto. Prueba con otra.'; };
  img.src = URL.createObjectURL(f);
}

// ---------- Fotos con la prenda ----------
async function pedir(id, miRonda, t0 = Date.now()) {
  resultados[id] = { estado: 'cargando', t0 };
  pintarMini();
  if (id === actual) pintarEspejo();
  try {
    const r = await fetch('/api/probar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ foto: fotoCliente, prenda: id }),
    });
    const d = await r.json().catch(() => ({}));
    if (miRonda !== ronda) return;
    if (!r.ok || !d.url) throw new Error(d.mensaje || 'No hemos podido ponerte la prenda. Prueba otra vez.');
    // Precarga la imagen para que el cambio sea instantáneo
    await new Promise((ok) => { const i = new Image(); i.onload = ok; i.onerror = ok; i.src = d.url; });
    if (miRonda !== ronda) return;
    resultados[id] = { estado: 'listo', url: d.url };
  } catch (e) {
    if (miRonda !== ronda) return;
    resultados[id] = { estado: 'error', mensaje: e.message };
  }
  pintarMini();
  if (id === actual) pintarEspejo();
}

async function empezarFotos(dato) {
  fotoCliente = null;
  resultados = {};
  ronda += 1;
  const miRonda = ronda;
  if (!prenda(actual).foto) actual = enFoto[0].id;
  paso('espejo');
  $('[data-base]').src = dato;
  // El marco del espejo toma la forma de la foto, para que se vea entera
  const im = new Image();
  im.onload = () => { $('.pr-marco-foto').style.aspectRatio = `${im.naturalWidth} / ${im.naturalHeight}`; };
  im.src = dato;
  const t0 = Date.now();
  resultados[actual] = { estado: 'cargando', t0 };
  pintarEspejo();
  // 1) La foto se sube una sola vez; 2) se piden a la vez todas las prendas, la elegida primero
  try {
    const r = await fetch('/api/foto', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ foto: dato }) });
    const d = await r.json().catch(() => ({}));
    if (miRonda !== ronda) return;
    if (!r.ok || !d.url) throw new Error(d.mensaje || 'No hemos podido subir la foto. Inténtalo otra vez.');
    fotoCliente = d.url;
  } catch (e) {
    if (miRonda !== ronda) return;
    resultados[actual] = { estado: 'error', mensaje: e.message };
    pintarEspejo();
    return;
  }
  // Solo las prendas de la misma zona (camisas, vestidos o pantalones); las demás, al tocarlas
  const zona = prenda(actual).zona;
  // FASHN atiende las prendas casi de una en una: primero la elegida sola (así sale antes)
  // y después las demás de la zona, una detrás de otra, para que estén listas al cambiar de percha.
  const primera = actual;
  await pedir(primera, miRonda, t0);
  for (const p of enFoto.filter((x) => x.zona === zona && x.id !== primera)) {
    if (miRonda !== ronda) return;
    if (!resultados[p.id]) await pedir(p.id, miRonda);
  }
}

function pintarMini() {
  raiz.querySelectorAll('.pr-espejo .pr-mini button').forEach((b) => {
    const r = resultados[b.dataset.id];
    b.dataset.estado = r ? r.estado : '';
    b.setAttribute('aria-selected', String(b.dataset.id === actual));
    if (b.dataset.id === actual) {
      const fila = b.parentElement;
      fila.scrollTo({ left: b.offsetLeft - fila.clientWidth / 2 + b.offsetWidth / 2, behavior: 'smooth' });
    }
  });
}

function pintarEspejo() {
  const p = prenda(actual);
  const prod = buscarProducto(p.producto);
  const r = resultados[actual] || { estado: 'cargando', t0: Date.now() };
  $('[data-actual]').textContent = `${prod.nombre}${p.color ? ' · ' + p.color : ''}`;
  $('[data-error-espejo]').textContent = '';
  // Aviso si la foto no enseña lo que necesita esta prenda (por ejemplo, un vestido con una foto de medio cuerpo)
  const aviso = $('[data-aviso-encuadre]');
  const falta = fotoEncuadre && ((necesita(actual) === 'entero' && fotoEncuadre !== 'entero') || fotoEncuadre === 'poco');
  aviso.hidden = !falta;
  if (falta) aviso.textContent = `Para ver bien ${articulo(p)}, hazte una foto ${TEXTO_NECESITA[necesita(actual)]}. Pulsa "Repetir foto".`;
  const res = $('[data-resultado]');
  const carga = $('[data-cargando]');
  clearInterval(barraTimer);
  if (r.estado === 'listo') {
    if (res.getAttribute('src') !== r.url) {
      res.classList.remove('visible');
      res.src = r.url;
      requestAnimationFrame(() => requestAnimationFrame(() => res.classList.add('visible')));
    } else {
      res.classList.add('visible');
    }
    carga.classList.remove('visible');
    $('[data-antes]').hidden = false;
  } else {
    res.classList.remove('visible');
    $('[data-antes]').hidden = true;
    if (r.estado === 'error') {
      carga.classList.remove('visible');
      $('[data-error-espejo]').textContent = r.mensaje;
    } else {
      carga.classList.add('visible');
      $('[data-texto-carga]').textContent = `Poniéndote ${articulo(p)}…`;
      const barra = $('[data-progreso]');
      const pinta = () => {
        const s = (Date.now() - (r.t0 || Date.now())) / 1000;
        // Avanza rápido al principio y frena cerca del final, sin llegar al 100 %
        barra.style.width = `${Math.min(96, (1 - Math.exp(-s / (SEG_ESPERADOS / 2.2))) * 100)}%`;
      };
      pinta();
      barraTimer = setInterval(pinta, 200);
    }
  }
  pintarMini();
}

function cambiarPrenda(id) {
  if (id === actual) return;
  actual = id;
  if ((!resultados[id] || resultados[id].estado === 'error') && fotoCliente) pedir(id, ronda);
  pintarEspejo();
}

async function guardar() {
  const r = resultados[actual];
  if (!r || r.estado !== 'listo') return;
  const nombre = `alma-lino-${actual}.jpg`;
  try {
    const blob = await (await fetch(r.url)).blob();
    const u = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = u; a.download = nombre; a.click();
    setTimeout(() => URL.revokeObjectURL(u), 4000);
  } catch (e) {
    window.open(r.url, '_blank', 'noopener');
  }
}

// ---------- Modo en vivo (Lucy) ----------
let sesion = null;
let reloj = null;
async function abrirVivo() {
  const err = $('[data-error]');
  err.textContent = '';
  if (!(await abrirCamara())) { err.textContent = 'No hemos podido abrir la cámara.'; return; }
  paso('vivo');
  $('[data-local-vivo]').srcObject = camara;
  const p = prenda(actual);
  const salir = (mensaje) => { cerrarVivo(); paso('aviso'); if (mensaje) err.textContent = mensaje; };
  const corte = setTimeout(() => salir('El vídeo en vivo no responde ahora. Prueba con una foto.'), ESPERA_MAXIMA * 1000);
  try {
    const { fal, lucyRealtime } = await import('./vendor/fal-1.11.0.js');
    const blob = await (await fetch(p.ref)).blob();
    const ref = await new Promise((ok) => { const fr = new FileReader(); fr.onload = () => ok(fr.result); fr.readAsDataURL(blob); });
    sesion = fal.realtime.open(lucyRealtime({ endpoints: [MODELO] }), {
      endpointId: MODELO,
      input: { prompt: p.prompt, reference_image_url: ref },
      localStream: camara,
      tokenProvider: async (app) => {
        const r = await fetch('/api/token', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ app }) });
        const d = await r.json().catch(() => ({}));
        if (!r.ok || !d.token) throw new Error(d.mensaje || 'no disponible');
        return d.token;
      },
      negotiationTimeoutMs: ESPERA_MAXIMA * 1000,
      onMedia: (stream) => {
        const v = $('.pr-salida');
        v.srcObject = stream;
        v.play().catch(() => {});
        v.onplaying = () => {
          clearTimeout(corte);
          v.classList.add('visible');
          $('[data-estado-vivo]').classList.add('oculto');
          let quedan = SEGUNDOS_PRUEBA;
          reloj = setInterval(() => {
            quedan -= 1;
            $('[data-segundos]').textContent = quedan;
            if (quedan <= 0) salir('');
          }, 1000);
        };
      },
    });
    await sesion.ready;
  } catch (e) {
    clearTimeout(corte);
    salir('El vídeo en vivo no está disponible ahora. Prueba con una foto.');
  }
}
function cerrarVivo() {
  clearInterval(reloj);
  const s = sesion;
  sesion = null;
  if (s) s.close().catch(() => {});
  cerrarCamara();
  const v = raiz && raiz.querySelector('.pr-salida');
  if (v) v.classList.remove('visible');
}

// ---------- Abrir y cerrar ----------
function apagarTodo() {
  cerrarVivo();
  cerrarCamara();
  clearInterval(barraTimer);
}

export async function cerrarProbador() {
  if (!raiz || raiz.hidden) return;
  apagarTodo();
  // La foto y los resultados se borran al salir: no se guarda nada
  fotoCliente = null;
  resultados = {};
  ronda += 1;
  raiz.classList.remove('abierto');
  document.documentElement.classList.remove('sin-scroll');
  setTimeout(() => { raiz.hidden = true; }, 500);
}

export function abrirProbador(id) {
  actual = id || BARRA[0].id;
  const p = prenda(actual);
  $('[data-nombre]').textContent = articulo(p);
  $('[data-necesita]').textContent = TEXTO_NECESITA[necesita(actual)];
  $('[data-foto]').src = p.percha;
  $('[data-error]').textContent = p.foto ? '' : '';
  if (!p.foto) $('[data-error]').textContent = `${articulo(p).replace(/^./, (c) => c.toUpperCase())} todavía no se puede probar en foto. Te enseñaremos el resto de prendas de la barra.`;
  const ok = $('[data-acepto]').checked;
  activarBotones(ok);
  paso(fotoCliente ? 'espejo' : 'aviso');
  if (fotoCliente) pintarEspejo();
  raiz.hidden = false;
  document.documentElement.classList.add('sin-scroll');
  requestAnimationFrame(() => requestAnimationFrame(() => raiz.classList.add('abierto')));
}

function activarBotones(ok) {
  $('[data-camara]').disabled = !ok;
  $('[data-subir]').disabled = !ok;
  $('[data-subir-label]').setAttribute('aria-disabled', String(!ok));
  const vivo = $('[data-vivo]');
  if (vivo) vivo.disabled = !ok;
}

export function iniciarProbador(opciones) {
  alAnadir = opciones.alAnadir;
  buscarProducto = opciones.buscarProducto;
  raiz = document.getElementById('probador');
  raiz.innerHTML = plantilla();

  $('.pr-espejo [data-mini]').innerHTML = enFoto.map((p) => `
    <button type="button" role="option" data-id="${p.id}" aria-label="${p.corto}, ${p.tono}">
      <img src="${p.percha}" alt="" loading="lazy"><span class="pr-mini-estado" aria-hidden="true"></span>
    </button>`).join('');

  $('[data-acepto]').addEventListener('change', (e) => activarBotones(e.target.checked));
  $('[data-camara]').addEventListener('click', irACamara);
  $('[data-subir]').addEventListener('change', subirFoto);
  $('[data-disparar]').addEventListener('click', () => { cancelarCuenta(); cuentaAtras(3, false); });
  $('[data-temporizador]').addEventListener('click', () => { cancelarCuenta(); cuentaAtras(10, false); });
  $('[data-auto]').addEventListener('change', (e) => { automatico = e.target.checked; if (!automatico) cancelarCuenta(); });
  $('[data-girar]').addEventListener('click', async () => { frontal = !frontal; cerrarCamara(); await irACamara(); });
  $('[data-volver-aviso]').addEventListener('click', () => { cerrarCamara(); paso('aviso'); });
  $('.pr-espejo [data-mini]').addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) cambiarPrenda(b.dataset.id);
  });
  $('[data-anadir]').addEventListener('click', () => { const p = prenda(actual); alAnadir(p.producto, p.color); });
  $('[data-guardar]').addEventListener('click', guardar);
  $('[data-repetir]').addEventListener('click', () => { fotoCliente = null; resultados = {}; ronda += 1; irACamara(); });
  const antes = $('[data-antes]');
  const ver = (si) => $('[data-resultado]').classList.toggle('oculta', si);
  antes.addEventListener('pointerdown', () => ver(true));
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => antes.addEventListener(ev, () => ver(false)));
  if (VIVO_ACTIVO) $('[data-vivo]').addEventListener('click', abrirVivo);
  $('[data-salir-vivo]').addEventListener('click', () => { cerrarVivo(); paso('aviso'); });
  $('.pr-cerrar').addEventListener('click', cerrarProbador);

  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !raiz.hidden) cerrarProbador(); });
  // Si el visitante se va de la pestaña, se apagan la cámara y el vídeo en vivo al momento
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) return;
    const enCamara = $('.pr-camara').classList.contains('activo') || $('.pr-vivo').classList.contains('activo');
    apagarTodo();
    if (enCamara) paso('aviso');
  });
  window.addEventListener('pagehide', apagarTodo);
}
