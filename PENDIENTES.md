# Pendientes · SR Select Shop

## Ajustes anotados (sin prisa)
- ✅ Tecnología es sección propia en el menú y en los filtros.

## Esperando material o datos del Jefe
- Fotos reales de productos (con precio, marca, tallas y unidades).
- Más videos para portada, Mujer y Hombre cuando los tenga.
- Fotos para los banners de campaña y los títulos de cada temporada.
- Logo de Nautica con letras (opcional).
- Testimonios reales de clientes (con su permiso).
- Revisión del contador.

## Hecho
- Dominio srselectshop.com comprado y tienda publicada en Cloudflare.
- Envío fijo $15.000 (gratis en Bogotá), gratis en compras superiores a $500.000. Entrega 15 a 20 días hábiles.

## Fase 1 · tienda real con servidor
- ✅ Base de datos D1 `srselect-db` creada con tablas y catálogo de ejemplo.
- ✅ Servidor con API: catálogo, pedidos, sesión segura, pedidos/pagos, productos, finanzas, equipo.
- ✅ La tienda lee el catálogo de la base y guarda los pedidos en ella.
- ✅ Usuario dueño `jefe` creado (contraseña temporal, se cambia al entrar).
- ✅ Servidor publicado en srselectshop.com (11-dic-2026): los pedidos ya se guardan en la base.
- ✅ Cloudflare publica solo desde GitHub (rama claude/happy-thompson-ny18j0).
- ✅ Panel conectado a la base (pedidos, pagos, guía, notas, inventario, finanzas, equipo, cambio de contraseña).
- ✅ R2 activo: fotos de productos se suben desde el panel (Inventario).
- ✅ Portada y campañas desde el panel: anuncios, videos de portada, banners, videos de secciones y favoritos.
- ✅ Aviso por correo de pedido nuevo (pedidos@srselectshop.com → ventas.srselect@gmail.com).
- ✅ Stock automático: se descuenta al salir de "Esperando abono" y se devuelve si se cancela.
- ✅ Anti-spam en pedidos: límite por minuto y por hora por conexión, campo trampa para robots, límite de intentos de ingreso al panel.
- ✅ Códigos internos por referencia (HB001, HB001-M), costo, color, ref. de etiqueta y nota interna.
- ✅ Google Sheets "Inventario SR Select" conectado a la tienda (resumen y conteo físico).
- Panel real: pedidos que llegan solos, inventario y fotos que se publican en la tienda, cambiar videos y banners.
- Roles reales del equipo (dueño, ventas, bodega).
- Correo ventas@srselectshop.com (Email Routing de Cloudflare → Gmail).
- Apagar Vercel (ya no se necesita).

## Fase 2
- Finanzas completas en el panel y pasar los datos del archivo de finanzas actual.
- Datos de clientes e historial de compras.

## Fase 3
- Ventana de bono "Gira y gana".

## Meta (Facebook / Instagram)
- Píxel 1156025330657891 conectado con aviso de permiso (hecho).
- Pendiente: verificar el dominio srselectshop.com en Meta Business (registro TXT en Cloudflare).
- Pendiente: API de Conversiones: enviar la compra real a Meta cuando el pedido pase a "Abono recibido" en el panel.

## Sheets (pendiente: hacerlo desde el computador)
- Instalar el código de `docs/sheets-actualizar.gs` en el Sheets (Extensiones → Apps Script): menú "SR Select → Actualizar ahora" y actualización automática cada 5 min. Pasos guiados en el chat; el Jefe lo hará cuando tenga computador.
- Números de pedido ahora consecutivos desde 101 (SR-101, SR-102...). Los pedidos de prueba viejos (SR-2026-...) pueden borrarse desde el panel.
