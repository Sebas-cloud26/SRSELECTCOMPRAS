# SR Select Shop

Tienda en línea de SR Select (personal shopper USA → Colombia): entrega inmediata y encargos USA
que se separan con el 50% y se cierran por WhatsApp.

## Archivos

| Archivo | Para qué sirve |
|---|---|
| `index.html` | Estructura: cabecera, menús, pie, carrito |
| `css/tienda.css` | Diseño (colores negro, grises y café dorado) |
| `js/config.js` | **Datos del negocio**: WhatsApp, correo, % de abono, envío ($15.000), marcas, anuncios y portada |
| `js/productos.js` | Catálogo de respaldo, vacío (los productos reales se cargan desde el panel) |
| `js/tienda.js` | Funcionamiento: catálogo, ficha, carrito, pedido y mensaje a WhatsApp |
| `assets/` | Logo |
| `src/index.js` | **Servidor** (Cloudflare Worker): catálogo, pedidos, inicio de sesión del panel, finanzas y equipo |
| `migrations/` | Tablas de la base de datos D1 `srselect-db` (se aplican en orden) |
| `scripts/crear-usuario.mjs` | Crea una persona del equipo con contraseña temporal |
| `wrangler.jsonc` | Configuración de Cloudflare (Worker `srselectcompras`, base D1) |

## Páginas

`#inicio`, `#catalogo`, `#producto-1`, `#checkout`, `#pedido`, `#politicas`, `#equipo` (panel: próxima fase).

## Cambios rápidos

- **Valor del envío**: `envio` en `js/config.js`. Envío gratis desde un monto: `envioGratisDesde`.
- **Fotos o video de portada**: llena `imagen` o `video` en cada lámina de `hero` en `js/config.js`.
- **Tipografía**: Montserrat (Google Fonts).

## Base de datos (Cloudflare D1)

Tablas: `productos`, `producto_tallas`, `producto_fotos`, `pedidos`, `pedido_items`, `pedido_historial`,
`pagos`, `gastos`, `usuarios`, `sesiones`, `configuracion` (abono %, envío, envío gratis desde).

- La tienda lee el catálogo de `/api/tienda`. Si el servidor no responde usa `js/productos.js`.
- Los pedidos se guardan en `/api/pedidos`; el servidor calcula precios, envío y abono (no confía en el navegador).
- Cada producto tiene un código interno corto (2 letras de la marca + número: `HB001`; por talla `HB001-M`). Se crea solo y no cambia.
- Google Sheets "Inventario SR Select" lee `/api/inventario.csv?clave=...` con `IMPORTDATA`. La clave es el secreto `INVENTARIO_CLAVE` del Worker (si se cambia, hay que cambiarla también en la celda A1 de la hoja Inventario).
- El panel usa `/api/panel/...` con sesión segura (cookie HttpOnly, contraseñas PBKDF2, bloqueo tras 5 intentos).

Comandos (desde la carpeta del proyecto):

```sh
npx wrangler dev                                        # probar en el computador
npx wrangler d1 migrations apply srselect-db --remote   # aplicar tablas nuevas
node scripts/crear-usuario.mjs ana "Ana" vendedor > u.sql && npx wrangler d1 execute srselect-db --remote --file u.sql
npx wrangler deploy                                     # publicar a mano (normalmente se publica solo desde GitHub)
```
