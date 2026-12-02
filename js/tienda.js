import { CATALOGO } from './catalogo.js';
import { BARRA, ZONAS, ESTANTE } from './config.js';
import { iniciarProbador, abrirProbador } from './probador.js';

const $ = (s, r = document) => r.querySelector(s);
const euros = (n) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR' });
const producto = (id) => CATALOGO.find((p) => p.id === id);
const sinMovimiento = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ENVIO_GRATIS = 50;

// ---------- Aviso breve ----------
let toastTimer;
function avisar(texto) {
  const t = $('#toast');
  t.textContent = texto;
  t.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('visible'), 2600);
}

// ---------- Cesta ----------
let cesta = [];
try { cesta = JSON.parse(localStorage.getItem('almalino-cesta') || '[]'); } catch (e) { cesta = []; }
function guardar() {
  try { localStorage.setItem('almalino-cesta', JSON.stringify(cesta)); } catch (e) { /* sin almacenamiento */ }
}
function anadir(id, color, talla) {
  const p = producto(id);
  if (p.tallas.length && !talla) talla = p.tallas[Math.min(1, p.tallas.length - 1)];
  if (p.colores.length && !color) color = p.colores[0];
  const linea = cesta.find((l) => l.id === id && l.color === color && l.talla === talla);
  if (linea) linea.cant += 1;
  else cesta.push({ id, color: color || null, talla: talla || null, cant: 1 });
  guardar();
  pintarCesta();
  avisar(`${p.nombre}${talla ? ' · talla ' + talla : ''} en la cesta`);
  const b = $('#abrir-cesta');
  b.classList.remove('salta');
  void b.offsetWidth;
  b.classList.add('salta');
}
function pintarCesta() {
  const total = cesta.reduce((s, l) => s + producto(l.id).precio * l.cant, 0);
  $('#cesta-num').textContent = cesta.reduce((s, l) => s + l.cant, 0);
  $('#cesta-total').textContent = euros(total);
  const falta = ENVIO_GRATIS - total;
  $('#cesta-envio').textContent = total === 0 ? `Envío gratis a partir de ${euros(ENVIO_GRATIS)}.`
    : falta > 0 ? `Te faltan ${euros(falta)} para el envío gratis.` : 'Tienes el envío gratis.';
  $('#cesta-lista').innerHTML = cesta.length ? cesta.map((l, i) => {
    const p = producto(l.id);
    const foto = p.fotos[Math.max(0, p.colores.indexOf(l.color))] || p.fotos[0];
    return `<li><img src="${foto}" alt=""><div><p>${p.nombre}</p><small>${[l.color, l.talla && 'Talla ' + l.talla].filter(Boolean).join(' · ')}</small>
      <div class="cant"><button type="button" data-menos="${i}" aria-label="Quitar una">−</button><span>${l.cant}</span><button type="button" data-mas="${i}" aria-label="Añadir una">+</button></div></div>
      <strong>${euros(p.precio * l.cant)}</strong></li>`;
  }).join('') : '<li class="vacia">Tu cesta está vacía. Prueba algo de la barra.</li>';
}
function abrirCesta() {
  const c = $('#cesta');
  c.hidden = false;
  $('#cesta-nota').hidden = true;
  requestAnimationFrame(() => c.classList.add('abierta'));
}
function cerrarCesta() {
  const c = $('#cesta');
  c.classList.remove('abierta');
  setTimeout(() => { c.hidden = true; }, 400);
}
$('#abrir-cesta').addEventListener('click', abrirCesta);
$('#cesta').addEventListener('click', (e) => {
  if (e.target.closest('[data-cerrar-cesta]')) return cerrarCesta();
  const mas = e.target.closest('[data-mas]');
  const menos = e.target.closest('[data-menos]');
  if (mas) cesta[+mas.dataset.mas].cant += 1;
  if (menos) {
    const i = +menos.dataset.menos;
    cesta[i].cant -= 1;
    if (cesta[i].cant <= 0) cesta.splice(i, 1);
  }
  if (mas || menos) { guardar(); pintarCesta(); }
});
$('#pagar').addEventListener('click', () => { $('#cesta-nota').hidden = false; });

