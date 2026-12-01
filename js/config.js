// Ajustes del probador. Para cambiar de modelo basta con tocar MODELO.
//   'decart/lucy2-vton/realtime'  Lucy 2.1 VTON, hecho solo para probarse ropa (0,02 $/s)
//   'decart/lucy-2-6/realtime'    Lucy 2.6, general, también hace prueba de ropa (0,02 $/s)
// Aviso de fal: los dos se retiran el 27/12/2026.
export const MODELO = 'decart/lucy2-vton/realtime';

export const SEGUNDOS_PRUEBA = 15; // el espejo se apaga solo pasado este tiempo
export const ESPERA_MAXIMA = 20; // si en estos segundos no llega imagen, se corta y no se sigue pagando

const ARRIBA = 'Substitute the current top with the outfit from the reference image, matching its color, material, and fit';
const KIMONO = 'Put the open long kimono from the reference image on the person, over the current clothes, matching its print, colors, wide sleeves and length';
const VESTIDO = 'Substitute the current outfit with the shirt dress from the reference image, matching its color, linen material, waist belt and fit';

// Prendas colgadas en la barra del probador, en orden de izquierda a derecha.
export const BARRA = [
  { id: 'camisa', producto: 'camisa-lino-brisa', color: 'Blanco', corto: 'Camisa Brisa', tono: 'Blanco', prompt: ARRIBA },
  { id: 'blusa', producto: 'blusa-lino-azahar', color: 'Blanco', corto: 'Blusa Azahar', tono: 'Blanco bordado', prompt: ARRIBA },
  { id: 'kimono', producto: 'kimono-algodon-levante', color: null, corto: 'Kimono Levante', tono: 'Estampado azul', prompt: KIMONO },
  { id: 'camisero', producto: 'vestido-camisero-mistral', color: 'Azul cielo', corto: 'Vestido Mistral', tono: 'Azul cielo', prompt: VESTIDO },
  { id: 'top', producto: 'top-punto-nacar', color: 'Crudo', corto: 'Top Nácar', tono: 'Crudo', prompt: ARRIBA },
  { id: 'salvia', producto: 'camisa-lino-brisa', color: 'Salvia', corto: 'Camisa Brisa', tono: 'Salvia', prompt: ARRIBA },
].map((p) => ({ ...p, percha: `img/perchas/${p.id}.webp`, ref: `img/ref/${p.id}.jpg` }));
