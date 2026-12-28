# SR Select Shop · notas para Claude (leer al empezar cada sesión)

## Cómo trabajar con el dueño
- Llamarlo **"Jefe"**. Él me dice **"Claudia"**. Hablar en **español**, paso a paso, explicando simple (no es técnico; usa iPad/iPhone).
- Pedirle capturas de pantalla cuando haga pasos en Cloudflare/Meta; yo no veo su pantalla.
- Nunca pedirle contraseñas ni llaves por el chat: usar `request_credential` (formulario seguro).
- Datos personales del Jefe (cédula, dirección, correo personal) NO van en el repositorio ni en servicios externos.
- Ramas: desarrollar y subir en `claude/happy-thompson-ny18j0` (Cloudflare publica desde ahí). No crear PR salvo que lo pida.
- No inventar testimonios, promociones ni descuentos. Fotos de producto deben mostrar el producto real (Ley 1480).

## El negocio
Personal shopper: compra en EE. UU. y vende en Colombia. Dos servicios: **entrega inmediata** (stock en Colombia) y **encargos USA** (15 a 20 días hábiles).
Abono 50% para separar, el pedido se cierra por WhatsApp. Envío fijo **$15.000** a todo el país, **gratis en Bogotá** y en compras **superiores a $500.000**. Pago: transferencia Bancolombia, Bre-B, tarjeta/link de pago (+5%, datáfono Bold propio). **Pago 50-50 (opcional, para generar confianza): 50% anticipo y 50% contra entrega**; el cliente también puede pagar el total. Empaque de regalo opcional $9.900. En el servidor `ENVIO_NACIONAL` y `EMPAQUE_REGALO` mandan sobre la base de datos (sin migración). Si no recibe en 15 días calendario tras el aviso, se considera abandonado.
Políticas cargadas en `#politicas`. No poner en el sitio avisos de "pendiente de abogado" (pedido del Jefe). Ver `PENDIENTES.md`.

## Infraestructura (ya hecha)
- Dominio **srselectshop.com** (comprado en Cloudflare). Tienda publicada en Cloudflare (Worker `srselectcompras`) desde GitHub. Vercel ya no se necesita.
- Correo `ventas@srselectshop.com` por Email Routing → Gmail del Jefe (solo recibe; responder desde ese correo está pendiente).
- Servidor y base D1 en `src/index.js` y `migrations/` (ver README). Panel real en `/panel`.
- Llave API de Cloudflare: se guarda como "network secret" del entorno `srselectcompras` para `api.cloudflare.com` (si falla con "Invalid format for Authorization header", el valor se pegó con espacio/salto de línea: reemplazarlo en ajustes del entorno).
  - **Verificada el 19-dic-2026: funciona** (cuenta, D1 `srselect-db` y Workers). Se puede aplicar migraciones y consultar la base de producción por la API (`/accounts/<id>/d1/database/<uuid>/query`); no hace falta mandar el header Authorization, el proxy lo pone. Cuenta `6821d14817c05b3c9fc2a3b6471f986c`, base `6beb3130-b389-4ef6-8acf-60edf6590954`. Las 5 migraciones existentes ya están aplicadas. Ojo: `/user/tokens/verify` da error aunque el token sirva (es una llave de cuenta).

## Meta (Facebook/Instagram) — hecho
- **Píxel ID 1156025330657891** (no es secreto). Configurado en `js/config.js` (`metaPixelId`); código en `js/meta.js`.
- Solo se activa si el cliente pulsa **Aceptar** en el aviso de cookies (Ley 1581/2012). Rechazar = no carga nada de Facebook. "Preferencias de cookies" en el pie.
- Eventos: PageView, ViewContent, AddToCart, InitiateCheckout, **Lead** al confirmar pedido (la venta real se cierra por WhatsApp), Contact al tocar WhatsApp. No se envía cédula, dirección ni datos de pago.
- Política de privacidad ya menciona cookies y publicidad.
- **Pendiente (próxima sesión: pauta con Meta Business):** verificar el dominio srselectshop.com en Meta Business (registro TXT en Cloudflare DNS); API de Conversiones (enviar la compra real a Meta cuando el panel pase un pedido a "Abono recibido"); organizar campañas/pauta, públicos y presupuesto; probar eventos en "Probar eventos" del Administrador de eventos.
- El Jefe prefiere probar en computador con la extensión Meta Pixel Helper.

## Rendimiento (hecho el 18-dic-2026)
PageSpeed móvil era 69 por CLS 0.875 (el pie saltaba al cargar productos). Arreglado con `#vista{min-height:100svh}` (CLS 0), logos y banners aligerados, preload de `hero-1.jpg`. Pendiente: reducir peso de videos; el panel debe reducir las fotos de producto al subirlas.

## Ficha de producto (hecho 18-dic-2026, por revisar con el Jefe)
Galería con miniaturas + zoom (lightbox), "Últimas unidades" (solo si quedan ≤3 reales; el servidor manda `q`), descripción editable desde el panel, bloque de garantías, "Te puede interesar", vista rápida en tarjetas, barra fija en celular, barra fina con 10% por 3 prendas y envío gratis >$500.000. Descuento 3 prendas = 10% calculado en `src/index.js` (`DESC_DESDE`, `DESC_PCT`) y en `js/tienda.js` (`valores()`); `pedidos.subtotal` guarda el neto ya descontado. Sin migraciones nuevas. Pendiente: confirmar con el Jefe si el envío gratis cuenta sobre el neto (así está hecho) y su feedback visual.