// ---------- Opciones de color y talla ----------
function pintarOpciones(cont, valores, elegido, nombre, alElegir) {
  cont.innerHTML = valores.length > 1 || nombre === 'talla' ? valores.map((v) =>
    `<button type="button" role="radio" aria-checked="${v === elegido}" data-v="${v}">${v}</button>`).join('') : '';
  if (valores.length === 1 && nombre === 'color') cont.innerHTML = `<span class="opcion-unica">${valores[0]}</span>`;
  cont.onclick = (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    cont.querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
    alElegir(b.dataset.v);
  };
}

// ---------- La tienda: una pared con cuatro hornacinas, una por zona ----------
const panorama = $('#panorama');
const tienda = $('#tienda');
const PANO = { w: 3136, h: 1344 };
const K = PANO.h / PANO.w; // para pasar alto (% del alto) a ancho (% del ancho)
// Proporción ancho / alto de cada imagen recortada
const PROP = {
  camisa: 0.655, blusa: 0.761, salvia: 0.659, top: 0.757, kimono: 0.566, camisero: 0.423,
  'vestido-blanco': 0.39, 'vestido-arena': 0.38, mono: 0.312, 'pantalon-arena': 0.399, 'pantalon-negro': 0.454,
  falda: 0.646, 'shorts-arena': 0.895, 'shorts-salvia': 0.852,
  sombrero: 1.862, pendientes: 1.198, bolso: 1.054, panuelo: 1.44, capazo: 1.252, sandalias: 1.252,
};
const pct = (n) => `${n.toFixed(3)}%`;
let zonaActual = -1;

ZONAS.forEach((z, zi) => {
  const cx = (z.x0 + z.x1) / 2;
  const cartel = document.createElement('div');
  cartel.className = 'zona-cartel';
  cartel.style.left = pct(cx);
  cartel.style.top = '8.6%';
  cartel.textContent = z.nombre;
  panorama.appendChild(cartel);

  (z.barras || []).forEach((barra) => {
    const izq = z.x0 - 1.8;
    const der = z.x1 + 1.8;
    const palo = document.createElement('div');
    palo.className = 'barra-palo';
    Object.assign(palo.style, { left: pct(izq - 0.4), width: pct(der - izq + 0.8), top: pct(barra.y - 0.45) });
    panorama.appendChild(palo);
    const n = barra.prendas.length;
    barra.prendas.forEach((id, i) => {
      const b = BARRA.find((x) => x.id === id);
      const p = producto(b.producto);
      const h = (barra.altos && barra.altos[id]) || barra.h;
      const w = h * PROP[id] * K;
      const c = izq + (der - izq) * (i + 0.5) / n;
      const el = document.createElement('div');
      el.className = 'percha';
      el.setAttribute('role', 'listitem');
      el.dataset.zona = zi;
      el.style.setProperty('--i', i + zi * 3);
      // El gancho queda un poco por encima de la barra, y la barra lo tapa por delante
      Object.assign(el.style, { left: pct(c - w / 2), top: pct(barra.y - h * 0.055), width: pct(w), height: pct(h), zIndex: 2 + (i % 2) });
      el.innerHTML = `<button type="button" aria-label="Descolgar ${b.corto}, ${b.tono}, ${euros(p.precio)}" data-id="${b.id}">
          <img src="${b.percha}" alt="" draggable="false" loading="lazy">
        </button>
        <span class="etiqueta-precio" aria-hidden="true"><b>${b.corto}</b>${b.tono} · ${euros(p.precio)}</span>`;
      panorama.appendChild(el);
    });
  });

  (z.baldas || []).forEach((balda) => {
    const tabla = document.createElement('div');
    tabla.className = 'balda';
    Object.assign(tabla.style, { left: pct(z.x0 + 0.4), width: pct(z.x1 - z.x0 - 0.8), top: pct(balda.y) });
    panorama.appendChild(tabla);
    const n = balda.cosas.length;
    balda.cosas.forEach(([id, h], i) => {
      const w = h * PROP[id] * K;
      const c = z.x0 + (z.x1 - z.x0) * (i + 0.5) / n;
      const p = producto(ESTANTE[id]);
      const el = document.createElement('div');
      el.className = 'cosa';
      el.dataset.zona = zi;
      Object.assign(el.style, { left: pct(c - w / 2), top: pct(balda.y - h + 0.3), width: pct(w), height: pct(h) });
      el.innerHTML = `<button type="button" aria-label="Ver ${p.nombre}, ${euros(p.precio)}" data-ficha="${p.id}">
          <img src="img/estante/${id}.webp" alt="" draggable="false" loading="lazy">
        </button>
        <span class="etiqueta-precio" aria-hidden="true"><b>${p.nombre.split(' ').slice(0, 2).join(' ')}</b>${euros(p.precio)}</span>`;
      panorama.appendChild(el);
    });
  });
});

