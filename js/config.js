// Ajustes del probador.
//
// MODO FOTO (el principal): el cliente se hace una foto y se ve con cada prenda.
//   Lo hace FASHN v1.6 a través de fal, en api/probar.js (unos 10 s y 0,075 $ por foto).
//   Al hacer la foto se preparan a la vez todas las prendas, así al cambiar de percha sale al momento.
//
// MODO EN VIVO (extra, apagado): vídeo en directo con Lucy, de Decart, a través de fal.
//   El 02/12/2026 Decart rechazaba todas las sesiones ("Concurrent session limit reached").
//   Para volver a probarlo, pon VIVO_ACTIVO = true. fal retira los dos modelos Lucy el 27/12/2026.
export const VIVO_ACTIVO = false;
export const MODELO = 'decart/lucy2-vton/realtime'; // o 'decart/lucy-2-6/realtime'
export const SEGUNDOS_PRUEBA = 15; // el espejo en vivo se apaga solo pasado este tiempo
export const ESPERA_MAXIMA = 20; // si en estos segundos no llega imagen, se corta

const ARRIBA = 'Substitute the current top with the outfit from the reference image, matching its color, material, and fit';
const KIMONO = 'Put the open long kimono from the reference image on the person, over the current clothes, matching its print, colors, wide sleeves and length';
const VESTIDO = 'Substitute the current outfit with the shirt dress from the reference image, matching its color, linen material, waist belt and fit';

// Prendas colgadas en la barra, de izquierda a derecha.
// foto: false = no se puede probar en el modo foto (el kimono, abierto sobre la ropa, sale mal).
export const BARRA = [
  { id: 'camisa', producto: 'camisa-lino-brisa', color: 'Blanco', corto: 'Camisa Brisa', tono: 'Blanco', prompt: ARRIBA, foto: true },
  { id: 'blusa', producto: 'blusa-lino-azahar', color: 'Blanco', corto: 'Blusa Azahar', tono: 'Blanco bordado', prompt: ARRIBA, foto: true },
  { id: 'kimono', producto: 'kimono-algodon-levante', color: null, corto: 'Kimono Levante', tono: 'Estampado azul', prompt: KIMONO, foto: false },
  { id: 'camisero', producto: 'vestido-camisero-mistral', color: 'Azul cielo', corto: 'Vestido Mistral', tono: 'Azul cielo', prompt: VESTIDO, foto: true },
  { id: 'top', producto: 'top-punto-nacar', color: 'Crudo', corto: 'Top Nácar', tono: 'Crudo', prompt: ARRIBA, foto: true },
  { id: 'salvia', producto: 'camisa-lino-brisa', color: 'Salvia', corto: 'Camisa Brisa', tono: 'Salvia', prompt: ARRIBA, foto: true },
].map((p) => ({ ...p, percha: `img/perchas/${p.id}.webp`, ref: `img/ref/${p.id}.jpg` }));
