# Alma Lino con probador en vivo

Tienda de demostración de ropa de lino hecha con código propio por Dania360. La portada es la propia tienda:
entras por la puerta, descuelgas una prenda de la barra y te la pruebas en vivo con la cámara.

- `index.html`, `css/tienda.css`, `js/tienda.js`: entrada por la fachada, barra de perchas, colección, ficha y cesta.
- `js/probador.js`: el probador en vivo con Lucy (Decart) a través de fal. Se apaga solo a los 15 s,
  al cerrar, al cambiar de pestaña o al salir.
- `js/config.js`: el modelo (una sola constante), los segundos de prueba y las prendas de la barra.
- `api/token.js`: función de Vercel que da un token de fal de corta duración, con topes por día y por visitante.
  Necesita la variable `FAL_KEY` en Vercel. Opcionales: `PROBADOR_MAX_DIA`, `PROBADOR_MAX_IP`,
  `PROBADOR_APAGADO`, `ORIGENES` y una base Upstash Redis (`KV_REST_API_URL`, `KV_REST_API_TOKEN`).
- `js/vendor/fal-1.11.0.js`: el cliente oficial `@fal-ai/client` 1.11.0 empaquetado con esbuild.

Las fotos de las prendas en percha, la fachada y el interior se crearon con GPT Image 2 (Dania) a partir de
las fotos reales de la marca. Los recortes se hicieron con BiRefNet (rembg).