// Pestañas de zonas
$('#zonas-tabs').innerHTML = ZONAS.map((z, i) => `<button type="button" role="tab" data-zona="${i}">${z.nombre}</button>`).join('');

// Cámara: encuadra una zona (i >= 0) o la tienda entera (i = -1)
function encuadre(i, animar = true) {
  const W = tienda.clientWidth;
  const H = tienda.clientHeight;
  if (!W || !H) return;
  const baseW = H / K;
  panorama.style.width = `${baseW}px`;
  panorama.style.height = `${H}px`;
  panorama.style.setProperty('--u', String(H / PANO.h));
  let s = 1;
  let cx = 50;
  let cy = 50;
  if (i >= 0) {
    const z = ZONAS[i];
    const bw = ((z.x1 - z.x0 + 7) / 100) * baseW;
    const bh = 0.8 * H;
    s = Math.max(1, Math.min((H * 0.97) / bh, (W * 0.96) / bw));
    cx = (z.x0 + z.x1) / 2;
    cy = 47;
  } else {
    s = Math.max(1, W / baseW);
  }
  let tx = W / 2 - (cx / 100) * baseW * s;
  let ty = H / 2 - (cy / 100) * H * s;
  tx = Math.min(0, Math.max(W - baseW * s, tx));
  ty = Math.min(0, Math.max(H - H * s, ty));
  panorama.classList.toggle('sin-animar', !animar || sinMovimiento);
  panorama.style.transform = `translate(${tx}px, ${ty}px) scale(${s})`;
  zonaActual = i;
  panorama.querySelectorAll('[data-zona]').forEach((el) => el.classList.toggle('lejos', i >= 0 && +el.dataset.zona !== i));
  $('#zonas-tabs').querySelectorAll('button').forEach((b) => b.setAttribute('aria-selected', String(+b.dataset.zona === i)));
  const activa = $('#zonas-tabs').querySelector(`[data-zona="${i}"]`);
  if (activa) activa.scrollIntoView({ inline: 'center', block: 'nearest', behavior: animar ? 'smooth' : 'auto' });
}
function irAZona(i) {
  if (elegida) return;
  encuadre((i + ZONAS.length) % ZONAS.length);
}
$('#zonas-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-zona]'); if (b) irAZona(+b.dataset.zona); });
document.querySelectorAll('[data-zona-paso]').forEach((b) => b.addEventListener('click', () => irAZona(Math.max(0, zonaActual) + +b.dataset.zonaPaso)));
addEventListener('keydown', (e) => {
  if (elegida || !$('#probador').hidden || $('#ficha').open) return;
  if (e.target.closest && e.target.closest('input, select, textarea')) return;
  if (e.key === 'ArrowRight') irAZona(Math.max(0, zonaActual) + 1);
  if (e.key === 'ArrowLeft') irAZona(Math.max(0, zonaActual) - 1);
});
// Deslizar el dedo para cambiar de zona
let arrastre = null;
let arrastrado = false;
tienda.addEventListener('pointerdown', (e) => { arrastre = { x: e.clientX, y: e.clientY }; arrastrado = false; });
tienda.addEventListener('pointerup', (e) => {
  if (!arrastre) return;
  const dx = e.clientX - arrastre.x;
  const dy = e.clientY - arrastre.y;
  arrastre = null;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) {
    arrastrado = true;
    irAZona(Math.max(0, zonaActual) + (dx < 0 ? 1 : -1));
  }
});
addEventListener('resize', () => encuadre(zonaActual, false));
encuadre(-1, false);