## Cupones, pedidos y productos (hecho 19-dic-2026)
- Cupones (influencers): se guardan en `configuracion` clave `cupones` (sin migración); panel sección "Cupones"; el cliente los aplica en el checkout (`/api/cupon`). No se suman al 10% por 3 prendas (se aplica el más alto). Los pedidos con cupón quedan marcados `[CUPÓN CÓDIGO -X%]` al inicio de la dirección (así se cuentan los usos). Nunca se publican en `/api/tienda`.
- Solo el Jefe (`dueno`): cancelar, registrar devolución (= cancelado + nota "[DEVOLUCIÓN]", el CHECK de la base no permite estado nuevo sin migración) y borrar pedidos; borrar productos definitivamente (`DELETE ...?definitivo=1`). Cancelar/borrar devuelve el stock.
- Envío gratis en Bogotá: `esBogota()` en servidor y tienda. Empaque de regalo con icono; aviso animado "¡Ganaste envío gratis!" al pasar de $500.000.
- Para probar el servidor en local: `npm i wrangler` en una carpeta aparte, `wrangler d1 migrations apply srselect-db --local`, `node scripts/crear-usuario.mjs ...`, `wrangler dev --local`.

## Ventas externas, utilidad y reportes (hecho 19-dic-2026)
- Migración `0006` (ya aplicada en producción por la API): `pedidos.canal` (web/whatsapp/instagram/tienda/otro) y `pedido_items.costo` (costo al momento de la venta).
- Panel → Pedidos → **Registrar venta externa**: crea un pedido `SR-AAAA-E#####` ya *entregado*, descuenta stock, anota el pago (tarjeta = precio +5%) y, si el Jefe pagó el envío, un gasto.
- Panel → **Utilidad** (día/quincena/mes): ventas cerradas (web *Entregado* + externas) − costo − envíos gratis asumidos (web, $15.000 c/u, `ENVIO_ASUMIDO`) − gastos = utilidad neta; más dinero que entró por medio (Bancolombia/Bre-B juntos, efectivo, tarjeta/Bold) separando ventas entregadas de abonos de pedidos por entregar. Los gastos NO deben incluir la compra de mercancía (ya va en el costo del producto).
- Sheets: `https://srselectshop.com/api/reporte.csv?clave=<INVENTARIO_CLAVE>&tipo=ventas|gastos|utilidad` (misma clave del inventario). El documento "Inventario SR Select" (Drive del Jefe) tiene pestañas Inventario, Resumen y Conteo físico; el conector de Drive no puede editar celdas, así que las pestañas Ventas/Gastos/Utilidad las agrega el Jefe pegando fórmulas `IMPORTDATA`.

- **Pedidos cancelados/devueltos**: sus pagos NO suman en Finanzas ni Utilidad (salen tachados en Movimientos); por eso el reembolso no se registra como gasto. Los gastos ligados al pedido sí siguen contando (confirmado por el Jefe). Al cancelar un pedido con pagos el panel pregunta si se devolvió el dinero; lo retenido va en `pedidos.anticipo_retenido` (migración `0007`) y se ve en Finanzas → "Abonos de cancelados", aparte, sin sumar a recibido ni a utilidad.
- **Números de pedido** (web y ventas externas): consecutivos `SR-101`, `SR-102`... (`siguienteRef()` en `src/index.js`, toma el mayor número existente + 1, mínimo 101). Los viejos `SR-2026-...` se ignoran. Fechas del CSV en ISO (AAAA-MM-DD); en el Sheets la columna A de Ventas/Gastos debe tener formato fecha.

## Catálogo: filtros, marcas y tecnología (hecho 23-dic-2026)
- Marca y categoría se unifican al guardar (`unificar()` en `src/index.js`; ignora mayúsculas, tildes y plural). El panel sugiere mientras se escribe (`sugerir()` en `js/panel.js`). Las listas base están repetidas en `src/index.js`, `js/panel.js` y `js/config.js`: cambiar en las tres.
- Filtros de la tienda según por dónde entra el cliente (`seccion` en `js/tienda.js`): Mujer/Hombre/Tecnología → solo marca; marca → Mujer/Hombre + categoría; categoría → Mujer/Hombre + marca. "Entrega" sale solo si hay más de un estado. Pedido del Jefe: filtros delicados, sin "Tecnología" junto a Mujer/Hombre.
- Tecnología: en el panel se elige "Tecnología" y no pide categoría, para quién, color ni tallas (se guarda categoría "Tecnología", unisex, talla "Única", que la tienda no muestra).
- El color se muestra en la tienda, el carrito y WhatsApp (`nombreColor()` en `js/tienda.js` y `src/index.js`); los pedidos guardan el nombre como "Camiseta Hugo · Verde".
- Venta externa: el producto se elige en un buscador visual con foto, género, color y tallas (`elegirProducto()` en `js/panel.js`); el Jefe no usa los códigos de memoria.
- Inventario: arriba sale el valor total a costo, unidades y valor a precio de venta (`valorInventario()`), solo para quien ve finanzas.

## Roles del panel (28-dic-2026)
- Dueño, **Socio**, Ventas y Bodega (`PERMISOS` en `src/index.js`). Socio ve todo y registra ventas, pagos y gastos, pero no cancela, no borra y ve portada, cupones y equipo en solo lectura. En la base es `rol = vendedor` + `usuarios.socio = 1` (migración `0008`, por el CHECK).
- El socio del Jefe usa `select2`; tiene el Sheets compartido como lector.
