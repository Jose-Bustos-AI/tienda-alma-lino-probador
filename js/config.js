// Ajustes de la tienda y del probador.
//
// MODO FOTO (el principal): el cliente se hace una foto y se ve con cada prenda.
//   Lo hace FASHN v1.6 a través de fal, en api/probar.js (unos 10 s y 0,075 $ por foto).
//   Al hacer la foto se preparan a la vez las prendas de la misma zona; las demás, al pedirlas.
//
// MODO EN VIVO (extra, apagado): vídeo en directo con Lucy, de Decart, a través de fal.
//   El 02/12/2026 Decart rechazaba todas las sesiones ("Concurrent session limit reached").
//   Para volver a probarlo, pon VIVO_ACTIVO = true. fal retira los dos modelos Lucy el 27/12/2026.
export const VIVO_ACTIVO = false;
export const MODELO = 'decart/lucy2-vton/realtime'; // o 'decart/lucy-2-6/realtime'
export const SEGUNDOS_PRUEBA = 15;
export const ESPERA_MAXIMA = 20;

const ARRIBA = 'Substitute the current top with the outfit from the reference image, matching its color, material, and fit';
const ABAJO = 'Substitute the current bottoms with the garment from the reference image, matching its color, material, and fit';
const ENTERO = 'Substitute the current outfit with the dress from the reference image, matching its color, material, and fit';
const KIMONO = 'Put the open long kimono from the reference image on the person, over the current clothes, matching its print, colors, wide sleeves and length';

// La tienda es una pared con cuatro hornacinas (img/tienda.webp, 3136 x 1344).
// Las posiciones van en % del ancho y del alto de esa imagen.
// barras: cada barra tiene su altura (y), el alto de las prendas (h) y las prendas de izquierda a derecha.
export const ZONAS = [
  {
    id: 'camisas', nombre: 'Camisas y blusas', x0: 14.5, x1: 30.0,
    barras: [
      { y: 17.5, h: 29, prendas: ['camisa', 'blusa', 'salvia'] },
      { y: 51, h: 29, prendas: ['top', 'kimono'] },
    ],
  },
  {
    id: 'vestidos', nombre: 'Vestidos y monos', x0: 34.8, x1: 49.7,
    barras: [{ y: 17.5, h: 62, prendas: ['vestido-blanco', 'vestido-arena', 'camisero', 'mono'] }],
  },
  {
    id: 'pantalones', nombre: 'Pantalones, faldas y shorts', x0: 53.4, x1: 68.1,
    barras: [
      { y: 17.5, h: 18, prendas: ['shorts-arena', 'falda', 'shorts-salvia'], altos: { falda: 25 } },
      { y: 46, h: 36, prendas: ['pantalon-arena', 'pantalon-negro'] },
    ],
  },
  {
    id: 'complementos', nombre: 'Complementos', x0: 71.4, x1: 85.8,
    baldas: [
      { y: 33, cosas: [['sombrero', 8.5], ['pendientes', 7]] },
      { y: 56, cosas: [['bolso', 14], ['panuelo', 8.5]] },
      { y: 80, cosas: [['capazo', 15], ['sandalias', 9]] },
    ],
  },
];

// Complementos de la estantería: id de imagen -> producto
export const ESTANTE = {
  sombrero: 'sombrero-rafia-cadaques',
  pendientes: 'pendientes-aro-sol',
  bolso: 'bolso-rafia-formentera',
  panuelo: 'panuelo-algodon-albahaca',
  capazo: 'capazo-palma-tarifa',
  sandalias: 'sandalias-piel-menorca',
};

// Todas las prendas colgadas. foto: false = no se puede probar en foto (el kimono sale mal).
export const BARRA = [
  { id: 'camisa', producto: 'camisa-lino-brisa', color: 'Blanco', corto: 'Camisa Brisa', tono: 'Blanco', prompt: ARRIBA, foto: true },
  { id: 'blusa', producto: 'blusa-lino-azahar', color: 'Blanco', corto: 'Blusa Azahar', tono: 'Blanco bordado', prompt: ARRIBA, foto: true },
  { id: 'salvia', producto: 'camisa-lino-brisa', color: 'Salvia', corto: 'Camisa Brisa', tono: 'Salvia', prompt: ARRIBA, foto: true },
  { id: 'top', producto: 'top-punto-nacar', color: 'Crudo', corto: 'Top Nácar', tono: 'Crudo', prompt: ARRIBA, foto: true },
  { id: 'kimono', producto: 'kimono-algodon-levante', color: null, corto: 'Kimono Levante', tono: 'Estampado azul', prompt: KIMONO, foto: false },
  { id: 'vestido-blanco', producto: 'vestido-lino-cala', color: 'Blanco roto', corto: 'Vestido Cala', tono: 'Blanco roto', prompt: ENTERO, foto: true },
  { id: 'vestido-arena', producto: 'vestido-lino-cala', color: 'Arena', corto: 'Vestido Cala', tono: 'Arena', prompt: ENTERO, foto: true },
  { id: 'camisero', producto: 'vestido-camisero-mistral', color: 'Azul cielo', corto: 'Vestido Mistral', tono: 'Azul cielo', prompt: ENTERO, foto: true },
  { id: 'mono', producto: 'mono-lino-aurora', color: 'Terracota', corto: 'Mono Aurora', tono: 'Terracota', prompt: ENTERO, foto: true },
  { id: 'shorts-arena', producto: 'shorts-lino-calma', color: 'Arena', corto: 'Shorts Calma', tono: 'Arena', prompt: ABAJO, foto: true },
  { id: 'shorts-salvia', producto: 'shorts-lino-calma', color: 'Salvia', corto: 'Shorts Calma', tono: 'Salvia', prompt: ABAJO, foto: true },
  { id: 'falda', producto: 'falda-midi-marea', color: 'Terracota', corto: 'Falda Marea', tono: 'Terracota', prompt: ABAJO, foto: true },
  { id: 'pantalon-arena', producto: 'pantalon-lino-duna', color: 'Arena', corto: 'Pantalón Duna', tono: 'Arena', prompt: ABAJO, foto: true },
  { id: 'pantalon-negro', producto: 'pantalon-lino-duna', color: 'Negro', corto: 'Pantalón Duna', tono: 'Negro', prompt: ABAJO, foto: true },
].map((p) => ({
  ...p,
  zona: ZONAS.find((z) => z.barras && z.barras.some((b) => b.prendas.includes(p.id))).id,
  percha: `img/perchas/${p.id}.webp`,
  ref: `img/ref/${p.id}.jpg`,
}));