// Balanceo al pasar por encima, como al rozar una percha
panorama.addEventListener('pointerover', (e) => {
  const per = e.target.closest('.percha');
  if (!per || sinMovimiento) return;
  per.classList.remove('roce');
  void per.offsetWidth;
  per.classList.add('roce');
});
// Complementos de la estantería: abren su ficha
panorama.addEventListener('click', (e) => {
  if (arrastrado) { arrastrado = false; return; }
  const c = e.target.closest('[data-ficha]');
  if (c) abrirFicha(c.dataset.ficha);
});

// ---------- Prenda descolgada ----------
const capa = $('#elegida');
const imgElegida = $('#elegida-img');
let elegida = null; // { b, boton, talla }

function destinoImagen() {
  const ancho = innerWidth;
  const alto = innerHeight;
  const movil = ancho < 900;
  const img = elegida && elegida.boton.querySelector('img');
  const proporcion = img && img.naturalWidth ? img.naturalWidth / img.naturalHeight : 0.66;
  let h = movil ? alto * 0.48 : alto * 0.8;
  if (movil && h * proporcion > ancho * 0.8) h = (ancho * 0.8) / proporcion;
  const w = h * proporcion;
  return movil
    ? { left: (ancho - w) / 2, top: alto * 0.07, w, h }
    : { left: Math.max(24, ancho * 0.34 - w / 2), top: (alto - h) / 2 + 20, w, h };
}

function pintarFicha() {
  const { b } = elegida;
  const p = producto(b.producto);
  $('#el-tipo').textContent = p.tipo;
  $('#el-nombre').textContent = p.nombre;
  $('#el-precio').innerHTML = `${euros(p.precio)}${p.antes ? ` <s>${euros(p.antes)}</s>` : ''}`;
  $('#el-desc').textContent = p.desc.split('. ').slice(0, 2).join('. ').replace(/\.?$/, '.');
  // Los colores que también están en la barra se cambian descolgando la otra percha
  const hermanas = BARRA.filter((x) => x.producto === b.producto);
  pintarOpciones($('#el-colores'), hermanas.length > 1 ? hermanas.map((x) => x.color) : (b.color ? [b.color] : []), b.color, 'color', (c) => {
    const otra = hermanas.find((x) => x.color === c);
    if (otra && otra.id !== b.id) cambiarElegida(otra.id);
  });
  if (!elegida.talla) elegida.talla = p.tallas[Math.min(1, p.tallas.length - 1)] || null;
  pintarOpciones($('#el-tallas'), p.tallas, elegida.talla, 'talla', (t) => { elegida.talla = t; });
}

function cambiarElegida(id) {
  const b = BARRA.find((x) => x.id === id);
  const boton = panorama.querySelector(`[data-id="${id}"]`);
  elegida.boton.closest('.percha').classList.remove('fuera');
  boton.closest('.percha').classList.add('fuera');
  elegida = { b, boton, talla: elegida.talla };
  imgElegida.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160 }).onfinish = () => {
    imgElegida.src = b.percha;
    imgElegida.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 220 });
  };
  pintarFicha();
}

function descolgar(id) {
  const b = BARRA.find((x) => x.id === id);
  const boton = panorama.querySelector(`[data-id="${id}"]`);
  const origen = boton.querySelector('img').getBoundingClientRect();
  elegida = { b, boton, talla: null };
  pintarFicha();
  imgElegida.src = b.percha;
  imgElegida.alt = `${b.corto}, ${b.tono}`;
  capa.hidden = false;
  const d = destinoImagen();
  Object.assign(imgElegida.style, { left: `${d.left}px`, top: `${d.top}px`, width: `${d.w}px`, height: `${d.h}px` });
  boton.closest('.percha').classList.add('fuera');
  $('#sala').classList.add('eligiendo');
  requestAnimationFrame(() => capa.classList.add('visible'));
  if (sinMovimiento) return;
  // FLIP: sale de la barra (sube un poco, se descuelga) y viene hacia delante
  const sx = origen.width / d.w;
  const sy = origen.height / d.h;
  const dx = origen.left - d.left;
  const dy = origen.top - d.top;
  imgElegida.animate([
    { transform: `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`, transformOrigin: '0 0' },
    { transform: `translate(${dx}px, ${dy - 40}px) scale(${sx}, ${sy}) rotate(-3deg)`, transformOrigin: '0 0', offset: 0.22 },
    { transform: `translate(${dx * 0.35}px, ${dy * 0.3}px) scale(${(sx + 1) / 2}) rotate(2deg)`, transformOrigin: '0 0', offset: 0.65 },
    { transform: 'translate(0, 0) scale(1) rotate(0)', transformOrigin: '0 0' },
  ], { duration: 900, easing: 'cubic-bezier(.2,.7,.2,1)' });
}

