/* =========================================================
   CONFIGURACIÓN DE SR SELECT SHOP
   En la fase 1 estos valores pasarán al panel (Configuración).
   ========================================================= */
window.SR_CONFIG = {
  nombre: "SR Select Shop",
  whatsapp: "573195683520",          // código de país + número, solo dígitos
  whatsappVisible: "+57 319 568 3520",
  correo: "ventas@srselectshop.com",
  instagram: "srselect__",
  metaPixelId: "1156025330657891",   // Píxel de Meta (Events Manager). Vacío = apagado

  abonoPorcentaje: 50,               // % de los productos que se paga para separar
  envio: 20000,                      // envío nacional fijo (COP)
  regaloValor: 9900,                 // empaque de regalo (COP)
  envioGratisDesde: 500000,          // envío gratis en compras SUPERIORES a este valor (COP). null = no aplica
  diasEncargo: "15 a 20 días hábiles",
  maxUnidades: 10,
  // Medios de pago (abono y saldo)
  mediosAbono: ["Transferencia Bancolombia", "Bre-B", "Tarjeta o link de pago (+5%)"],
  cuentas: [
    { medio: "Bancolombia ahorros", dato: "60166765199", titular: "Sebastian Rengifo Ramirez" },
    { medio: "Bre-B", dato: "@rengifo521" },
  ],
  recargoTarjeta: 5,                 // % adicional al pagar con tarjeta, datáfono o link de pago
  transportadoras: ["Interrapidísimo", "Servientrega"],
  diasPagoSaldo: 15,                 // días calendario para pagar el saldo cuando el pedido está listo

  // Marcas del carrusel y del menú
  marcas: ["Nike", "Adidas", "Michael Kors", "Karl Lagerfeld", "Coach", "Nautica", "Hugo Boss",
           "Calvin Klein", "Puma", "Guess", "Tommy Hilfiger", "Under Armour", "U.S. Polo Assn."],

  // Logo de cada marca para el carrusel (archivo en assets/marcas/).
  // Las marcas sin logo aparecen con su nombre escrito. El tamaño de cada logo se ajusta solo.
  logosMarcas: {
    "Nike": "assets/marcas/nike.svg",
    "Adidas": "assets/marcas/adidas.svg",
    "Michael Kors": "assets/marcas/michael-kors.png",
    "Karl Lagerfeld": "assets/marcas/karl-lagerfeld.png",
    "Coach": "assets/marcas/coach.png",
    "Nautica": "assets/marcas/nautica.png",
    "Hugo Boss": "assets/marcas/boss.png",
    "Calvin Klein": "assets/marcas/calvin-klein.png",
    "Puma": "assets/marcas/puma.svg",
    "Guess": "assets/marcas/guess.png",
    "Tommy Hilfiger": "assets/marcas/tommy-hilfiger.png",
    "Under Armour": "assets/marcas/under-armour.png",
    "U.S. Polo Assn.": "assets/marcas/us-polo.png",
  },

  // Mensajes de la barra superior
  anuncios: [
    "Encargos desde USA: sepáralos con solo el 50%",
    "Envío gratis en compras superiores a $500.000",
    "Productos 100% originales",
  ],

  // Portada: cada lámina puede llevar "video" (vertical, de celular) e "imagen" (se ve mientras carga
  // o si el celular está en modo ahorro). Cada lámina dura lo que dure su video.
  hero: [
    { eyebrow: "Personal shopper · USA", titulo: "Lo original de Estados Unidos,", acento: "elegido para ti.",
      texto: "Ropa, tenis, bolsos y más de las marcas que amas, con entrega inmediata o por encargo.",
      boton: "Ver entrega inmediata", destino: "inmediata", imagen: "assets/video/hero-1.jpg", video: "assets/video/hero-1.mp4" },
    { eyebrow: "Encargos USA", titulo: "Sepáralo hoy", acento: "con solo el 50%.",
      texto: "Pides, abonas la mitad y el resto lo pagas cuando tu producto llega a Colombia.",
      boton: "Cómo funciona", destino: "encargos", imagen: "assets/video/hero-2.jpg", video: "assets/video/hero-2.mp4" },
    { eyebrow: "¿No lo encuentras?", titulo: "Envíanos el link", acento: "y te lo cotizamos.",
      texto: "Cualquier producto de una tienda de Estados Unidos, directo por WhatsApp.",
      boton: "Cotizar por WhatsApp", destino: "cotizar", imagen: "assets/video/hero-3.jpg", video: "assets/video/hero-3.mp4" },
  ],

  // CAMPAÑAS: banners grandes de la página de inicio (temporadas, promociones, colecciones).
  // marca: texto pequeño de arriba · titulo: texto grande · cursiva: palabra en letra elegante (opcional)
  // ir: a qué productos lleva el botón, ej. { marca: "Hugo Boss" }, { genero: "mujer" }, { categoria: "Relojes" }
  campanas: [
    { imagen: "assets/campanas/boss-polos.jpg", marca: "BOSS", titulo: "Nueva colección", cursiva: "Polos",
      boton: "Ver Hugo Boss", ir: { marca: "Hugo Boss" } },
    { imagen: "assets/campanas/bolsos.jpg", marca: "Mujer", titulo: "Bolsos de diseñador", cursiva: "Favoritos",
      boton: "Ver bolsos", ir: { categoria: "Bolsos" } },
    { imagen: "assets/campanas/relojes.jpg", marca: "Tecnología", titulo: "Relojes inteligentes", cursiva: "Lo nuevo",
      boton: "Ver tecnología", ir: { genero: "tecnologia" } },
    { imagen: "assets/campanas/tenis-mk.jpg", marca: "Michael Kors", titulo: "Tenis originales", cursiva: "Tendencia",
      boton: "Ver Michael Kors", ir: { marca: "Michael Kors" } },
    { imagen: "assets/campanas/boss-camisetas.jpg", marca: "Hombre", titulo: "Camisetas y polos", cursiva: "Básicos",
      boton: "Ver hombre", ir: { genero: "hombre" } },
  ],

  // FAVORITOS DE LA SEMANA: escribe los números (id) de los productos que quieres mostrar
  favoritos: {
    titulo: "Favoritos de la semana", subtitulo: "Lo más pedido por nuestros clientes",
    boton: "Ver catálogo", ir: {}, productos: [],  // se eligen desde el panel
  },

  // Videos de la página de inicio
  videos: {
    presentacion: { video: "assets/video/presentacion.mp4", imagen: "assets/video/presentacion.jpg" },
    mujer: { video: "assets/video/mujer.mp4", imagen: "assets/video/mujer.jpg" },
    hombre: { video: "assets/video/hombre.mp4", imagen: "assets/video/hombre.jpg" },
  },

  // Testimonios reales de clientes. Se muestran solo cuando haya al menos uno.
  // { nombre: "Nombre", ciudad: "Ciudad", texto: "Lo que dijo" }
  testimonios: [],
};
