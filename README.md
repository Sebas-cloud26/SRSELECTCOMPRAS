# SR Select Shop

Tienda en línea de SR Select (personal shopper USA → Colombia): entrega inmediata y encargos USA
que se separan con el 50% y se cierran por WhatsApp.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Estructura: cabecera, menús, pie, carrito |
| `css/tienda.css` | Diseño (colores negro, grises y café dorado) |
| `js/config.js` | **Datos del negocio**: WhatsApp, correo, % de abono, envío ($15.000), marcas, anuncios y portada |
| `js/productos.js` | Catálogo de ejemplo (los productos reales llegan con el panel del equipo) |
| `js/tienda.js` | Funcionamiento: catálogo, ficha, carrito, pedido y mensaje a WhatsApp |
| `assets/` | Logo |

## Páginas

`#inicio`, `#catalogo`, `#producto-1`, `#checkout`, `#pedido`, `#politicas`, `#equipo` (panel: próxima fase).

## Cambios rápidos

- **Valor del envío**: `envio` en `js/config.js`. Envío gratis desde un monto: `envioGratisDesde`.
- **Fotos o video de portada**: llena `imagen` o `video` en cada lámina de `hero` en `js/config.js`.
- **Tipografía**: el botón flotante "Letra" permite comparar Jost, Montserrat y Outfit. Se quita al elegir una.

Se publica sola en Vercel al subir cambios a GitHub.