function devolver() {
  if (!elegida) return;
  const { boton } = elegida;
  const per = boton.closest('.percha');
  capa.classList.remove('visible');
  $('#sala').classList.remove('eligiendo');
  const destino = boton.querySelector('img').getBoundingClientRect();
  const d = imgElegida.getBoundingClientRect();
  const fin = () => {
    capa.hidden = true;
    per.classList.remove('fuera');
    per.classList.add('roce');
    elegida = null;
    boton.focus({ preventScroll: true });
  };
  if (sinMovimiento || !destino.width) return fin();
  imgElegida.animate([
    { transform: 'translate(0,0) scale(1)', transformOrigin: '0 0', opacity: 1 },
    { transform: `translate(${destino.left - d.left}px, ${destino.top - d.top}px) scale(${destino.width / d.width}, ${destino.height / d.height})`, transformOrigin: '0 0', opacity: 1 },
  ], { duration: 620, easing: 'cubic-bezier(.5,0,.2,1)' }).onfinish = fin;
}

panorama.addEventListener('click', (e) => {
  if (arrastrado) return;
  const b = e.target.closest('button[data-id]');
  if (!b || elegida) return;
  const zona = +b.closest('.percha').dataset.zona;
  // Si la prenda es de otra zona, primero se acerca a esa zona
  if (zona !== zonaActual) { irAZona(zona); return; }
  descolgar(b.dataset.id);
});
capa.addEventListener('click', (e) => { if (e.target.closest('[data-devolver]')) devolver(); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && elegida && $('#probador').hidden) devolver();
});
addEventListener('resize', () => {
  if (!elegida) return;
  const d = destinoImagen();
  Object.assign(imgElegida.style, { left: `${d.left}px`, top: `${d.top}px`, width: `${d.w}px`, height: `${d.h}px` });
});
$('#el-probar').addEventListener('click', () => abrirProbador(elegida.b.id));
$('#el-anadir').addEventListener('click', () => anadir(elegida.b.producto, elegida.b.color, elegida.talla));

// ---------- Colección ----------
const GRUPOS = [
  ['Todo', () => true],
  ['Vestidos y monos', (p) => p.tipo === 'Vestidos'],
  ['Camisas y tops', (p) => p.tipo === 'Camisas' || p.tipo === 'Tops'],
  ['Pantalones y faldas', (p) => p.tipo === 'Pantalones' || p.tipo === 'Faldas'],
  ['Complementos', (p) => ['Bolsos', 'Calzado', 'Complementos', 'Joyas'].includes(p.tipo)],
];
const enBarra = (id) => BARRA.find((b) => b.producto === id && b.foto);
function pintarRejilla(i) {
  $('#filtros').querySelectorAll('button').forEach((b, j) => b.setAttribute('aria-selected', String(i === j)));
  $('#rejilla').innerHTML = CATALOGO.filter(GRUPOS[i][1]).map((p) => `
    <article class="tarjeta">
      <button type="button" data-ficha="${p.id}" aria-label="Ver ${p.nombre}">
        <span class="tarjeta-foto"><img src="${p.fotos[0]}" alt="" loading="lazy">${enBarra(p.id) ? '<span class="sello">Pruébatelo con IA</span>' : ''}</span>
        <span class="tarjeta-nombre">${p.nombre}</span>
        <span class="precio">${euros(p.precio)}${p.antes ? ` <s>${euros(p.antes)}</s>` : ''}</span>
      </button>
    </article>`).join('');
}
$('#filtros').innerHTML = GRUPOS.map(([n], i) => `<button type="button" role="tab" data-g="${i}">${n}</button>`).join('');
$('#filtros').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) pintarRejilla(+b.dataset.g); });
pintarRejilla(0);

