# Pendientes · SR Select Shop

## Ajustes anotados (sin prisa)
- Tecnología no debe dividirse en Mujer / Hombre: debe ser una sección propia en el menú y en los filtros.

## Esperando material o datos del Jefe
- Fotos reales de productos (con precio, marca, tallas y unidades).
- Más videos para portada, Mujer y Hombre cuando los tenga.
- Fotos para los banners de campaña y los títulos de cada temporada.
- Logo de Nautica con letras (opcional).
- Testimonios reales de clientes (con su permiso).
- Revisión del abogado: retracto (Ley 1480 art. 47), garantía legal como intermediario, abono no reembolsable, "no hay cancelaciones", datos personales. Ver notas en el chat del 10-dic-2026.
- Revisión del contador.

## Hecho
- Dominio srselectshop.com comprado y tienda publicada en Cloudflare.
- Envío fijo $15.000, gratis en compras superiores a $500.000. Entrega 15 a 20 días hábiles.

## Fase 1 · tienda real con servidor
- ✅ Base de datos D1 `srselect-db` creada con tablas y catálogo de ejemplo.
- ✅ Servidor con API: catálogo, pedidos, sesión segura, pedidos/pagos, productos, finanzas, equipo.
- ✅ La tienda lee el catálogo de la base y guarda los pedidos en ella.
- ✅ Usuario dueño `jefe` creado (contraseña temporal, se cambia al entrar).
- ✅ Servidor publicado en srselectshop.com (11-dic-2026): los pedidos ya se guardan en la base.
- Conectar Cloudflare con GitHub (Workers Builds) para publicar sola al subir cambios; luego quitar el arreglo TEMPORAL de tienda.js y panel.js dentro del servidor (ver src/index.js).
- ✅ Panel conectado a la base (pedidos, pagos, guía, notas, inventario, finanzas, equipo, cambio de contraseña).
- Activar R2 en el panel de Cloudflare para subir fotos y videos desde el panel.
- Sección Portada y campañas en el panel (necesita R2).
- Avisar por correo/WhatsApp al equipo cuando entra un pedido nuevo.
- Descontar stock al confirmar abono de productos de entrega inmediata.
- Protección anti-spam en pedidos (Cloudflare Turnstile).
- Panel real: pedidos que llegan solos, inventario y fotos que se publican en la tienda, cambiar videos y banners.
- Roles reales del equipo (dueño, ventas, bodega).
- Correo ventas@srselectshop.com (Email Routing de Cloudflare → Gmail).
- Apagar Vercel (ya no se necesita).

## Fase 2
- Finanzas completas en el panel y pasar los datos del archivo de finanzas actual.
- Datos de clientes e historial de compras.

## Fase 3
- Ventana de bono "Gira y gana".
