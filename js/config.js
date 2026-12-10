/* =========================================================
   CONFIGURACIÓN DE SR SELECT SHOP
   En la fase 1 estos valores pasarán al panel (Configuración).
   ========================================================= */
window.SR_CONFIG = {
  nombre: "SR Select Shop",
  whatsapp: "573195683520",          // código de país + número, solo dígitos
  whatsappVisible: "+57 319 568 3520",
  correo: "ventas.srelect@gmail.com",
  instagram: "srselect__",

  abonoPorcentaje: 50,               // % de los productos que se paga para separar
  envio: 15000,                      // envío nacional fijo (COP)
  envioGratisDesde: null,            // ej: 1000000 → envío gratis desde $1.000.000. null = no aplica
  diasEncargo: "15 a 20 días hábiles",
  maxUnidades: 10,
  mediosAbono: ["Nequi", "Daviplata", "Bancolombia", "Bre-B"],

  // Marcas del carrusel y del menú
  marcas: ["Nike", "Adidas", "Michael Kors", "Karl Lagerfeld", "Coach", "Nautica",
           "Hugo Boss", "Calvin Klein", "Puma", "Guess", "Tommy Hilfiger"],

  // Logo de cada marca para el carrusel (archivo en assets/marcas/).
  // Las marcas sin logo aparecen con su nombre escrito.
  logosMarcas: {
    "Nike": "assets/marcas/nike.svg",
    "Adidas": "assets/marcas/adidas.svg",
    "Puma": "assets/marcas/puma.svg",
  },

  // Mensajes de la barra superior
  anuncios: [
    "Encargos desde USA: sepáralos con solo el 50%",
    "Envíos a toda Colombia",
    "Productos 100% originales",
  ],

  // Portada: cada lámina puede llevar "imagen" o "video" (ruta del archivo) cuando los tengas
  hero: [
    { eyebrow: "Personal shopper · USA", titulo: "Lo original de Estados Unidos,", acento: "elegido para ti.",
      texto: "Ropa, tenis, bolsos y más de las marcas que amas, con entrega inmediata o por encargo.",
      boton: "Ver entrega inmediata", destino: "inmediata", imagen: "", video: "" },
    { eyebrow: "Encargos USA", titulo: "Sepáralo hoy", acento: "con solo el 50%.",
      texto: "Pides, abonas la mitad y el resto lo pagas cuando tu producto llega a Colombia.",
      boton: "Cómo funciona", destino: "encargos", imagen: "", video: "" },
    { eyebrow: "¿No lo encuentras?", titulo: "Envíanos el link", acento: "y te lo cotizamos.",
      texto: "Cualquier producto de una tienda de Estados Unidos, directo por WhatsApp.",
      boton: "Cotizar por WhatsApp", destino: "cotizar", imagen: "", video: "" },
  ],

  // Testimonios reales de clientes. Se muestran solo cuando haya al menos uno.
  // { nombre: "Nombre", ciudad: "Ciudad", texto: "Lo que dijo" }
  testimonios: [],
};