// ---------- Ficha ----------
const ficha = $('#ficha');
let enFicha = null;
function abrirFicha(id) {
  const p = producto(id);
  enFicha = { id, color: p.colores[0] || null, talla: p.tallas[Math.min(1, p.tallas.length - 1)] || null };
  $('#fi-img').src = p.fotos[0];
  $('#fi-img').alt = p.nombre;
  $('#fi-tipo').textContent = p.tipo;
  $('#fi-nombre').textContent = p.nombre;
  $('#fi-precio').innerHTML = `${euros(p.precio)}${p.antes ? ` <s>${euros(p.antes)}</s>` : ''}`;
  $('#fi-desc').textContent = p.desc;
  pintarOpciones($('#fi-colores'), p.colores, enFicha.color, 'color', (c) => {
    enFicha.color = c;
    $('#fi-img').src = p.fotos[p.colores.indexOf(c)] || p.fotos[0];
  });
  pintarOpciones($('#fi-tallas'), p.tallas, enFicha.talla, 'talla', (t) => { enFicha.talla = t; });
  $('#fi-probar').hidden = !enBarra(id);
  ficha.showModal();
}
$('#rejilla').addEventListener('click', (e) => { const b = e.target.closest('[data-ficha]'); if (b) abrirFicha(b.dataset.ficha); });
ficha.addEventListener('click', (e) => { if (e.target === ficha || e.target.closest('[data-cerrar-ficha]')) ficha.close(); });
$('#fi-anadir').addEventListener('click', () => { anadir(enFicha.id, enFicha.color, enFicha.talla); ficha.close(); });
$('#fi-probar').addEventListener('click', () => {
  const b = BARRA.find((x) => x.producto === enFicha.id && (!x.color || x.color === enFicha.color)) || enBarra(enFicha.id);
  ficha.close();
  abrirProbador(b.id);
});

// ---------- Entrada por la fachada ----------
const entrada = $('#entrada');
let entrando = false;
function entrar() {
  if (entrando) return;
  entrando = true;
  try { sessionStorage.setItem('almalino-dentro', '1'); } catch (e) { /* nada */ }
  entrada.classList.add('entrando');
  document.documentElement.classList.remove('sin-scroll');
  $('#sala').classList.add('llegando');
  setTimeout(() => {
    entrada.remove();
    $('#sala').classList.remove('llegando');
    $('#sala').classList.add('dentro');
    encuadre(-1, false);
    setTimeout(() => encuadre(0), sinMovimiento ? 0 : 700);
  }, sinMovimiento ? 0 : 1500);
}
let yaDentro = false;
try { yaDentro = sessionStorage.getItem('almalino-dentro') === '1'; } catch (e) { /* nada */ }
if (yaDentro || location.hash) {
  entrada.remove();
  $('#sala').classList.add('dentro');
  encuadre(0, false);
} else {
  document.documentElement.classList.add('sin-scroll');
  $('#entrar').addEventListener('click', entrar);
  entrada.addEventListener('wheel', (e) => { if (e.deltaY > 8) entrar(); }, { passive: true });
  let y0 = null;
  entrada.addEventListener('touchstart', (e) => { y0 = e.touches[0].clientY; }, { passive: true });
  entrada.addEventListener('touchmove', (e) => { if (y0 !== null && y0 - e.touches[0].clientY > 30) entrar(); }, { passive: true });
  addEventListener('keydown', (e) => { if (!entrando && ['Enter', ' ', 'ArrowDown', 'PageDown'].includes(e.key) && document.activeElement === document.body) entrar(); });
  setTimeout(() => $('#entrar').focus({ preventScroll: true }), 300);
}

// ---------- Probador ----------
iniciarProbador({
  buscarProducto: producto,
  alAnadir: (id, color) => anadir(id, color, elegida && elegida.b.producto === id ? elegida.talla : null),
});
pintarCesta();
