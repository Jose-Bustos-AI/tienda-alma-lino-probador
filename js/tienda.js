import { CATALOGO } from './catalogo.js';
import { BARRA } from './config.js';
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

// ---------- La barra de perchas ----------
const pista = $('#barra-pista');
BARRA.forEach((b, i) => {
  const p = producto(b.producto);
  const el = document.createElement('div');
  el.className = 'percha';
  el.setAttribute('role', 'listitem');
  el.style.setProperty('--i', i);
  el.innerHTML = `<button type="button" aria-label="Descolgar ${b.corto}, ${b.tono}, ${euros(p.precio)}" data-id="${b.id}">
      <img src="${b.percha}" alt="" draggable="false">
    </button>
    <span class="etiqueta-precio" aria-hidden="true"><b>${b.corto}</b>${euros(p.precio)}</span>`;
  pista.appendChild(el);
});

// En ordenador, el tamaño de las prendas se ajusta para que quepan todas en la barra, algo solapadas
function medirBarra() {
  if (innerWidth < 900) {
    pista.style.removeProperty('--alto-percha');
    pista.style.removeProperty('--solape');
    return;
  }
  const imgs = [...pista.querySelectorAll('img')];
  if (imgs.some((i) => !i.naturalWidth)) return;
  const suma = imgs.reduce((s, i) => s + i.naturalWidth / i.naturalHeight, 0);
  const solape = 0.13;
  const alto = Math.min(innerHeight * 0.56, 640, $('#barra').clientWidth / (suma * (1 - 2 * solape)));
  pista.style.setProperty('--alto-percha', `${Math.round(alto)}px`);
  pista.style.setProperty('--solape', `${-Math.round(alto * (suma / imgs.length) * solape)}px`);
}
pista.querySelectorAll('img').forEach((i) => i.addEventListener('load', medirBarra));
addEventListener('resize', medirBarra);
medirBarra();

// Balanceo al pasar por encima, como al rozar una percha
pista.addEventListener('pointerover', (e) => {
  const per = e.target.closest('.percha');
  if (!per || sinMovimiento) return;
  per.classList.remove('roce');
  void per.offsetWidth;
  per.classList.add('roce');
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
  const boton = pista.querySelector(`[data-id="${id}"]`);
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
  const boton = pista.querySelector(`[data-id="${id}"]`);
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

pista.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-id]');
  if (b && !elegida) descolgar(b.dataset.id);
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
  }, sinMovimiento ? 0 : 1500);
}
let yaDentro = false;
try { yaDentro = sessionStorage.getItem('almalino-dentro') === '1'; } catch (e) { /* nada */ }
if (yaDentro || location.hash) {
  entrada.remove();
  $('#sala').classList.add('dentro');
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
